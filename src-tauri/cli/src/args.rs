//! CLI arguments: nothing but an optional path, and no flags of its own.

use super::spec::{PathSpec, split_spec};
use std::ffi::OsString;
use std::path::PathBuf;

pub enum Action {
    /// No argument: start or activate the app as the Dock would.
    Launch,
    /// One path: open it in a running app, or start the app with it.
    Open { path: PathBuf, line: Option<u32> },
}

/// Validate the one positional argument and make it absolute before handing it over.
pub fn parse(args: Vec<OsString>) -> Result<Action, String> {
    if args.is_empty() {
        return Ok(Action::Launch);
    }
    if args.len() > 1 {
        return Err(format!("expected one path, got {}", args.len()));
    }
    let text = args[0].to_string_lossy();
    // A literal path that exists wins over the `file:line` reading of the same text.
    let spec = if PathBuf::from(text.as_ref()).exists() {
        PathSpec {
            path: text.into_owned(),
            line: None,
        }
    } else {
        split_spec(&text)?
    };
    let path = PathBuf::from(&spec.path);
    let absolute =
        std::fs::canonicalize(&path).map_err(|_| format!("no such path: {}", spec.path))?;
    Ok(Action::Open {
        path: absolute,
        line: spec.line,
    })
}
