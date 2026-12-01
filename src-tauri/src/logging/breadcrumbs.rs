//! The breadcrumbs worth keeping, and nothing else: app start, project open, and each server
//! session's start and exit. Each is one line with the id a report can be matched against.

use super::global;
use super::level::Level;

/// Version and platform, so a report says which build produced it.
pub fn app_start() {
    global::write(
        Level::Info,
        "app",
        &format!(
            "quarry {} on {} {}",
            env!("CARGO_PKG_VERSION"),
            std::env::consts::OS,
            std::env::consts::ARCH
        ),
    );
}

pub fn project_opened(path: &str, kind: &str) {
    global::write(Level::Info, "project", &format!("open {path} ({kind})"));
}

pub fn project_failed(path: &str, error: &str) {
    global::write(
        Level::Error,
        "project",
        &format!("open failed {path}: {error}"),
    );
}

pub fn lsp_started(root: &str, server: &str) {
    global::write(Level::Info, "lsp", &format!("start {server} {root}"));
}

pub fn lsp_failed(root: &str, error: &str) {
    global::write(
        Level::Error,
        "lsp",
        &format!("start failed {root}: {error}"),
    );
}

pub fn lsp_exited(root: &str, status: &str) {
    global::write(Level::Info, "lsp", &format!("exit {root} {status}"));
}

/// A symbol ask the server cancelled, with the re-ask the code is about to make.
///
/// Without this line the log shows only server start and exit, so "symbols are empty" has no
/// evidence anywhere. One line per cancelled ask is cheap and names the file and the attempt.
pub fn lsp_symbols_cancelled(path: &str, attempt: u32, bound_ms: u128) {
    global::write(
        Level::Info,
        "lsp",
        &format!(
            "documentSymbol cancelled, re-asking {path} after attempt {attempt}, quiet up to {bound_ms}ms"
        ),
    );
}

/// A document the session already held was empty, so it was re-announced from disk.
///
/// The line that makes the defect visible: an empty `didOpen` before the buffer has loaded leaves
/// clangd answering nothing for that file forever, and without this line the log shows a session
/// start and then silence.
pub fn lsp_document_reannounced(path: &str) {
    global::write(
        Level::Info,
        "lsp",
        &format!("didOpen held no text for {path}, re-announcing it from disk"),
    );
}

/// A symbol ask the server answered, with how many symbols the answer held.
///
/// The counterpart to [`lsp_symbols_failed`], and the one the log was missing: a successful ask that
/// returned nothing left no trace at all, so "the panel is empty" could not be told apart from "the
/// request never ran". Zero is logged too, because zero is an answer.
pub fn lsp_symbols_answered(path: &str, count: usize) {
    global::write(
        Level::Info,
        "lsp",
        &format!("documentSymbol answered {path}: {count} symbols"),
    );
}

/// A symbol ask that ended without symbols, saying which of the two ways it did.
pub fn lsp_symbols_failed(path: &str, reason: &str) {
    global::write(
        Level::Error,
        "lsp",
        &format!("documentSymbol gave up on {path}: {reason}"),
    );
}

pub fn dap_started(id: &str, program: &str) {
    global::write(Level::Info, "dap", &format!("start {id} {program}"));
}

pub fn dap_failed(what: &str, error: &str) {
    global::write(
        Level::Error,
        "dap",
        &format!("start failed {what}: {error}"),
    );
}

pub fn dap_exited(id: &str, status: &str) {
    global::write(Level::Info, "dap", &format!("exit {id} {status}"));
}
