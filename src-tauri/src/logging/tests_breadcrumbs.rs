//! What the symbol breadcrumbs put in the log, read back off a real sink.
//!
//! The brief's whole diagnosis depended on a log that said nothing: `rg -n symbol quarry.log`
//! returned no line at all, so "the panel is empty" could not be told apart from "the request never
//! ran". These tests pin the three lines a symbol ask can now leave — an answer (zero included), a
//! failure, and a re-announcement — so a future change cannot take the evidence away again.
//!
//! One test writes all three and reads them back by content: the sink is process-wide, so a second
//! test would append into the same file and neither could claim a line position.

use std::path::PathBuf;

use super::breadcrumbs;

/// A scratch log the process sink writes to, unique to this test run.
fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("quarry-log-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("the scratch directory");
    dir.join(name)
}

/// The last line a breadcrumb wrote, matched by a phrase it alone carries.
fn line_with<'a>(text: &'a str, needle: &str) -> &'a str {
    text.lines()
        .find(|line| line.contains(needle))
        .unwrap_or_else(|| panic!("no line contained {needle:?} in:\n{text}"))
}

#[test]
fn every_symbol_outcome_leaves_a_line_of_its_own() {
    let path = scratch("symbols.log");
    let log = super::global::install_at(path.clone());

    breadcrumbs::lsp_symbols_answered("/p/src/main.cpp", 2);
    breadcrumbs::lsp_symbols_answered("/p/src/empty.cpp", 0);
    breadcrumbs::lsp_symbols_failed("/p/src/broken.cpp", "clangd is still preparing it");
    breadcrumbs::lsp_document_reannounced("/p/src/stale.cpp");

    let text = std::fs::read_to_string(&log).unwrap_or_default();

    let answered = line_with(&text, "/p/src/main.cpp");
    assert!(answered.contains("INFO [lsp]"), "{answered}");
    assert!(answered.contains("documentSymbol answered"), "{answered}");
    assert!(answered.contains("2 symbols"), "{answered}");

    // Zero is an answer, and the one line that proves the request reached the server at all.
    let empty = line_with(&text, "/p/src/empty.cpp");
    assert!(empty.contains("0 symbols"), "{empty}");
    assert!(!empty.contains("gave up"), "{empty}");

    let failed = line_with(&text, "/p/src/broken.cpp");
    assert!(failed.contains("ERROR [lsp]"), "{failed}");
    assert!(failed.contains("documentSymbol gave up"), "{failed}");

    let reannounced = line_with(&text, "/p/src/stale.cpp");
    assert!(
        reannounced.contains("re-announcing it from disk"),
        "{reannounced}"
    );
}
