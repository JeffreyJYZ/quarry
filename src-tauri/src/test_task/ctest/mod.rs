//! CTest support: list a configured CMake tree's `add_test` cases and run one.
//!
//! A CMake project's `build_root` is the *source* directory, where `ctest -N` truthfully reports zero
//! tests. Discovery finds the real build directory through `CTestTestfile.cmake` and always passes
//! `--test-dir`. One case runs as `ctest --test-dir <build> -R '^<name>$'`.
//!
//! The dock routes a run by `TestItem.suite`, not by the name's shape: a CTest case may be called
//! `Suite.Case` or `PlainCase`, so neither shape can decide which tool answers. A CMake project with
//! GoogleTest keeps its cases from `--gtest_list_tests`, and a same-named CTest case is dropped so the
//! dock never shows one test twice.

#![allow(unused_imports)]
pub(crate) use crate::project;
pub(crate) use crate::types::{ProjectInfo, TestItem, TestReport};
pub use std::fs;
pub use std::path::{Path, PathBuf};
pub use std::time::{Duration, Instant};

use super::*;

mod discover;
pub use discover::*;

mod parse;
pub use parse::*;

mod run;
pub use run::*;

#[cfg(test)]
mod fixtures;
#[cfg(test)]
pub use fixtures::*;

mod tests_1;
pub use tests_1::*;

mod tests_2;
pub use tests_2::*;

/// Suite label the dock shows beside a CTest group.
pub const CTEST_SUITE: &str = "ctest";
/// Tool name; the shared resolver finds it in the toolchain directories on a GUI launch.
pub const CTEST_PROGRAM: &str = "ctest";
/// CMake's generated test file: present only in a configured build directory.
pub const CTEST_FILE: &str = "CTestTestfile.cmake";
/// Listing a configured tree is fast, but a broken ctest must not pin the command thread.
pub const CTEST_LIST_TIMEOUT: Duration = Duration::from_secs(20);
/// A case can hang; a run is killed rather than left running.
pub const CTEST_RUN_TIMEOUT: Duration = Duration::from_secs(300);
