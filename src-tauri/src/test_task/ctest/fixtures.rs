#![allow(unused_imports)]

pub use std::fs;
pub use std::path::{Path, PathBuf};

use super::*;
use crate::test_support::TempDir;

/// Whether the fixture can run at all; a machine without cmake/ctest skips rather than fails.
pub fn ready() -> bool {
    let ready = crate::resolve::resolve("cmake").is_some()
        && crate::resolve::resolve(CTEST_PROGRAM).is_some();
    if !ready {
        eprintln!("skipped: cmake or ctest is unavailable");
    }
    ready
}

/// A project with three registered cases: plain, gtest-shaped and regex-metacharacter names.
///
/// `testing` omits `enable_testing()`, which is the fixture for "no CTestTestfile.cmake".
pub fn project(tag: &str, testing: bool) -> Option<(TempDir, PathBuf)> {
    if !ready() {
        return None;
    }
    let directory = TempDir::new(tag);
    let root = directory.path().canonicalize().expect("canonical root");
    let enabled = if testing {
        "enable_testing()\n"
    } else {
        "# enable_testing() intentionally omitted\n"
    };
    let manifest = format!(
        "cmake_minimum_required(VERSION 3.20)\n\
         project(ctest_fixture NONE)\n\
         {enabled}\
         add_test(NAME PlainCase COMMAND ${{CMAKE_COMMAND}} -E echo plain)\n\
         add_test(NAME GTestSuite.CaseA COMMAND ${{CMAKE_COMMAND}} -E echo dotted)\n\
         add_test(NAME Case+Plus COMMAND ${{CMAKE_COMMAND}} -E echo plus)\n"
    );
    fs::write(root.join("CMakeLists.txt"), manifest).expect("manifest");
    Some((directory, root))
}

/// Configures the fixture into `<root>/build`, the way a build would.
pub fn configure(root: &Path) -> bool {
    let Some(cmake) = crate::resolve::resolve("cmake") else {
        return false;
    };
    let build = root.join("build");
    std::process::Command::new(cmake.path)
        .args([
            "-S",
            &root.display().to_string(),
            "-B",
            &build.display().to_string(),
        ])
        .output()
        .map(|outcome| outcome.status.success())
        .unwrap_or(false)
}

/// A run configuration naming a fake gtest program, for the duplicate-name fixture.
#[cfg(unix)]
pub fn gtest_program(root: &Path) -> PathBuf {
    use std::os::unix::fs::PermissionsExt;
    let path = root.join("fake_gtest");
    fs::write(
        &path,
        "#!/bin/sh\n\
         if [ \"$1\" = \"--gtest_list_tests\" ]; then\n\
           printf 'GTestSuite.\\n  CaseA\\n'\n\
         fi\n\
         exit 0\n",
    )
    .expect("gtest script");
    fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).expect("chmod");
    path
}

/// Writes `.quarry/launch.json` naming `program` as a test preset.
pub fn launch(root: &Path, program: &Path) {
    fs::create_dir_all(root.join(".quarry")).expect("launch dir");
    let text = format!(
        "{{\"configurations\":[{{\"name\":\"tests\",\"program\":\"{}\"}}]}}",
        program.display()
    );
    fs::write(root.join(".quarry").join("launch.json"), text).expect("launch file");
}
