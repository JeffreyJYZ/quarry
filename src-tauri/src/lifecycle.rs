//! What the shell does when a window goes away.
//!
//! A live shell, language server, adapter, program or build keeps the process group alive, which is
//! what makes macOS report quarry as still running after its window is gone. macOS does not quit on
//! the last window close, so the children are taken down with the window itself rather than only on
//! exit — both paths go through the same [`shutdown::Children`] so they cannot drift.
//!
//! The app can hold several windows of the same frontend, and the children belong to the process
//! rather than to any one of them: closing a second window leaves the servers and shells of the
//! others alone, and only the last close takes them down. That rule is
//! [`shutdown::closes_last_window`], pure so it is pinned by a test without an event loop.
//!
//! A destroyed window is also forgotten from the session set, so the windows a launch reopens are
//! the ones alive at quit. It is done here rather than in the webview because a reload also tears a
//! webview down — a self-update reload must not look like the user closing the window.
//!
//! The one thing that must *not* forget is the quit itself: exiting destroys every window, and
//! forgetting each one on the way out would empty the set on every launch after the first. The exit
//! request arrives before the windows are destroyed, so a flag set there is what tells the two apart.

use crate::settings::forget_session_at;
use crate::shutdown;
use crate::startup::{process_start, startup_enabled};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Manager, RunEvent, Runtime};

#[cfg(test)]
mod tests;

/// Set when the app is on its way out, so the destroys that follow keep the session set.
static EXITING: AtomicBool = AtomicBool::new(false);

/// Whether the app has begun exiting; the window destroys that follow must not forget anything.
pub fn is_exiting() -> bool {
    EXITING.load(Ordering::SeqCst)
}

/// Forget `closed` from the set unless this is the exit destroying every window at once.
///
/// Pure over the flag so the two paths are testable without an event loop.
pub fn forget_on_destroy(closed: &str, exiting: bool, config_dir: Option<&std::path::Path>) {
    if exiting {
        return;
    }
    let Some(dir) = config_dir else {
        return;
    };
    forget_session_at(&dir.join(crate::settings::SETTINGS_FILE), closed);
}

/// Handles one run event. Installed as the closure `.run(...)` would otherwise hold.
pub fn on_run_event<R: Runtime>(handle: &AppHandle<R>, event: RunEvent) {
    match event {
        RunEvent::Ready => {
            if startup_enabled() {
                eprintln!(
                    "quarry startup: window-ready +{}ms",
                    process_start().elapsed().as_millis()
                );
            }
        }
        RunEvent::WindowEvent {
            label,
            event: tauri::WindowEvent::Destroyed,
            ..
        } => {
            // An update restart takes this same path, and it must reopen the same windows.
            forget_on_destroy(
                &label,
                is_exiting(),
                handle.path().app_config_dir().ok().as_deref(),
            );
            if shutdown::closing_last_window(handle, &label) {
                shutdown::Children::of(handle).shutdown();
            }
        }
        RunEvent::ExitRequested { .. } => {
            EXITING.store(true, Ordering::SeqCst);
            shutdown::Children::of(handle).shutdown();
        }
        RunEvent::Exit => {
            EXITING.store(true, Ordering::SeqCst);
            shutdown::Children::of(handle).shutdown();
        }
        _ => {}
    }
}
