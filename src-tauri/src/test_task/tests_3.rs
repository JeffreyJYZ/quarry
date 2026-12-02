#![allow(unused_imports)]

pub use std::fs;

use super::*;

#[cfg(test)]
#[allow(dead_code)]
pub mod tests_group_3 {
    use super::*;
    use crate::test_support::TempDir;

    /// A C++ project with no configured build tree is told about CTest, not shown an empty list.
    #[test]
    pub fn a_cpp_project_with_no_configured_build_gets_a_note() {
        let dir = TempDir::new("dispatch-note");
        fs::write(
            dir.path().join("CMakeLists.txt"),
            "cmake_minimum_required(VERSION 3.20)\nproject(demo)\n",
        )
        .expect("cmake marker");

        let discovery =
            crate::test_task::dispatch::list(&dir.path().display().to_string()).expect("discovery");

        assert!(discovery.items.is_empty());
        assert!(discovery.program.is_none());
        assert_eq!(discovery.notes.len(), 1, "notes: {:?}", discovery.notes);
        assert!(
            discovery.notes[0].contains("CTestTestfile.cmake"),
            "unexpected notes: {:?}",
            discovery.notes
        );
        assert!(
            !discovery
                .notes
                .iter()
                .any(|note| note.contains("run configuration"))
        );
    }

    /// A named program is asked before CTest, even with no CTestTestfile.cmake to fall back on.
    /// The hang must reach the dock's own 20 s bound and be reported, not hidden by a CTest note.
    #[cfg(unix)]
    #[test]
    pub fn a_named_program_that_never_answers_is_killed_before_any_ctest_note() {
        let dir = TempDir::new("dispatch-gtest-timeout");
        fs::write(
            dir.path().join("CMakeLists.txt"),
            "cmake_minimum_required(VERSION 3.20)\nproject(demo)\n",
        )
        .expect("cmake marker");
        crate::test_task::gtest::script(dir.path(), "hang", "exec sleep 30");
        crate::test_task::gtest::launch(dir.path(), &[("tests", "./hang")]);

        let started = Instant::now();
        let discovery =
            crate::test_task::dispatch::list(&dir.path().display().to_string()).expect("discovery");

        assert!(
            started.elapsed() >= Duration::from_secs(10),
            "the configured program was not waited on: {:?}",
            started.elapsed()
        );
        assert!(discovery.items.is_empty());
        assert_eq!(discovery.notes.len(), 1, "notes: {:?}", discovery.notes);
        assert!(
            discovery.notes[0].contains("timed out"),
            "notes: {:?}",
            discovery.notes
        );
        assert!(
            discovery.notes[0].contains("was killed"),
            "notes: {:?}",
            discovery.notes
        );
        assert!(
            !discovery
                .notes
                .iter()
                .any(|note| note.contains("CTestTestfile")),
            "notes: {:?}",
            discovery.notes
        );
    }
}
