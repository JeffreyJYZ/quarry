//! The two shapes a file can be in when it holds no window list: a legacy one-window file, and the
//! record of a user who closed every window.

use super::*;

#[cfg(test)]
mod tests_group_closed {
    use crate::settings::{
        Settings, WindowSession, drop_session, mirror_legacy, sessions_from, upsert_session,
    };

    fn window(label: &str, root: &str, file: &str) -> WindowSession {
        WindowSession {
            label: label.to_string(),
            root: Some(root.to_string()),
            open_files: vec![file.to_string()],
            active_file: Some(file.to_string()),
            ..Default::default()
        }
    }

    #[test]
    fn every_window_closed_means_the_next_launch_opens_an_empty_one() {
        // The user closed the set on purpose, so the file records an empty list and the legacy
        // fields are cleared with it. Reopening the last project here would undo the close.
        let mut settings = Settings::default();
        upsert_session(&mut settings, window("main", "/p/old", "/p/old/a.rs"));
        drop_session(&mut settings, "main");
        mirror_legacy(&mut settings);

        assert!(
            settings.last_root.is_none(),
            "the closed window's root is not kept"
        );
        assert!(sessions_from(&settings).is_empty());
    }

    #[test]
    fn a_bare_legacy_file_still_restores_its_one_window() {
        // No list, no root, but tabs: a file from a launch that opened files without a project.
        let settings = Settings {
            open_files: vec!["/p/a.rs".to_string()],
            ..Default::default()
        };

        let sessions = sessions_from(&settings);
        assert_eq!(sessions.len(), 1);
        assert_eq!(sessions[0].open_files, vec!["/p/a.rs".to_string()]);
    }
}
