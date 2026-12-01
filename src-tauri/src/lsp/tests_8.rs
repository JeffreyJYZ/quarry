#![allow(unused_imports)]

//! Two windows on one project share one server, and the first to close must not take it away.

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
pub mod tests_group_8 {
    use super::*;

    /// A session over a real `cat`, which owns a pipe and a pid without being a language server.
    fn session_on_cat() -> Arc<Mutex<Session>> {
        let mut command = Command::new("cat");
        let pipe = ProcessPipe::spawn(&mut command).expect("starts cat");
        Arc::new(Mutex::new(Session {
            server: "cat".to_string(),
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
        }))
    }

    /// One window starting a key that another already runs: the reservation is taken by the first
    /// start, and the second is handed that same session instead of a second server.
    #[test]
    fn two_windows_on_one_root_share_one_session() {
        let state = LspState::default();
        let key = "clangd::/tmp/quarry-lsp-shared";
        let session = session_on_cat();
        lock(&state.sessions).insert(key.to_string(), Arc::clone(&session));
        lock(&state.in_flight).insert(key.to_string());

        let second = tauri::async_runtime::block_on(claim_start(&state, key))
            .expect("the second window joins the running server");
        assert!(Arc::ptr_eq(&second, &session));
        assert_eq!(lock(&state.sessions).len(), 1);

        assert_eq!(state.owners.claim(key, "window-1"), 1);
        assert_eq!(state.owners.claim(key, "window-2"), 2);
        // A reload of the same window is the same window, not a third holder.
        assert_eq!(state.owners.claim(key, "window-1"), 2);
    }

    /// Closing the first of two windows leaves the server up, and the other window keeps reading it.
    #[cfg(unix)]
    #[test]
    fn the_first_close_leaves_the_server_running() {
        let state = LspState::default();
        let key = "clangd::/tmp/quarry-lsp-shared";
        let session = session_on_cat();
        let pid = lock(&session).pid() as i32;
        lock(&state.sessions).insert(key.to_string(), Arc::clone(&session));
        state.owners.claim(key, "window-1");
        state.owners.claim(key, "window-2");

        assert!(
            !release_session(&state, key, "window-1"),
            "the server stays"
        );

        assert_eq!(unsafe { libc::kill(pid, 0) }, 0, "the server still runs");
        assert!(lock(&state.sessions).contains_key(key));
        assert_eq!(state.owners.count(key), 1);
    }

    /// Closing the last window stops the server, and the process is really gone — a counter that
    /// reads zero while the child lives is the bug this change is about.
    #[cfg(unix)]
    #[test]
    fn the_last_close_stops_the_process() {
        let state = LspState::default();
        let key = "rust-analyzer::/tmp/quarry-lsp-shared";
        let session = session_on_cat();
        let pid = lock(&session).pid() as i32;
        lock(&state.sessions).insert(key.to_string(), Arc::clone(&session));
        state.owners.claim(key, "window-1");

        assert!(release_session(&state, key, "window-1"), "the server stops");

        assert_eq!(unsafe { libc::kill(pid, 0) }, -1, "the process is gone");
        assert!(!lock(&state.sessions).contains_key(key));
        assert_eq!(state.owners.count(key), 0);
    }

    /// A window that never opened the root cannot stop the server another window is reading.
    #[cfg(unix)]
    #[test]
    fn a_window_that_never_opened_the_root_stops_nothing() {
        let state = LspState::default();
        let key = "clangd::/tmp/quarry-lsp-shared";
        let session = session_on_cat();
        let pid = lock(&session).pid() as i32;
        lock(&state.sessions).insert(key.to_string(), Arc::clone(&session));
        state.owners.claim(key, "window-1");

        assert!(!release_session(&state, key, "window-9"));

        assert_eq!(unsafe { libc::kill(pid, 0) }, 0, "the server still runs");
        assert!(lock(&state.sessions).contains_key(key));
        assert_eq!(state.owners.holders(key), vec!["window-1".to_string()]);
    }
}
