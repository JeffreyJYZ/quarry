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
    lands_on_a_monitor, read_settings_at, sessions_from, settings_path, WindowGeometry,
    WindowSession,
};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

use super::contract;
use super::MAIN_LABEL;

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
fn build_for(app: &AppHandle, session: &WindowSession) -> Result<(), String> {
    let mut builder =
        WebviewWindowBuilder::new(app, &session.label, WebviewUrl::App(contract::URL.into()))
            .title(contract::TITLE)
            .inner_size(contract::WIDTH, contract::HEIGHT)
            .min_inner_size(contract::MIN_WIDTH, contract::MIN_HEIGHT)
            .theme(contract::theme());

    if let Some(geometry) = &session.geometry {
        if let Some((x, y, width, height)) = placeable(app, geometry) {
            builder = builder
                .position(x, y)
                .inner_size(width, height)
                .maximized(geometry.maximized);
        }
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
    let mut failures: Vec<String> = Vec::new();
    for session in sessions_from(&read.settings) {
        // The conf's window is already live under `main`; adopting it keeps one window, not two.
        if app.get_webview_window(&session.label).is_some() {
            place(app, &session.label, session.geometry.as_ref());
            continue;
        }
        if let Err(error) = build_for(app, &session) {
            failures.push(error);
        }
    }
    failures
}

/// Show and focus the window the conf built, called once the set has been rebuilt around it.
pub fn reveal_main(app: &AppHandle) {
    let Some(main) = app.get_webview_window(MAIN_LABEL) else {
        return;
    };
    let _ = main.show();
    let _ = main.set_focus();
}
