#![allow(unused_imports)]

pub use serde::{Deserialize, Serialize};
pub use std::fs;
pub use std::path::PathBuf;
pub use tauri::{AppHandle, Manager};

use super::*;

/// The label the conf's window carries, and the one a legacy file's entry is named.
pub use crate::windows::MAIN_LABEL;

/// One terminal tab's shape: a title the user may have set, and the directory it started in.
///
/// A shell's output cannot be replayed, so a restore gives back the tabs — how many, what they were
/// called, where they started — and every one of them gets a fresh process. Nothing here claims a
/// process survives a quit.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TerminalTab {
    /// The user's rename; `None` falls back to the directory's short form.
    #[serde(default)]
    pub title: Option<String>,
    /// Absolute directory the shell was started in.
    #[serde(default)]
    pub cwd: String,
}

/// One window of the session: its own project, tabs, panels and place on screen.
///
/// The list of these is the set of windows alive at quit. A window the user closed is dropped from
/// it, so opening a window is not the same as it coming back forever.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WindowSession {
    /// The Tauri label, which is how a webview finds its own entry on launch.
    #[serde(default)]
    pub label: String,
    /// Project root this window had open, if any.
    #[serde(default)]
    pub root: Option<String>,
    /// Absolute paths of the tabs, in strip order.
    #[serde(default)]
    pub open_files: Vec<String>,
    /// The active tab, when it was one of `open_files`.
    #[serde(default)]
    pub active_file: Option<String>,
    #[serde(default)]
    pub rail_collapsed: bool,
    #[serde(default)]
    pub git_open: bool,
    /// Whether the terminal panel is open. Its shells do not survive a quit, so this restores the
    /// panel, never a process.
    #[serde(default)]
    pub terminal_open: bool,
    /// Whether the disassembly split is open beside the editor.
    #[serde(default)]
    pub disasm_open: bool,
    /// Whether the editor split is open beside the active file.
    #[serde(default)]
    pub split_open: bool,
    /// The file the editor split showed, when it was one of `open_files`.
    #[serde(default)]
    pub split_path: Option<String>,
    /// The terminal tabs as they were: their shape, never their processes.
    #[serde(default)]
    pub terminals: Vec<TerminalTab>,
    /// Index into `terminals` that was active.
    #[serde(default)]
    pub active_terminal: usize,
    /// Whether the dock is expanded; `None` follows the error count, as it always has.
    #[serde(default)]
    pub dock_expanded: Option<bool>,
    #[serde(
        default = "dock_tab_default",
        deserialize_with = "deserialize_dock_tab"
    )]
    pub dock_tab: String,
    /// Where the window was; `None` lets the platform place it.
    #[serde(default)]
    pub geometry: Option<WindowGeometry>,
}

impl Default for WindowSession {
    fn default() -> Self {
        WindowSession {
            label: String::new(),
            root: None,
            open_files: Vec::new(),
            active_file: None,
            rail_collapsed: false,
            git_open: false,
            terminal_open: false,
            disasm_open: false,
            split_open: false,
            split_path: None,
            terminals: Vec::new(),
            active_terminal: 0,
            dock_expanded: None,
            dock_tab: dock_tab_default(),
            geometry: None,
        }
    }
}

/// The entry a single-window file becomes, built from the fields it already carried.
///
/// This is the whole migration: a file written before the list existed keeps loading as one window,
/// so no separate migration step and no version key are needed.
pub fn legacy_session(settings: &Settings) -> WindowSession {
    WindowSession {
        label: MAIN_LABEL.to_string(),
        root: settings.last_root.clone(),
        open_files: settings.open_files.clone(),
        active_file: settings.active_file.clone(),
        rail_collapsed: settings.rail_collapsed,
        git_open: settings.git_open,
        terminal_open: false,
        disasm_open: false,
        split_open: false,
        split_path: None,
        terminals: Vec::new(),
        active_terminal: 0,
        dock_expanded: settings.dock_expanded,
        dock_tab: settings.dock_tab.clone(),
        geometry: None,
    }
}

/// Add or replace one window's entry, keyed by label.
pub fn upsert_session(settings: &mut Settings, session: WindowSession) -> bool {
    if let Some(entry) = settings
        .windows
        .iter_mut()
        .find(|entry| entry.label == session.label)
    {
        *entry = session;
        return true;
    }
    settings.windows.push(session);
    false
}

/// Drop a closed window from the set; answers whether it was there.
pub fn drop_session(settings: &mut Settings, label: &str) -> bool {
    let before = settings.windows.len();
    settings.windows.retain(|entry| entry.label != label);
    settings.windows.len() != before
}

/// Keep the three legacy fields mirroring the `main` entry.
///
/// They are not read by this build any more, but every installed older build restores from them, and
/// the repo's own rule is that a file this build writes must still load where it came from. No entry
/// at all — every window was closed — clears them, so the next launch opens an empty window instead
/// of reopening the last project the user deliberately closed.
pub fn mirror_legacy(settings: &mut Settings) {
    let main = settings
        .windows
        .iter()
        .find(|entry| entry.label == MAIN_LABEL)
        .cloned();
    let (root, files, active) = match main {
        Some(entry) => (entry.root, entry.open_files, entry.active_file),
        None => (None, Vec::new(), None),
    };
    settings.last_root = root;
    settings.open_files = files;
    settings.active_file = active;
}

/// Read the window list one entry at a time, so one unreadable window costs only that window.
///
/// The whole-file repair removes a key whose value cannot be deserialised, which for this list would
/// throw away every window to punish one. Dropping the entries that fail keeps the rest.
pub fn deserialize_window_sessions<'de, D>(deserializer: D) -> Result<Vec<WindowSession>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let values: Vec<serde_json::Value> = Vec::deserialize(deserializer).unwrap_or_default();
    Ok(values
        .into_iter()
        .filter_map(|value| serde_json::from_value::<WindowSession>(value).ok())
        .collect())
}
