//! The argv contract between the CLI and the app.
//!
//! Flags are internal to the two binaries, not user-facing CLI options: the user's `file:line` is
//! split by the CLI, so a colon in a filename can never be mistaken for a line number here.

use serde::{Deserialize, Serialize};

/// Introduces the absolute path the CLI wants opened.
pub const PATH_ARG: &str = "--quarry-open";
/// Optional one-based line, meaningful only for a file.
pub const LINE_ARG: &str = "--quarry-line";

/// One path handed over by the CLI.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenRequest {
    /// Absolute path, already canonicalized by the CLI.
    pub path: String,
    /// One-based line, converted to zero-based by the webview before it reveals the caret.
    pub line: Option<u32>,
}

/// Read one request out of a process argv. `args[0]` is the program itself.
///
/// Unrelated tokens are ignored: LaunchServices may add its own on macOS, and a future launcher may
/// add more. A malformed line still opens the file rather than dropping the whole request.
pub fn parse_app_args(args: &[String]) -> Option<OpenRequest> {
    let mut index = 1;
    while index < args.len() {
        if args[index] != PATH_ARG {
            index += 1;
            continue;
        }
        let path = args.get(index + 1)?.clone();
        index += 2;
        let line = if args.get(index).is_some_and(|arg| arg == LINE_ARG) {
            args.get(index + 1)
                .and_then(|value| value.parse::<u32>().ok())
                .filter(|value| *value > 0)
        } else {
            None
        };
        return Some(OpenRequest { path, line });
    }
    None
}
