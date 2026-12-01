//! New Window: one process, several windows of the same frontend.
//!
//! Every window shows the same app, so a window is created from [`contract`] rather than from
//! `tauri.conf.json` — the conf only ever declares the first one. Creation is a plain function over
//! the handle so the menu can call it directly, without a round trip through a webview that may be
//! busy; the [`new_window`] command is the same call for the frontend. The command keeps its own
//! name rather than a Rust-idiomatic one plus `rename`, because the repo's own check matches
//! `#[tauri::command]` function names against `generate_handler!`.

mod contract;
mod labels;
mod reopen;

#[cfg(test)]
mod tests;

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

pub use contract::*;
pub use labels::next_label;
pub use reopen::{restore_windows, schedule_reveal, show_label};

/// How long a restored window may stay hidden before the backend shows it anyway.
pub const REVEAL_GRACE: std::time::Duration = std::time::Duration::from_secs(4);

/// Show a window a restore has finished with.
///
/// A window built for a recorded entry starts hidden, so it never paints the empty shell before its
/// own state lands. The frontend calls this once that state is applied — and also when the restore
/// threw, because a window nobody shows is worse than one that comes back empty.
#[tauri::command]
pub fn reveal_window(app: AppHandle, label: String) -> Result<(), String> {
    show_label(&app, &label)
}

/// The label the conf's window carries. Production reads the live labels from the handle; the
/// constant is what a legacy file's single entry is named, and what the reopen path adopts.
pub const MAIN_LABEL: &str = "main";

/// Creates a window showing the same frontend as the conf's window, and returns its label.
///
/// The label is picked from the windows currently alive, so two quick invocations cannot collide.
pub fn open_window(app: &AppHandle) -> Result<String, String> {
    let live: Vec<String> = app.webview_windows().keys().cloned().collect();
    let label = next_label(&live);

    let mut builder = WebviewWindowBuilder::new(app, &label, WebviewUrl::App(URL.into()))
        .title(TITLE)
        .inner_size(WIDTH, HEIGHT)
        .min_inner_size(MIN_WIDTH, MIN_HEIGHT)
        .theme(contract::theme())
        // Every window is built hidden and revealed by its own frontend, so no window paints an
        // empty shell before the state it restores is in.
        .visible(VISIBLE);

    #[cfg(target_os = "macos")]
    {
        builder = builder
            .title_bar_style(contract::title_bar_style())
            .hidden_title(HIDDEN_TITLE);
    }

    builder
        .build()
        .map(|_| label)
        .map_err(|error| format!("could not open a window: {error}"))
}

/// The command form of [`open_window`], registered as `new_window`.
#[tauri::command]
pub fn new_window(app: AppHandle) -> Result<String, String> {
    open_window(&app)
}
