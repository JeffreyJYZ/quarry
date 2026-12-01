# Find/replace: the two controls that were never built

`#254` fixed the palette's real defects and named two gaps rather than hiding them:

1. **Replace-one does not exist in the palette.** Only Replace all is wired, so a user who wants to
   change one hit has to edit by hand. The editor's own replace-one exists on a different path
   (`useEditorSearch.ts`) and is not connected to the palette.
2. **Globs have no control.** The backend honours include/exclude patterns and the palette cannot set
   one, so the filter is unreachable.

## What to build

- **Replace one, per result row**: a control on each row that replaces that single occurrence, then
  refreshes the remaining rows so the replaced one disappears. It must respect the same smart-case rule
  the writer uses — the same `smartCaseInsensitive` model from `#254`, not a second interpretation.
- **Replace in this file**: a row-level action replacing every hit in that one file, alongside the
  existing Replace all.
- **Globs**: a control that takes an include pattern and an exclude pattern, shows what is active, and
  is cleared in one action. Wire it to whatever the backend already accepts; do not add a second
  filter implementation in the frontend.
- After any of these, the same post-replace reload `#254` added must run, or the file goes stale again.

## Proof

DOM tests per control: replace-one replaces exactly one occurrence and the row disappears; replace in
file leaves other files alone; a glob narrows the results and clearing it restores them; every path runs
the reload. Drive the real components and a temp directory — not mocks — because the stale-buffer bug
came from exactly that seam.

## Rules

- Files: `src/ui/search/**` and its tests; `src/lib/search/**` where the model lives. Nothing in
  `src-tauri/**` — the backend already supports all three.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`;
  `bun scripts/unstyled-classes.ts` must print 0.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus red-then-green.
