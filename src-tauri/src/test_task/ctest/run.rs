#![allow(unused_imports)]

use super::*;

/// Runs one case by name through `ctest -R`, with an anchored, escaped regex so only that case is
/// selected. The report is the same shape a Cargo or gtest run produces.
pub fn run_ctest(info: &ProjectInfo, name: &str) -> Result<TestReport, String> {
    let Some(build) = find_build_dir(info) else {
        return Err(no_ctest_message());
    };
    let dir = project::display(&build);
    let cwd = project::display(Path::new(&info.root));
    let filter = regex_for(name);

    let started = Instant::now();
    let captured = capture_program(
        "run a test",
        &cwd,
        CTEST_PROGRAM,
        &["--test-dir", &dir, "-R", &filter],
        CTEST_RUN_TIMEOUT,
    )?;
    let duration_ms = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
    let output = tail_output(&line_texts(&captured.lines));
    // ctest prints "No tests were found!!!" and exits zero when -R matches nothing. A stale name
    // must not read as a pass.
    let unmatched = captured
        .lines
        .iter()
        .any(|line| line.text.contains(NO_TESTS_MARKER));

    Ok(TestReport {
        name: name.to_string(),
        passed: captured.status.success() && !unmatched,
        output,
        duration_ms,
    })
}
