#![allow(unused_imports)]

use super::*;

/// One discovery pass: the cases and a sentence for a tree that has no tests to list.
#[derive(Debug)]
pub struct CtestList {
    pub items: Vec<TestItem>,
    pub note: Option<String>,
}

/// Asks the configured build tree for its tests through the same capture path gtest uses.
///
/// `build_root` is the source directory for CMake, so the real build tree is found from CMake's own
/// markers and passed as `--test-dir` — never by changing the working directory to the source.
pub fn list_ctest(info: &ProjectInfo) -> Result<CtestList, String> {
    let Some(build) = find_build_dir(info) else {
        return Ok(CtestList {
            items: Vec::new(),
            note: Some(no_ctest_message()),
        });
    };
    let dir = project::display(&build);
    let cwd = project::display(Path::new(&info.root));
    let captured = capture_program(
        "list CTest tests",
        &cwd,
        CTEST_PROGRAM,
        &["--test-dir", &dir, "-N"],
        CTEST_LIST_TIMEOUT,
    )?;

    let names = parse_list(&merged_text(&captured.lines));
    if names.is_empty() {
        if !captured.status.success() {
            return Err(format!(
                "ctest --test-dir {dir} -N {}: {}",
                crate::test_task::gtest::status_label(&captured.status),
                first_detail(&captured)
            ));
        }
        return Ok(CtestList {
            items: Vec::new(),
            note: Some(no_cases_message(&dir)),
        });
    }

    let items = names
        .into_iter()
        .map(|name| TestItem {
            name,
            binary: dir.clone(),
            suite: CTEST_SUITE.to_string(),
        })
        .collect();
    Ok(CtestList { items, note: None })
}

/// The build directory that owns a `CTestTestfile.cmake`, inside the project root.
///
/// The project's `build/` comes first, then a directory a `CMakeCache.txt` names, then the in-source
/// and CLion trees. An in-source test file must not win over the real out-of-source build.
pub fn find_build_dir(info: &ProjectInfo) -> Option<PathBuf> {
    let root = Path::new(&info.root);
    let dirs = vec![
        root.join(crate::build_task::BUILD_DIR),
        root.join("cmake-build-debug"),
        root.join("cmake-build-release"),
        root.join(crate::build_task::QUARRY_BUILD_DIR),
        root.to_path_buf(),
        PathBuf::from(&info.build_root),
    ];
    let from_cache: Vec<PathBuf> = dirs
        .iter()
        .filter_map(|dir| cache_build_dir(&dir.join(crate::build_task::CMAKE_CACHE)))
        .collect();
    // The project's build directory first, then a directory a cache names; an in-source test file
    // is the last resort because ctest -N there reports zero for an out-of-source build.
    let mut ordered = vec![root.join(crate::build_task::BUILD_DIR)];
    for dir in from_cache.into_iter().chain(dirs) {
        if !ordered.contains(&dir) {
            ordered.push(dir);
        }
    }
    ordered.into_iter().find(|dir| {
        dir.join(CTEST_FILE).is_file() && crate::files::ensure_within(root, dir).is_ok()
    })
}

/// The directory a CMake cache says it was generated in, when it names one.
fn cache_build_dir(cache: &Path) -> Option<PathBuf> {
    let text = fs::read_to_string(cache).ok()?;
    let value = text
        .lines()
        .find_map(|line| line.strip_prefix("CMAKE_CACHEFILE_DIR:INTERNAL="))?
        .trim();
    (!value.is_empty()).then(|| PathBuf::from(value))
}

/// The sentence a project with no configured build tree gets instead of an empty list.
pub fn no_ctest_message() -> String {
    "no CTestTestfile.cmake in the project: enable_testing() and add_test(...) in CMakeLists.txt, then configure".to_string()
}

/// A configured tree with no registered cases says what to add.
pub fn no_cases_message(dir: &str) -> String {
    format!(
        "CTestTestfile.cmake in {dir} has no tests: add add_test(...) entries and configure again"
    )
}

fn first_detail(captured: &Captured) -> String {
    captured
        .lines
        .iter()
        .find(|line| !line.text.trim().is_empty())
        .map(|line| truncate(line.text.trim(), ERROR_LINE_LIMIT))
        .unwrap_or_else(|| "it printed nothing".to_string())
}
