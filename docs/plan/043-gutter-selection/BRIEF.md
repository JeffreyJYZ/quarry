# Selected lines do not light up in the gutter

## Symptom

Select a range of lines. The text of every selected line takes the lighter selection tint, but the
gutter beside them, the line numbers, keeps the darker shade, so a selected line looks unselected in the
only column that runs the full height. Reported 2026-12-07 with a screenshot of a selection covering
lines 5 to 12: the text is lighter across the whole block and the numbers sit on the darker background.

It happens whether the selection covers a whole line or only part of one, which is the point: a line
whose text is partly selected still belongs to the selection, so its number should read as selected too.

## Establish first

- How the gutter is drawn: CodeMirror's line-number gutter elements, and which class the editor already
  puts on a line inside the selection, if any.
- Whether the code already has a colour for "line number inside the selection" and simply never applies
  it, or whether the colour does not exist yet. Say which before changing anything.
- What the active caret line does today, since that highlight must keep working and must not be
  confused with the selection.

## What to change

A line number whose line intersects the selection uses the selection's own lighter colour, full lines
and partly selected lines alike. A line outside the selection keeps the darker shade. The active line
keeps its existing treatment, and a line that is both selected and active does not flicker between two
states.

Use the theme tokens already in `src/lib/editor/themeStyles.ts`. Do not add a new palette entry unless
the editor's selection tint has no token to derive from, and if you do, it must exist in every theme,
light and dark.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- `src/` only. Files under 200 lines.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, plus
  `bun run scripts/unstyled-classes.ts`.
- A test must pin it without pixels if that is possible at all: a gutter class or a computed style on a
  line inside a selection, and the absence of it one line outside.
- Start a long run, then end the turn. You are resumed when it finishes.
- Do not push, tag or release. Do not launch the app; verification is headless.
- Work in the shared checkout `/Users/jyz/dev/monorepos/quarry` on `fix/043-gutter-selection` off
  `origin/main`. Nothing else is running there.
- No em dashes in anything written: commit bodies and reports take commas, colons or full stops.

## Deliverable

A commit on `fix/043-gutter-selection`, a test that fails before the change, and a report naming the
class or rule that was missing and the gate output.
