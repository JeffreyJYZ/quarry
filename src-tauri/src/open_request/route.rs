//! Hand one CLI request to a window, without ever creating a second one.

use super::{OpenQueue, OpenRequest, choose_target, fallback_target, parse_app_args};
use crate::settings::{read_settings_at, sessions_from, settings_path};
use tauri::{AppHandle, Emitter, Manager};

/// Event a webview listens for before it drains its own queue.
pub const OPEN_EVENT: &str = "quarry-open-path";

/// Route a parsed request. Missing paths are reported and dropped: the CLI already checked them, but
/// a file can disappear between the check and the hand-off.
pub fn route(app: &AppHandle, request: OpenRequest) {
    let Ok(path) = std::fs::canonicalize(&request.path) else {
        eprintln!("quarry: no such path: {}", request.path);
        return;
    };
    let live: Vec<String> = app.webview_windows().keys().cloned().collect();
    if live.is_empty() {
        return;
    }
    let sessions = read_sessions(app);
    let path_text = path.to_string_lossy().into_owned();
    let target = choose_target(&sessions, &live, &path_text)
        .or_else(|| fallback_target(&live, &path_text, path.is_dir()));
    let Some(target) = target else { return };

    app.state::<OpenQueue>().push(&target.label, request);
    let _ = app.emit_to(&target.label, OPEN_EVENT, &target.label);
    if let Some(window) = app.get_webview_window(&target.label) {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// The last recorded roots, canonicalized so ancestry comparisons survive relative entries.
fn read_sessions(app: &AppHandle) -> Vec<(String, Option<String>)> {
    let Some(entries) = (|| {
        let path = settings_path(app).ok()?;
        let read = read_settings_at(&path).ok()?;
        Some(sessions_from(&read.settings))
    })() else {
        return Vec::new();
    };
    entries
        .into_iter()
        .map(|session| {
            let root = session.root.and_then(|root| {
                std::fs::canonicalize(root)
                    .ok()
                    .map(|path| path.to_string_lossy().into_owned())
            });
            (session.label, root)
        })
        .collect()
}

/// A cold start carries the request in its own argv; the single-instance callback handles the rest.
pub fn dispatch_startup(app: &AppHandle) {
    let args: Vec<String> = std::env::args().collect();
    if let Some(request) = parse_app_args(&args) {
        route(app, request);
    }
}
