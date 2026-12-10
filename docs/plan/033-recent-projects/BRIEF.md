# Recent projects is always empty

## Symptom

The recent-projects list shows nothing, however many projects have been opened. Reported 2026-12-01
by the user: "recent projects always shows nothing".

## What to establish first

- Whether anything ever writes a recent-project entry. A reader with no writer looks exactly like
  this, and so does a writer whose value is dropped on the next launch.
- Where the entry would live: the window session, the user-wide settings, or a store of its own.
  Files have a `recentFiles` list already; projects may have been assumed rather than built.
- Whether the list is read before the state that fills it has loaded, which would empty it on every
  start even when the data is on disk.

Answer those in the report before changing anything.

## Scope

Make the list reflect projects that were actually opened, survive a relaunch, and stay correct when a
project directory no longer exists — an entry pointing at a deleted directory should either be dropped
or marked, not crash the list.

Cap the list at a sensible length and keep the newest first. Do not add a whole recent-projects screen,
do not touch how a project is opened, and do not change the welcome page's other sections.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- `src/` only, plus the Rust side only if the record genuinely belongs there. One file stays under
  200 lines; split rather than trim.
- A store the app already has is used before a new one is invented.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, file-size, unstyled classes;
  Rust changes add `cargo nextest` and `clippy -D warnings`.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- Work in `/Users/jyz/dev/worktrees/quarry/recent-projects` on branch `feat/033-recent-projects`; it is
  already checked out at `origin/main` with `node_modules` symlinked. Never work in the shared checkout.
- Do not start a dev server; if one is genuinely required, record its PID and kill it in the same turn.

## Deliverable

A commit on `feat/033-recent-projects`, tests that fail before the change (an opened project appears;
the entry survives a reload), and a report naming what was missing, the files changed and the gate
output.
