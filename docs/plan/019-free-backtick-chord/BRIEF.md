# Free `Cmd+`` so macOS can cycle this app's windows

quarry swallowed the system chord. `src/ui/app/useSplitKey.ts` listens on capture for `Cmd+`` and calls
`preventDefault()`, so the AppKit "cycle through the app's windows" gesture never reaches the system —
and since `alpha.102`the app has had several windows to cycle.`src/lib/consts/app.ts`documents the
same chord as`Split editor right`.

## What to do

**Lane A — the in-app binding (editor/split half)**

- Delete the `Cmd+`` handler entirely. Do not keep a fallback that still calls `preventDefault`on it:
the point is that the chord reaches the OS. Delete`useSplitKey.ts` and its test, or reduce it to a
  pure "is the split chord" helper if something still needs it — say which.
- Reassign **Split editor right** to a chord the app already treats as free. `Cmd+\` is the editor
  convention and is not claimed today (`Cmd+Shift+\` is "jump to matching bracket", so plain `Cmd+\` is
  distinct). If `Cmd+\` conflicts in the same handler, pick `Cmd+Alt+\` and say why.
- Update the shortcut sheet row in `src/lib/consts/app.ts` so it matches the new chord, and keep the
  existing test that pins the sheet against the real binding.
- The `useSplitKey.test.ts` guard that pinned the three sources together must be **replaced, not
  deleted**: a new test asserting that **no in-app handler claims `Cmd+`` any more**, so this cannot
  silently come back. That regression test is the deliverable.

**Lane B — the native menu (so cycling actually exists)**

- `Cmd+`` only works if AppKit has a Window menu with the standard window items. `menu/mod.rs`builds a`Window` submenu with Minimize, Zoom and Reveal active file — check whether macOS's own
"Cycle Through Windows" / "Bring All to Front" are reachable from it, and add the predefined items
(`PredefinedMenuItem::bring_all_to_front` and whatever the crate exposes for cycling) if they are not.
- Do not put an accelerator on the cycle item — AppKit owns `Cmd+``; a menu accelerator would take it
  back and reproduce the bug.
- Test: read the shipped menu source and assert the window submenu contains the standard window items
  and that no item carries `CmdOrCtrl+\`` as its accelerator.

## Rules

- Lane A owns `src/ui/app/useSplitKey*`, `src/lib/consts/app.ts`, `src/ui/app/*split*` and the shortcut
  sheet test. Lane B owns `src-tauri/src/menu/**` and its test. **No file is shared** — if you need a
  change in the other's file, report it instead.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`;
  `rustfmt --edition 2024` per Rust file.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`; lane B also
  `cargo test`, `cargo clippy --all-targets -- -D warnings`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus red-then-green.
