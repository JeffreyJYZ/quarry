# Two windows on one project share one language server, and the first to close kills it

Measured by the window-restore audit lane and left open when #253 landed: language-server sessions are
keyed `{kind}::{root}`, so two windows on the same project share one clangd/rust-analyzer. Closing or
reloading either window stops it, and the other window loses hover, definitions and diagnostics with no
message.

Now that every window reopens on launch (#253), this is reachable by simply having the same project open
in two windows — which the Dock's New Window makes easy.

## What to establish first

- Where the session is created, keyed and stopped (`src-tauri/src/lsp/**`, `session.ts` on the JS side).
  Name the function that stops it on window teardown.
- Whether the frontend stops sessions on unmount of the window's shell, and whether it stops _all_
  sessions or only the ones it started.
- Whether a second window's start is a no-op that reuses the session (and so has no reference to it), or
  a genuine second session that replaces the first.

## Fix direction

- **Refcount the session per key**: each window that owns a root holds a reference; the session stops
  when the last reference goes. That is the smallest correct change and keeps one server per project,
  which is what the memory cost of a second clangd argues for.
- If refcounting is wrong because two windows genuinely need independent document state, key sessions by
  window instead — but then say so and accept two servers, with the cost named.
- Never stop a session another window still uses, and never leave one running with no window.
- A window that loses its server because another stopped it must say so, not silently degrade.

## Proof

Tests: two consumers opening the same root get the same session id; stopping one leaves the server
running; stopping the second stops it; a consumer that never opened the root cannot stop it. Drive the
real state object, and assert the child process is actually gone for the last stop — a counter that says
zero while the process lives is the bug again.

## Rules

- Files: `src-tauri/src/lsp/**`, `src/lib/lsp/**`, the window-shell teardown that stops sessions, and
  their tests.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`;
  `rustfmt --edition 2024` per Rust file; Windows-clean.
- `cargo test`, `cargo clippy --all-targets -- -D warnings`, `bun test`, `bun check`,
  `bun scripts/check-file-size.ts`, `bunx biome lint .`. Build with
  `CARGO_TARGET_DIR=/Users/jyz/dev/monorepos/quarry/src-tauri/target` — never a new target dir.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus red-then-green.
