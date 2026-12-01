//! The read-modify-write guard: two windows saving at once must both keep their entry.

use super::*;

#[cfg(test)]
mod tests_group_lock {
    use crate::settings::{
        FieldOwner, Settings, WindowSession, exclusive, persist_at, read_settings_at,
        upsert_session, write_atomic,
    };

    fn path_for(label: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("quarry-lock-{}-{label}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("creates the temp dir");
        dir.join(crate::settings::SETTINGS_FILE)
    }

    fn window(label: &str, root: &str) -> WindowSession {
        WindowSession {
            label: label.to_string(),
            root: Some(root.to_string()),
            ..Default::default()
        }
    }

    fn save(path: &std::path::Path, label: &str, root: &str) {
        exclusive(|| {
            let mut settings = read_settings_at(path)
                .map(|read| read.settings)
                .unwrap_or_default();
            upsert_session(&mut settings, window(label, root));
            persist_at(path, settings, FieldOwner::Windows).expect("saves");
        });
    }

    #[test]
    fn two_interleaved_saves_both_keep_their_entry() {
        let path = path_for("two-saves");
        let mut settings = Settings::default();
        upsert_session(&mut settings, window("main", "/p/one"));
        let text = serde_json::to_string_pretty(&settings).expect("serializes");
        write_atomic(&path, text.as_bytes()).expect("writes");

        // The shape two debounced saves take: read, change, write, from two callers that overlap.
        std::thread::scope(|scope| {
            scope.spawn(|| save(&path, "main", "/p/one"));
            scope.spawn(|| save(&path, "window-2", "/p/two"));
        });

        let read = read_settings_at(&path).expect("reads back");
        let labels: Vec<&str> = read
            .settings
            .windows
            .iter()
            .map(|entry| entry.label.as_str())
            .collect();
        assert!(
            labels.contains(&"main") && labels.contains(&"window-2"),
            "a save lost another window's entry: {labels:?}"
        );
    }

    #[test]
    fn a_poisoned_lock_still_hands_the_file_back() {
        // One panicking writer must not stop every later save from ever landing.
        let result = std::panic::catch_unwind(|| exclusive(|| panic!("writer panicked")));
        assert!(result.is_err());
        // Acquiring again after the poison is what the recovery path does.
        assert_eq!(exclusive(|| 7), 7);
    }
}
