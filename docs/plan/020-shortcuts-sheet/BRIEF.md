# The shortcuts sheet is "absolutely completely messed up"

Two different failure modes hide behind that sentence, and they need separating before anything is
edited: the sheet may be **wrong** (rows that name a chord which does something else, missing commands,
duplicates) or **broken to look at** (layout, overflow, clipped text, inconsistent columns). Do both.

## Lane A — is every row true?

The sheet is `SHORTCUT_GROUPS` in `src/lib/consts/app.ts`; the menu accelerators live in
`src-tauri/src/menu/mod.rs`; in-app bindings live across `src/ui/**` (keymaps, `useKeybindings`,
per-surface handlers). For **every row in the sheet**:

- does that chord actually do that thing today, in the surface where a user would press it?
- is the row's `menu: true` marker right — i.e. does a native menu item really own that chord?
- are there duplicates: two rows claiming the same chord, or two different features on one chord?
- which real, user-reachable commands are **missing** from the sheet entirely?
- which rows describe something that no longer exists?

Evidence per row: the binding site (file:line) or the menu accelerator. Write the table to
`docs/plan/020-shortcuts-sheet/AUDIT.md`, one line per row: **true / wrong (what it really does) /
stale (gone) / missing**, and fix the wrong and stale ones in `src/lib/consts/app.ts`. A row that is
merely unverifiable without launching the app gets `unverified` with the reason — never "probably fine".

## Lane B — is it readable?

Render the sheet (`Cmd+K`, `Show shortcuts` in the View menu) and judge it as a picture: grouping,
column alignment between chord and description, wrapping of long descriptions, scroll behaviour when
the list is longer than the viewport, contrast of the `menu` marker, spacing between groups, and what it
looks like at the minimum window size (960×600).

Write `docs/plan/020-shortcuts-sheet/LOOK.md` with a screenshot per finding under
`docs/audit/2026-12-01/shortcuts/`, and fix the layout defects you find in the sheet's component and
stylesheet. `browse` is allowed; never move the cursor or synthesize input on his screen; cap each probe
at 15 seconds. If the sheet cannot be rendered without the app, say `unreached` and stop rather than
guessing from CSS.

## Rules

- Lane A: `src/lib/consts/app.ts` and its test. Lane B: the sheet component, its stylesheet and its
  tests. No file shared; report across-lane defects instead of editing them.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`,
  `bun scripts/unstyled-classes.ts` at 0.
- Do not change key bindings themselves — that is a separate change already in flight. Report a binding
  you believe should move, do not move it.
- No push, tag, release, PR or `bun run gate`. Write files as you go; 150 words plus your table.
