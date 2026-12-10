# A case-only rename does nothing, and the Explorer keeps the old case

## Symptom

Renaming a file so that only its case changes — `readme.md` → `README.md`, `Foo.h` → `foo.h` — does
not take effect, and the Explorer keeps showing the old case afterwards. Reported 2026-12-01 by the
user: "renaming a file's case isnt supported apparently", then "the file explorer shld show the actual
case".

## What to establish first

- What the rename actually does on this machine. macOS APFS is case-insensitive by default, so a rename
  whose only difference is case can resolve to the same directory entry and be a no-op, or fail with
  "already exists" depending on the call.
- Whether the failure is the rename itself, the refresh after it, or both: a rename that succeeds but
  leaves a stale name in the tree looks identical to the user.
- Whether the Explorer's rows come from a cached listing or from a fresh read of the directory.

Prove each with a real filesystem, not a mock: a temp directory, an actual file, an actual rename.

## Scope

A case-only rename must work, and the row must show the name that is on disk. Do not change the rename
UI, do not change how other renames work, and do not add a general "refresh everything" pass.

The usual fix is a two-step rename through a temporary name, but establish which step fails here before
choosing it — a fix for the wrong step leaves the bug in place.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- The rename lives on the Rust side; keep it under `src-tauri/src` and keep files under 200 lines.
- A test that proves the behaviour must use a real temporary directory and a real file, and must pass
  on a case-insensitive volume — this machine is one, so the test proves the actual condition.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, file-size, unstyled classes;
  Rust changes add `cargo nextest` and `clippy -D warnings`.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- Work in `/Users/jyz/dev/worktrees/quarry/rename-case` on `fix/034-case-rename`; it is checked out at
  `origin/main` with `node_modules` symlinked. Never work in the shared checkout.
- Do not start a dev server.

## Deliverable

A commit on `fix/034-case-rename`, tests that fail before the change (the rename lands, the row shows
the new case), and a report saying which step was broken, the files changed and the gate output.
