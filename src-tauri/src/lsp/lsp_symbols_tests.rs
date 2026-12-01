#![allow(unused_imports)]

//! The popup's real path, end to end: open a document, ask for its symbols, read what the server
//! says.
//!
//! Every earlier test asserted on the retry bookkeeping — a waiter woken, a message sent — and
//! passed while the feature showed nothing, because none of them ever put a `documentSymbol` answer
//! through `lsp_symbols`. These do, against a scripted server on a real pipe (`scripted_server.rs`),
//! so the answer crosses the pending map, the wake and the parser the app uses.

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
mod tests_real_path {
    use super::super::scripted_server::tests_scripted_server::{Answers, session_answering};
    use super::super::tests_document_sync::file_holding;
    use super::*;

    /// The defect itself: a file opened and never typed in. The first ask is cancelled and no
    /// `didChange` will ever arrive, so the re-ask can only be reached if the server's own frame
    /// wakes it. Before the fix this returned the `-32801` text, which the UI hides, and the popup
    /// stayed empty with nothing on screen.
    #[test]
    fn an_opened_file_gets_symbols_without_a_change() {
        let path = file_holding("real-untyped.rs", "fn main() {}\n");
        let session = session_answering(&path, Answers::AfterOneCancel);

        let symbols = tauri::async_runtime::block_on(symbols_on(&session, &path))
            .expect("the re-ask answers");

        let names: Vec<&str> = symbols.iter().map(|symbol| symbol.name.as_str()).collect();
        assert_eq!(names, vec!["main", "greet"], "both levels arrive");
        assert_eq!(symbols[1].depth, 1, "the child keeps its depth");
        assert_eq!(symbols[0].range.end.line, 8, "the server's range arrives");
    }

    /// The other half of the same defect: the popup and the breadcrumb both ask for one file. The
    /// old code let only the first waiter exist, so the second was handed the raw error and stayed
    /// empty even after the first recovered.
    #[test]
    fn two_surfaces_asking_at_once_both_get_symbols() {
        let path = file_holding("real-two.rs", "fn main() {}\n");
        let session = session_answering(&path, Answers::AfterOneCancel);

        let (first, second) = std::thread::scope(|scope| {
            let popup = scope.spawn(|| tauri::async_runtime::block_on(symbols_on(&session, &path)));
            let bread = scope.spawn(|| tauri::async_runtime::block_on(symbols_on(&session, &path)));
            (
                popup.join().expect("popup thread"),
                bread.join().expect("breadcrumb thread"),
            )
        });

        for (who, outcome) in [("popup", first), ("breadcrumb", second)] {
            let symbols = outcome.unwrap_or_else(|error| panic!("{who} got no symbols: {error}"));
            assert_eq!(
                symbols
                    .iter()
                    .map(|symbol| symbol.name.as_str())
                    .collect::<Vec<_>>(),
                vec!["main", "greet"],
                "{who}"
            );
        }
    }

    /// An empty list is the server's answer, not a failure: the caller must be able to say so, which
    /// is what separates "this file has no symbols" from "the ask failed". Both used to read as an
    /// empty panel, and that is why the defect took three attempts.
    #[test]
    fn an_empty_answer_is_an_answer_not_a_failure() {
        let path = file_holding("real-empty.cpp", "int main() { return 0; }\n");
        let session = session_answering(&path, Answers::Empty);

        let symbols = tauri::async_runtime::block_on(symbols_on(&session, &path))
            .expect("an empty list is a success");

        assert!(symbols.is_empty(), "the answer was empty");
    }

    /// The bound is a settle wait, not a failure: a server that keeps cancelling still gets the
    /// re-ask, and the caller then receives a line the user can read instead of a code the UI is
    /// told to swallow.
    #[test]
    fn a_server_that_keeps_cancelling_ends_with_a_readable_failure() {
        let path = file_holding("real-silent.rs", "fn main() {}\n");
        let session = session_answering(&path, Answers::Never);

        let error =
            tauri::async_runtime::block_on(symbols_on(&session, &path)).expect_err("no answer");

        assert!(error.contains("still preparing"), "{error}");
        assert!(
            error.contains("scripted-lsp"),
            "it names the server: {error}"
        );
        assert!(!is_content_modified(&error), "no raw code: {error}");
        // The line must also be one the UI shows: classifySymbolFailure's silent rules would have
        // turned it back into a blank surface, which was the original defect.
        let lowered = error.to_lowercase();
        for swallowed in ["content", "modified", "cancelled", "-3280"] {
            assert!(
                !lowered.contains(swallowed),
                "{swallowed} hides it: {error}"
            );
        }
    }
}
