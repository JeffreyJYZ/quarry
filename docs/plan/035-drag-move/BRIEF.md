# Dragging a file onto a folder does not move it

## Symptom

Dragging a file row in the Explorer onto a folder row does nothing. Reported 2026-12-01 by the user:
"and i cant drag a file to a new dir".

## What to establish first

- Whether the drag is implemented at all: does a file row carry `draggable`, does a folder row accept a
  drop, and is there a drop handler anywhere?
- If a handler exists, where it stops: the event, the move command, or the refresh afterwards.
- Whether a move command exists on the Rust side (`fs::rename` or similar) that the UI can call.

Say which of these is missing before writing anything; "nothing happens" has three different causes and
they need different fixes.

## Scope

Dragging a file onto a folder row moves it into that folder. Also:

- dropping onto a folder must never move a folder into itself or into its own descendant;
- the target folder must refuse a drop that would overwrite an existing entry, and say so;
- the tree shows the file in its new place afterwards, and the open tab's path follows the move or the
  buffer is closed with the file — a tab still pointing at the old path is data loss on save;
- dropping outside any folder row does nothing.

Do not add multi-select drag, do not add drag from outside the app window, and do not change what a
click does.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- Keep files under 200 lines; split rather than trim. `src/` only, Rust under `src-tauri/src`.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, file-size, unstyled classes;
  Rust changes add `cargo nextest` and `clippy -D warnings`.
- A test that moves a file uses a real temporary directory, not a mock of the filesystem.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- Work in `/Users/jyz/dev/worktrees/quarry/drag-move` on `feat/035-drag-move`; it is checked out at
  `origin/main` with `node_modules` symlinked. Never work in the shared checkout.
- Do not start a dev server.

## Deliverable

A commit on `feat/035-drag-move`, tests that fail before the change (a drop moves the file; a folder
into itself is refused; a tab follows its file), and a report naming what was missing, the files
changed and the gate output.
