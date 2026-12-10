# The caret line turns darker inside a selection

## Symptom

Select a block of text. Every line of the selection takes the lighter selection tint, except the line
the caret is on, which is darker, and it is inside the selection like the rest. Reported 2026-12-07 with
two screenshots; the caret line is the first line of the block and reads as if the selection started one
line late.

It is not the gutter. The gutter must stay flat and untouched: an earlier attempt to tint it was wrong
and has been reverted. The fault is the active-line highlight painting over, or blending with, the
selection background.

## Establish first

- Which element carries the active-line background (CodeMirror's `cm-activeLine`) and which carries the
  selection tint (`cm-selectionLayer` / `cm-selectionBackground`), and which wins where they overlap.
- Whether the selection colour is semi-transparent, so the active-line colour shows through it. That is
  the likely cause: a dark background under a translucent selection reads darker. Say which it is with
  a measured colour, not a guess.

## What to change

A line inside a selection shows the selection tint, full stop. The caret line keeps its own highlight
only where nothing is selected. The caret itself must stay visible, and a click that collapses the
selection must restore the active-line highlight immediately.

Do it in the editor theme or a small view extension, whichever is honest. Do not change the selection
colour, do not change the active-line colour for the unselected case, and do not touch the gutter.

## Proof

A test that pins the colour of a line that is both active and selected: it must equal the colour of a
selected line that is not active. A visual check is not enough on its own; the arithmetic that made the
old case darker must be in the test.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- `src/` only. Files under 200 lines.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, `bun run scripts/unstyled-classes.ts`.
- No em dashes in the commit body or the report.
- Do not push, tag or release. Do not launch the app.
- Work in the shared checkout `/Users/jyz/dev/monorepos/quarry` on `fix/047-active-line-in-selection` off
  the revert branch once it lands, or off `origin/main` if it has not.

## Deliverable

A commit on `fix/047-active-line-in-selection`, the test above failing before the change, and a report
naming which colour was blending with which.
