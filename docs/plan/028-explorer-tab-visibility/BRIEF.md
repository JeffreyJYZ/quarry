# Explorer click leaves the tab out of sight

## Symptom

Clicking a file in the Explorer opens it, but the tab bar does not bring that tab into view. The
document is active, so the tab is there; the strip simply does not show it.

Reported 2026-12-01 by the user, on the running app.

## What to find out first

- Does the tab actually exist in the strip after the click, or is it created and dropped?
- If it exists, is it outside the strip's visible scroll area? The strip overflows horizontally once
  enough tabs are open, so "active but off-screen" is the first thing to rule in or out.
- Whether the same click leaves the strip correct after a second click, after switching tabs from
  the keyboard, and after the tab list shrinks (a close).

Write the observed behaviour down before changing anything.

## Constraint

A tab that is active but not visible is the bug. Do not restyle the strip, do not change how tabs
are ordered, and do not touch anything outside the tab strip and whatever it needs from the active
file state.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- `src/` only. One file stays under 200 lines; split rather than trim.
- The gates are `bun check`, `bun fmt --check`, `bunx biome lint` and `bun test`; UI work also runs
  `bun run scripts/unstyled-classes.ts` and the count must stay 0.
- A component test that needs a DOM imports `@/test/dom`; `src/test/render.tsx` adds only what is
  missing.
- `fireEvent.input` reaches React's `onInput`, never `onChange`.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- One tree. No worktree.

## Deliverable

A commit on a branch off `origin/main`, with a test that fails before the fix and passes after,
and a report naming the root cause, the files changed, and the gate output.
