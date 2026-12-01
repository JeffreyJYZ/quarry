#![allow(unused_imports)]

pub use serde::{Deserialize, Serialize};
pub use std::fs;
pub use std::path::PathBuf;
pub use tauri::{AppHandle, Manager};

use super::*;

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

/// Write a settings file, keeping every window entry the caller did not own.
///
/// A webview saves the whole file from the snapshot it read at launch, so a second window opened
/// afterwards is missing from that snapshot. Letting that save through would delete the newer
/// window's entry — every window overwriting every other — which is the bug this feature is about.
/// Only the window commands may change the list, so a caller that passes `windows_authoritative`
/// owns it and everyone else keeps what is already on disk.
pub(crate) fn persist_at(
    path: &std::path::Path,
    settings: Settings,
    windows_authoritative: bool,
) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("cannot create {}: {error}", parent.display()))?;
    }
    let mut next = settings;
    if !windows_authoritative {
        if let Ok(read) = read_settings_at(path) {
            if !read.settings.windows.is_empty() {
                next.windows = read.settings.windows;
            }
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
    windows_authoritative: bool,
) -> Result<(), String> {
    persist_at(&settings_path(app)?, settings, windows_authoritative)
}

/// The command the shell uses for everything except the window list.
#[tauri::command]
pub fn write_settings(app: AppHandle, settings: Settings) -> Result<(), String> {
    persist(&app, settings, false)
}
