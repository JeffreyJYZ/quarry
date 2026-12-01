# `symbols unavailable: clangd rejected textDocument/documentSymbol` on a freshly opened file

Owner's report, verbatim:

```
symbols unavailable: clangd rejected textDocument/documentSymbol:
{"code":-32801,"message":"Request cancelled because the document was modified"}
```

It appears **randomly when opening a new file**. Code `-32801` is LSP `ContentModified`: the server
answers it when the document changed after the request was issued, so the answer would be stale. It is
a _retryable_ condition, not a failure — a client that shows it to a user is reporting a race as an
error.

## Diagnose before fixing

Confirm the mechanism from the code rather than from this description:

- when the file opens, what order do `didOpen`/`didChange` and the symbol request go out in, and does
  anything else (formatting, watching, a second consumer like the breadcrumb or the File Structure
  panel) request symbols at the same moment?
- is the race self-inflicted — a `didChange` sent with the same text right after `didOpen`, or a
  full-document sync fired by a no-op edit — or genuinely clangd deciding mid-request?
- do the breadcrumb and the File Structure popup both ask, so two requests race one document?

## What a correct client does with `-32801`

- **Never surface it.** Neither the breadcrumb nor the popup nor a notice should show it.
- **Retry once**, after the document state has settled, and only for a request the user is waiting on
  (open breadcrumb, opened popup). A retry that lands inside the same race is dropped, not looped.
- Any _other_ LSP error keeps today's behaviour: the message the server gave, because that one is real.
- Add a bounded retry (at most one or two attempts, no timer storm), and a test that a
  `-32801` answer produces no visible notice and a second request follows.

If diagnosis shows the race is self-inflicted, fix the cause (do not send a redundant `didChange`, or
wait for `didOpen` to be answered) and keep the retry as a safety net — say which of the two you did and
why.

## Rules

- Files: `src-tauri/src/lsp/**`, `src/lib/lsp/**`, `src/lib/project/api/lsp*.ts`,
  `src/ui/breadcrumb/**`, `src/ui/structure/**` and their tests. Do not touch the editor, the debugger,
  or the release/notes work.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `rustfmt --edition 2024` on each touched Rust file, and Rust must stay Windows-clean.
- Verify: `cargo test`, `cargo clippy --all-targets -- -D warnings`, `bun test`, `bun check`,
  `bun scripts/check-file-size.ts`, `bunx biome lint .`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus red-then-green.
