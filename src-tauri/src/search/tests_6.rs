#![allow(unused_imports)]

pub(crate) use crate::ignore;
pub(crate) use crate::types::{SearchMatch, SearchReport};
pub use std::fs;
pub use std::path::{Path, PathBuf};

use super::*;

#[cfg(test)]
#[allow(dead_code)]
pub mod tests_group_6 {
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

    fn find(dir: &crate::test_support::TempDir, query: &str, fixed: bool) -> SearchReport {
        crate::test_support::search_guarded(dir.path().to_str().unwrap(), query, 100, false, fixed)
            .expect("search")
    }

    /// `rg --json` emitted one record per occurrence, so two hits on one line produced two rows.
    /// The in-process sink must keep that shape, not collapse a line into a single row.
    #[test]
    fn every_occurrence_on_a_line_is_a_separate_match() {
        let dir = project("two-occurrences", &[("a.txt", "xx foo foo\n")]);

        let report = find(&dir, "foo", true);

        let columns: Vec<u32> = report.matches.iter().map(|found| found.column).collect();
        assert_eq!(
            columns,
            vec![4, 8],
            "one row per occurrence, in column order"
        );
        for found in &report.matches {
            assert_eq!(found.text, "xx foo foo");
            assert_eq!(found.line, 1);
        }
    }

    /// Search uses smart case while the case flag is off; replace must use the same rule or it
    /// rewrites lines the preview never listed.
    #[test]
    fn replace_honours_the_same_case_rule_as_search() {
        let dir = project("replace-smart-case", &[("a.txt", "Needle needle\n")]);
        let root = dir.path().to_str().unwrap();

        let report = find(&dir, "Needle", true);
        assert_eq!(
            report.matches.len(),
            1,
            "smart case rejects the lowercase line"
        );

        let result = replace(root, "Needle", "qux", false, true).expect("replace");

        assert_eq!(result.replacements, 1);
        assert_eq!(
            fs::read_to_string(dir.path().join("a.txt")).unwrap(),
            "qux needle\n"
        );
    }

    /// Replace must walk what the search walker walks: hidden and gitignored files are never in
    /// the preview, so writing into them silently changes files the user never approved.
    #[test]
    fn replace_skips_the_files_search_skips() {
        let dir = project(
            "replace-walk-parity",
            &[
                ("kept.txt", "foo\n"),
                ("ignored/generated.txt", "foo\n"),
                (".hidden", "foo\n"),
                (".gitignore", "ignored/\n"),
            ],
        );
        let root = dir.path().to_str().unwrap();

        assert_eq!(
            find(&dir, "foo", true).matches.len(),
            1,
            "only kept.txt is visible"
        );

        let result = replace(root, "foo", "qux", false, true).expect("replace");

        assert_eq!(result.files_changed, 1);
        assert_eq!(result.replacements, 1);
        assert_eq!(
            fs::read_to_string(dir.path().join("kept.txt")).unwrap(),
            "qux\n"
        );
        assert_eq!(
            fs::read_to_string(dir.path().join("ignored/generated.txt")).unwrap(),
            "foo\n"
        );
        assert_eq!(
            fs::read_to_string(dir.path().join(".hidden")).unwrap(),
            "foo\n"
        );
    }

    /// The old JSON parser stripped only a newline, never a bare carriage return from line text.
    #[test]
    fn a_lone_carriage_return_stays_in_the_reported_text() {
        let dir = crate::test_support::TempDir::new("text-lone-cr");
        fs::write(dir.path().join("classic.txt"), "needle\r").expect("write");

        let report = find(&dir, "needle", true);

        assert_eq!(report.matches.len(), 1);
        assert_eq!(report.matches[0].text, "needle\r");
    }

    /// Search skips binary files; replace must not rewrite one that was never in the preview.
    #[test]
    fn replace_skips_binary_files_search_skips() {
        let dir = crate::test_support::TempDir::new("replace-binary");
        let path = dir.path().join("blob.bin");
        fs::write(&path, b"foo\x00\nfoo\n").expect("write");
        let root = dir.path().to_str().unwrap();

        assert!(
            find(&dir, "foo", true).matches.is_empty(),
            "binary files are not searched"
        );

        let result = replace(root, "foo", "qux", false, true).expect("replace");

        assert_eq!(result.files_changed, 0);
        assert_eq!(fs::read(&path).unwrap(), b"foo\x00\nfoo\n");
    }
}
