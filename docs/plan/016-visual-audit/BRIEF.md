# Visual audit of every surface — capture method first

The owner asked whether every UI surface has actually been _looked at_, not just unit-tested. It has
not. This is that pass.

`browse` is always permitted here (it drives his real Chrome through the extension and does not take
the pointer). The app is a Tauri window, so step one is establishing the cheapest capture path that
never steals focus:

1. **Preferred: render the frontend in the browser.** `bun run dev` starts Vite on `1420`
   (`tauri.conf.json` `build.devUrl`). Find out whether the shell renders there — `@tauri-apps/api`
   `invoke` will reject outside Tauri, so look for an existing browser shim, a mock, or a
   `window.__TAURI_INTERNALS__` stub the repo already uses in tests, and whether a shell-only render is
   honest enough to judge **layout, colour, spacing and typography** (that is what this audit is for,
   not behaviour).
2. **Otherwise: launch the app and capture its window without focus.** `probe-run -c "..."` returns
   focus when the command ends, and `screencapture -l <windowid>` captures a specific window without
   activating it. Never `open -a` in a loop, never move the cursor, never take a screenshot of the
   whole screen.
3. If neither route works, say so in one line and stop — do not substitute "code review" for a picture.

## What to look at

Every surface, at a realistic window size (1360×880) and a narrow one (960×600, the declared minimum):

- editor with code, with a selection, with an error squiggle if one can be produced
- tab strip: several tabs, dirty marker, overflow
- terminal: the flat-surface fix from `alpha.106`, plus a long-running command's output
- bottom dock: problems, tests, run output, debugger panes
- left rail + explorer + source control
- search palette and the replace row
- File Structure popup, breadcrumb
- initialize panel (empty folder), update / What's new panel
- settings, project switcher, new-window dropdown, title bar
- empty states: no project, no file, search with zero results

## What to report

One line per surface: **OK**, or the defect in plain words plus what is wrong (contrast, alignment,
wrong token, clipped text, inconsistent border, spacing that breaks the grid). Rank by severity, worst
first, and quote the surface name exactly as it appears in the UI. Save the screenshots under
`docs/audit/2026-12-01/` so the owner can look at the same frames, and reference the filename next to
each finding.

A surface you could not reach is reported as **unreached** with the reason — never as OK.

## Rules

- No product code changes: this lane reports, it does not fix. (A screenshot path and the report file
  are the only writes.)
- **Never move the cursor, never synthesize a click or key on his screen, never leave a process
  running** — count processes before and after and kill by recorded PID.
- Every probe is under 15 seconds; a capture that misses its frame is retried once, then reported
  `inconclusive`.
- The report goes to `docs/audit/2026-12-01/REPORT.md`, one file, no file over 200 lines.
- `rg`/`fd`/`bun`; no push, tag, release, PR or gate.
