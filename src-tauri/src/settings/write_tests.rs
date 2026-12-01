//! The write path: one window's save must keep every other window's entry.

use super::*;

#[cfg(test)]
mod tests_group {
    use crate::settings::{
        persist_at, read_settings_at, upsert_session, write_atomic, Settings, WindowSession,
    };

    /// A throwaway config directory and the `settings.json` path a write would use.
    fn path_for(label: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("quarry-persist-{}-{label}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("creates the temp dir");
        dir.join("settings.json")
    }

    fn window(label: &str, root: &str) -> WindowSession {
        WindowSession {
            label: label.to_string(),
            root: Some(root.to_string()),
            ..Default::default()
        }
    }

    fn write(path: &std::path::Path, settings: &Settings) {
        let text = serde_json::to_string_pretty(settings).expect("serializes");
        write_atomic(path, text.as_bytes()).expect("writes");
    }

    #[test]
    fn a_whole_file_save_keeps_a_window_entry_it_did_not_own() {
        let path = path_for("keeps-other-window");
        let mut on_disk = Settings::default();
        upsert_session(&mut on_disk, window("main", "/p/one"));
        upsert_session(&mut on_disk, window("window-2", "/p/two"));
        write(&path, &on_disk);

        // This is the launch snapshot of the first window: it has never heard of `window-2`.
        let mut stale = Settings::default();
        upsert_session(&mut stale, window("main", "/p/one-edited"));
        persist_at(&path, stale, false).expect("saves");

        let read = read_settings_at(&path).expect("reads back");
        let labels: Vec<&str> = read
            .settings
            .windows
            .iter()
            .map(|entry| entry.label.as_str())
            .collect();
        assert_eq!(
            labels,
            vec!["main", "window-2"],
            "the newer window's entry was deleted by a save that predated it"
        );
        assert_eq!(
            read.settings.windows[0].root.as_deref(),
            Some("/p/one-edited"),
            "the saving window's own entry still landed"
        );
    }

    #[test]
    fn the_window_commands_may_replace_the_whole_list() {
        let path = path_for("owns-list");
        let mut on_disk = Settings::default();
        upsert_session(&mut on_disk, window("main", "/p/one"));
        upsert_session(&mut on_disk, window("window-2", "/p/two"));
        write(&path, &on_disk);

        let mut authoritative = Settings::default();
        upsert_session(&mut authoritative, window("main", "/p/one"));
        persist_at(&path, authoritative, true).expect("saves");

        let read = read_settings_at(&path).expect("reads back");
        assert_eq!(
            read.settings.windows.len(),
            1,
            "a closed window must stay closed, so this save may drop it"
        );
        assert_eq!(read.settings.windows[0].label, "main");
    }

    #[test]
    fn a_save_into_an_empty_directory_still_writes_the_list() {
        let path = path_for("empty-dir");
        let mut settings = Settings::default();
        upsert_session(&mut settings, window("main", "/p/one"));

        persist_at(&path, settings, false).expect("the first save creates the file");

        let read = read_settings_at(&path).expect("reads back");
        assert_eq!(read.settings.windows.len(), 1);
        assert_eq!(read.settings.last_root.as_deref(), Some("/p/one"));
    }
}
