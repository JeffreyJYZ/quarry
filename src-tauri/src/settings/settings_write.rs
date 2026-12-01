#![allow(unused_imports)]

pub use serde::{Deserialize, Serialize};
pub use std::fs;
pub use std::path::PathBuf;
pub use tauri::{AppHandle, Manager};

use super::*;

/// Which fields the caller of a save owns, and which it must leave as they are on disk.
///
/// A webview saves the whole document from the snapshot it read at launch, so it can be carrying a
/// window list and a recent-roots list from before another window changed them. Letting that save
/// through deletes the newer window's entry and the project the user just opened — the two ways a
/// whole-file save loses data that another owner had already written.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FieldOwner {
    /// The shell's own save: it owns no window list and no recent-roots list.
    Session,
    /// `remember_root`: it owns the recent-roots list, and nothing else.
    RecentRoots,
    /// A window command: it owns the window list, because it just read and changed it.
    Windows,
}

impl FieldOwner {
    fn owns_windows(self) -> bool {
        self == FieldOwner::Windows
    }

    fn owns_recent_roots(self) -> bool {
        self != FieldOwner::Session
    }
}

/// Serialises the read-modify-write pairs that must not interleave.
///
/// Two windows save on their own timers, and each save is read → change → write. Without one guard,
/// both can read the same document and the later write silently drops the earlier window's entry —
/// the same lost update that made only one window come back, moved one layer down. The guard is not
/// re-entrant, so it is taken by the command and never by [`persist`], which the command calls.
static WRITE_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Runs `change` with exclusive access to the settings file.
pub(crate) fn exclusive<T>(change: impl FnOnce() -> T) -> T {
    // A panic in a previous holder must not take the file down with it, so a poisoned lock is used.
    let _guard = WRITE_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    change()
}

/// Write through a sibling temp file and rename it into place.
///
/// `fs::write` truncates first, so a crash, a full disk or a killed process between the truncate and
/// the last byte leaves an empty or half-written file — and the next launch reads defaults, silently.
/// A rename is atomic inside one directory, so the file is either the previous one or the new one.
pub(crate) fn write_atomic(path: &std::path::Path, bytes: &[u8]) -> Result<(), String> {
    use crate::atomic_write::TempFile;

    // The guard removes the temp on drop, so a failed create, write or flush cannot leave a stray
    // `.tmp` behind; only a completed rename disarms it.
    let mut temp = TempFile::sibling(path);
    {
        let mut file = temp
            .create()
            .map_err(|error| format!("cannot create {}: {error}", temp.path().display()))?;
        std::io::Write::write_all(&mut file, bytes)
            .map_err(|error| format!("cannot write {}: {error}", temp.path().display()))?;
        file.sync_all()
            .map_err(|error| format!("cannot flush {}: {error}", temp.path().display()))?;
    }
    fs::rename(temp.path(), path)
        .map_err(|error| format!("cannot replace {}: {error}", path.display()))?;
    temp.disarm();
    Ok(())
}

/// One save, keeping every field the caller does not own as it stands on disk.
pub(crate) fn persist_at(
    path: &std::path::Path,
    settings: Settings,
    owner: FieldOwner,
) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("cannot create {}: {error}", parent.display()))?;
    }
    let mut next = settings;
    if let Ok(read) = read_settings_at(path) {
        // An empty window list means the file predates the list, so there is nothing to keep.
        if !owner.owns_windows() && !read.settings.windows.is_empty() {
            next.windows = read.settings.windows;
        }
        if !owner.owns_recent_roots() && !read.settings.recent_roots.is_empty() {
            next.recent_roots = read.settings.recent_roots;
        }
    }
    mirror_legacy(&mut next);
    let text = serde_json::to_string_pretty(&next)
        .map_err(|error| format!("cannot serialize settings: {error}"))?;
    write_atomic(path, format!("{text}\n").as_bytes())
}

/// The same save against the app's own config file.
pub(crate) fn persist(
    app: &AppHandle,
    settings: Settings,
    owner: FieldOwner,
) -> Result<(), String> {
    persist_at(&settings_path(app)?, settings, owner)
}

/// The command the shell uses for everything except the window list.
#[tauri::command]
pub fn write_settings(app: AppHandle, settings: Settings) -> Result<(), String> {
    // Guarded so a session save cannot interleave with a window command's read-modify-write.
    exclusive(|| persist(&app, settings, FieldOwner::Session))
}
