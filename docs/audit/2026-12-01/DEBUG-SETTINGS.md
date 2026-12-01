# Visual audit — debugger panes and settings

Method: the frontend rendered in the browser at `http://localhost:1461/audit.html` — Vite with
`--strictPort` plus an inline capture shim that answers the Tauri IPC surface (project open, two
buffers, `toolchains`, run targets empty). Nothing was launched, no cursor moved, no key synthesized
on the machine. Frames: 1360×880 and 960×600, both in the dark theme. Screenshots are in
`docs/audit/2026-12-01/debug-settings/`.

Layout, colour, spacing and typography are what a browser render can judge; a pane whose content
needs a live DAP session is marked **unreached**, never OK.

## Findings, worst first

### 1. Field placeholders fall back to the browser grey and miss AA contrast

`06-settings-user-panel.png`, `09-settings-project-tab.png`

The settings text fields — Font family, rust-analyzer path/args, clangd path/args, Configure preset,
Build directory, Toolchain file — have no `::placeholder` rule, so they paint Chrome's default
`rgb(117, 117, 117)`. Measured on the field background `#1b1e24` that is **3.62:1**, on the panel
`#23272e` **3.25:1**, both under the 4.5:1 AA floor for text. The search box on the same page sets
`--muted` at 0.7 (`settings/settings/search.css:25`, computed `rgb(185,192,204)` at 0.7), so one page
shows two different placeholder colours — and the darker, off-token one is the one carrying the
longest instructions ("empty: the project's only preset").

### 2. Debugger empty-state sentences are clipped with no way to read the rest

`01-debugger-idle-1360x880.png`, `02-debugger-dock-crop.png`

`.debug-note` is `white-space: nowrap` with `text-overflow: ellipsis` and no `title` attribute, so the
longest hints end in an ellipsis and the remainder is unrecoverable — no hover text, no wrap. Measured
at 1360 wide: "Watch points stop on a memory write. Use the Evaluate field above to inspect values."
clips inside a 541 px column, "Type an expression in the Evaluate field above: it sends the stopped
frame's id, so Rust evaluates too…" clips too, and "None. Click the editor gutter to set one." clips
inside the 239 px breakpoints column to "None. Click the editor gutter to …".

### 3. At 960×600 the Variables column is the narrowest of the three

`04-debugger-dock-960x600.png`

Frames keeps 260 px and Breakpoints 240 px because both are stored pixel widths, so the remainder —
the primary column, Variables and watches — collapses to **142 px** of a 676 px dock. Every hint there
clips to two or three words ("None. Stop, then …", "Type an expressio…", "Evaluate express…"); at the
declared minimum window size the column that holds the actual debugging content is the one squeezed
out. The splitters can fix it by hand, but the default at 960 is unusable.

### 4. The Breakpoints header has no count

`02-debugger-dock-crop.png`

Frames, Variables and Watch each end their header with a count (`0`, `0`, `0`); Breakpoints shows the
label and the Add button and no count at all, so the one column a user fills by hand is the one that
does not tell them how many it holds.

### 5. The Watch points block is cut by the dock's bottom edge

`01-debugger-idle-1360x880.png`

`.dock-debug-scroll-watch` is `flex: 0 1 40%` with `min-height: 48px`; measured scrollHeight 119 px
against clientHeight 80 px at the default dock height, so its last sentence is clipped mid-glyph at
the dock border. The overflow is scrollable, but the scrollbar is a macOS overlay that only appears
while scrolling, so it reads as truncated text rather than as content below the fold.

### 6. A zero-result settings search leaves the tab's lead paragraph on screen

`11-settings-search-empty.png`

Typing a query that matches nothing shows "No setting matches this search" underneath the project
tab's intro ("Overrides for /demo/quarry-audit…"), so the panel says both "here is what this tab
does" and "nothing does". The dialog also collapses from 720 px to 199 px of height while typing,
because the panel height follows its content.

### 7. The PANELS row prints four unlabelled numbers and the hint repeats them

`07-settings-user-bottom.png`

"240 · 260 · 180 · 380" appears with no legend, and the line directly below it re-states the same four
numbers with labels ("Explorer width · dock height · terminal width. Defaults are 240 · 260 · 180 ·
380."). The values need the labels next to them; the hint should not restate them.

### 8. Disabled actions only differ by text colour

`06-settings-user-panel.png`, `09-settings-project-tab.png`

IMPORT and CLEAR PROJECT SETTINGS are disabled, and keep the same 1 px `--line` border plus a
background (`rgb(42,47,55)`) that is **lighter** than an enabled control's (`rgb(35,39,46)`). Only the
label drops to `--muted`, which is the colour every section label already uses, so a disabled action
looks like the more prominent button on the page.

## OK

- Debugger dock strip: one row, always drawn, idle sentence correct, no reflow between states.
- Transport rail glyphs: disabled state consistent across all seven buttons, one column width.
- Column headers: `frames`, `variables`, `watch`, `breakpoints` share one type size, tracking and colour.
- Evaluate field: disabled with no session, placeholder inline, single row.
- Settings head: label, search, close on one baseline; `SETTINGS` matches the uppercase section labels.
- Settings tabs: User / This project, active tab on `--hover`, This project disabled without a project.
- Settings body at 960×600: the panel shrinks to 504 px and the footer stays visible, nothing overflows.
- Project tab: "Effective: tab 4 · format manual · debug" summary row above the footer, and the
  Inherit-first segmented groups read left to right in one row each.
- Footer: scope sentence left, shortcut right, hairline `--line` on top.

## Unreached

- **Call stack (frames)** — the list needs a stopped thread; without a session the column shows "Not
  stopped" and a `0` count. Row density, inline source line and the selected-frame highlight could not
  be judged.
- **Variables scopes** — needs a stop to have scopes; only "No scopes" renders.
- **Watch (pins) and Watch points rows** — both lists only exist after a stop; only the empty hints
  render, and those are what finding 2 measures.
- **Breakpoints list content** — a breakpoint can only be added from a stopped frame (`Add` is
  disabled) or from the editor gutter; the gutter click is a real click on the page and was not
  synthesized, so the row shape is unreached.
- **Disassembly split** — `Show disassembly` is disabled unless a session is live (verified in the
  command palette: `button "Show disassembly" [disabled]`), so the split's title bar, body and
  splitter could not be captured at all.
