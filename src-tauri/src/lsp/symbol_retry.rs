//! Deferred re-ask of a `documentSymbol` answer the server cancelled.
//!
//! LSP `ContentModified` (-32801) is not a failure: the server saw the document move after the
//! request went out, so its answer would be stale. Established clients never re-ask immediately —
//! a second ask inside the same window loses the same race. The useful moment is when the server
//! has caught up, which it shows by answering anything at all.
//!
//! Waiting only for the next `didChange` was the defect: a file opened and never typed in sends no
//! `didChange`, so the deferred ask waited out its bound and the caller got the raw `-32801` back,
//! which the UI hides. That read as "symbols are empty" with no other trace.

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

/// How long the server is given to prove it caught up before the re-ask goes out anyway.
///
/// A settle wait, not a budget for the answer: a server that stays silent cannot hold the request
/// open, and a document that never changes cannot either. Past it the ask is repeated regardless,
/// because one more ask is the only thing that can produce symbols.
pub const SYMBOL_SETTLE_BOUND: Duration = Duration::from_secs(2);

impl Session {
    /// Remember one cancelled symbol request for this document, so a later frame wakes it.
    ///
    /// One wake per waiter rather than one per document: the popup and the breadcrumb can ask about
    /// the same file at once, and a shared waiter would leave the second one reporting a failure the
    /// first one's answer had already disproved.
    pub(crate) fn defer_symbol(&mut self, path: &str) -> oneshot::Receiver<()> {
        let (tx, rx) = oneshot::channel();
        let waiting = self.deferred_symbols.entry(path.to_string()).or_default();
        // A waiter that gave up took its receiver with it; keeping its sender would grow the list
        // for a document nobody is asking about any more.
        waiting.retain(|tx| !tx.is_closed());
        waiting.push(tx);
        rx
    }

    /// The document just changed: wake its waiters once, and forget them so one change re-asks once.
    pub(crate) fn wake_deferred_symbol(&mut self, path: &str) {
        let waiting = self.deferred_symbols.remove(path).unwrap_or_default();
        for tx in waiting {
            let _ = tx.send(());
        }
    }

    /// Any frame from the server proves it has read what was already written, a `didOpen` included,
    /// so every waiter may re-ask now. Draining the map keeps that to one ask each.
    pub(crate) fn wake_deferred_symbols(&mut self) {
        for (_, waiting) in self.deferred_symbols.drain() {
            for tx in waiting {
                let _ = tx.send(());
            }
        }
    }
}

/// The line a request the server kept cancelling should show.
///
/// The alternative was the raw `-32801`, which the UI classifies as "ask again, say nothing"; once
/// no newer ask exists that silence is the whole failure. This text matches neither rule, so the
/// popup and the breadcrumb both read it.
pub fn still_preparing(server: &str, path: &str) -> String {
    format!("{server} is still preparing {path}: no symbols yet")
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

    /// Two consumers asking about one document: both are kept, and one signal wakes both, because
    /// the popup and the breadcrumb legitimately ask at the same moment.
    #[test]
    fn every_consumer_of_one_document_is_woken_once() {
        let session = session_on_cat();
        let mut guard = lock(&session);
        let mut first = guard.defer_symbol("/p/src/main.cpp");
        let mut second = guard.defer_symbol("/p/src/main.cpp");
        assert_eq!(
            guard.deferred_symbols["/p/src/main.cpp"].len(),
            2,
            "both waiters are kept"
        );
        guard.wake_deferred_symbol("/p/src/main.cpp");
        assert!(first.try_recv().is_ok(), "the change woke the first");
        assert!(second.try_recv().is_ok(), "and the second");
        assert!(
            guard.deferred_symbols.is_empty(),
            "the wake drained the document"
        );
    }

    /// A waiter that gave up is dropped the next time someone asks, and a fresh failure may wait
    /// again: the map cannot grow with senders nobody holds a receiver for.
    #[test]
    fn a_given_up_waiter_is_not_kept_forever() {
        let session = session_on_cat();
        let mut guard = lock(&session);
        let abandoned = guard.defer_symbol("/p/src/main.cpp");
        drop(abandoned);
        let mut fresh = guard.defer_symbol("/p/src/main.cpp");
        assert_eq!(
            guard.deferred_symbols["/p/src/main.cpp"].len(),
            1,
            "the closed sender was dropped"
        );
        guard.wake_deferred_symbol("/p/src/main.cpp");
        assert!(fresh.try_recv().is_ok());
    }

    /// The waiter is woken by the change path itself, not by a command that must remember to call
    /// back: `change_document` wakes it after the didChange is on the wire.
    #[test]
    fn a_document_change_wakes_the_waiter() {
        let path = file_holding("woken.rs", "fn main() {}\n");
        let session = session_on_cat();
        let mut guard = lock(&session);
        open_document(&mut guard, &path, "fn main() {}\n".to_string()).expect("the open");
        let mut ready = guard.defer_symbol(&path);

        change_document(&mut guard, &path, "fn main() { println!(); }\n".to_string())
            .expect("the change");

        assert!(ready.try_recv().is_ok(), "didChange woke the symbol waiter");
    }

    /// A file opened and never typed in sends no `didChange` at all. The server's own next frame — a
    /// diagnostic, a progress note — must wake the waiter too, so the re-ask is not the wait's
    /// length but the server's own word that it caught up.
    #[test]
    fn a_server_frame_wakes_a_waiter_no_change_would_reach() {
        let session = session_on_cat();
        let mut guard = lock(&session);
        let mut ready = guard.defer_symbol("/p/src/quiet.cpp");

        guard.wake_deferred_symbols();

        assert!(ready.try_recv().is_ok(), "the server's frame woke it");
        assert!(
            guard.deferred_symbols.is_empty(),
            "the wake took the waiter out of the map"
        );
    }

    /// The honest failure names the server and the file and never repeats the raw code, so nothing
    /// above it can classify the line as "say nothing".
    #[test]
    fn a_given_up_request_reads_as_preparing_not_as_a_code() {
        let line = still_preparing("clangd", "/p/src/main.cpp");
        assert!(line.contains("clangd"), "{line}");
        assert!(line.contains("/p/src/main.cpp"), "{line}");
        assert!(!is_content_modified(&line), "{line}");
        let lowered = line.to_lowercase();
        assert!(!lowered.contains("content modified"), "{line}");
        assert!(!lowered.contains("request cancelled"), "{line}");
    }
}
