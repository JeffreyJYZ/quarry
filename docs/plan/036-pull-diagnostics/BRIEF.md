# Project-wide diagnostics, asked for rather than waited for

## Context

`#274` stopped the app throwing away rows for a file you are not looking at. What remains: a file that
was never opened has no diagnostics at all, because document sync keeps only the active buffer open and
clangd only publishes for what it holds.

The user has chosen the pull path over opening every file: ask the server about each project file
instead of feeding it documents.

## What to establish first, against a real server

- Which pull request this clangd build actually answers: `textDocument/diagnostic` per file, and whether
  it answers at all for a file that was never opened, or only for one it has parsed.
- What it costs: time per file and total on the repo's own C++ fixture project, measured with the
  existing probe scripts (`scripts/lsp-*.ts`) rather than estimated.
- Whether the answer is a full report or an unchanged-chunk reply, and what has to be sent back for the
  next ask.

Write those numbers down before designing anything. If clangd does not answer for unopened files, say
so with the exchange and stop — do not build a poller that returns empty.

## Scope

- Ask only for files the project actually contains, of the extensions the server serves, bounded in
  concurrency and total, never under a build directory, `target/`, `node_modules/` or `.git`.
- Rows land in the same store the pushed diagnostics use, so the Problems list, the Explorer counts and
  every filter keep working unchanged.
- A file that is edited drops its pulled rows until the new answer arrives; a closed file's rows follow
  the same rule `#274` set.
- The first pass runs once per project open, not on a timer. A refresh happens when the user asks for it
  or when a file changes.
- If the pull path stalls or errors, the pushed rows must keep working — this is an addition, never a
  replacement.

Do not change the Problems UI, do not open documents to manufacture a publish, and do not add an
indexer of quarry's own.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- Keep files under 200 lines; split rather than trim. `src/` for the frontend, `src-tauri/src` for the
  transport, and a new module directory rather than a large file.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, file-size, unstyled classes;
  Rust changes add `cargo nextest` and `clippy -D warnings`.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- Work in `/Users/jyz/dev/worktrees/quarry/pull-diagnostics` on `feat/036-pull-diagnostics`; it is
  checked out at `origin/main` with `node_modules` symlinked. Never work in the shared checkout.
- Do not start a dev server. If a probe needs a server, record its PID and kill it in the same turn.

## Deliverable

A commit on `feat/036-pull-diagnostics`, the measured exchange that proves what clangd answers, tests
that fail before the change (a never-opened file's row appears; an edit drops it until re-answered), and
a report with the timings, the files changed and the gate output.
