# Gutter selection report

## What was missing

CodeMirror's line-number gutter only ever receives `cm-activeLineGutter`, added by
`highlightActiveLineGutter()`. There was no gutter class for a line inside a selection, so the
selection tint never reached the gutter. The colour itself already existed: the `selection` theme
token (`--editor-selection`, used by `.cm-selectionBackground` in `src/lib/editor/theme.ts`). No new
palette entry was needed, and no token was added to any theme.

## The change

- `src/lib/editor/selectionGutter.ts` (new): a `gutterLineClass` facet computed from `selection` and
  `doc` marks every line any non-empty selection range intersects, full and partial lines alike.
  The range end is read at `to - 1`, so a selection ending on a line boundary does not light the
  next line. Lines shared by several ranges are marked once.
- `src/lib/editor/theme.ts`: the rule
  `.cm-selectedLineGutter:not(.cm-activeLineGutter)` sets its background to `hue("selection")`, the
  same lighter tint the selected text uses. The `:not` keeps the active caret line on its existing
  `.cm-activeLineGutter` treatment (darker background, full text colour), so a line that is both
  selected and active has one deterministic paint, never two competing ones.
- `src/ui/editor/createEditorView.ts`: registers `selectionGutter` beside `highlightActiveLineGutter`.

## Test

`src/lib/editor/selectionGutter.test.ts` mounts a real `EditorView` with `lineNumbers()`,
`highlightActiveLineGutter()` and `selectionGutter`, then reads the classes off the drawn line-number
gutter elements. It pins: every touched line carries the class, partly selected lines included; one
line outside does not; a caret with no selection lights nothing; a selection ending on a line
boundary does not light the next line; several ranges light their union; the caret line keeps
`cm-activeLineGutter` alongside the selection class; a later dispatch updates the set.

Before the change the test was red:

```
error: Cannot find module '@/lib/editor/selectionGutter' from '.../selectionGutter.test.ts'
 0 pass
 1 fail
```

## Gate output (headless, final tree)

- `bun check`: `No type errors in 869 files`
- `bun fmt --check`: `All 1439 files are formatted.`
- `bunx biome lint .`: exit 0, `Found 21 warnings. Found 4 infos.` (all pre-existing, none in the changed files)
- `bun test`: `1742 pass`, `0 fail`, `4233 expect() calls`, 280 files
- `bun run scripts/unstyled-classes.ts`: `unstyled: 0 of 706 classes`

No app launch was used for verification.
