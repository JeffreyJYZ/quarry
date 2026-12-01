//! Reopening the whole set of windows on any launch.
//!
//! The conf declares one window, so a launch before this module restored one window and forgot the
//! rest. Every start now reads the recorded set and opens each entry in its own place with its own
//! project, whatever kind of start it was: the app cannot tell a quit-and-reopen from an update
//! restart, and it does not need to — there is one restore path and every launch takes it.
//!
//! The conf's window is already built by the time this runs, so it is *reused* as the recorded
//! `main` entry rather than duplicated.

use crate::settings::{
    FieldOwner, WindowGeometry, WindowSession, lands_on_a_monitor, persist_at, read_settings_at,
    sessions_from, settings_path,
};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

use super::MAIN_LABEL;
use super::contract;

/// Monitors as `(x, y, width, height)` in logical pixels, which is what a stored rectangle uses.
fn monitor_rects(app: &AppHandle) -> Vec<(f64, f64, f64, f64)> {
    let Ok(monitors) = app.available_monitors() else {
        return Vec::new();
    };
    monitors
        .into_iter()
        .map(|monitor| {
            let scale = monitor.scale_factor();
            (
                f64::from(monitor.position().x) / scale,
                f64::from(monitor.position().y) / scale,
                f64::from(monitor.size().width) / scale,
                f64::from(monitor.size().height) / scale,
            )
        })
        .collect()
}

/// Whether a stored rectangle is safe to place: usable, and still on a monitor that exists now.
fn placeable(app: &AppHandle, geometry: &WindowGeometry) -> Option<(f64, f64, f64, f64)> {
    let rect = geometry.restored()?;
    let monitors = monitor_rects(app);
    // A window dragged to a display that is now unplugged would open where nothing can reach it, so
    // the platform's own placement wins instead.
    if monitors.is_empty() || lands_on_a_monitor(geometry, &monitors) {
        return Some(rect);
    }
    None
}

/// Place an already-live window where its entry says, or leave the platform's placement alone.
fn place(app: &AppHandle, label: &str, geometry: Option<&WindowGeometry>) {
    let (Some(window), Some(geometry)) = (app.get_webview_window(label), geometry) else {
        return;
    };
    if geometry.maximized {
        let _ = window.maximize();
        return;
    }
    if let Some((x, y, width, height)) = placeable(app, geometry) {
        let _ = window.set_position(tauri::LogicalPosition::new(x, y));
        let _ = window.set_size(tauri::LogicalSize::new(width, height));
    }
}

/// Build one window for an entry that has no live window yet.
///
/// It is built hidden: the first paint is the restored state, never the empty shell behind it.
fn build_for(app: &AppHandle, session: &WindowSession) -> Result<(), String> {
    let mut builder =
        WebviewWindowBuilder::new(app, &session.label, WebviewUrl::App(contract::URL.into()))
            .title(contract::TITLE)
            .inner_size(contract::WIDTH, contract::HEIGHT)
            .min_inner_size(contract::MIN_WIDTH, contract::MIN_HEIGHT)
            .theme(contract::theme())
            .visible(contract::VISIBLE);

    if let Some(geometry) = &session.geometry
        && let Some((x, y, width, height)) = placeable(app, geometry)
    {
        builder = builder
            .position(x, y)
            .inner_size(width, height)
            .maximized(geometry.maximized);
    }

    #[cfg(target_os = "macos")]
    {
        builder = builder
            .title_bar_style(contract::title_bar_style())
            .hidden_title(contract::HIDDEN_TITLE);
    }

    builder
        .build()
        .map(|_| ())
        .map_err(|error| format!("could not reopen window `{}`: {error}", session.label))
}

/// Reopen every recorded window, reusing the one the conf already built.
///
/// Returns one line per entry that could not be opened, so the window that does open can say why
/// instead of silently showing fewer windows than the user had.
pub fn restore_windows(app: &AppHandle) -> Vec<String> {
    let Ok(path) = settings_path(app) else {
        return Vec::new();
    };
    let Ok(read) = read_settings_at(&path) else {
        return Vec::new();
    };
    let sessions = sessions_from(&read.settings);
    if sessions.is_empty() {
        // Every window was closed on purpose; the conf's own window is all a launch opens, and it
        // must not be handed the last project the user deliberately closed.
        return Vec::new();
    }
    let mut failures: Vec<String> = Vec::new();
    for session in &sessions {
        // The conf's window is already live under `main`; adopting it keeps one window, not two.
        if app.get_webview_window(&session.label).is_some() {
            place(app, &session.label, session.geometry.as_ref());
            continue;
        }
        if let Err(error) = build_for(app, session) {
            failures.push(error);
        }
    }
    // The labels the set was resolved to are the ones every webview will write back under, so they
    // are stored now: a file whose `main` was closed otherwise keeps a stale label next to the new
    // one and reopens one window too many on the launch after this.
    let mut settings = read.settings;
    settings.windows = sessions;
    let _ = persist_at(&path, settings, FieldOwner::Windows);
    failures
}

/// Show `label` and, when it is the first window, give it the keyboard.
///
/// Called by a webview once its restored state is applied, which is what keeps the shell it painted
/// from being an empty one. The label is its own, so a window never reveals another by accident.
pub fn show_label(app: &AppHandle, label: &str) -> Result<(), String> {
    let Some(window) = app.get_webview_window(label) else {
        return Err(format!("no window labelled `{label}`"));
    };
    let _ = window.show();
    if label == MAIN_LABEL {
        let _ = window.set_focus();
    }
    Ok(())
}

/// Show every window still hidden once the grace period has run out.
///
/// The frontend reveals its own window in the normal case. This is the backstop that keeps a broken
/// restore from leaving a process running with nothing on screen: a window nobody revealed is shown.
pub fn schedule_reveal(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(super::REVEAL_GRACE).await;
        for (label, window) in app.webview_windows() {
            if !window.is_visible().unwrap_or(false) {
                let _ = window.show();
                if label == MAIN_LABEL {
                    let _ = window.set_focus();
                }
            }
        }
    });
}
