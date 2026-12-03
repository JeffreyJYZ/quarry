#![allow(unused_imports)]

pub use std::fs;

use super::*;

#[cfg(test)]
#[allow(dead_code)]
pub mod tests_group_1 {
    use super::*;
    use crate::test_support::TempDir;

    /// The `ctest -N` shape: a project header, indented cases and a total footer.
    const LIST_OUTPUT: &str = "Test project /p/demo/build\n\
                               \n  Test #1: PlainCase\n  Test #2: GTestSuite.CaseA\n\
                               \n  Test #3: Case+Plus ..........\n\nTotal Tests: 3\n";

    fn info(root: &Path) -> ProjectInfo {
        let path = crate::project::display(root);
        ProjectInfo {
            root: path.clone(),
            opened_root: path.clone(),
            name: "demo".to_string(),
            kind: crate::types::ProjectKind::Cmake,
            build_root: path,
            launch_config: None,
        }
    }

    #[test]
    fn parse_keeps_dotted_and_metacharacter_names_and_skips_the_chatter() {
        assert_eq!(
            parse_list(LIST_OUTPUT),
            ["PlainCase", "GTestSuite.CaseA", "Case+Plus"]
        );
        assert!(parse_list("Test project /p\n\nTotal Tests: 0\n").is_empty());
        assert!(parse_list("  Test #x: not_a_number\n").is_empty());
    }

    #[test]
    fn a_run_filter_matches_one_name_literally() {
        assert_eq!(regex_for("PlainCase"), "^PlainCase$");
        assert_eq!(regex_for("GTestSuite.CaseA"), r"^GTestSuite\.CaseA$");
        assert_eq!(regex_for("Case+Plus"), r"^Case\+Plus$");
    }

    #[test]
    fn the_conventional_build_directory_wins_over_an_in_source_test_file() {
        let dir = TempDir::new("ctest-locate-build");
        let root = dir.path();
        fs::create_dir_all(root.join("build")).expect("build dir");
        fs::write(root.join(CTEST_FILE), "").expect("in-source test file");
        fs::write(root.join("build").join(CTEST_FILE), "").expect("build test file");

        let found = find_build_dir(&info(root)).expect("a build directory");
        assert_eq!(found, root.join("build"));
    }

    #[test]
    fn a_cache_named_binary_directory_is_used_when_it_has_a_test_file() {
        let dir = TempDir::new("ctest-locate-cache");
        let root = dir.path();
        fs::create_dir_all(root.join("out")).expect("out dir");
        fs::write(root.join(CTEST_FILE), "").expect("in-source test file");
        fs::write(root.join("out").join(CTEST_FILE), "").expect("out test file");
        let cache = format!(
            "CMAKE_HOME_DIRECTORY:INTERNAL={}\nCMAKE_CACHEFILE_DIR:INTERNAL={}\n",
            root.display(),
            root.join("out").display()
        );
        fs::write(root.join(crate::build_task::CMAKE_CACHE), cache).expect("cache");

        let found = find_build_dir(&info(root)).expect("the cache's directory");
        assert_eq!(found, root.join("out"));
    }

    #[test]
    fn a_project_with_no_configured_build_tree_has_no_directory() {
        let dir = TempDir::new("ctest-locate-none");
        assert!(find_build_dir(&info(dir.path())).is_none());
        assert!(NO_TESTS_MARKER.contains("No tests were found"));
    }
}
