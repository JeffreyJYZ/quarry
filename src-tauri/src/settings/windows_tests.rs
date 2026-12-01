//! The window list: what a file holds, what a launch reopens, and the legacy shape.

use super::*;

/// A settings file written by this build, holding two windows on different projects.
fn two_window_file(label: &str) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!("quarry-windows-{}-{label}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).expect("creates the temp dir");
    dir.join("settings.json")
}

#[cfg(test)]
mod tests_group {
    use super::*;
    use crate::settings::{
        Settings, WindowGeometry, WindowSession, drop_session, legacy_session, mirror_legacy,
        read_settings_at, session_for, sessions_from, upsert_session, write_atomic,
    };

    fn geometry(x: f64, y: f64, width: f64, height: f64) -> WindowGeometry {
        WindowGeometry {
            x,
            y,
            width,
            height,
            maximized: false,
        }
    }

    fn window(label: &str, root: &str, file: &str) -> WindowSession {
        WindowSession {
            label: label.to_string(),
            root: Some(root.to_string()),
            open_files: vec![file.to_string()],
            active_file: Some(file.to_string()),
            geometry: Some(geometry(10.0, 20.0, 1200.0, 800.0)),
            ..Default::default()
        }
    }

    #[test]
    fn two_windows_round_trip_through_the_file() {
        let path = two_window_file("round-trip");
        let mut settings = Settings::default();
        upsert_session(&mut settings, window("main", "/p/one", "/p/one/a.rs"));
        upsert_session(&mut settings, window("window-2", "/p/two", "/p/two/b.rs"));
        let text = serde_json::to_string_pretty(&settings).expect("serializes");
        write_atomic(&path, text.as_bytes()).expect("writes");

        let read = read_settings_at(&path).expect("reads back");
        let sessions = sessions_from(&read.settings);

        assert_eq!(sessions.len(), 2, "both windows must come back");
        assert_eq!(sessions[0].root.as_deref(), Some("/p/one"));
        assert_eq!(sessions[1].root.as_deref(), Some("/p/two"));
        assert_eq!(sessions[1].open_files, vec!["/p/two/b.rs".to_string()]);
        assert_eq!(
            sessions[0].geometry.as_ref().map(|g| g.width),
            Some(1200.0),
            "geometry is part of the entry, not of the file"
        );
    }

    #[test]
    fn a_legacy_file_loads_as_one_window() {
        let path = two_window_file("legacy");
        std::fs::write(
            &path,
            r#"{"lastRoot":"/p/old","openFiles":["/p/old/main.rs"],"activeFile":"/p/old/main.rs","dockTab":"run"}"#,
        )
        .expect("writes a file from before the list");

        let read = read_settings_at(&path).expect("a legacy file still reads");
        let sessions = sessions_from(&read.settings);

        assert_eq!(sessions.len(), 1, "one window, not zero");
        assert_eq!(sessions[0].label, "main");
        assert_eq!(sessions[0].root.as_deref(), Some("/p/old"));
        assert_eq!(sessions[0].open_files, vec!["/p/old/main.rs".to_string()]);
        assert_eq!(sessions[0].active_file.as_deref(), Some("/p/old/main.rs"));
        assert_eq!(sessions[0].dock_tab, "run");
    }

    #[test]
    fn a_legacy_entry_is_named_main_so_it_adopts_the_conf_window() {
        let settings = Settings {
            last_root: Some("/p".to_string()),
            ..Default::default()
        };
        assert_eq!(legacy_session(&settings).label, "main");
    }

    #[test]
    fn closing_a_window_removes_only_that_window() {
        let mut settings = Settings::default();
        upsert_session(&mut settings, window("main", "/p/one", "/p/one/a.rs"));
        upsert_session(&mut settings, window("window-2", "/p/two", "/p/two/b.rs"));

        assert!(drop_session(&mut settings, "window-2"));
        let sessions = sessions_from(&settings);

        assert_eq!(sessions.len(), 1);
        assert_eq!(sessions[0].label, "main");
        assert!(
            !drop_session(&mut settings, "window-2"),
            "forgetting a window that is gone changes nothing"
        );
    }

    #[test]
    fn a_save_that_replaces_one_window_keeps_the_other() {
        let mut settings = Settings::default();
        upsert_session(&mut settings, window("main", "/p/one", "/p/one/a.rs"));
        upsert_session(&mut settings, window("window-2", "/p/two", "/p/two/b.rs"));
        let replaced = upsert_session(&mut settings, window("main", "/p/new", "/p/new/c.rs"));

        assert!(replaced, "the entry exists, so this is a replacement");
        assert_eq!(
            settings.windows.len(),
            2,
            "adding a window is not replacing all"
        );
        assert_eq!(
            session_for(&settings, "main")
                .and_then(|s| s.root)
                .as_deref(),
            Some("/p/new")
        );
        assert_eq!(
            session_for(&settings, "window-2")
                .and_then(|s| s.root)
                .as_deref(),
            Some("/p/two")
        );
    }

    #[test]
    fn the_main_entry_stays_in_the_legacy_fields_for_an_older_build() {
        let mut settings = Settings::default();
        upsert_session(&mut settings, window("main", "/p/one", "/p/one/a.rs"));
        upsert_session(&mut settings, window("window-2", "/p/two", "/p/two/b.rs"));

        mirror_legacy(&mut settings);

        assert_eq!(settings.last_root.as_deref(), Some("/p/one"));
        assert_eq!(settings.open_files, vec!["/p/one/a.rs".to_string()]);
        assert_eq!(settings.active_file.as_deref(), Some("/p/one/a.rs"));
    }

    #[test]
    fn a_duplicate_label_is_renamed_rather_than_dropped() {
        let mut settings = Settings::default();
        upsert_session(&mut settings, window("main", "/p/one", "/p/one/a.rs"));
        // A hand-edited file can name two windows the same; neither may be lost on read.
        settings
            .windows
            .push(window("main", "/p/two", "/p/two/b.rs"));

        let sessions = sessions_from(&settings);

        assert_eq!(sessions.len(), 2);
        assert_ne!(sessions[0].label, sessions[1].label);
        assert_eq!(
            sessions[1].label, "window-2",
            "the free label is the next one"
        );
    }

    #[test]
    fn a_set_whose_main_was_closed_still_fills_the_main_window() {
        // The conf builds `main` on every launch, so an entry that takes its place keeps the number
        // of windows right; otherwise a set of two would open two extra windows beside `main`.
        let mut settings = Settings::default();
        upsert_session(&mut settings, window("window-2", "/p/one", "/p/one/a.rs"));
        upsert_session(&mut settings, window("window-3", "/p/two", "/p/two/b.rs"));

        let sessions = sessions_from(&settings);

        assert_eq!(sessions.len(), 2);
        assert_eq!(
            sessions[0].label, "main",
            "the conf's window adopts the first entry"
        );
        assert_eq!(sessions[1].label, "window-3");
    }

    #[test]
    fn a_window_entry_with_a_bad_value_costs_only_that_entry() {
        let text = r#"{"windows":[{"label":"main","root":"/p/one"},{"label":42,"root":1}]}"#;
        let settings: Settings = serde_json::from_str(text).expect("the good entry still parses");

        assert_eq!(settings.windows.len(), 1);
        assert_eq!(settings.windows[0].root.as_deref(), Some("/p/one"));
    }
}
