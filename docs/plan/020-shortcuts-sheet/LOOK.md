# Lane B — the shortcut sheet, judged as a picture

Rendered in a real browser (`vite` on port 1433, `browse`), never inferred from CSS. Screenshots:
`docs/audit/2026-12-01/shortcuts/`.

## How it was reached

- `bunx vite --port 1433 --strictPort`, then `http://localhost:1433/`, then `?` outside the editor
  opens the sheet (the umbrella is `useKeybindings`: `?` opens it outside the editor; `Cmd+K` is
  owned by the native menu and cannot be pressed in a browser, so `?` is the reachable trigger).
- Probed at 1422×786 and emulated 960×600 (`browse.emulate` viewport), measured live with
  `getBoundingClientRect` and `getComputedStyle`.
- Server killed by recorded PID after the last capture; no `tauri` app needed.

## Findings

### F1 — the sheet renders in Arial and centres every line (`text-align: center`)

The backdrop is a `<button>`. A button carries the UA defaults `text-align: center` and
`font: 400 13.3333px Arial`, and the sheet inherits both, because no rule in
`src/ui/styles/shortcut-sheet.css` sets either.

Measured on the live DOM: `backdrop.tagName === "BUTTON"`, `getComputedStyle(backdrop).textAlign
=== "center"`, and a probe div appended inside `.shortcut-sheet` reports
`fontFamily: "Arial"`, `fontSize: "13.3333px"`, `color: rgb(255,255,255)`. The app's own font is
`system-ui` at 13px (`src/ui/styles/1-root.css`). So the one sheet in the app that is _about_
precise chords is the only surface not set in the app's typeface, and every row is centred.

Picture: `01-overview-1422x786.png` — titles, chords and notes are all centred.

### F2 — column alignment between chord and description is absent

`grid-template-columns: auto 1fr` sizes the chord column per row, so the description column starts
at a different x on almost every row. Measured across 77 rows there are **12 distinct action-column
left edges** (497, 503, 510, 535, 541, 548, 554, 561, 572, 586, 605, 612 at 1422 wide; 266–381 at
960). Keyboard chord widths run 58.5px (`Cmd K`) to 136px (`Cmd Shift Tab`).

Picture: `04-group-detail.png` — the description column visibly steps in and out down the group.

### F3 — eleven rows are duplicated between "Editing" and "Editor"

`src/ui/shortcuts/ShortcutSheet.tsx` carries its own `GROUPS` constant and appends all of it to the
"Editing" group, while `SHORTCUT_GROUPS` already renders the same commands under "Editor". Live
duplicate chord set (chord → count of rows):

```
Alt+Enter ×2   Cmd+D ×2   Cmd+Shift+L ×2   Cmd+U ×2
Cmd+Shift+[ ×2  Cmd+Shift+] ×2  Cmd+Shift+\ ×2
```

with two different wordings per pair ("Select next occurrence" / "Select the word, then the next
occurrence", "Fold at caret" / "Fold the block"). Neither wording is wrong; printing both is, and it
makes "Editing" 19 rows against "Editor" 17 for the same six chords.

Picture: `01-overview-1422x786.png`, rows 8–19 of "Editing".

### F4 — the `menu` marker is legible text on an almost invisible border, at 9px

`--muted` on `--panel` measures **7.14:1**, so the word is fine; the box around it is
`1px solid var(--line)` at **1.61:1**, and the glyphs are 9px uppercase, one pixel under the 10px
floor this app uses for `.label`. At 960×600 the tag reads as stray capitals rather than a badge.

Picture: `04-group-detail.png`.

### F5 — group separation is a hairline plus 10px, and the intro copy eats 3 lines at 960×600

`10px` gap + `1px` rule + `8px` padding separates two groups of 19 and 17 rows; the group title
sits `6px` under the rule. At 960×600 the paragraph is five lines tall (measured 82px of a 520px
body, 16%), pushing "Editing" off the fold.

Picture: `03-960x600.png`.

### F6 — scrolling works, and the sheet is correctly capped at the viewport

`.shortcut-body` is the only scroller (`scrollHeight 2390 / clientHeight 706` at 1422×786; `520` at
960×600), the sheet stays inside the window (`top 24 / bottom 576` at 600 high, `24 / 762` at 786),
and the scrollbar thumb is visible and usable. Scrolling to the end reaches "Toggle source control"
with nothing clipped. **No defect.** The earlier `100vh - 48px` fix holds.

Picture: `02-scrolled-bottom.png`, `05-960x600-bottom.png`.

### F7 — no horizontal overflow at either width

Sheet stays 520px wide (`min(520px, calc(100% - 32px))`), zero rows wrap beyond one line at 1422 and
at 960, no `scrollWidth > clientWidth` anywhere. **No defect.**

## After the fixes

Measured again on the same branch, sheet reopened with `?`:

- `.shortcut-sheet` computes `font-family: system-ui, -apple-system, "SF Pro Text"` and
  `text-align: left` (was Arial, centre).
- Every one of the 66 rows has its description at the same left edge — one distinct x, 616 at
  1422×786 and 385 at 960×600 (was 12 distinct x). Zero rows taller than one line, so nothing wraps
  unexpectedly.
- Rows dropped 77 → 66: the eleven duplicate entries are gone.
- Sheet still 520×552 at 960×600, `top 24 / bottom 576`, `scrollHeight 2495` over `clientHeight 520`,
  no horizontal overflow. Scrolled to the end, "Toggle source control" sits fully inside the body.
- Intro copy falls from 82px to 32px at 960×600 (two lines).

Pictures: `06-fixed-1422x786.png`, `07-fixed-960x600.png`, `08-final-960x600-bottom.png`.

## Fixes applied

- `src/ui/shortcuts/ShortcutSheet.tsx`: backdrop is a `div role="presentation"` with the same
  `onMouseDown`-on-self dismissal every other overlay uses, so no UA button defaults leak in; the
  local `GROUPS` constant and its "Editing" merge are deleted, the sheet renders only the groups it
  is given.
- `src/ui/styles/shortcut-sheet.css`: `text-align: left` and the app's font on the sheet; a fixed
  `140px` chord column so every description starts on one x; `minmax(0, 1fr)` on the description so
  a long note wraps instead of widening the sheet; the `menu` marker at 10px; group separation
  raised to 16px/12px; the intro copy tightened to two lines at 960.

## Reported, not edited (Lane A owns the rows)

- `Editing` and `Editor` both exist as group titles, and one chord still sits in both:
  `Alt ↵ Code actions at the caret` in each. Which group owns it is a content decision in
  `src/lib/consts/app.ts`; the sheet can no longer create the duplicate itself.
- `Cmd+K` is described as "Toggle shortcut sheet" with the note that the menu opens it; the sheet is
  reachable in the real app through the View menu, so the row is true as documentation. Not
  re-verified natively here because the menu accelerator needs the Tauri app.
