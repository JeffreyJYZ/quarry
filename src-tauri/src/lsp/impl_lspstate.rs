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

impl LspState {
    /// Stops every language server; used when the window goes away and on exit, so none outlives
    /// it.
    pub fn shutdown_all(&self) {
        let sessions: Vec<_> = lock(&self.sessions).drain().collect();
        for (root, session) in sessions {
            {
                let mut guard = lock(&session);
                guard.stop();
            }
            crate::logging::lsp_exited(&root, "stopped (app exit)");
        }
        self.owners.clear();
    }
}

#[tauri::command]
pub async fn stop_lsp(
    state: State<'_, LspState>,
    root: String,
    owner: Option<String>,
) -> Result<(), String> {
    let owner = owner.unwrap_or_else(|| MAIN_OWNER.to_string());
    release_session(&state, &root, &owner);
    Ok(())
}

/// Release one window's hold on a session, stopping the server only when nobody else holds it.
///
/// Returns whether the server was stopped. A window that never claimed the key stopped nothing,
/// which is what keeps one window's teardown from killing the server another is reading.
pub fn release_session(state: &LspState, key: &str, owner: &str) -> bool {
    let Some(remaining) = state.owners.release(key, owner) else {
        return false;
    };
    if remaining > 0 {
        return false;
    }

    let session = lock(&state.sessions).remove(key);
    let Some(session) = session else {
        return false;
    };
    lock(&session).stop();
    crate::logging::lsp_exited(key, "stopped");
    true
}

#[tauri::command]
pub async fn lsp_open_document(
    state: State<'_, LspState>,
    root: String,
    path: String,
    text: String,
) -> Result<u32, String> {
    let session = session_for(&state, &root)?;
    let mut session = lock(&session);

    let version = open_document(&mut session, &path, text)?;

    // Opening a file should check it, the way CLion analyses on open: rust-analyzer's type findings
    // come from `cargo check`, so ask for one run now instead of waiting for a save.
    let check = request(
        0,
        "workspace/executeCommand",
        json!({ "command": "rust-analyzer.runFlycheck", "arguments": [] }),
    );
    let mut check = check;
    // A notification carries no id, so the server never wants an answer.
    if let Some(object) = check.as_object_mut() {
        object.remove("id");
    }
    let _ = send(&mut session, "workspace/executeCommand", &check);
    Ok(version)
}

#[tauri::command]
pub async fn lsp_change_document(
    state: State<'_, LspState>,
    root: String,
    path: String,
    text: String,
) -> Result<u32, String> {
    let session = session_for(&state, &root)?;
    let mut session = lock(&session);

    change_document(&mut session, &path, text)
}

#[tauri::command]
pub async fn lsp_execute_command(
    state: State<'_, LspState>,
    root: String,
    command: String,
    arguments: Option<Vec<Value>>,
) -> Result<Value, String> {
    let session = session_for(&state, &root)?;
    let args = arguments.unwrap_or_default();
    send_request(
        &session,
        "workspace/executeCommand",
        json!({ "command": command, "arguments": args }),
    )
    .await
}
