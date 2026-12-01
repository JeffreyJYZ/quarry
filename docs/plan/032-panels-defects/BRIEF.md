# Panels: the audit's defects

## Source

`docs/audit/2026-12-01/PANELS.md` — fifteen defects from a headless render at 1360 and 960, with 22
screenshots beside it in `docs/audit/2026-12-01/panels/`. Read the report; it names each one with the
measurement that shows it.

The ones that must be fixed here, worst first:

1. **MEMORY's "FOLLOW FRAME" label** spills outside its own button.
2. **File Structure** opens bottom-left, clipped by the window edge, with a ~150 px filter field.
3. **MEMORY's address placeholder** truncates mid-word.
4. **TESTS' "NOT RUN" chip** wraps.
5. **PROBLEMS' badge** counts errors while its sibling badges count rows — one number, two meanings.
6. **Terminal tabs** carry duplicate, indistinguishable labels, and the toolbar glyphs are nearly
   invisible.

Then, as time allows and only if each still reproduces: RUN's empty state drawn as an input box, and
anything else the report lists that is a layout or legibility defect rather than a product decision.

## Method

The audit was a capture-only shim, so re-measure anything you fix. A finding that no longer reproduces
is not a finding — say so and move on.

## Constraint

Layout and legibility only. Do not change what a panel does, do not add or remove a control, and do not
touch the settings page, the dock's column widths, the Problems list's aggregation or the badge
component — other lanes own those.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- `src/` only. Layout is `src/ui`; a stylesheet over 200 lines is split with `bun scripts/split-css.ts`.
  Colour comes from the theme tokens; a literal that works on one theme only is the bug.
- `bun run scripts/unstyled-classes.ts` must stay at 0.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, file-size, unstyled classes.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- One tree. No worktree.

## Deliverable

A commit on a branch off `origin/main`, a test per defect that can be pinned without pixels, and a
report saying which of the fifteen reproduce, which were fixed, which were dropped and why.
