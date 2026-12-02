//! Pure checks for the argv contract, window choice and per-window queue.

use super::*;

fn args(values: &[&str]) -> Vec<String> {
    values.iter().map(|value| value.to_string()).collect()
}

pub mod parsing {
    use super::*;

    #[test]
    fn reads_path_and_line_from_internal_argv() {
        let got = parse_app_args(&args(&[
            "/Applications/quarry.app/Contents/MacOS/quarry",
            PATH_ARG,
            "/work/main.cpp",
            LINE_ARG,
            "42",
        ]));
        assert_eq!(
            got,
            Some(OpenRequest {
                path: "/work/main.cpp".to_string(),
                line: Some(42)
            })
        );
    }

    #[test]
    fn a_path_without_a_line_still_opens() {
        let got = parse_app_args(&args(&["quarry", PATH_ARG, "/work"]));
        assert_eq!(
            got,
            Some(OpenRequest {
                path: "/work".to_string(),
                line: None
            })
        );
    }

    #[test]
    fn unrelated_argv_is_ignored() {
        let got = parse_app_args(&args(&[
            "quarry",
            "-psn_0_123",
            PATH_ARG,
            "/work/a.rs",
            LINE_ARG,
            "7",
            "--extra",
        ]));
        assert_eq!(got.and_then(|request| request.line), Some(7));
    }

    #[test]
    fn a_bad_line_drops_only_the_line() {
        let got = parse_app_args(&args(&["quarry", PATH_ARG, "/work/a.rs", LINE_ARG, "x"]));
        assert_eq!(got.and_then(|request| request.line), None);
    }

    #[test]
    fn a_missing_path_is_no_request() {
        assert_eq!(parse_app_args(&args(&["quarry", PATH_ARG])), None);
        assert_eq!(parse_app_args(&args(&["quarry"])), None);
    }
}

pub mod selection {
    use super::*;

    fn sessions() -> Vec<(String, Option<String>)> {
        vec![
            ("main".into(), Some("/work".into())),
            ("window-2".into(), Some("/work/crate".into())),
            ("window-3".into(), Some("/other".into())),
            ("window-4".into(), None),
        ]
    }

    #[test]
    fn an_existing_project_window_takes_the_path() {
        let live = vec!["main".into(), "window-2".into(), "window-3".into()];
        let target = choose_target(&sessions(), &live, "/work/crate/src/main.cpp").unwrap();
        assert_eq!(target.label, "window-2");
        assert_eq!(target.root, "/work/crate");
    }

    #[test]
    fn a_sibling_directory_does_not_match_a_shorter_root() {
        let live = vec!["main".into()];
        assert!(choose_target(&sessions(), &live, "/work2/main.cpp").is_none());
    }

    #[test]
    fn a_closed_window_is_not_chosen() {
        let live = vec!["main".into(), "window-3".into()];
        let target = choose_target(&sessions(), &live, "/work/crate/a.cpp").unwrap();
        assert_eq!(target.label, "main");
    }

    #[test]
    fn a_new_file_falls_back_to_its_parent_as_project() {
        let live = vec!["main".into(), "window-2".into()];
        let target = fallback_target(&live, "/tmp/notes/a.cpp", false).unwrap();
        assert_eq!(target.label, "main");
        assert_eq!(target.root, "/tmp/notes");
    }

    #[test]
    fn a_new_folder_falls_back_to_itself_as_project() {
        let live = vec!["window-2".into()];
        let target = fallback_target(&live, "/tmp/project", true).unwrap();
        assert_eq!(target.label, "window-2");
        assert_eq!(target.root, "/tmp/project");
    }

    #[test]
    fn no_live_window_is_no_target() {
        assert!(fallback_target(&[], "/tmp/project", true).is_none());
    }
}

pub mod queueing {
    use super::*;

    #[test]
    fn a_window_drains_only_its_own_requests() {
        let queue = OpenQueue::default();
        queue.push(
            "main",
            OpenRequest {
                path: "/a".into(),
                line: None,
            },
        );
        queue.push(
            "window-2",
            OpenRequest {
                path: "/b".into(),
                line: Some(2),
            },
        );
        let main = queue.take("main");
        assert_eq!(main.len(), 1);
        assert_eq!(main[0].path, "/a");
        assert_eq!(queue.take("main"), Vec::new());
        assert_eq!(queue.take("window-2")[0].path, "/b");
    }
}
