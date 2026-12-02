//! The dock's three test sources: Cargo, GoogleTest and CTest, and one single-test run command.
//!
//! Discovery asks every suite the project can have. A source that fails becomes one sentence in
//! `notes`; a CMake tree with no `CTestTestfile.cmake` explains that instead of showing an empty
//! list beside an empty GoogleTest note. A CTest case whose name duplicates a GoogleTest case is
//! dropped, so a CMake project with GoogleTest is not listed twice.
//!
//! A run routes on `TestItem.suite`, never on the name's shape: a CTest case can be `Suite.Case` or
//! `PlainCase`, so neither shape identifies its tool. Callers without a suite keep the old name-shape
//! route, which is what the standalone probes use.

#![allow(unused_imports)]

use super::*;
use std::collections::HashSet;

#[tauri::command]
pub async fn list_tests(root: String) -> Result<TestDiscovery, String> {
    tauri::async_runtime::spawn_blocking(move || list(&root))
        .await
        .map_err(|error| format!("test discovery task failed: {error}"))?
}

#[tauri::command]
pub async fn run_test(
    root: String,
    name: String,
    suite: Option<String>,
) -> Result<TestReport, String> {
    tauri::async_runtime::spawn_blocking(move || run(&root, &name, suite.as_deref().unwrap_or("")))
        .await
        .map_err(|error| format!("test run task failed: {error}"))?
}

/// Every test the project offers, with at most one sentence explaining an empty source.
pub fn list(root: &str) -> Result<TestDiscovery, String> {
    let info = project::inspect(root)?;
    let mut discovery = TestDiscovery::default();

    if info.kind == ProjectKind::Cargo {
        match default_cargo::list(&info) {
            Ok(items) => discovery.items.extend(items),
            Err(error) => discovery.notes.push(error),
        }
    }

    let mut gtest_items = Vec::new();
    let mut gtest_note = None;
    if gtest::should_probe(&info) {
        match gtest::list_gtest(&info) {
            Ok(found) => {
                discovery.program = Some(found.program);
                gtest_items = found.items;
                gtest_note = found.note;
            }
            Err(error) => gtest_note = Some(error),
        }
    }

    let mut ctest_items = Vec::new();
    let mut ctest_note = None;
    if matches!(info.kind, ProjectKind::Cmake | ProjectKind::CompileCommands) {
        match ctest::list_ctest(&info) {
            Ok(found) => {
                ctest_items = found.items;
                ctest_note = found.note;
            }
            Err(error) => ctest_note = Some(error),
        }
    }

    // One explanation, not two: for a CMake tree the CTest gap is the one to show.
    if let Some(note) = ctest_note.or(gtest_note) {
        discovery.notes.push(note);
    }
    discovery.items.extend(gtest_items);
    let mut seen: HashSet<String> = discovery
        .items
        .iter()
        .map(|item| item.name.clone())
        .collect();
    for item in ctest_items {
        if seen.insert(item.name.clone()) {
            discovery.items.push(item);
        }
    }
    Ok(discovery)
}

/// Runs one test; the report is the same shape whichever suite answered.
pub fn run(root: &str, name: &str, suite: &str) -> Result<TestReport, String> {
    let info = project::inspect(root)?;
    match suite {
        ctest::CTEST_SUITE => ctest::run_ctest(&info, name),
        gtest::GTEST_SUITE => gtest::run_gtest(&info, name),
        // A caller that did not carry a suite uses the old shape-based route.
        "" if gtest::looks_like_gtest(name) => gtest::run_gtest(&info, name),
        "" => default_cargo::run_for(&info, name),
        _ => default_cargo::run_for(&info, name),
    }
}
