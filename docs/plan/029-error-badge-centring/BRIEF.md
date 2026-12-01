# The count inside the error badge is off-centre

## Symptom

A red circular badge that carries a problem count — the crop the user sent shows `8` beside a filled
red circle — does not have its digit centred in the circle.

Reported 2026-12-01 with a screenshot of just that badge, so the defect is the badge's own geometry,
not its placement in a row.

## What to establish first

- Which surface renders this badge: the explorer row's per-file count, the rail, or the dock tab.
  Render each one and compare; if several share one component, the fault is in that component.
- Whether the digit is off horizontally, vertically, or both, and by how much at the app's font
  size. A line-height or a padding asymmetry produces different offsets, so measure before editing.

## Constraint

One badge, one geometry fix. Do not restyle anything else, do not change the count, its colour or
when it appears.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- Stylesheets are split by area and a sheet over 200 lines is split with `bun scripts/split-css.ts`.
  A class with no rule fails `bun run scripts/unstyled-classes.ts`.
- `src/` only. One file stays under 200 lines.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, plus the unstyled-classes and
  file-size scripts. UI work is not done until all of them pass.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- One tree. No worktree.

## Deliverable

A commit on a branch off `origin/main`, a test that pins the centring (not a screenshot), and a
report naming the surface, the cause, the files changed and the gate output.
