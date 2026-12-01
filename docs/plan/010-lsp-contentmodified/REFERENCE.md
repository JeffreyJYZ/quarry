# Reference: what established clients do with `-32801` on `documentSymbol`

Read from upstream sources, 2026-11-30. **No client retries `documentSymbol` on `ContentModified`.**

| client                                 | behaviour                                                                                                                                                                                                                                                                                            | where                                                                                                            |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| VS Code (`vscode-languageserver-node`) | `handleFailedRequest` turns `ContentModified` into `CancellationError` **only** for semantic tokens and resolve calls; `documentSymbol` falls through to `defaultValue` — silent, not even logged. `staleRequestSupport.retryOnContentModified` exists but covers only those semantic-token methods. | `client/src/common/client.ts:2335-2363`, `:2321-2333`, `:2171-2174`; `protocol/src/common/protocol.ts:1001-1012` |
| Zed                                    | `is_request_denied()` treats `ContentModified` and `ServerCancelled` as denials; `should_retrigger()` fires only for `ServerCancelled`. No retry for `ContentModified`.                                                                                                                              | `crates/lsp/src/lsp.rs:394-408`                                                                                  |
| Neovim                                 | suppresses `ContentModified` from the UI, no retry.                                                                                                                                                                                                                                                  | `runtime/lua/vim/lsp/handlers.lua:723-739`                                                                       |
| LSP spec 3.17                          | do not show to the user; resend only if the client knows how. `ServerCancelled` is the code for explicitly retryable requests.                                                                                                                                                                       | `specification.md:287-297`, `:700`; `initialize.md:519-528`                                                      |

## Consequence for quarry

1. **Immediate retry is wrong.** Three independent mature clients all decline to retry this request, and the
   spec's own retry hook is `ServerCancelled`. An immediate re-issue after `-32801` racing a document
   change would usually lose the same race, which is why they do not do it.
2. **Silence is the whole fix for the reported symptom.** The surfaces lane already classifies
   `-32801` as retryable/silent and shows nothing — that is the behaviour every client above has.
3. **The one legitimate re-issue is change-triggered**: when the next `textDocument/didChange` for that
   document arrives, if the previous symbol request failed with `ContentModified`, ask once more with the
   current version. No timer, no loop, at most one outstanding per document.
4. If the self-inflicted race is real (a redundant `didChange` right after `didOpen`, or two consumers
   racing one document), fixing that is worth more than any retry, because it removes the cause.

**Entry point for a later `didChange` trigger**: the existing didChange path for the document version,
at `src-tauri/src/lsp/**` (open/change commands already carry the version). No new subsystem.
