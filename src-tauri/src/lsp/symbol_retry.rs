//! Deferred re-issue of a `documentSymbol` answer cancelled by a buffer change.
//!
//! LSP `ContentModified` (-32801) is not a failure: the server saw the document change after the
//! request went out, so its answer would be stale. Established clients never retry it immediately —
//! a second ask inside the same window loses the same race. The one useful moment is the next
//! `didChange`, when the server has the current version.

#![allow(unused_imports)]

pub(crate) use crate::project::open_project;
pub(crate) use crate::protocol_pipe::{FrameError, ProcessPipe};
pub(crate) use crate::resolve;
pub use serde_json::{Value, json};
pub use std::collections::HashMap;
pub use std::sync::{Arc, Mutex, MutexGuard};
pub use tokio::sync::oneshot;

use super::*;

/// LSP `ContentModified`: the answer would be stale because the buffer changed mid-request.
pub const CONTENT_MODIFIED: i64 = -32801;

/// The server's error object is embedded in the command's error text; read its numeric code.
pub fn is_content_modified(error: &str) -> bool {
    let Some(start) = error.find('{') else {
        return false;
    };
    serde_json::from_str::<Value>(&error[start..])
        .ok()
        .and_then(|value| value.get("code").and_then(Value::as_i64))
        == Some(CONTENT_MODIFIED)
}

/// How long a cancelled symbol answer may wait for its document to change before it is given up on.
///
/// A ceiling, not a retry timer: a document that never changes must not pin the request forever.
pub const SYMBOL_DEFER_BOUND: Duration = Duration::from_secs(2);

impl Session {
    /// Remember one cancelled symbol request for this document. A second consumer that failed the
    /// same way is dropped: the first waiter's re-issue answers the settled document for both.
    pub(crate) fn defer_symbol(&mut self, path: &str) -> Option<oneshot::Receiver<()>> {
        if self.deferred_symbols.contains_key(path) {
            return None;
        }
        let (tx, rx) = oneshot::channel();
        self.deferred_symbols.insert(path.to_string(), tx);
        Some(rx)
    }

    /// The document just changed: wake its waiter once, then forget it so one change re-asks once.
    pub(crate) fn wake_deferred_symbol(&mut self, path: &str) {
        if let Some(tx) = self.deferred_symbols.remove(path) {
            let _ = tx.send(());
        }
    }

    /// The waiter gave up, so a later change must not wake it.
    pub(crate) fn clear_deferred_symbol(&mut self, path: &str) {
        self.deferred_symbols.remove(path);
    }
}

#[cfg(test)]
#[allow(dead_code)]
mod tests_symbol_retry {
    use super::*;
    use crate::lsp::tests_document_sync::{file_holding, session_on_cat};

    /// The exact shape clangd sends; a different code must not be mistaken for a race.
    #[test]
    fn only_content_modified_is_recognised() {
        let race = "clangd rejected textDocument/documentSymbol: {\"code\":-32801,\"message\":\"Request cancelled because the document was modified\"}";
        assert!(is_content_modified(race));
        let real =
            "clangd rejected textDocument/documentSymbol: {\"code\":-32603,\"message\":\"boom\"}";
        assert!(!is_content_modified(real));
        assert!(!is_content_modified("server crashed"));
    }

    /// Two consumers asking about one document: only one waiter is kept, and one change wakes it
    /// exactly once.
    #[test]
    fn one_outstanding_waiter_per_document_and_one_wake() {
        let session = session_on_cat();
        let mut guard = lock(&session);
        let mut first = guard.defer_symbol("/p/src/main.cpp").expect("first waiter");
        assert!(
            guard.defer_symbol("/p/src/main.cpp").is_none(),
            "a second consumer is dropped"
        );
        guard.wake_deferred_symbol("/p/src/main.cpp");
        assert!(first.try_recv().is_ok(), "the change woke the waiter");
        guard.wake_deferred_symbol("/p/src/main.cpp");
        assert!(
            first.try_recv().is_err(),
            "a second change does not wake it again"
        );
    }

    /// A waiter that gave up cannot be woken later; a fresh failure may wait again.
    #[test]
    fn clearing_a_waiter_lets_a_later_failure_wait_once() {
        let session = session_on_cat();
        let mut guard = lock(&session);
        let mut first = guard.defer_symbol("/p/src/main.cpp").expect("first waiter");
        guard.clear_deferred_symbol("/p/src/main.cpp");
        guard.wake_deferred_symbol("/p/src/main.cpp");
        assert!(
            first.try_recv().is_err(),
            "the cleared waiter stayed asleep"
        );
        let mut second = guard
            .defer_symbol("/p/src/main.cpp")
            .expect("fresh failure");
        guard.wake_deferred_symbol("/p/src/main.cpp");
        assert!(second.try_recv().is_ok());
    }

    /// The waiter is woken by the change path itself, not by a command that must remember to call
    /// back: `change_document` wakes it after the didChange is on the wire.
    #[test]
    fn a_document_change_wakes_the_waiter() {
        let path = file_holding("woken.rs", "fn main() {}\n");
        let session = session_on_cat();
        let mut guard = lock(&session);
        open_document(&mut guard, &path, "fn main() {}\n".to_string()).expect("the open");
        let mut ready = guard.defer_symbol(&path).expect("the waiter");

        change_document(&mut guard, &path, "fn main() { println!(); }\n".to_string())
            .expect("the change");

        assert!(ready.try_recv().is_ok(), "didChange woke the symbol waiter");
    }
}
