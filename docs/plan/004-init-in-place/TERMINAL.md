# Terminal: one flat surface

Complaint with a screenshot: the terminal pane reads as a rectangle with a **lighter ring** around it.
Cause is two different tokens — the pane frame is `--panel` (`#2c313a`, `src/ui/styles/1-root.css`) and
the xterm body sets `background: var(--bg)` (`#23272e`, `src/ui/terminal/xterm.css`), with the chrome's
`border-bottom: 1px solid var(--line)` completing the outline.

Decision from the owner: **make it flat — one surface**. The terminal body, its chrome and the status
row all read as the same material, no lighter frame and no border ring around the terminal area.

## What to do

- Give the terminal area and its chrome one background token (`--panel`), including the xterm body,
  the `.xterm-screen`/`.xterm-viewport` layers and whatever wrapper sits between them, so no layer
  shows a different shade through another.
- Remove the border/seam that draws the ring between the dock frame and the terminal body. Keep real
  separators between dock _tabs_/sections — this is about the terminal's own edge, not every line.
- Do not touch the editor, the palette, or the token values themselves; if a token is genuinely wrong,
  say so in the report rather than changing a global that every surface reads.
- Check the "terminal exited" overlay and the side-docked variant (`terminal-side`) with the same eye:
  they must not reintroduce a second shade.

## Proof

A DOM/CSS assertion where one exists — at minimum, no stylesheet rule sets a background on the
terminal body other than the token the pane uses, and `bun scripts/unstyled-classes.ts` prints 0.
State plainly that the visual result needs a launch, which you must not do.

## Rules

- Files: `src/ui/terminal/**`, `src/ui/styles/**` (terminal/dock sheets only), and a test beside them.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`,
  `bun scripts/unstyled-classes.ts`.
- Never launch the app, never use `agent-desktop`, never move the user's cursor.
- No push, tag, release, PR or `bun run gate`. Write files as you go; 150-word reply plus evidence.
