//! `quarry` — start the app, or open one path in the app that is already running.
//!
//! Install with a symlink named `quarry`; the app binary itself keeps that name for bundling.

mod args;
mod launch;
mod spec;

#[cfg(test)]
mod tests;

use std::process::ExitCode;

fn main() -> ExitCode {
    let result = args::parse(std::env::args_os().skip(1).collect()).and_then(|action| {
        launch::run(&action)?;
        Ok(())
    });
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("quarry: {message}");
            ExitCode::FAILURE
        }
    }
}
