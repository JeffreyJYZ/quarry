#![allow(unused_imports)]

pub use serde::{Deserialize, Serialize};
pub use std::fs;
pub use std::path::PathBuf;
pub use tauri::{AppHandle, Manager};

use super::*;

/// The windows a settings file describes, in a stable order.
///
/// A file written before the list existed carries no `windows` at all and does carry one window's
/// state, so it answers as one entry instead of an empty list — that is the backward compatibility,
/// with no migration step and no version key. A file that *has* recorded the list and holds none is
/// the user having closed every window, and answers nothing: reopening the last project there would
/// undo the one thing the close was meant to do.
///
/// The conf always builds a window labelled `main` before this runs, so the first entry takes that
/// label whenever the file does not name it: a set whose `main` was closed still reopens the same
/// number of windows, and a legacy entry adopts the window already on screen instead of opening a
/// second one beside it.
pub fn sessions_from(settings: &Settings) -> Vec<WindowSession> {
    let mut list = if !settings.windows.is_empty() {
        settings.windows.clone()
    } else if settings.last_root.is_some() || !settings.open_files.is_empty() {
        // The legacy shape: one window, described by the flat fields.
        vec![legacy_session(settings)]
    } else {
        return Vec::new();
    };
    if !list.iter().any(|entry| entry.label == MAIN_LABEL) {
        list[0].label = MAIN_LABEL.to_string();
    }
    // A hand-edited or duplicated label would make two windows fight over one entry: the later one
    // takes the next free name rather than being dropped.
    let mut seen: Vec<String> = list.iter().map(|entry| entry.label.clone()).collect();
    for (index, entry) in list.iter_mut().enumerate() {
        let duplicated = seen.iter().take(index).any(|label| label == &entry.label);
        if entry.label.trim().is_empty() || duplicated {
            let label = crate::windows::next_label(&seen[..index]);
            seen[index] = label.clone();
            entry.label = label;
        }
    }
    list
}

/// One window's entry by label, for the webview that is asking about itself.
pub fn session_for(settings: &Settings, label: &str) -> Option<WindowSession> {
    sessions_from(settings)
        .into_iter()
        .find(|session| session.label == label)
}

/// The settings a file holds, or defaults when it cannot be read at all.
///
/// A file that failed to read is already kept as a `.bad` sibling by the read, so the caller starts
/// from defaults rather than refusing to record the window in front of the user.
fn load(app: &AppHandle) -> Settings {
    read_settings(app.clone())
        .map(|read| read.settings)
        .unwrap_or_default()
}

fn store(app: &AppHandle, mut settings: Settings) -> Result<(), String> {
    mirror_legacy(&mut settings);
    persist(app, settings, FieldOwner::Windows)
}

/// Every window to reopen, in the order they were recorded.
#[tauri::command]
pub fn read_window_sessions(app: AppHandle) -> Result<Vec<WindowSession>, String> {
    Ok(sessions_from(&load(&app)))
}

/// The entry for one window, so a webview knows what it had before it draws anything.
#[tauri::command]
pub fn read_window_session(app: AppHandle, label: String) -> Result<Option<WindowSession>, String> {
    Ok(session_for(&load(&app), &label))
}

/// Record one window's state, adding it to the set when it is not there yet.
#[tauri::command]
pub fn write_window_session(app: AppHandle, session: WindowSession) -> Result<(), String> {
    exclusive(|| {
        let mut settings = load(&app);
        upsert_session(&mut settings, session);
        store(&app, settings)
    })
}

/// Forget a window the user closed, so it stays closed on the next launch.
#[tauri::command]
pub fn forget_window_session(app: AppHandle, label: String) -> Result<(), String> {
    exclusive(|| {
        let mut settings = load(&app);
        if !drop_session(&mut settings, &label) {
            // A window that never recorded itself has nothing to forget; rewriting would only churn.
            return Ok(());
        }
        store(&app, settings)
    })
}

/// The non-command form, called from the destroy event where there is no webview left to answer.
///
/// A failed write is not worth reporting on a path that is already tearing a window down: the worst
/// case is one window coming back that the user had closed.
pub fn forget_session_at(path: &std::path::Path, label: &str) {
    exclusive(|| {
        let Ok(read) = read_settings_at(path) else {
            return;
        };
        let mut settings = read.settings;
        if !drop_session(&mut settings, label) {
            // A window that never recorded itself has nothing to forget; rewriting would only churn.
            return;
        }
        let _ = persist_at(path, settings, FieldOwner::Windows);
    });
}
