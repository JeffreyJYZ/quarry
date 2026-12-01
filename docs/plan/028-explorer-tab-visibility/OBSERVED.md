# Observed behaviour before the fix

Read from the code on 2026-12-01; no GUI launch (a probe that activates the app steals the screen).

## Does the tab exist?

Yes. A click in the Explorer reaches `workspace.openPath`, which appends a buffer and sets
`activePath`, and `TabStrip` renders one row per buffer. The strip marks exactly that row
`aria-selected="true"`, so the tab is present and selected — it is not created and dropped.

## Is it outside the visible scroll area?

Yes. `.tabstrip` is `overflow-x: auto` with `overflow-y: hidden` (`src/ui/styles/3-tree-badge.css`),
and `.tab` is `flex: 0 0 auto`, so tabs never shrink. Once the open tabs are wider than the pane the
strip scrolls, and a newly opened tab lands past the right edge. `TabStrip.tsx` never touches the
strip's scroll position: the only `scrollIntoView` calls in the app are the quick-open list and the
structure palette. So the tab is active while the strip still shows the older tabs.

## Second click, keyboard, and close

- **Second click on the same file**: the active path does not change and nothing scrolls, so the tab
  stays out of sight.
- **Arrow keys in the strip**: `tabButtons.current[next]?.focus()` runs, and a browser scrolls a
  focused element into view. The keyboard path reveals its tab by accident; a mouse or Explorer
  activation does not. That asymmetry is the reported bug in one line.
- **Close**: closing the active tab moves `activePath` to another buffer, and that tab is revealed
  only if it happened to be on screen already.

## Root cause

The strip has no reveal step. Nothing moves the scroll container when the active path changes, so
activation by click (Explorer, quick open, breadcrumb) leaves the active tab wherever it already
happened to be scrolled.
