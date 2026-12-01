# Panels audit — dock, terminal, search, structure popup

Captured 2026-12-01 in headless Chrome (agent-browser) against `bun run dev` (Vite, port 1420)
from worktree `audit-panels`, with a capture-only IPC shim (`../panels-stub.js`) standing in for
`invoke`/events. No window was launched, no cursor moved, no key synthesised on the owner's screen.

Window sizes: **1360×880** and **960×600** (declared minimum). Media: `panels/*.png` beside this file.

What the shim cannot prove is marked **unreached** rather than OK. Layout, colour, spacing and
typography are real — the CSS is the app's own. Data shapes are fixtures.

## Defects, worst first

1. **MEMORY — "FOLLOW FRAME" text overflows its own button.** The label runs past the button's
   right border so the last two characters sit outside the outlined box, while every neighbour
   (READ, PAGE, COPY, BACK) fits. `08-memory-1360x880.png`
2. **FILE STRUCTURE — the popup opens at the window's bottom-left and is clipped by the window
   edge.** Its filter field is ~150 px wide, yet the popup draws full-bleed to the left margin and
   the list body is cut off below the status bar. It reads as a misplaced panel, not a palette.
   `23-structure-popup-1360x880.png`
3. **MEMORY — the address placeholder is clipped mid-word.** "GO TO" shows
   `0x1f00, &var or an express` with no ellipsis; the field is too narrow for its own placeholder.
   `08-memory-1360x880.png`
4. **TESTS — the "NOT RUN" filter label wraps onto two lines.** The segmented control gives all
   four chips an equal 35 px width, so NOT/RUN breaks at both sizes while ALL, FAILED and PASSED
   fit. `03-tests-1360x880.png`, `12-tests-960x600.png`
5. **PROBLEMS — the tab badge counts errors, its siblings count rows.** `PROBLEMS 1` sits beside
   `BOOKMARKS 2`, `TESTS 4`, `TODO 0` while the pane lists three findings (1 error, 1 warning,
   1 info). One slot, two different metrics. `02-problems-populated-1360x880.png`
6. **Terminal — duplicate tabs are indistinguishable.** Opening the panel from the rail while the
   project-open tab exists leaves two tabs both labelled `…/demo/quarry-audit`; there is no
   ordinal, and the active one is marked by a 1 px underline only.
   `07-terminal-1360x880.png`
7. **Terminal — the action icons are near-invisible.** Decrease/increase font size, copy scrollback
   and restart render as 10–11 px glyphs at roughly the muted-hairline colour, far below the
   contrast of the same icons in the top bar. `07-terminal-1360x880.png`
8. **RUN — the empty state is drawn as an input box.** "No program running" sits inside a bordered,
   rounded field identical to the dock's filter inputs, while PROBLEMS ("No problems"), TODO and
   CONSOLE state the same thing as plain text. `04-run-1360x880.png`
9. **RUN — CONFIGURE is orphaned on its own row**, right-aligned above a toolbar whose other
   actions (STOP, COPY OUTPUT, COPY ARGV, RE-RUN, CLEAR) sit in one row beneath it.
   `04-run-1360x880.png`
10. **BOOKMARKS — file group headers disagree with PROBLEMS.** Bookmarks use uppercase mono
    (`SRC/LIB.RS`), Problems use `main.rs  /demo/quarry-audit/src`, and the "clear all" affordance
    is low-contrast lowercase at the far right of a full-width row.
    `09-bookmarks-1360x880.png`, `02-problems-populated-1360x880.png`
11. **DEBUGGER — the bottom of the Variables column collides.** The Evaluate hint ends in an
    ellipsis, then "WATCH POINTS" is sliced by the pane edge, and the Breakpoints hint is cut
    ("Click the editor gutter to…"). `05-debugger-1360x880.png`
12. **CONSOLE — the empty state drops the guidance its sibling gives.** DEBUGGER explains "Start one
    with Run ▸ Debug (F5)" and shows an empty-frame message; CONSOLE shows a bare uppercase
    `NO DEBUG SESSION`. `05-debugger-1360x880.png`, `06-console-1360x880.png`
13. **SEARCH — the match highlight is inconsistent and hugs the glyph.** In one result set the
    boxes appear on rows 5 and 9 but not 6, 7, 10 or 13, and the outline has no padding, so the
    first `s` of `scores` looks clipped. `20-search-results-1360x880.png`
14. **SEARCH replace — the "replacement" placeholder is flush against the popup's left border**,
    with none of the horizontal padding the query row above it has, so its first character is cut.
    `21-replace-row-1360x880.png`
15. **PROBLEMS — every row doubles in height for a "Fix" line**, so three findings consume the whole
    dock at 960×600 and the third file group's rows fall below the fold.
    `02-problems-populated-1360x880.png`, `11-problems-960x600.png`

## One line per surface

- **PROBLEMS** (populated): rows, severity dots, `file:line:col` and the filter/summary row align;
  defects 5 and 15. Empty: OK, `01-problems-1360x880.png`.
- **BOOKMARKS**: rows and per-row remove affordance align; defect 10.
- **TESTS**: results list, group rows and the run buttons align at both sizes; defect 4, plus
  `A→Z` sits hard against the right edge at 960 — OK otherwise.
- **RUN**: output lines and the failure line render in the right colours; defects 8 and 9.
- **DEBUGGER**: three columns line up and the frame/variable headers match; defect 11.
- **CONSOLE**: header and CLEAR align; defect 12.
- **MEMORY**: row/page controls and the byte grid frame are consistent; defects 1 and 3.
- **TODO**: filter, marker summary and REFRESH align; empty state reads fine. OK.
- **Terminal panel**: tab strip, toolbar and status row are on the same grid, and the alpha.106 flat
  surface is clean (no per-line banding); defects 6 and 7.
- **SEARCH** (query row, results, footer hints): aligned; defects 13 and 14.
- **FILE STRUCTURE**: defect 2.
- **EXPLORER + SOURCE CONTROL**: tree rows, status letters (M) and the Changes/History/Blame strip
  align; selecting a file colours the row correctly.
- **OUTLINE**: header and "No file open." render correctly beside the dock.
- **No project** ("Open a project to begin"): title, body, button and the ROOT/KIND/BUILD ROOT table
  are on one column at both sizes. OK. `14-no-project-1360x880.png`, `15-no-project-960x600.png`
- **No file open** (project open, all tabs closed): matches the no-project state's type scale. OK.
  `16-no-file-1360x880.png`, `17-no-file-960x600.png`
- **Dock tab strip** at 960 falls back to active tab + `»`; every tab remains reachable through it.
  OK.

## Unreached

- **Terminal output** — the pane stayed on "starting shell…" in the shim (emulated PTY never
  attached), so the alpha.106 flat surface was judged on chrome only, never on real output.
- **Breadcrumb / File Structure list body** — clicking `main.rs` in EXPLORER selected the row but
  never produced an editor tab (two `read_text_file` calls, no error surfaced), so no breadcrumb or
  symbol list rendered. `24-explorer-click-state.png`
- **MEMORY at 960×600** — reachable only through the `»` overflow menu; not exercised.
- **Search zero-results state** — every fixture query matched, so no empty-results frame exists.
