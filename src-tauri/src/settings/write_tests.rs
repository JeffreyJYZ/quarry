//! The write path: one window's save must keep every other window's entry.

use super::*;

#[cfg(test)]
mod tests_group {
    use crate::settings::{
        FieldOwner, Settings, WindowSession, forget_session_at, persist_at, read_settings_at,
        upsert_session, write_atomic,
    };

    /// A throwaway config directory and the `settings.json` path a write would use.
    fn path_for(label: &str) -> std::path::PathBuf {
        let dir =
            std::env::temp_dir().join(format!("quarry-persist-{}-{label}", std::process::id()));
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
    fn a_whole_file_save_leaves_the_window_list_to_the_window_commands() {
        let path = path_for("keeps-other-window");
        let mut on_disk = Settings::default();
        upsert_session(&mut on_disk, window("main", "/p/one"));
        upsert_session(&mut on_disk, window("window-2", "/p/two"));
        write(&path, &on_disk);

        // This is the launch snapshot of the first window: it has never heard of `window-2`, and its
        // own entry is as old as it was when it launched.
        let mut stale = Settings::default();
        upsert_session(&mut stale, window("main", "/p/one-edited"));
        persist_at(&path, stale, FieldOwner::Session).expect("saves");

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
            Some("/p/one"),
            "a whole-file save never writes the list; that is what the window command is for"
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
        persist_at(&path, authoritative, FieldOwner::Windows).expect("saves");

        let read = read_settings_at(&path).expect("reads back");
        assert_eq!(
            read.settings.windows.len(),
            1,
            "a closed window must stay closed, so this save may drop it"
        );
        assert_eq!(read.settings.windows[0].label, "main");
    }

    #[test]
    fn a_closed_window_is_forgotten_by_the_destroy_path() {
        let path = path_for("destroy");
        let mut settings = Settings::default();
        upsert_session(&mut settings, window("main", "/p/one"));
        upsert_session(&mut settings, window("window-2", "/p/two"));
        write(&path, &settings);

        forget_session_at(&path, "window-2");

        let read = read_settings_at(&path).expect("reads back");
        assert_eq!(
            read.settings.windows.len(),
            1,
            "a closed window must stay closed"
        );
        assert_eq!(read.settings.windows[0].label, "main");
    }

    /// A real directory, because the recent-roots list drops paths that do not exist on read.
    fn existing_dir(label: &str) -> String {
        let dir =
            std::env::temp_dir().join(format!("quarry-recent-{}-{label}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("creates the directory");
        dir.to_string_lossy().into_owned()
    }

    #[test]
    fn a_session_save_keeps_another_windows_recent_root() {
        let path = path_for("recent-roots");
        let just_opened = existing_dir("just-opened");
        let older = existing_dir("older");
        // `remember_root` lands the project the user just opened in another window.
        let on_disk = Settings {
            recent_roots: vec![just_opened.clone()],
            ..Default::default()
        };
        write(&path, &on_disk);

        // This window launched before that and has never heard of it.
        let stale = Settings {
            recent_roots: vec![older],
            ..Default::default()
        };
        persist_at(&path, stale, FieldOwner::Session).expect("saves");

        let read = read_settings_at(&path).expect("reads back");
        assert_eq!(
            read.settings.recent_roots,
            vec![just_opened],
            "a session save deleted a root another path had just written"
        );
    }

    #[test]
    fn the_recent_roots_path_keeps_its_own_list_and_the_window_set() {
        let path = path_for("roots-owner");
        let mut on_disk = Settings::default();
        upsert_session(&mut on_disk, window("main", "/p/one"));
        upsert_session(&mut on_disk, window("window-2", "/p/two"));
        write(&path, &on_disk);

        let next_root = existing_dir("three");
        let next = Settings {
            recent_roots: vec![next_root.clone()],
            ..Default::default()
        };
        persist_at(&path, next, FieldOwner::RecentRoots).expect("saves");

        let read = read_settings_at(&path).expect("reads back");
        assert_eq!(read.settings.recent_roots, vec![next_root]);
        assert_eq!(
            read.settings.windows.len(),
            2,
            "the window set is not this path's to clear"
        );
    }

    #[test]
    fn a_save_into_an_empty_directory_still_writes_the_list() {
        let path = path_for("empty-dir");
        let mut settings = Settings::default();
        upsert_session(&mut settings, window("main", "/p/one"));

        persist_at(&path, settings, FieldOwner::Session).expect("the first save creates the file");

        let read = read_settings_at(&path).expect("reads back");
        assert_eq!(read.settings.windows.len(), 1);
        assert_eq!(read.settings.last_root.as_deref(), Some("/p/one"));
    }
}
