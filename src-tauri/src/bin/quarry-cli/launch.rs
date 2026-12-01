//! Find the app and hand it the internal argv contract.

use crate::args::Action;
use quarry_lib::open_request::{LINE_ARG, PATH_ARG, notify_running};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;

/// LaunchServices id from `tauri.conf.json`.
const BUNDLE_ID: &str = "land.jyz.quarry";
const FALLBACK_APP: &str = "/Applications/quarry.app";

pub fn run(action: &Action) -> Result<(), String> {
    let arguments = match action {
        Action::Launch => Vec::new(),
        Action::Open { path, line } => {
            let mut values = vec![OsString::from(PATH_ARG), path.as_os_str().to_os_string()];
            if let Some(line) = line {
                values.push(OsString::from(LINE_ARG));
                values.push(OsString::from(line.to_string()));
            }
            values
        }
    };
    // A running app is handed the arguments directly over its single-instance socket. No second
    // process and no window activation are needed for the common case.
    if !arguments.is_empty() {
        let mut forwarded = vec![std::env::args_os().next().unwrap_or_default()];
        forwarded.extend(arguments.iter().cloned());
        let strings: Vec<String> = forwarded
            .into_iter()
            .map(|value| value.to_string_lossy().into_owned())
            .collect();
        if notify_running(&strings).is_ok() {
            return Ok(());
        }
    }
    launch(&arguments)
}

/// An explicit binary wins, so a debug build can be used without registering an app bundle.
fn launch(arguments: &[OsString]) -> Result<(), String> {
    if let Some(binary) = std::env::var_os("QUARRY_BIN") {
        return spawn(Command::new(binary).args(arguments), "QUARRY_BIN");
    }
    #[cfg(target_os = "macos")]
    {
        launch_macos(arguments)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = arguments;
        Err("set QUARRY_BIN to the quarry app binary".to_string())
    }
}

#[cfg(target_os = "macos")]
fn launch_macos(arguments: &[OsString]) -> Result<(), String> {
    if let Some(app) = std::env::var_os("QUARRY_APP") {
        return open_app(&PathBuf::from(app), arguments);
    }
    // With a path, `-n` starts a real second process even when the app is running; its first plugin
    // forwards the arguments and exits before a window can appear. With no path, plain `open`
    // activates the running app the way a Dock click does.
    let fresh = !arguments.is_empty();
    let mut by_id = Command::new("open");
    if fresh {
        by_id.arg("-n");
    }
    by_id.arg("-b").arg(BUNDLE_ID);
    if fresh {
        by_id.arg("--args").args(arguments);
    }
    if by_id.status().is_ok_and(|status| status.success()) {
        return Ok(());
    }
    open_app(&PathBuf::from(FALLBACK_APP), arguments)
}

#[cfg(target_os = "macos")]
fn open_app(app: &Path, arguments: &[OsString]) -> Result<(), String> {
    let mut command = Command::new("open");
    if !arguments.is_empty() {
        command.arg("-n");
    }
    command.arg(app);
    if !arguments.is_empty() {
        command.arg("--args").args(arguments);
    }
    spawn(&mut command, "open")
}

fn spawn(command: &mut Command, what: &str) -> Result<(), String> {
    command
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("could not start {what}: {error}"))
}
