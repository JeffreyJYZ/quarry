#![allow(unused_imports)]

use super::*;
use ::ignore::{Walk, WalkBuilder};
use std::sync::atomic::AtomicBool;

/// The tree the search reads: gitignored paths are skipped, hidden entries are skipped, symlinks are
/// not followed, and the crate's own ignore list prunes the build trees a project writes into itself.
///
/// This is the same prune quick open and replace apply, so a file missing from search is missing for
/// the same reason everywhere.
pub fn walker(root: &Path, stop: Arc<AtomicBool>) -> Walk {
    let mut builder = WalkBuilder::new(root);
    builder
        .hidden(true)
        .git_ignore(true)
        .git_global(true)
        .git_exclude(true)
        .parents(true)
        .follow_links(false)
        .require_git(false);
    builder.filter_entry(move |entry| {
        if stop.load(Ordering::SeqCst) {
            return false;
        }
        let name = entry.file_name().to_string_lossy();
        if entry.file_type().is_some_and(|kind| kind.is_dir()) {
            return !crate::ignore::is_dir(&name);
        }
        !crate::ignore::is_file(&name)
    });
    builder.build()
}
