# Two reports, read as written

**1. A stale line stuck to the top.** "No symbols." is not a symbols error — it is **text sticking to
the top** of the area, left over from something that should have gone away. Find what renders that
string, why it persists after the thing that produced it ended, and remove the stickiness. Those are
different bugs and only one of them is about LSP.

**2. Lint counts per file in the explorer.** Each file row should show how many lint/diagnostic problems
it holds, so the tree answers "where are the warnings" without opening anything.

## Part 1 — the stuck line

- Locate every source of the string (`rg '"No symbols' src`). At least one surface renders it as an
  empty state; the report is that a _previous_ state's line remains pinned at the top after the surface
  should have cleared.
- Establish from the code how that element gets its text and when it is supposed to be removed: a
  sibling that stays mounted, a portal with leftover content, an absolutely positioned row that is never
  unmounted, or a status line whose state is only written on open and never cleared on close.
- Fix the lifetime, not the string. If a surface is closed the content goes with it; if a file has no
  symbols the message shows _inside_ that surface, not stuck above it.
- Proof: a DOM test that opens the surface, produces the message, closes/changes context, and asserts
  the text is gone from the document — not merely hidden with CSS, and not merely present in a detached
  node.

## Part 2 — per-file problem counts in the explorer

- A file row shows a small count of its diagnostics when it has any: warn and error distinguished as
  they are elsewhere in the app (reuse the existing severity colours and the existing diagnostic
  model — do not invent a second one).
- Folders aggregate their descendants: a collapsed folder still shows the total, so a problem two levels
  down is visible without expanding.
- Zero problems shows **nothing** — no "0", no badge.
- The count comes from whatever already tracks diagnostics for the open project (`problems` state). If
  only open files are diagnosed, then only those show counts, and the folder total is "known problems"
  — say which it is in the PR, and do not invent diagnostics for unopened files.
- Clicking a file row still opens it; the badge must not swallow the click or the context menu.
- Proof: DOM tests for a file with 2 errors and 1 warning, a folder aggregating three such files, a
  clean file rendering nothing, and the row still opening on click.

## Rules

- Files: `src/ui/**` explorer and structure components, their stylesheets and tests; read-only use of
  the diagnostics state. Nothing in `src-tauri/**` unless the count genuinely needs a backend field —
  say so if it does.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`;
  `bun scripts/unstyled-classes.ts` must print 0.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 200 words plus red-then-green for each part.
