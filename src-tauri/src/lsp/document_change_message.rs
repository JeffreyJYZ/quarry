//! The `didChange` frame for one document, split out so `document_sync.rs` stays under the file cap.
//!
//! Incremental where only a tail moved and full-document otherwise. Both forms are computed here
//! from the two texts, so `change_document` never has to know which one it is sending.

#![allow(unused_imports)]

pub use serde_json::{Value, json};

use super::*;

/// One `didChange`, incremental where only a tail moved and full-document otherwise.
pub fn change_message(path: &str, version: u32, old_text: &str, text: &str) -> Value {
    let Some(range) = incremental_range(old_text, text) else {
        return notification(
            "textDocument/didChange",
            json!({
                "textDocument": { "uri": path_to_uri(path), "version": version },
                "contentChanges": [{ "text": text }],
            }),
        );
    };

    // replacement text is the tail of `new` from the first differing utf-16 position
    let new_text = replaced_tail(old_text, text);
    notification(
        "textDocument/didChange",
        json!({
            "textDocument": { "uri": path_to_uri(path), "version": version },
            "contentChanges": [{ "range": range, "text": new_text }],
        }),
    )
}

/// The tail of `text` from the first position where it stops matching `old_text`.
fn replaced_tail(old_text: &str, text: &str) -> String {
    let old_u: Vec<u16> = old_text.encode_utf16().collect();
    let new_u: Vec<u16> = text.encode_utf16().collect();
    let mut p = 0usize;
    while p < old_u.len() && p < new_u.len() && old_u[p] == new_u[p] {
        p += 1;
    }
    String::from_utf16_lossy(&new_u[p..])
}
