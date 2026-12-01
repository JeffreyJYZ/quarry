# Crash: `Position 7 is out of range for changeset of length 0`

From `~/Library/Logs/quarry/quarry.log`:

```
2026-12-01T07:54:14Z ERROR [ui] RangeError: Position 7 is out of range for changeset of length 0
    caught by boundary, in the workspace, document length 0
    stack:
    mapPos  …/index-DS1ctd3N.js:48:3711
    tg      …/index-DS1ctd3N.js:49:8845
    compare …/index-DS1ctd3N.js:49:5490
    hy      …/index-DS1ctd3N.js:51:54225
    update  …/index-DS1ctd3N.js:51:43108
    update  …/index-DS1ctd3N.js:54:7745
    dispatch…/index-DS1ctd3N.js:54:6370
            …/Editor-kmTlhj9S.js:4:3706
```

It fired twice within a minute (07:54:14, 07:55:11), and a `Position 10 … length 0` twin appears at 2026-11-22T03:44:35 — so this is a recurrence of the same class, on a path the earlier fix did not reach.

Reading the stack: CodeMirror `mapPos` walks a change set positionally while `compare`/`update` dispatch an effect from inside `Editor`'s `refresh`. The document at that moment has **length 0**, so the change set being mapped was computed against a longer document and the mapping happens after the document was emptied — a stale dispatch, not a bad position in itself.

## The reproduction, from the user

**`Cmd+Backspace` on the last line of a file — the file's only line — reproduces it every time.**

That is delete-to-line-start on the single line, which empties the document to length 0, which is
precisely the `changeset of length 0` in the stack. So the trigger is confirmed and it is the ordinary
"clear the whole buffer" gesture, not a tab switch or a load. Build the test around exactly this:
one line of text, select-or-caret-at-end, `Cmd+Backspace`, assert no throw.

## Diagnose, then fix

1. Find what runs on `refresh` and dispatches an update that maps a position (`src/ui/editor/**`, especially anything named refresh / reveal / scroll-into-view / cursor restore). Name the caller with file:line.
2. Establish **how** the document reaches length 0 while that dispatch is pending. Candidates, all checkable: switching tabs to an empty buffer, closing a tab, a file loading from disk and the editor showing empty text first, or a `setValue` during restore. Say which one it is; do not guess.
3. Fix at the source: a position mapping must not run against a document it was not computed for. Either the dispatch carries the document identity it was built for and is dropped when that changed, or the position map is clamped to the current length _with a comment saying why clamping is correct here_. Never `try/catch` around it — a swallowed RangeError is a silently broken cursor.
4. The error must not reach the workspace boundary at all. A single editor dispatch failing is not a workspace-level fault; if it still can fail, the failure belongs to the editor and renders as nothing, not as the crash panel.

## Proof

A test that reproduces the exact sequence: an editor with content, a pending refresh/dispatch, then the document replaced by an empty one — assert no throw and a sane cursor. Red first, by running the same sequence against today's code and quoting the RangeError.

## Rules

- Files: `src/ui/editor/**` and its tests, plus `src/ui/app/**` only if the boundary classification lives there.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 200 words plus red-then-green.
