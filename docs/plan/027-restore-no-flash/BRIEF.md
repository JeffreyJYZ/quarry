# Window restore: no flash, and the state a restore should actually bring back

`#253` reopens every window, but its own report named three gaps it left:

1. **Restore runs as a React effect after first paint**, so a restored window paints an empty shell, then
   fills in — and with several windows that flash happens several times.
2. **Terminal processes and split state are not persisted** beyond the panel flag, so a window comes back
   with its terminal panel open but empty.
3. **Tabs read sequentially** — already fixed, listed here so it is not "fixed" twice.

This lane takes 1 and 2, not 3.

## What to do

- **Kill the flash**: the window must not paint the empty shell before its restored state is applied. The
  honest options are (a) create restored windows hidden and show them once their state is in, or (b) hold
  the first paint behind a "restoring" state that is not the empty shell. Pick one, say which, and make
  sure a window that fails to restore is still shown rather than hidden forever.
- **Persist the split**: which panes are open (editor split direction, disassembly pane) and restore it,
  reusing whatever the geometry entry already stores.
- **Terminals**: restoring live processes is out of scope — a shell's output cannot be replayed. What
  must come back is the _shape_: how many terminal tabs, their titles, their working directories, and
  which was active, so a restart gives you the same tabs with fresh shells in the right directories.
  State that explicitly in the PR; do not pretend processes are restored.

## Proof

Tests: a window with split state restores it; N terminal tabs restore with their titles and cwds and
the active index; a restore that throws still shows the window; the first paint does not render the
empty shell (assert on the state the window mounts with, not on timing).

## Rules

- Files: `src/ui/app/**` session and restore paths, `src-tauri/src/windows/**`,
  `src-tauri/src/settings/**`, `src/ui/terminal/**` for the tab metadata, and their tests.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`;
  `rustfmt --edition 2024` per Rust file; Windows-clean.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`, `cargo test`,
  `cargo clippy --all-targets -- -D warnings`. Builds use
  `CARGO_TARGET_DIR=/Users/jyz/dev/monorepos/quarry/src-tauri/target`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 200 words plus red-then-green.
