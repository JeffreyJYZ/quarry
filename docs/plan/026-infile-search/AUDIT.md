# In-file find bar (026) — stage report

Measured on `origin/main` (`708690d`), then fixed. Red-then-green: with the new tests run against
`origin/main`'s `useEditorSearch.ts` and `search.ts`, two fail; with the fix they pass.

| Stage                                           | Verdict                                                                                                                       | Where                                                            |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `Cmd+F` opens the bar with the caret's word     | **was broken** — opened with an empty query, and the field was never focused, so it did not even accept typing                | `SearchBar.tsx:44` (no focus), `useEditorSearch.ts:74` (no seed) |
| Typing updates matches live; the count is right | works                                                                                                                         | `useEditorSearch.ts:137-140`, `search.ts:14`                     |
| The current match is distinguishable            | works — `cm-searchMatch-selected`                                                                                             | `theme.ts:87`, `search.ts:74`                                    |
| The first match is the one near the caret       | **was broken** — always selected `found[0]`, so every search jumped to the top of the file                                    | `useEditorSearch.ts:69`                                          |
| `Enter` / `Shift+Enter` wrap                    | works                                                                                                                         | `useEditorSearch.ts:102`, `SearchBar.tsx:13`                     |
| `Escape` returns focus to the editor            | works — but the field never had focus, so it took the second press                                                            | `useEditorSearch.ts:89`, `keymapEditing.ts:38`                   |
| Replace row exists; replace one; replace all    | **replace-one was broken** in regex mode: it pasted `$1` verbatim while replace-all expanded it, so the two buttons disagreed | `useEditorSearch.ts:120`                                         |
| Case and whole-word toggles                     | **whole word did not exist**; case worked but disagreed with the writer (no smart case)                                       | `SearchBar.tsx:53`, `useEditorSearch.ts:130`                     |
| An off-screen match scrolls into view           | **was broken** — nothing dispatched `scrollIntoView`                                                                          | `useEditorSearch.ts:70`                                          |
| A long line / thousands of matches              | works — the scan is capped at 10 000, 200 k matches measured at 10 001 in well under a second                                 | `search.ts:31`, `searchStage.test.ts:87`                         |
| An empty query clears the highlights            | works                                                                                                                         | `useEditorSearch.ts:48-53`                                       |
| A bad regex says so                             | **partly broken** — it echoed the query rather than the engine's message                                                      | `useEditorSearch.ts:59`                                          |
| Highlights clamped to the live document         | works (`#249` fix holds)                                                                                                      | `search.ts:38-71`                                                |

## What changed

- `src/lib/editor/searchOne.ts` — `nextIndex`, `matchNearCaret`, `replaceOneChange` (one edit built
  from live text, regex captures expanded).
- `src/lib/editor/searchSeed.ts` — the selection, else the identifier under the caret.
- `src/lib/editor/searchError.ts` — the engine's own message for a pattern that does not compile.
- `src/lib/editor/searchPublish.ts` — one dispatch publishes highlights, the selection and the
  optional scroll.
- `src/lib/editor/searchReplace.ts` — replace-one / replace-all against the live view.
- `useEditorSearch.ts` — seeds the query, starts at the caret, adds `wholeWord`, passes
  `smartCase: true`, publishes through the helpers, recomputes after an edit.
- `SearchBar.tsx` — focuses and selects the query field on open, adds the whole-word toggle with
  `aria-pressed`, and lets the replace field take the same Enter/Escape keys.
- `search.ts` — `collectMatches` takes the full `SearchOptions`, so the bar and the writer compile
  one pattern.

Not fixed, out of scope by the brief: `Mod-g` still steps rather than finding the next match after
the bar closes, and replace does not move to the next match after replacing one.
