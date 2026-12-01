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
/// with no migration step and no version key.
pub fn sessions_from(settings: &Settings) -> Vec<WindowSession> {
    if settings.windows.is_empty() {
        return vec![legacy_session(settings)];
    }
    let mut seen: Vec<String> = Vec::new();
    settings
        .windows
        .iter()
        .map(|entry| {
            let mut session = entry.clone();
            if session.label.trim().is_empty() || seen.contains(&session.label) {
                session.label = crate::windows::next_label(&seen);
            }
            seen.push(session.label.clone());
            session
        })
        .collect()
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
    persist(&app, settings, true)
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
    let mut settings = load(&app);
    upsert_session(&mut settings, session);
    store(&app, settings)
}

/// Forget a window the user closed, so it stays closed on the next launch.
#[tauri::command]
pub fn forget_window_session(app: AppHandle, label: String) -> Result<(), String> {
    let mut settings = load(&app);
    if !drop_session(&mut settings, &label) {
        // A window that never recorded itself has nothing to forget; rewriting would only churn.
        return Ok(());
    }
    store(&app, settings)
}

/// The non-command form, called from the destroy event where there is no webview left to answer.
///
/// A failed write is not worth reporting on a path that is already tearing a window down: the worst
/// case is one window coming back that the user had closed.
pub fn forget_session_at(path: &std::path::Path, label: &str) {
    let Ok(read) = read_settings_at(path) else {
        return;
    };
    let mut settings = read.settings;
    if !drop_session(&mut settings, label) {
        // A window that never recorded itself has nothing to forget; rewriting would only churn.
        return;
    }
    let _ = persist_at(path, settings, true);
}
