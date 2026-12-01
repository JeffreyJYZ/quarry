# `-32801` is gone, but symbols are still unavailable

Report after `alpha.109`: the error message no longer appears, **the feature still does not work** —
the File Structure popup (and the breadcrumb) come up empty on a freshly opened C/C++ or Rust file.

This is the precise failure mode a silence fix predicts: the code `-32801` was hidden and the request
re-asked once, but the answer never arrives, or it arrives for a document the caller discards. Hiding
an error is not a fix; **the symbol list must actually populate**.

## Diagnose from the code, then say which of these it is

1. **The re-ask never fires.** `symbol_retry.rs` wakes on `change_document`. If the user opens a file
   and types nothing, no `didChange` is ever sent, so the deferred request waits forever. That would
   make "empty panel on open" the normal case, not an edge case.
2. **The re-ask fires but the answer is dropped** — a waiter keyed differently from the document the
   answer is filed under, or the 2s ceiling expiring before the server answers on a cold clangd.
3. **`ensure_open` reuse broke the first request** — if `open_document` now returns early when a
   document is already open, but the editor's own `didOpen` had not yet reached the server, the
   request is sent against a document the server has never seen; clangd then answers an error that is
   not `-32801`, which is now classified `silent` or swallowed.
4. **The consumer gives up before the retry** — the UI awaits once and renders "no symbols" while the
   deferred answer lands later with nowhere to go.

Report the mechanism with file:line before changing anything, and quote the log line or test that
proves it. If the log is empty at that moment, the log is missing a breadcrumb — say so.

## What a correct fix looks like

- **A symbol request made on open must get an answer without requiring the user to type.** Whatever the
  deferral does today, an open file must end with either symbols or an honest, visible failure — after
  a bounded wait, not indefinitely.
- **Keep the race fix**: no second `didOpen`, no immediate retry loop, and `-32801` still not shown.
- **Do not paper over it with a longer timeout.** If the deferral is the problem, the deferral is what
  changes.
- The File Structure popup and breadcrumb must both show symbols after opening a real C++ file — prove
  it with a test that drives the same path (open document → request symbols → server answers) rather
  than by asserting on the retry bookkeeping alone. The existing tests passed while the feature was
  broken, which is the more important defect to fix here.

## Rules

- Files: `src-tauri/src/lsp/**`, `src/lib/lsp/**`, `src/ui/structure/**`, `src/ui/breadcrumb/**` and
  their tests. Nothing in `scripts/**`, `src-tauri/src/search/**` or the release tooling.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `rustfmt --edition 2024` per touched Rust file; Windows-clean.
- `cargo test`, `cargo clippy --all-targets -- -D warnings`, `bun test`, `bun check`,
  `bun scripts/check-file-size.ts`, `bunx biome lint .`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 200 words plus the red-then-green output.
