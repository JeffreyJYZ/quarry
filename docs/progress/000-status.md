# quarry status — 2026-12-01

Written so a compacted or resumed session can pick up without re-deriving anything. Authoritative
details live in `docs/plan/0xx/` briefs and each branch's own PR body.

## Released

`0.1.0-alpha.111` (tag `quarry-alpha111`) — verified on a full four-job run including integration.

## Merged to main, not yet released

| PR   | what                                                                                                                  |
| ---- | --------------------------------------------------------------------------------------------------------------------- |
| #247 | symbols appear on an opened file without typing (pump wakes on any server frame)                                      |
| #248 | `start_dragging` permission — title-bar drag under `Overlay` title bar                                                |
| #249 | `Cmd+Backspace` crash — occurrence ranges clamped to the live document                                                |
| #250 | find/replace backend: one row per match, smart-case parity, walk parity, binary skip, `\r`                            |
| #252 | `case X:` indent — resolve from the switch body, not the boundary                                                     |
| #253 | every window reopens on any launch (root, tabs, panels, geometry), legacy file as one window                          |
| #254 | find/replace UI: preview matches the writer; replaced file reloads instead of a save reverting it                     |
| #255 | explorer: New File / New Folder from a row **and** the project root                                                   |
| #256 | shortcuts sheet: app font, one description column, 66 rows instead of 77                                              |
| #257 | Window submenu registered with `WINDOW_SUBMENU_ID`, so `Cmd+`` cycling works; `Bring All to Front` has no accelerator |
| #258 | a changed file drops its old symbols, and explorer rows show their problem counts                                     |
| #259 | LSP servers are refcounted across windows, so the first close no longer kills a shared server                         |
| #260 | `Cmd+F` in-file find bar                                                                                              |
| #261 | every shortcuts-sheet row audited against its real binding; rows split into `src/lib/consts/shortcuts/`               |
| #262 | never announce an empty document, so clangd answers symbols on open                                                   |
| #264 | replace one, replace in this file, include/exclude globs                                                              |

## Open PR

- **#266** — `Outline.stale.test.tsx` asserts the empty text through `NO_SYMBOLS`; `#262` reworded it and left four assertions behind, so `main` fails its own frontend suite until this lands.
- **#265** — Stop hint `Ctrl+F2` in the widget and the palette, and `Cmd+Shift+O` documented as a quick-open alias. Merged with main locally; the alias row now lives in `shortcuts/workspace.ts`. Waiting on #266.
- **#263** — editable keybindings, rebased onto `#261`'s row split, `MERGEABLE`; its macOS jobs are queued behind capacity and its `ci` job is red on the same outline test.

## Lanes

Four at most, all on `openrouter/particle-ai/particle-1:free` while OpenDesign's quota is out (resets `2026-12-01T13:21:22Z`).

| lane                                                           | state                                                                                                |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `restore-no-flash` (`docs/plan/027-restore-no-flash/BRIEF.md`) | 15 files in its tree, 152 insertions; provider dies every second turn, so it advances in small steps |
| `audit-panels`                                                 | ~30 screenshots in `docs/audit/2026-12-01/`, no report yet; parked until the shelf recovers          |
| `audit-debugger`                                               | nothing on disk after three attempts; parked until the shelf recovers                                |
| keybindings rebase                                             | done, pushed                                                                                         |

## Open work / briefs

| plan                             | branch                             | state                                                                                       |
| -------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------- |
| `014-window-restore`             | merged #253                        | remaining: restore is a post-paint effect; terminal processes and split state not persisted |
| `018-case-indent`                | merged #252                        | done                                                                                        |
| `020-shortcuts-sheet` truth half | merged #261                        | done                                                                                        |
| `021-editable-keybindings`       | `feat/editable-keybindings` (#263) | rebased, mergeable, waiting on #266                                                         |
| `023-explorer-lingering-text`    | merged #258                        | done                                                                                        |
| `024-shared-lsp-session`         | merged #259                        | done                                                                                        |
| `025-replace-controls`           | merged #264                        | done                                                                                        |
| `026-infile-search`              | merged #260                        | done                                                                                        |
| `016-visual-audit`               | `probe/audit-panels`               | parked: 30 screenshots, still needs the report and the debugger/settings pass               |
| `022-symbols-still-broken`       | merged #262                        | done                                                                                        |
| `027-restore-no-flash`           | `restore-no-flash`                 | in flight, provider-limited                                                                 |
| `017-explorer-context`           | merged #255                        | done                                                                                        |

## Known-absent, not started

- visual audit of the **debugger** panes and the **settings** page
- `alpha.112` — nothing cut yet for the merged list above

## Rules that bit this session

- never more than 4 lanes; measure with `session_list({ subagents: true, limit: 100 })` before saying a count
- lanes share a checkout with disjoint files; a worktree is not per-subagent, and every build uses the
  one `CARGO_TARGET_DIR`
- continuation prompt is the word `continue`
- a `cancelled` integration job with an empty `runner_name` is macOS capacity, not a pass
- a lane whose free shelf dies every second turn is parked, not re-dispatched; the work on disk survives
