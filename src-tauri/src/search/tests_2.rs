#![allow(unused_imports)]

pub(crate) use crate::ignore;
pub(crate) use crate::types::{SearchMatch, SearchReport};
pub use std::fs;
pub use std::path::{Path, PathBuf};
pub use std::time::Instant;

use super::*;

#[cfg(test)]
#[allow(dead_code)]
pub mod tests_group_2 {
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
    fn a_sensitive_search_ignores_case_variants() {
        let dir = project("flags-case", &[("a.txt", "Needle\nneedle\n")]);

        let sensitive = crate::test_support::search_guarded(
            dir.path().to_str().unwrap(),
            "needle",
            100,
            true,
            false,
        )
        .expect("ok");
        assert_eq!(sensitive.matches.len(), 1, "only the lowercase line");
        assert_eq!(sensitive.matches[0].text, "needle");
    }

    /// Smart case is what `rg` does by default: a lowercase pattern matches either case, a pattern
    /// carrying a capital matches exactly.
    #[test]
    fn smart_case_follows_the_patterns_own_capitals() {
        let dir = project("flags-smart", &[("a.txt", "Needle\nneedle\n")]);

        assert_eq!(find(&dir, "needle").matches.len(), 2);
        assert_eq!(find(&dir, "Needle").matches.len(), 1);
    }

    #[test]
    fn fixed_strings_do_not_interpret_the_pattern() {
        let dir = project("flags-fixed", &[("a.txt", "a.b\naXb\n")]);

        let literal = crate::test_support::search_guarded(
            dir.path().to_str().unwrap(),
            "a.b",
            100,
            false,
            true,
        )
        .expect("ok");
        assert_eq!(literal.matches.len(), 1);
        assert_eq!(literal.matches[0].text, "a.b");

        let regex = crate::test_support::search_guarded(
            dir.path().to_str().unwrap(),
            "a.b",
            100,
            false,
            false,
        )
        .expect("ok");
        assert_eq!(regex.matches.len(), 2, "the dot matches any character");
    }

    #[test]
    fn an_invalid_pattern_is_reported_not_swallowed() {
        let dir = project("flags-invalid", &[("a.txt", "needle\n")]);

        let error = crate::test_support::search_guarded(
            dir.path().to_str().unwrap(),
            "a(",
            100,
            false,
            false,
        )
        .unwrap_err();

        assert!(
            error.contains("invalid search pattern"),
            "error was: {error}"
        );
    }

    #[test]
    fn the_build_trees_a_project_writes_are_never_walked() {
        let dir = project(
            "flags-pruned",
            &[
                ("src/main.cpp", "needle\n"),
                ("target/debug/out.txt", "needle\n"),
                ("node_modules/dep/index.js", "needle\n"),
                ("CMakeFiles/rule.make", "needle\n"),
                ("cmake-build-release/obj.txt", "needle\n"),
                ("CMakeCache.txt", "needle\n"),
            ],
        );

        let report = find(&dir, "needle");

        assert_eq!(report.matches.len(), 1, "only the source file counts");
        assert!(report.matches[0].path.ends_with("src/main.cpp"));
    }

    #[test]
    fn a_gitignored_path_is_skipped() {
        let dir = project(
            "flags-gitignore",
            &[
                ("kept.txt", "needle\n"),
                ("generated/artifact.txt", "needle\n"),
                (".gitignore", "generated/\n"),
            ],
        );

        let report = find(&dir, "needle");

        assert_eq!(report.matches.len(), 1);
        assert!(report.matches[0].path.ends_with("kept.txt"));
    }

    #[test]
    fn a_hidden_file_is_skipped() {
        let dir = project(
            "flags-hidden",
            &[("kept.txt", "needle\n"), (".hidden", "needle\n")],
        );

        let report = find(&dir, "needle");

        assert_eq!(report.matches.len(), 1);
        assert!(report.matches[0].path.ends_with("kept.txt"));
    }

    #[test]
    fn a_symlinked_directory_is_not_entered() {
        use std::os::unix::fs::symlink;

        let dir = crate::test_support::TempDir::new("flags-symlink");
        let project = dir.path().join("project");
        let outside = dir.path().join("outside");
        fs::create_dir_all(&project).expect("project");
        fs::create_dir_all(&outside).expect("outside");
        fs::write(project.join("kept.txt"), "needle\n").expect("kept");
        fs::write(outside.join("secret.txt"), "needle\n").expect("secret");
        symlink(&outside, project.join("link")).expect("symlink");

        let report = crate::test_support::search_guarded(
            project.to_str().unwrap(),
            "needle",
            100,
            false,
            false,
        )
        .expect("ok");

        assert_eq!(report.matches.len(), 1);
        assert!(report.matches[0].path.ends_with("kept.txt"));
    }
}
