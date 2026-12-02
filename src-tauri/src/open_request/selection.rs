//! Which window should take a path.
//!
//! A window already showing the project wins: the path is handed to it instead of starting a second
//! window on the same folder. When no window owns that tree, the focused (or first) live window opens
//! the path's own folder instead.

use std::path::Path;

/// The window that gets a request, and the project root it should show.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Target {
    pub label: String,
    pub root: String,
}

/// Pick the most specific live window whose recorded root contains `path`.
///
/// Roots are canonical strings supplied by the caller, so this stays pure and testable without a
/// filesystem or an app handle. Component-wise `starts_with` keeps `/work/foo2` out of `/work/foo`.
pub fn choose_target(
    sessions: &[(String, Option<String>)],
    live: &[String],
    path: &str,
) -> Option<Target> {
    let mut best: Option<(usize, String, String)> = None;
    for (label, root) in sessions {
        let Some(root) = root else { continue };
        if !live.contains(label) || !Path::new(path).starts_with(root) {
            continue;
        }
        let depth = Path::new(root).components().count();
        if best.as_ref().is_none_or(|(seen, _, _)| depth > *seen) {
            best = Some((depth, label.clone(), root.clone()));
        }
    }
    best.map(|(_, label, root)| Target { label, root })
}

/// Window used when no recorded project contains the path, and the root it should open.
pub fn fallback_target(live: &[String], path: &str, is_dir: bool) -> Option<Target> {
    let label = live
        .iter()
        .find(|label| label.as_str() == crate::windows::MAIN_LABEL)
        .or_else(|| live.iter().min())
        .cloned()?;
    let root = if is_dir {
        path.to_string()
    } else {
        Path::new(path)
            .parent()
            .map(|parent| parent.to_string_lossy().into_owned())
            .unwrap_or_else(|| path.to_string())
    };
    Some(Target { label, root })
}
