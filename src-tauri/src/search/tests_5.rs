#![allow(unused_imports)]

pub(crate) use crate::ignore;
pub(crate) use crate::types::{SearchMatch, SearchReport};
pub use std::fs;
pub use std::path::{Path, PathBuf};
pub use std::time::Instant;

use super::*;

#[cfg(test)]
#[allow(dead_code)]
pub mod tests_group_5 {
    use super::*;

    fn project(tag: &str, files: &[(&str, &str)]) -> crate::test_support::TempDir {
        let dir = crate::test_support::TempDir::new(tag);
        for (name, body) in files {
            let path = dir.path().join(name);
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).expect("parent");
            }
            fs::write(path, body).expect("write");
        }
        dir
    }

    fn find(dir: &crate::test_support::TempDir, query: &str) -> SearchReport {
        crate::test_support::search_guarded(dir.path().to_str().unwrap(), query, 100, false, false)
            .expect("search")
    }

    #[test]
    fn a_binary_file_is_skipped_rather_than_rendered() {
        let dir = crate::test_support::TempDir::new("binary-skip");
        fs::write(dir.path().join("image.bin"), b"needle\x00\x01\x02").expect("write");

        let report = find(&dir, "needle");

        assert!(
            report.matches.is_empty(),
            "a binary file has no line the editor can show"
        );
    }

    #[test]
    fn a_query_that_matches_nothing_is_an_empty_report_not_an_error() {
        let dir = project("no-match", &[("a.txt", "alpha\n")]);

        let report = find(&dir, "needle");

        assert!(report.matches.is_empty());
        assert!(!report.truncated);
    }

    /// One unreadable file must not fail the whole search: a single `?` in the walk would turn it
    /// into a failed search for the entire project.
    #[cfg(unix)]
    #[test]
    fn an_unreadable_file_does_not_fail_the_whole_search() {
        use std::os::unix::fs::PermissionsExt;

        // Root reads a 0o000 file anyway, so the fixture would prove nothing.
        if unsafe { libc::geteuid() } == 0 {
            return;
        }

        let dir = project(
            "unreadable",
            &[("readable.txt", "needle\n"), ("blocked.txt", "needle\n")],
        );
        let blocked = dir.path().join("blocked.txt");
        fs::set_permissions(&blocked, fs::Permissions::from_mode(0o000)).expect("chmod");

        let report = find(&dir, "needle");

        fs::set_permissions(&blocked, fs::Permissions::from_mode(0o644)).expect("restore");
        assert_eq!(report.matches.len(), 1);
        assert!(report.matches[0].path.ends_with("readable.txt"));
    }

    #[test]
    fn the_reported_column_is_the_first_match_on_the_line() {
        let dir = project("column", &[("a.txt", "xx needle needle\n")]);

        let report = find(&dir, "needle");

        assert_eq!(report.matches[0].column, 4);
    }

    #[test]
    fn a_needle_at_the_start_of_the_line_reports_column_one() {
        let dir = project("column-one", &[("a.txt", "needle here\n")]);

        let report = find(&dir, "needle");

        assert_eq!(report.matches[0].column, 1);
    }

    #[test]
    fn a_utf8_line_reports_every_byte_and_survives_a_round_trip() {
        let dir = project("utf8", &[("a.txt", "héllo needle ✓\n")]);

        let report = find(&dir, "needle");

        assert_eq!(report.matches.len(), 1);
        assert_eq!(report.matches[0].text, "héllo needle ✓");
    }

    /// An empty directory is a valid root: the app opens a fresh project before the first file is
    /// written, and that must search rather than fail.
    #[test]
    fn an_empty_project_searches_to_an_empty_report() {
        let dir = crate::test_support::TempDir::new("empty-root");

        let report = find(&dir, "needle");

        assert!(report.matches.is_empty());
        assert!(!report.truncated);
    }

    #[test]
    fn an_absolute_root_is_reported_verbatim() {
        let dir = project("absolute-root", &[("a.txt", "needle\n")]);

        let report = find(&dir, "needle");

        let path = Path::new(&report.matches[0].path);
        assert!(path.is_absolute(), "path: {}", path.display());
        assert!(path.starts_with(dir.path()), "path: {}", path.display());
    }
}
