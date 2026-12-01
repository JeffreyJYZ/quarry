# Find and replace: UI half, stage report

Branch `fix/find-replace-ui`, base `5be4730` (alpha.110). Backend half `9560bf0` fixes:
one row per match, smart-case parity, replace walking like search, binary files skipped, lone `\r`
preserved. No file under `src-tauri/src/search/**` or `src/lib/project/api/search.ts` was touched.

## Stage walk, before the fixes

| #   | Stage                                     | Verdict  | Evidence                                                                                                                                                                                                                                                                                                          |
| --- | ----------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Typing a query; results appear and update | broken   | `SearchHead.tsx:38` bound `onChange`; `SearchReplace.tsx:39` likewise. In this harness `fireEvent.change`, a native setter and `window`-dispatched events all leave React state untouched; only `onInput` reaches it. Every field felt dead in tests, and the palette never ran a query.                          |
| 1b  | Rows belong to the query in the box       | broken   | `useSearchQuery.ts:148` was the only gate before `submit`. Editing the text left the previous query's rows clickable under the new text.                                                                                                                                                                          |
| 2   | Case / regex / whole-word change results  | broken   | `SearchPalette.tsx:98` only re-ran on `submit` when `ranQuery !== trimmed`. A toggle flipped the flags but the query string was unchanged, so Enter opened the first row of the _old_ result set instead of searching again.                                                                                      |
| 2b  | Flags reach the backend                   | works    | `searchFlags` (`model.ts:109`) → `searchProject(root, q, undefined, caseSensitive, fixedStrings)`; `useReplace.ts:88` sends the same pair.                                                                                                                                                                        |
| 2c  | Globs                                     | untested | No glob control exists in `SearchHead.tsx`; the brief's fourth toggle was never built.                                                                                                                                                                                                                            |
| 3   | Clicking a result opens file:line:column  | works    | `SearchResults.tsx:33` → `openMatch` → `revealTarget` (`model.ts:28`) walks bytes to characters. Pinned by stage 3 and 3b.                                                                                                                                                                                        |
| 4   | Preview: right files and right text       | broken   | `buildPreview` (`model.ts:149`) applied `applyReplacement` per _match_, so a line with two hits appeared twice although the writer rewrites the line once; and `searchRegex` (`replace.ts:28`) used `gi` whenever the toggle was off, so `Needle` → `qux needle` in the backend while the preview said `qux qux`. |
| 4b  | Preview survives a toggle change          | broken   | The snapshot compared only query and replacement, so previewing under one flag set and replacing under another wrote text the preview never showed.                                                                                                                                                               |
| 5   | Replace all: writes, counts, open buffer  | broken   | `useReplace.ts:64` wrote the disk and never told the app. `externalChanges` reloads only a clean buffer, and the watcher batch is debounced 250 ms, so the tab kept pre-replace text and the next save wrote it back. **Data loss.**                                                                              |
| 6   | Replace one / per-result replace          | untested | No per-result control exists; `replaceProject` is project-wide only.                                                                                                                                                                                                                                              |
| 7   | Still running / cancelled / no matches    | works    | `whenCurrent` (`stale.ts:12`) retires late answers; an empty query clears the report (`useSearchQuery.ts:78`); `No matches.` is `SearchPalette.tsx:66`. No `cancel_project` command exists to call.                                                                                                               |

## Fixes, each red then green

1. **Case rule shared with the backend** — `smartCaseInsensitive`/`matchesEitherCase` in
   `replace.ts`, `smartCase` on `SearchOptions`, set by `useSearchToggles.ts`. Red:
   `applyReplacement("Needle needle", "Needle", "qux", { caseSensitive: false, smartCase: true })`
   returned `qux needle` only after the fix.
2. **One preview entry per rewritten line** — `preview.ts` `buildPreview` de-duplicates by
   `path\0line`. Red: two matches on `x x` produced two lines; green after.
3. **A toggle re-runs the search** — `useSearchQuery.ts` tracks `ranFlags`; `submit` re-runs when it
   differs. Red: stage 2 and 2b failed with the old gate.
4. **Rows stale under edited text are hidden** — `rowsAreStale` in `parts.ts`, wired into
   `SearchPalette.tsx`. Red: stage 2c found the old row still clickable.
5. **Preview invalidated by a toggle change** — `previewFlags`/`isPreviewStale(flags)`. Red: stage 4c
   and the `isPreviewStale` test.
6. **No stale tab after Replace all** — `onFilesReplaced` on `useReplace` → `SearchPalette` →
   `Palettes` → `EditorColumn` → `workspace.applyExternalChanges`, which is the same reload path the
   watcher uses (clean buffer takes disk text and bumps `loadId`; a dirty one keeps its text and is
   reported). Red: stage 5 with the callback disabled left the tab at `foo foo`.
7. **Fields listen with `onInput`** — `SearchHead.tsx`, `SearchReplace.tsx`, matching
   `TodoPanel.tsx` and `StructurePalette.tsx`, which had already hit the same harness limit.
8. **Invalid regex refused before the IPC** — `useReplace.ts`, so a bad pattern reports instead of
   sending a query that can only fail.

## Left alone, and why

- `src/lib/project/save.ts` still formats on save: a replace that leaves a formatted file unformatted
  is corrected on the next save, which is the pre-existing contract, not a find-and-replace bug.
- The in-file search (`useEditorSearch.ts`) keeps `smartCase` off: its own case toggle means exactly
  what it says, and `replacementChanges` is shared code the editor already tests.

## Gates

`bun test` 1502 pass, `bun check` clean, `bun fmt --check` clean, `bunx biome lint .` no errors,
`bun scripts/check-file-size.ts` 0 oversized, `bun scripts/unstyled-classes.ts` 0 of 685,
`cargo test` 824 pass, `cargo clippy --all-targets -- -D warnings` clean. No app launch, no push,
tag, release or PR.
