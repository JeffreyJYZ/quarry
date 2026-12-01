# Settings and debugger panes: the audit's defects

## Source

`docs/audit/2026-12-01/DEBUG-SETTINGS.md` — eight findings from a real render at 1360 and 960 wide.
The three that must be fixed here, worst first:

1. **Settings field placeholders** use the browser grey `rgb(117, 117, 117)` — 3.62:1 on the field,
   under AA — while the search box on the same page already uses `--muted` at 0.7.
2. **Debugger empty-state sentences** clip (`nowrap` + ellipsis) with no `title`, so the rest of the
   sentence cannot be read at all.
3. **At 960×600 the Variables column collapses to 142 px** while Frames (260) and Breakpoints (240)
   keep their pixel widths.

Then, as time allows and only if each is real when re-measured:

4. The Breakpoints header carries no count while the other three columns do.
5. The watch-points block is clipped at the dock edge (scrollHeight 119 vs clientHeight 80).
6. A zero-result settings search leaves the tab's lead paragraph and collapses the dialog
   720 → 199 px.
7. The PANELS row prints four unlabelled numbers that the hint then repeats.
8. Disabled IMPORT / CLEAR keep an enabled border and a lighter background.

Re-measure each before changing it: the audit was written from a render, and a finding that no longer
reproduces is not a finding. Say so for any you drop.

## Constraint

Visual and layout defects only. Do not touch the badge component or the badge styles — another lane
owns those right now — and do not change what any of these controls do.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- `src/` only. Layout is `src/ui`, logic is `src/lib`; a stylesheet is split with
  `bun scripts/split-css.ts` when it passes 200 lines.
- Colour comes from the theme's tokens. A literal that only works on one theme is the bug.
- `bun run scripts/unstyled-classes.ts` must stay at 0.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, file-size, unstyled classes.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- One tree. No worktree.

## Deliverable

A commit on a branch off `origin/main`, one test per defect that can be pinned without pixels, and a
report saying which of the eight reproduce, which were fixed, which were dropped and why.
