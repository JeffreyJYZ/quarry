#![allow(unused_imports)]

pub(crate) use crate::ignore;
pub(crate) use crate::types::{SearchMatch, SearchReport};
pub use std::fs;
pub use std::path::{Path, PathBuf};
pub use std::time::Instant;

use super::*;

#[cfg(test)]
#[allow(dead_code)]
pub mod tests_group_3 {
    use super::*;
    use std::sync::atomic::AtomicBool;

    fn project(tag: &str, files: &[(&str, &str)]) -> crate::test_support::TempDir {
        let dir = crate::test_support::TempDir::new(tag);
        for (name, body) in files {
            let path = dir.path().join(name);
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).expect("parent");
            }
            fs::write(path, body).expect("write");
        }
        dir
    }

    /// The whole point of this change.
    ///
    /// Search used to resolve `rg` by walking `PATH` and report "ripgrep is not installed" when the
    /// lookup failed, so the app searched nothing on a machine without it. This runs a real search
    /// with a `PATH` that contains no ripgrep — and no Homebrew, no cargo bin, nothing a developer
    /// would have installed — and demands matches come back. If any part of the search ever reaches
    /// for an external `rg` again, this fails.
    #[test]
    fn search_finds_matches_with_no_ripgrep_on_path() {
        let dir = project(
            "no-path",
            &[
                ("src/main.rs", "fn main() {\n    let needle = 1;\n}\n"),
                ("src/lib.rs", "pub fn nothing() {}\n"),
            ],
        );
        let root = dir.path().to_str().unwrap().to_string();

        // /usr/bin and /bin carry no `rg` on macOS or Linux; the search must not care either way.
        let report = crate::test_support::with_path("/usr/bin:/bin:/usr/sbin:/sbin", || {
            assert!(
                find_on_path("rg").is_none(),
                "the fixture is only meaningful when rg is not reachable"
            );
            crate::test_support::search_guarded(&root, "needle", 100, false, false)
        })
        .expect("a search with no rg on PATH still succeeds");

        assert_eq!(report.matches.len(), 1, "matches: {:?}", report.matches);
        let found = &report.matches[0];
        assert!(found.path.ends_with("src/main.rs"), "path: {}", found.path);
        assert_eq!(found.line, 2);
        assert_eq!(found.column, 9);
        assert_eq!(found.text, "    let needle = 1;");
    }

    /// Walks `PATH` by hand the way the old resolver did, so the fixture can prove `rg` is absent
    /// rather than assume it.
    fn find_on_path(name: &str) -> Option<PathBuf> {
        let path = std::env::var_os("PATH")?;
        std::env::split_paths(&path)
            .filter(|dir| !dir.as_os_str().is_empty())
            .map(|dir| dir.join(name))
            .find(|candidate| candidate.is_file())
    }

    #[test]
    fn a_stopped_walk_yields_nothing() {
        let dir = project("cancel-walk", &[("a.txt", "needle\n")]);
        let stop = Arc::new(AtomicBool::new(true));

        let visited = walker(dir.path(), stop).count();

        assert_eq!(visited, 1, "the root entry only; no file is read");
    }

    #[test]
    fn a_cancel_clears_the_slot() {
        let _guard = crate::test_support::search_lock();
        let stop = begin_search();
        assert!(search_in_flight());

        cancel_active_search();

        assert!(!search_in_flight(), "the slot is released");
        assert!(stop.load(Ordering::SeqCst), "the run is told to stop");
    }

    #[test]
    fn a_newer_query_cancels_the_one_already_running() {
        let _guard = crate::test_support::search_lock();
        let first = begin_search();

        let second = begin_search();

        assert!(first.load(Ordering::SeqCst), "the first run is stopped");
        assert!(!second.load(Ordering::SeqCst), "the new run is not");
        assert!(!end_search(&second), "the new run was not cancelled");
        assert!(!search_in_flight());
        // Release the first flag so a later test does not inherit a claimed slot.
        cancel_active_search();
        assert!(first.load(Ordering::SeqCst));
    }

    /// A cancel lands mid-run, the run stops without hanging, and it reports nothing of its own: the
    /// answer belongs to the query that replaced it, exactly as a killed child did before.
    #[test]
    fn a_cancelled_run_reports_an_empty_result_and_releases_the_slot() {
        // This test races a real search against a cancel, so it holds the process-wide slot itself.
        // The spawned thread calls `search` directly: the guard must not travel with it.
        let _guard = crate::test_support::search_lock();
        // A tree large enough that the run is still walking when the cancel lands.
        let body = "needle\n".repeat(500);
        let files: Vec<(String, String)> = (0..400)
            .map(|index| (format!("f{index}.txt"), body.clone()))
            .collect();
        let owned: Vec<(&str, &str)> = files
            .iter()
            .map(|(name, body)| (name.as_str(), body.as_str()))
            .collect();
        let dir = project("cancel-run", &owned);
        let root = dir.path().to_str().unwrap().to_string();

        let handle = std::thread::spawn(move || search(&root, "needle", 100_000, false, false));

        // Cancel as soon as the run claims the slot, so the flag lands mid-walk rather than after.
        for _ in 0..10_000 {
            if search_in_flight() {
                break;
            }
            std::thread::yield_now();
        }
        cancel_active_search();

        let report = handle
            .join()
            .expect("join")
            .expect("the run itself succeeds");
        assert!(
            report.matches.is_empty(),
            "a cancelled run reports nothing, got {} matches",
            report.matches.len()
        );
        assert!(!report.truncated);
        assert!(!search_in_flight(), "the slot is released");
    }
}
