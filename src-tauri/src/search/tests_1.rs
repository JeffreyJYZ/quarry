#![allow(unused_imports)]

pub(crate) use crate::ignore;
pub(crate) use crate::types::{SearchMatch, SearchReport};
pub use std::fs;
pub use std::path::{Path, PathBuf};
pub use std::time::Instant;

use super::*;

#[cfg(test)]
#[allow(dead_code)]
pub mod tests_group_1 {
    use super::*;

    pub fn root() -> &'static Path {
        Path::new("/projects/demo")
    }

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
    pub fn a_match_reports_its_path_line_column_and_text() {
        let dir = project(
            "match-shape",
            &[("src/main.rs", "let a = 1;\nlet found = needle;\n")],
        );

        let report = find(&dir, "needle");

        assert_eq!(report.matches.len(), 1);
        assert!(!report.truncated);
        let found = &report.matches[0];
        assert_eq!(found.path, dir.path().join("src/main.rs").to_string_lossy());
        assert_eq!(found.line, 2);
        assert_eq!(found.column, 13);
        assert_eq!(found.text, "let found = needle;");
    }

    #[test]
    pub fn line_text_loses_its_trailing_newline() {
        assert_eq!(strip_terminator(b"alpha\n"), b"alpha");
        assert_eq!(strip_terminator(b"alpha\r\n"), b"alpha");
        let dir = project("match-crlf", &[("windows.txt", "alpha\r\nneedle\r\n")]);

        let report = find(&dir, "needle");

        assert_eq!(report.matches.len(), 1);
        assert_eq!(report.matches[0].text, "needle");
    }

    #[test]
    pub fn cap_stops_the_search_and_reports_truncation() {
        let body = "needle\n".repeat(20);
        let dir = project("match-cap", &[("many.txt", &body)]);

        let report = crate::test_support::search_guarded(
            dir.path().to_str().unwrap(),
            "needle",
            5,
            false,
            false,
        )
        .expect("ok");

        assert_eq!(report.matches.len(), 5);
        assert!(report.truncated);
    }

    #[test]
    pub fn a_zero_cap_searches_nothing() {
        let dir = project("match-zero", &[("a.txt", "needle\n")]);

        let report = crate::test_support::search_guarded(
            dir.path().to_str().unwrap(),
            "needle",
            0,
            false,
            false,
        )
        .expect("ok");

        assert!(report.matches.is_empty());
        assert!(!report.truncated);
    }

    #[test]
    pub fn most_lines_in_a_file_are_not_a_failure() {
        let dir = project("match-exactly", &[("a.txt", "needle\nneedle\n")]);

        let report = crate::test_support::search_guarded(
            dir.path().to_str().unwrap(),
            "needle",
            2,
            false,
            false,
        )
        .expect("ok");

        assert_eq!(report.matches.len(), 2);
        assert!(report.truncated, "the cap was reached, so it is truncated");
    }

    #[test]
    pub fn matches_sort_by_path_then_line() {
        let dir = project(
            "match-sort",
            &[
                ("src/main.rs", "needle\nx\nneedle\n"),
                ("src/lib.rs", "needle\n"),
            ],
        );

        let report = find(&dir, "needle");

        let order: Vec<(String, u32)> = report
            .matches
            .iter()
            .map(|found| (found.path.clone(), found.line))
            .collect();
        let lib = dir.path().join("src/lib.rs").to_string_lossy().into_owned();
        let main = dir
            .path()
            .join("src/main.rs")
            .to_string_lossy()
            .into_owned();
        assert_eq!(order, vec![(lib, 1), (main.clone(), 1), (main, 3)]);
    }

    #[test]
    pub fn empty_queries_are_rejected_by_name() {
        assert!(require_query("").is_err());
        assert!(require_query(" \n\t ").is_err());
        assert_eq!(require_query("needle").as_deref(), Ok("needle"));
    }

    #[test]
    pub fn replace_writes_files_and_counts() {
        let dir = project("replace-basic", &[("a.txt", "foo bar\nfoo baz\n")]);

        let report = replace(dir.path().to_str().unwrap(), "foo", "qux", false, true).unwrap();

        assert_eq!(report.files_changed, 1);
        assert_eq!(report.replacements, 2);
        assert!(
            fs::read_to_string(dir.path().join("a.txt"))
                .unwrap()
                .contains("qux bar")
        );
    }

    #[test]
    pub fn replace_skips_the_directories_search_skips() {
        // The bug this pins: replace walked its own list of four names, so a replace-all edited
        // `.cache` and `cmake-build-*` files that search never showed.
        let dir = project(
            "replace-ignored",
            &[
                ("kept.txt", "foo\n"),
                (".cache/generated.txt", "foo\n"),
                ("cmake-build-debug/object.txt", "foo\n"),
            ],
        );

        let report = replace(dir.path().to_str().unwrap(), "foo", "qux", false, true).unwrap();

        assert_eq!(report.files_changed, 1);
        assert_eq!(
            fs::read_to_string(dir.path().join(".cache/generated.txt")).unwrap(),
            "foo\n"
        );
        assert_eq!(
            fs::read_to_string(dir.path().join("cmake-build-debug/object.txt")).unwrap(),
            "foo\n"
        );
    }
}
