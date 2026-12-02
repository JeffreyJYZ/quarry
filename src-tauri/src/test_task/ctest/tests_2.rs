#![allow(unused_imports)]

use super::*;

/// Fixtures are configured with the real cmake and read with the real ctest, not a captured log.
#[cfg(test)]
#[allow(dead_code)]
pub mod tests_group_2 {
    use super::*;

    fn info(root: &Path) -> ProjectInfo {
        let path = crate::project::display(root);
        ProjectInfo {
            root: path.clone(),
            opened_root: path.clone(),
            name: "demo".to_string(),
            kind: crate::types::ProjectKind::Cmake,
            // The trap: for CMake this is the source directory, not the build directory.
            build_root: path,
            launch_config: None,
        }
    }

    #[test]
    fn a_configured_project_lists_its_add_test_cases() {
        let Some((_directory, root)) = project("ctest-list", true) else {
            return;
        };
        assert!(configure(&root), "fixture configures");

        let found = list_ctest(&info(&root)).expect("ctest lists the project");
        let names: Vec<&str> = found.items.iter().map(|item| item.name.as_str()).collect();
        assert_eq!(names, ["PlainCase", "GTestSuite.CaseA", "Case+Plus"]);
        assert!(found.items.iter().all(|item| item.suite == CTEST_SUITE));
        assert_eq!(
            found.items[0].binary,
            crate::project::display(&root.join(crate::build_task::BUILD_DIR))
        );
        assert!(found.note.is_none());

        let discovery =
            crate::test_task::dispatch::list(&crate::project::display(&root)).expect("discovery");
        assert_eq!(discovery.items.len(), 3);
        assert!(discovery.items.iter().all(|item| item.suite == CTEST_SUITE));
    }

    #[test]
    fn a_project_without_enable_testing_reports_the_gap_once() {
        let Some((_directory, root)) = project("ctest-no-testing", false) else {
            return;
        };
        assert!(configure(&root), "fixture configures");
        assert!(
            !root
                .join(crate::build_task::BUILD_DIR)
                .join(CTEST_FILE)
                .is_file()
        );

        let found = list_ctest(&info(&root)).expect("no test file is not a command error");
        assert!(found.items.is_empty());
        assert!(
            found.note.as_deref().is_some_and(
                |note| note.contains("CTestTestfile.cmake") && note.contains("add_test")
            )
        );

        let discovery =
            crate::test_task::dispatch::list(&crate::project::display(&root)).expect("discovery");
        assert!(discovery.items.is_empty());
        assert_eq!(discovery.notes.len(), 1, "notes: {:?}", discovery.notes);
        assert!(discovery.notes[0].contains("CTestTestfile.cmake"));
        assert!(
            !discovery
                .notes
                .iter()
                .any(|note| note.contains("run configuration"))
        );
    }

    #[test]
    fn a_case_runs_and_an_unmatched_name_does_not_pass() {
        let Some((_directory, root)) = project("ctest-run", true) else {
            return;
        };
        assert!(configure(&root), "fixture configures");
        let info = info(&root);

        for name in ["PlainCase", "GTestSuite.CaseA", "Case+Plus"] {
            let report = run_ctest(&info, name).expect("run a registered case");
            assert!(report.passed, "{name} should pass: {}", report.output);
            assert_eq!(report.name, name);
        }
        let missing = run_ctest(&info, "NoSuchCase").expect("an unmatched filter still reports");
        assert!(!missing.passed, "ctest exits zero when -R matched nothing");
        assert!(missing.output.contains(NO_TESTS_MARKER));
    }

    #[cfg(unix)]
    #[test]
    fn a_named_program_owns_discovery_and_suite_still_routes_a_run() {
        let Some((_directory, root)) = project("ctest-suite-routing", true) else {
            return;
        };
        assert!(configure(&root), "fixture configures");
        launch(&root, &gtest_program(&root));
        let root_arg = crate::project::display(&root);

        let discovery = crate::test_task::dispatch::list(&root_arg).expect("discovery");
        let dotted: Vec<&TestItem> = discovery
            .items
            .iter()
            .filter(|item| item.name == "GTestSuite.CaseA")
            .collect();
        assert_eq!(
            dotted.len(),
            1,
            "one case, not one per suite: {:?}",
            discovery.items
        );
        assert_eq!(dotted[0].suite, gtest::GTEST_SUITE);
        assert!(
            discovery
                .items
                .iter()
                .all(|item| item.suite == gtest::GTEST_SUITE),
            "CTest must not be consulted when a program is named: {:?}",
            discovery.items
        );
        assert!(discovery.notes.is_empty(), "notes: {:?}", discovery.notes);

        let via_ctest = crate::test_task::dispatch::run(&root_arg, "GTestSuite.CaseA", CTEST_SUITE)
            .expect("ctest run");
        assert!(via_ctest.passed, "{}", via_ctest.output);
        let via_gtest =
            crate::test_task::dispatch::run(&root_arg, "GTestSuite.CaseA", gtest::GTEST_SUITE)
                .expect("gtest run");
        assert!(via_gtest.passed, "{}", via_gtest.output);

        // Without a suite a plain CTest name would be sent to Cargo and refused.
        assert!(crate::test_task::dispatch::run(&root_arg, "PlainCase", "").is_err());
    }
}
