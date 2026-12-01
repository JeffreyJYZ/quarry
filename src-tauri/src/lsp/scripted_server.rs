#![allow(unused_imports)]

//! A scripted language server for the symbol tests: `cat` echoes frames, so the session talks to a
//! real pipe, and this thread answers the way a server would.
//!
//! Nothing here is a shortcut around the app's path: the thread reads the session's frames, wakes
//! the symbol waiters on every one exactly as `pump.rs` does, answers requests through the pipe and
//! resolves the echoed answers through the pending map.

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

#[cfg(test)]
#[allow(dead_code)]
pub mod tests_scripted_server {
    use super::*;

    /// The error clangd really sends for an answer it had to abandon.
    pub(crate) const CANCELLED: &str = "Request cancelled because the document was modified";

    /// Two levels, so the flattening the popup reads is exercised too.
    pub(crate) const ANSWER: &str = r#"[{"name":"main","kind":12,"range":{"start":{"line":0,"character":0},"end":{"line":8,"character":1}},"children":[{"name":"greet","kind":12,"range":{"start":{"line":2,"character":0},"end":{"line":4,"character":1}}}]}]"#;

    /// How the scripted server treats each `documentSymbol` ask.
    #[derive(Clone, Copy)]
    pub(crate) enum Answers {
        /// Cancel the first, answer every later one: the `didOpen` race, then recovery.
        AfterOneCancel,
        /// Cancel every ask and never send anything unprompted.
        Never,
        /// Answer every ask with an empty list, which is an answer and not a failure.
        Empty,
    }

    /// A session over `cat`, with a scripted server behind it.
    pub(crate) fn session_answering(path: &str, answers: Answers) -> Arc<Mutex<Session>> {
        let mut command = Command::new("cat");
        let mut pipe = ProcessPipe::spawn(&mut command).expect("starts cat");
        let frames = pipe.take_frames();
        let session = Arc::new(Mutex::new(Session {
            server: "scripted-lsp".to_string(),
            database: None,
            profile: BuildProfile::default(),
            pipe,
            documents: HashMap::new(),
            document_ends: HashMap::new(),
            document_texts: HashMap::new(),
            deferred_symbols: HashMap::new(),
            next_request_id: FIRST_REQUEST_ID,
            pending: HashMap::new(),
            next_call_hierarchy_id: 1,
            call_hierarchy_items: HashMap::new(),
            type_hierarchy_items: HashMap::new(),
            dead: false,
            semantic_types: Vec::new(),
            semantic_modifiers: Vec::new(),
        }));

        let served = Arc::clone(&session);
        thread::spawn(move || {
            let mut asks = 0usize;
            for frame in frames {
                let Ok(message) = frame else { break };
                // The wake under test lives here, in the frame loop, exactly as in `pump.rs`.
                lock(&served).wake_deferred_symbols();

                if message.get("method").is_none() {
                    resolve_response(&served, &message);
                    continue;
                }
                let Some(id) = message.get("id").and_then(Value::as_i64) else {
                    continue; // a notification (didOpen, didChange): nothing to answer
                };
                let method = message
                    .get("method")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string();
                let reply = if method != "textDocument/documentSymbol" {
                    json!({ "jsonrpc": "2.0", "id": id, "result": null })
                } else {
                    asks += 1;
                    let cancel = match answers {
                        Answers::AfterOneCancel => asks == 1,
                        Answers::Never => true,
                        Answers::Empty => false,
                    };
                    if cancel {
                        json!({
                            "jsonrpc": "2.0", "id": id,
                            "error": { "code": CONTENT_MODIFIED, "message": CANCELLED },
                        })
                    } else if matches!(answers, Answers::Empty) {
                        json!({ "jsonrpc": "2.0", "id": id, "result": [] })
                    } else {
                        json!({
                            "jsonrpc": "2.0", "id": id,
                            "result": serde_json::from_str::<Value>(ANSWER).unwrap_or(Value::Null),
                        })
                    }
                };
                let mut guard = lock(&served);
                guard
                    .pipe
                    .send(&reply)
                    .expect("the scripted server answers");
            }
            server_gone(&served);
        });

        std::fs::write(path, "fn main() {}\n").expect("writes the source");
        session
    }
}
