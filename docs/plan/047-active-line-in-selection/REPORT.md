# Active line inside a selection

## What paints what

- `highlightActiveLine()` added `cm-activeLine` as a line decoration on the `.cm-line` element inside
  `.cm-content`.
- `drawSelection()` paints the selection as `.cm-selectionBackground` rectangles in
  `.cm-selectionLayer`, a sibling of `.cm-content` inside `.cm-scroller`; `LayerView` gives that
  layer `z-index: -1`, so it is drawn under the content.
- Where the two overlap the active-line background wins, because it paints on the line itself,
  above the selection layer.

## Why the caret line went darker

The selection is translucent. In One Dark, `selection` is `#8bb8f040` (alpha 64/255, 0.25) and
`activeLine` is `#2c313abf` (alpha 191/255, 0.75), over `bg` `#23272e`.

Source-over arithmetic: the selection over the background gives `#3d4b5f` (61, 75, 95); the active
line over that gives `#303843` (48, 56, 67). The second is darker than the first, so the caret line
reads darker than its neighbours and the selection looks like it starts one line late. Both numbers
come from the theme tokens, not from a screenshot.

## The change

- `src/lib/editor/activeLine.ts` (new): a `StateField` that emits the same `cm-activeLine` line
  decoration only while every selection range is empty. It replaces `highlightActiveLine()` in
  `src/ui/editor/createEditorView.ts`.
- `highlightActiveLineGutter()` is untouched, so the gutter keeps its current behaviour and gets no
  selection tint.
- The theme is untouched: the selection colour, and the active-line colour for the unselected case,
  are the same as before.
- The caret is the `.cm-cursor` in the cursor layer above the content, so dropping the line
  background cannot hide it. Collapsing the selection restores the mark in the same transaction
  that clears it.

## Test

`src/lib/editor/activeLine.test.ts` mounts a real `EditorView` with `quarryTheme` and `activeLine`.
It pins: a caret with no selection marks its line; a line inside a selection carries no mark;
collapsing the selection restores it at once; and the selected caret line's composited colour equals
that of a selected line that is not active. The last test rebuilds the old layering from the theme
tokens and asserts it is darker, so the arithmetic that caused the bug stays pinned.

Before the change, with the extension swapped back to `highlightActiveLine()`: 3 pass, 2 fail, the
colour test reporting `active: true` where it expects `active: false` on a selected line.

## Gate

`bun run gate`: all 11 steps passed, including `bun check`, `bun fmt --check`, `biome lint`,
`bun test` and `unstyled classes`.

No app launch was used for verification.
