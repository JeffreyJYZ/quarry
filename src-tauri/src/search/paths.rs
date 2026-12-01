#![allow(unused_imports)]

use super::*;

/// Makes a relative root absolute without resolving symlinks, so reported paths stay keyed to the
/// root the UI opened.
pub fn absolute_root(root: &str) -> PathBuf {
    let path = PathBuf::from(root);
    std::path::absolute(&path).unwrap_or(path)
}

/// The walk yields paths joined to the root it was given; an absolute root keeps them absolute.
pub fn absolute_match_path(path: &Path, root: &Path) -> String {
    if path.is_absolute() {
        return path.to_string_lossy().into_owned();
    }
    root.join(path).to_string_lossy().into_owned()
}

/// Stable order for the UI: by path, then by line.
pub fn sort_matches(matches: &mut [SearchMatch]) {
    matches.sort_by(|a, b| {
        a.path
            .cmp(&b.path)
            .then(a.line.cmp(&b.line))
            .then(a.column.cmp(&b.column))
    });
}

pub fn elapsed_ms(started: Instant) -> u64 {
    u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX)
}

/// A query of spaces matches every line, so it is rejected rather than run.
pub fn require_query(query: &str) -> Result<String, String> {
    if query.trim().is_empty() {
        return Err(
            "search query is empty: provide at least one non-whitespace character".to_string(),
        );
    }
    Ok(query.to_string())
}
