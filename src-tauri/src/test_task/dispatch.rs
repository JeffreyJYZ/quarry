//! The dock's three test sources: Cargo, GoogleTest and CTest, and one single-test run command.
//!
//! Discovery asks a configured GoogleTest program first: its cases, its note, or its timeout decide
//! the answer. CTest is consulted only when no run configuration names a program, and it never puts a
//! note in front of a GoogleTest answer. One source that fails becomes one sentence in `notes`, never
//! two. The two sources are never both listed, so a GoogleTest project cannot show duplicate cases.
//!
//! A run routes on `TestItem.suite`, never on the name's shape: a CTest case can be `Suite.Case` or
//! `PlainCase`, so neither shape identifies its tool. Callers without a suite keep the old name-shape
//! route, which is what the standalone probes use.

#![allow(unused_imports)]

use super::*;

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

    // A named program owns discovery. Asking it first matters: a program that never answers must
    // report its timeout, not be skipped in favour of a CTest note.
    let program_named = gtest::has_program(&info);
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
    if !program_named && matches!(info.kind, ProjectKind::Cmake | ProjectKind::CompileCommands) {
        match ctest::list_ctest(&info) {
            Ok(found) => {
                ctest_items = found.items;
                ctest_note = found.note;
            }
            Err(error) => ctest_note = Some(error),
        }
    }

    // One explanation, not two. With no program to ask, CTest's gap is the useful one; with a named
    // program, no CTest note exists and the program's own answer or failure stands.
    if let Some(note) = ctest_note.or(gtest_note) {
        discovery.notes.push(note);
    }
    discovery.items.extend(gtest_items);
    discovery.items.extend(ctest_items);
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
