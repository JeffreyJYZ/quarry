# Only one window reopens after a restart

Owner: _"when restarting after updating it doesn't open all prev open windows, only 1. Zed opens all of
them."_

quarry is one process with several windows since `alpha.102` (File ▸ New Window, the palette row, the
Dock item). The app restores _one_ window's session — project, tabs, panels — and forgetting the others
means an update silently closes work the user had open.

## What to build

- **Persist the set of windows, not one.** Whatever mechanism stores the single window's session today
  (`src/ui/app/sessionSettings.ts`, `useSessionPersistence`, and the Rust side that writes it) becomes a
  list keyed per window, holding each window's own project root, open tabs, active tab, panel layout
  and geometry (position, size, maximised state).
- **Reopen them all at launch**, in a stable order, each restoring its own state. A window whose project
  no longer exists opens with that project skipped and says so in its own window — never silently shows
  a different project.
- **This applies to every launch, not just an update**: quitting and reopening from the Dock, a
  self-update restart, and a reboot must all come back with the same set of windows. There is no
  "normal launch" that is allowed to restore less than an update does, and no reason to special-case
  which kind of start it was.
- **The single-window case must behave exactly as it does today** — that is the overwhelmingly common
  case and it must not regress while adding the list.
- **Backward compatibility**: an existing single-window session file must still load, as one window in
  the new list. Do not require a migration step; parse both shapes. This is the repo's own rule for
  configs it already wrote.
- **A window closed by the user stays closed** — the list is the set of windows alive at quit, not
  every window ever opened.

## Diagnose first

Read how the session is written and read today and say, in the PR body, what actually happens now: is it
one file overwritten by each window, or one window's state only because only `main` ever writes? That
distinction decides whether this is a storage schema change or a bug where other windows overwrite each
other. Do not assume the schema needs changing before checking.

## Proof

Tests: two windows with different projects persist and both restore; a legacy single-window file loads
as one window; a window whose root was deleted restores without it and says why; closing a window
removes it from the persisted set. Rust side gets a round-trip test on whatever file format is chosen.

## Rules

- Files: `src/ui/app/sessionSettings.ts`, `useSessionPersistence.ts` and their neighbours, plus
  `src-tauri/src/settings/**` for the stored shape, and `src-tauri/src/windows/**` for reopening.
  Nothing in the editor or the LSP.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`;
  `rustfmt --edition 2024` per Rust file; Windows-clean.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`, `cargo test`,
  `cargo clippy --all-targets -- -D warnings`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 200 words plus red-then-green.
