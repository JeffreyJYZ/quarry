# Problems only ever shows the file you are looking at

## Symptom

Opening a file shows that file's errors in Problems, and nothing else. Other files that have errors —
including files open in their own tabs — are absent, so the panel reads as if the rest of the project
is clean.

Reported 2026-12-01 by the user: "when i go to a file it only shows that file's errors. not the other
files, they are exempt from everything".

## What to establish first

- Where the panel gets its rows: the active buffer only, or a store keyed by file.
- Whether diagnostics for a non-active file already exist in the app — the Explorer shows per-file
  counts, so they may well be held already and merely filtered out of this view.
- What happens to a file's rows when it is closed, when it changes, and when a server republishes.
  A row must never outlive the answer it came from.

Say which of these you found before changing anything; the shape of the fix depends on it.

## Scope

Every diagnostic the app already holds belongs in the list, whichever file is active. This is not a
whole-project scan: do not open files to ask a server for them, do not add a background indexer, and
do not change what the language servers are sent.

If some files have no diagnostics because nothing ever asked about them, that is a different problem —
report it as such, with what it would cost, rather than solving it here.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- `src/` only. Logic is `src/lib`, rendering is `src/ui`; a stylesheet over 200 lines is split with
  `bun scripts/split-css.ts`.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, file-size, unstyled classes.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- One tree. No worktree.

## Deliverable

A commit on a branch off `origin/main`, tests that fail before the fix (a second file's row appears;
a closed file's rows disappear), and a report naming the cause, the files changed and the gate output.
