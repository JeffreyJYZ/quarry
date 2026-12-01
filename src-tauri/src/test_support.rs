//! Shared test helpers for PATH-mutating tests.
//!
//! `PATH` is process-wide, so a single lock guards every test that reads or writes it.

#![allow(dead_code)]

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::SystemTime;

pub fn path_lock() -> MutexGuard<'static, ()> {
    static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    let guard = LOCK.get_or_init(|| Mutex::new(())).lock();
    guard.unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// The running search is process-wide state: a newer query cancels the one already in flight. Tests
/// run in parallel inside one process, so every test that starts a search holds this for its
/// duration — otherwise one test's search cancels another's and both see an empty report.
pub fn search_lock() -> MutexGuard<'static, ()> {
    static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    let guard = LOCK.get_or_init(|| Mutex::new(())).lock();
    guard.unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub fn with_path<T>(value: &str, body: impl FnOnce() -> T) -> T {
    let _guard = path_lock();
    let previous = std::env::var_os("PATH");
    unsafe { std::env::set_var("PATH", value) };
    let result = body();
    match previous {
        Some(previous) => unsafe { std::env::set_var("PATH", previous) },
        None => unsafe { std::env::remove_var("PATH") },
    }
    result
}

/// Runs a search while holding the process-wide search slot.
///
/// A newer query cancels the one already running, which is correct for the app and wrong for a test
/// suite where searches run in parallel: without this guard one test cancels another and both see an
/// empty report. Every test that starts a search goes through here.
pub fn search_guarded(
    root: &str,
    query: &str,
    max_results: u32,
    case_sensitive: bool,
    fixed_strings: bool,
) -> Result<crate::types::SearchReport, String> {
    let _guard = search_lock();
    crate::search::search(root, query, max_results, case_sensitive, fixed_strings)
}

pub struct TempDir(PathBuf);

impl TempDir {
    pub fn new(tag: &str) -> Self {
        let mut path = std::env::temp_dir();
        let stamp = SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|elapsed| elapsed.as_nanos())
            .unwrap_or(0);
        path.push(format!(
            "quarry-resolve-{tag}-{}-{stamp}",
            std::process::id()
        ));
        fs::create_dir_all(&path).expect("temporary directory");
        Self(path)
    }

    pub fn path(&self) -> &Path {
        &self.0
    }

    pub fn file(&self, name: &str, executable: bool) -> PathBuf {
        let path = self.0.join(name);
        fs::write(&path, "#!/bin/sh\n").expect("write file");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = if executable { 0o755 } else { 0o644 };
            fs::set_permissions(&path, fs::Permissions::from_mode(mode)).expect("chmod");
        }
        path
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
