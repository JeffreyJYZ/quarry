# The in-file find bar (Cmd+F) — same treatment as the palette

The palette's find/replace was audited and fixed in `#254`. The **in-file** bar is a separate surface —
`src/ui/editor/surface/SearchBar.tsx` and `src/ui/editor/useEditorSearch.ts` — and has never had that
pass. Given the owner's report that "the entire find and replace experience is broken", it gets the same
treatment: measure every stage, then fix what is broken.

## Measure first, one line each

- `Cmd+F` opens the bar with the caret's word, if that is the intended behaviour — say what it actually
  does.
- typing updates matches live; the match count is right; the current match is distinguishable.
- `Enter` / `Shift+Enter` move to next / previous, wrapping at the ends.
- `Escape` returns focus to the editor at the right place.
- the replace row: does it exist, does it replace one, does replace-all work, does it respect case and
  whole-word toggles.
- a match that is off-screen scrolls into view.
- the bar over a very long line, and over a file with thousands of matches, does not hang.
- an empty query clears highlights instead of matching everything.

Report as works / broken / untested with file:line, then fix the broken ones.

## Constraints that bit the palette

- **Case handling must agree with the writer**: `#254` introduced `smartCaseInsensitive`; if this bar
  has its own case logic, it is a second interpretation and will disagree.
- **Do not swallow a regex error**: an invalid pattern must say so, not silently match nothing.
- Highlights must be clamped to the live document — `#249` was a crash from an unclamped range on an
  emptied buffer, and the same rule applies here.

## Rules

- Files: `src/ui/editor/surface/**`, `src/ui/editor/useEditorSearch.ts`, `src/lib/editor/**` search
  helpers, and their tests. Do not touch `src/ui/search/**` (the palette) or `src-tauri/**`.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`,
  `bun scripts/unstyled-classes.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus the table and red-then-green.
