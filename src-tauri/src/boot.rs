//! What a launch does before the first window is usable.
//!
//! Kept out of `lib.rs` so the builder chain stays a list of registrations: the menu, the Dock item
//! and the window set are three installs, and the window restore is the one that must run on *every*
//! launch. Nothing here can tell a quit-and-reopen from an update restart, which is why there is one
//! restore path rather than a special case per kind of start.

use crate::windows;
use tauri::App;

/// Build the menu and the Dock item, then reopen every window the last session left.
pub fn install(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    let menu = crate::menu::build_menu(app.handle())?;
    app.set_menu(menu)?;
    crate::dock::install_for(app.handle());
    for failure in windows::restore_windows(app.handle()) {
        eprintln!("quarry window restore: {failure}");
    }
    // A cold start keeps its CLI request in argv. The webview drains it once it has restored.
    crate::open_request::dispatch_startup(app.handle());
    // Every window was built hidden; the frontend reveals its own once its state is in, and this
    // shows any window that never got that far.
    windows::schedule_reveal(app.handle());
    Ok(())
}
