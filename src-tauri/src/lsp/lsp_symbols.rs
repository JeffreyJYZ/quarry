#![allow(unused_imports)]

pub(crate) use crate::project::open_project;
pub(crate) use crate::protocol_pipe::{FrameError, ProcessPipe};
pub(crate) use crate::resolve;
pub(crate) use crate::types::{
    CallHierarchyNode, CodeAction, CompletionItem, CompletionList, Diagnostic, DiagnosticsEvent,
    FileEdit, HoverInfo, InlayHint, Location, LspStatus, Position, ProjectKind, Range,
    SignatureHelp, SignatureInformation, Symbol, TextEdit, WorkspaceSymbol,
};
pub use serde::Serialize;
pub use serde_json::{Value, json};
pub use std::collections::HashMap;
pub use std::path::Path;
pub use std::process::Command;
pub use std::sync::mpsc::{Receiver, RecvTimeoutError};
pub use std::sync::{Arc, Mutex, MutexGuard};
pub use std::thread;
pub use std::time::{Duration, Instant};
pub use tauri::{AppHandle, State};
pub use tokio::sync::oneshot;

use super::*;

/// How many times a cancelled symbol ask is repeated before the caller is told.
///
/// Two, not a loop: one cancel is the `didOpen` race, and a re-ask after the server has spoken
/// settles it. A third generic retry would be the retry loop that was already ruled out.
pub const SYMBOL_REASKS: u32 = 1;

/// Flattened document symbols, or the reason none arrived.
///
/// A `documentSymbol` answer is cancelled (`-32801`) whenever the server sees the document move
/// after the request went out — which is exactly what the editor's own `didOpen` looks like. The
/// re-ask waits for the server to speak, because that is the only proof it caught up, and goes out
/// when the wait expires even if it never did. Past the last re-ask the caller gets a line naming
/// the server and the file: the raw code is classified "ask again, say nothing" above this, and
/// with no newer ask that silence was the whole failure.
#[tauri::command]
pub async fn lsp_symbols(
    state: State<'_, LspState>,
    root: String,
    path: String,
) -> Result<Vec<Symbol>, String> {
    let session = session_for(&state, &root)?;
    symbols_on(&session, &path).await
}

/// The command body without the Tauri `State`, so the popup's path is testable end to end.
pub async fn symbols_on(session: &Arc<Mutex<Session>>, path: &str) -> Result<Vec<Symbol>, String> {
    ensure_open_for(session, path)?;
    let params = json!({ "textDocument": { "uri": path_to_uri(path) } });
    let mut result = send_request(session, "textDocument/documentSymbol", params.clone()).await;

    for attempt in 0..SYMBOL_REASKS {
        let Err(error) = &result else { break };
        if !is_content_modified(error) {
            break;
        }
        crate::logging::lsp_symbols_cancelled(path, attempt + 1, SYMBOL_SETTLE_BOUND.as_millis());
        // The server's own frame is the proof it caught up, so the wait ends when it speaks; the
        // re-ask goes out either way, because one more ask is the only thing that can answer.
        let ready = lock(session).defer_symbol(path);
        let _ = tokio::time::timeout(SYMBOL_SETTLE_BOUND, ready).await;
        result = send_request(session, "textDocument/documentSymbol", params.clone()).await;
    }

    let settled = settle_symbols(result, &session_name(session), path);
    match &settled {
        // Zero is an answer, and the difference between it and a failure is the whole diagnosis:
        // a failed ask is logged separately, so a silent log now means the ask never went out.
        Ok(symbols) => crate::logging::lsp_symbols_answered(path, symbols.len()),
        Err(error) => crate::logging::lsp_symbols_failed(path, error),
    }
    settled
}

/// The answer, or the line that replaces a code no surface may show.
pub fn settle_symbols(
    result: Result<Value, String>,
    server: &str,
    path: &str,
) -> Result<Vec<Symbol>, String> {
    match result {
        Ok(value) => Ok(parse_symbols(&value)),
        Err(error) if is_content_modified(&error) => Err(still_preparing(server, path)),
        Err(error) => Err(error),
    }
}

/// The server's own name, for a message the user reads.
pub fn session_name(session: &Arc<Mutex<Session>>) -> String {
    lock(session).server.clone()
}
