# Editable keybindings from the shortcuts page

The owner's requirement: the shortcuts page should let you **change** a binding, not just read it.

## The constraint that has to be designed around, not hidden

The sheet's rows come in two kinds, and only one kind is editable in the webview:

- **App-owned chords** — bindings in `src/ui/**` and `src/lib/editor/**` (editor keymap, shell
  handlers). Rebindable: the app reads the chord at runtime.
- **Menu accelerators** — rows marked `menu: true`, owned by `src-tauri/src/menu/mod.rs`. AppKit
  consumes those before the webview, so a rebind requires rebuilding the native menu at runtime
  (`set_menu`). That is possible, but it is a different mechanism, and a half-implementation that
  writes the setting and never rebuilds the menu is exactly the "looks saved, does nothing" bug.

Decide and state which of these you did:

- **A. App-owned chords only.** Menu rows render their chord as read-only, with a short reason
  ("owned by the menu bar"), and the page never offers an editor for them. Honest, smaller, shippable.
- **B. Both.** Menu rows are editable too, and saving rebuilds the native menu. Bigger, and it must
  rebuild in every open window, not just the one that saved.

Prefer **A** unless B costs almost nothing; say which and why in the PR.

## Behaviour

- Each editable row has an edit affordance (click the chord). While capturing, the next chord typed is
  recorded; `Escape` cancels; `Backspace`/`Delete` on its own clears back to unbound with a visible
  "Unbound".
- **Conflict detection**: a chord already used by another command is refused with the conflicting
  command named, not silently stolen. Decide whether single-key chords are allowed at all (safe answer:
  only with a modifier), and enforce it with a message.
- **Reset**: per row "Reset" and a page-level "Restore all defaults".
- Changes apply **without a restart** and persist per user (not per project), in the existing settings
  store — add a typed key to `SETTINGS_KEYS` so a malformed value cannot wipe the file, and parse the
  old absent value as "all defaults".
- The macOS system chords are not rebindable and must not be offered: `Cmd+``, `Cmd+Tab`, `Cmd+Space`,
`Cmd+Q`, `Cmd+W`. Say so in the UI.
- Browser/OS-reserved collisions beyond that are the user's choice; warn, do not block.

## Proof

Tests: rebinding a command makes the new chord fire and the old one inert; a conflicting chord is
refused with the other command named; Escape cancels without writing; Backspace leaves the row Unbound
and the command inert; Reset restores the documented default; a settings file with no keybindings block
loads as defaults; a malformed block does not wipe other settings. Drive the real sheet component and
the real keymap lookup, not a mock of them.

## Rules

- Files: the shortcuts sheet component and stylesheet, `src/lib/consts/app.ts` (defaults only — do not
  move a binding), the settings model on both sides (`src/lib/settings/**`,
  `src-tauri/src/settings/**`), the keymap lookup, and their tests. Nothing in `src-tauri/src/menu/**`
  unless you chose route B.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`;
  `rustfmt --edition 2024` per Rust file; Windows-clean.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`,
  `bun scripts/unstyled-classes.ts` at 0; `cargo test` and `cargo clippy --all-targets -- -D warnings`
  if Rust changed.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 200 words plus red-then-green.
