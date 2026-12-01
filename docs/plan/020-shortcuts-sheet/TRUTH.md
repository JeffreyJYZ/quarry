# Verifying the shortcut sheet, in two halves

The sheet is `SHORTCUT_GROUPS` in `src/lib/consts/app.ts` (66 rows after `#256`). For every row: does
that chord actually do that thing today, in the surface a user would press it? Is the `menu: true` marker
right, i.e. does a native menu item really own that chord? Are there duplicates? What real command is
missing?

Evidence per row is the binding site (`file:line`) or the menu accelerator in `src-tauri/src/menu/mod.rs`.
Verdicts: **true / wrong (what it really does) / stale (gone) / missing / unverified (why)**.

## Halves — do not drift into the other

- **A** — the `Project`, `Editing` and `Editor` groups.
- **B** — the `Navigation`, `Build and run`, `Debug`, `Panels` and `View` groups.

## Output, and the rule that kept killing this lane

**Write the table to your file as you go — never into the reply.** Two previous attempts died because
the whole table was emitted as message text and hit the output limit twice.

- A writes `docs/plan/020-shortcuts-sheet/AUDIT-A.md`.
- B writes `docs/plan/020-shortcuts-sheet/AUDIT-B.md`.
- Final message: the counts only — `N rows, X true, Y wrong, Z stale, W missing, V unverified`, one line
  naming each wrong or stale row and the fix you made, nothing else.

Fix the wrong and stale rows **in your own half only** — the sheet is one file, so A edits the top three
groups and B edits the rest. Neither touches the other's groups.

Do not move a key binding: `Cmd+`` → `Cmd+\` already happened in `#245`-era work, and chord redesign is
out of scope.

## Rules

- Files: `src/lib/consts/app.ts` (your half's rows only) and its test.
- No file over 200 lines; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
