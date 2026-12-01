//! The two paths that must not blur: a window the user closed, and the quit that closes them all.

use super::*;
use crate::settings::{Settings, WindowSession, read_settings_at, upsert_session, write_atomic};

fn settings_path_in(label: &str) -> (std::path::PathBuf, std::path::PathBuf) {
    let dir = std::env::temp_dir().join(format!("quarry-lifecycle-{}-{label}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).expect("creates the temp dir");
    let path = dir.join(crate::settings::SETTINGS_FILE);
    let mut settings = Settings::default();
    for (label, root) in [("main", "/p/one"), ("window-2", "/p/two")] {
        upsert_session(
            &mut settings,
            WindowSession {
                label: label.to_string(),
                root: Some(root.to_string()),
                ..Default::default()
            },
        );
    }
    let text = serde_json::to_string_pretty(&settings).expect("serializes");
    write_atomic(&path, text.as_bytes()).expect("writes");
    (dir, path)
}

#[test]
fn closing_one_window_forgets_only_that_window() {
    let (dir, path) = settings_path_in("closed");
    forget_on_destroy("window-2", false, Some(&dir));

    let read = read_settings_at(&path).expect("reads back");
    assert_eq!(read.settings.windows.len(), 1);
    assert_eq!(read.settings.windows[0].label, "main");
}

#[test]
fn the_quit_that_destroys_every_window_keeps_the_set() {
    let (dir, path) = settings_path_in("quit");

    // Quitting destroys both windows; neither destroy may remove an entry.
    forget_on_destroy("main", true, Some(&dir));
    forget_on_destroy("window-2", true, Some(&dir));

    let read = read_settings_at(&path).expect("reads back");
    assert_eq!(
        read.settings.windows.len(),
        2,
        "a launch after a quit must reopen the same two windows"
    );
}

#[test]
fn a_missing_config_dir_is_not_a_panic() {
    forget_on_destroy("main", false, None);
}
