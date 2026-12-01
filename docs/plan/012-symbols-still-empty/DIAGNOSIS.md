# Diagnosis: `-32801` is hidden, symbols still empty

Lane: diagnosis only. Branch `probe/symbols-audit`, worktree `~/dev/worktrees/quarry/symbols-audit`.
Nothing outside this file is changed.

## The mechanism in one sentence

**A `documentSymbol` request reaches the backend before the shell's own `didOpen`, so
`ensure_open` announces the document from disk and the request races the editor's own open — and
when that race is lost, the deferral waits for a `didChange` that a fresh open never sends, so
both consumers return "no symbols" and the popup prints the neutral empty state.**

## The four hypotheses

### 1. The deferred re-ask never fires — **CONFIRMED, this is the bug**

`src-tauri/src/lsp/symbol_retry.rs:52-56` wakes a waiter only from
`Session::wake_deferred_symbol`, whose one and only caller is
`src-tauri/src/lsp/document_sync.rs:123` inside `change_document`. `change_document` returns
early at `document_sync.rs:106-111` when the text is unchanged, before the wake, and there is no
wake anywhere on the open path (`open_document`, `document_sync.rs:25-58`).

`SYMBOL_DEFER_BOUND` is 2 s (`symbol_retry.rs:37`) and the wait is
`tokio::time::timeout(SYMBOL_DEFER_BOUND, ready)` (`parse_completion_item.rs:169-172`). A user
who opens a file and types nothing sends no `didChange`, so:

- the waiter is never woken,
- the 2 s ceiling expires,
- `changed` is `false`,
- `parse_completion_item.rs:174-176` returns the original `-32801` error.

Measured, with the real hook driven against a fake transport
(`src/lib/lsp/documentSync.ts`, mounted exactly as `useLspWiring.ts:96-103` does):

```
FRESH OPEN calls: [ "open(\"fn main() {}\\n\")" ]
```

One `didOpen`, zero `didChange`. The wake path is unreachable on a fresh open. Hypothesis 1 is
not an edge case — it is the normal case, exactly as the brief predicted.

### 2. The re-ask fires but the answer is dropped — **RULED OUT**

The waiter key is the same `path` string `lsp_symbols` received
(`parse_completion_item.rs:166` vs `document_sync.rs:100`), and the answer is awaited on the
request's own `oneshot` (`pump_responses.rs:6-27` resolves by request id, not by path), so there
is no key mismatch.

The 2 s ceiling is also not the limiter: the re-ask itself succeeds. Against the real Apple clangd
21.0.0 on the user's own project (`~/dev/robotics/hw/2026-11-20/cpp`, cold), a
`documentSymbol` that lost the race answered `-32801` in 302 ms, and an identical re-ask 2 s later
with **no change in between** answered 2 symbols:

```
change : documentSymbol -> ERROR {"code":-32801,...}  (+302ms)
same   : documentSymbol -> 2 symbols                  (+292ms)
```

So the ceiling is not what loses the answer. The problem is that nothing ever triggers the second
ask.

### 3. `ensure_open` reuse broke the first request — **PARTLY CONFIRMED: it is the trigger, not the reuse**

The reuse itself is correct. `open_document` (`document_sync.rs:36-41`) returns the stored version
when the text matches, and sends no second `didOpen`. The spurious `-32801` the reuse was meant to
prevent is still reachable, because `ensure_open` and the shell's open are two separate callers
and **the shell's open arrives second**:

```
src/lib/lsp/probeRealOrder — ORDER ON FRESH OPEN: [ "SYMBOLS", "open v1 \"int main() {}\\n\"" ]
```

The breadcrumb is a child of the shell (`EditorStage.tsx:122`), and React runs child effects before
parent effects, so `Breadcrumb`'s `lspSymbols` (`Breadcrumb.tsx:62`) reaches the backend before
`useDocumentSync`'s `lspOpenDocument` (`documentSync.ts:51`). `ensure_open` therefore finds no
document and announces one **from disk** (`document_sync.rs:67-73`, `read_document` at
`document_sync.rs:81-94`), which is raw bytes decoded with `String::from_utf8`, not the editor's
`decode_text`, which strips a UTF-8 BOM (`src-tauri/src/workspace/encoding/decode.rs:17-21`).

Two ways that open becomes a mid-flight change, both measured against the real hook:

```
A slow open:  [ "OPEN  \"x\\n\"", "CHANGE \"x\\n\"" ]   <- open took 400ms > CHANGE_DEBOUNCE_MS(350)
C empty->real:[ "OPEN  \"\"", "CHANGE \"real content\\n\"" ]  <- restore sets path before text
```

The first is `documentSync.ts:86-119`: the text effect has no `opened.current` guard on entry, so
with a cold server whose open round trip exceeds `CHANGE_DEBOUNCE_MS = 350`
(`documentSync.ts:9`) the debounce fires while `opened.current` is still `null` and sends a
`didChange` with the text already sent. The second is the same file plus
`useSessionPersistence.ts:117-121`, which sets `activePath` after the buffers read, so the shell
can render a path whose buffer text is still `""` (`useShell.ts:102`).

Either way a `didChange` lands in the window between `ensure_open`'s `didOpen` and clangd's answer,
and clangd cancels the in-flight request. Verified with the real server on the real file:

```
same   : documentSymbol -> 2 symbols                 (+292ms)   no didChange at all
change : documentSymbol -> -32801                    (+302ms)   didChange mid-request
```

### 4. The consumer gives up before the retry — **CONFIRMED as the second half, and it is worse than "gives up"**

Neither consumer retries, and both converge on the same neutral sentence:

- `useStructureSymbols.ts:52-56` runs the load once per `(source, session, path, load)`
  (`useStructureSymbols.ts:58`). On failure it sets `error` and stops. It has no dependency that
  changes when the deferred answer would land, so it never asks again.
- `Breadcrumb.tsx:38-75` does exactly the same; its effect deps are `[root, activePath, running]`
  (`Breadcrumb.tsx:75`), none of which changes when symbols become available.
- `parse_completion_item.rs:174-176` returns the _retryable_ error rather than waiting, and
  `errors.ts:33` classifies it `retryable`, so `symbolFailureNotice` returns `null`
  (`errors.ts:47`) and the popup falls through to
  `structureStatus`'s empty branch — `structure.ts:102-104`, "The language server returned no
  symbols for this file."

That sentence is a lie in this case: the server was never asked successfully, and the honest state
is "cancelled by a document change, retrying". The silence fix moved the failure from a visible
error to a false statement of success.

**A second, independent defect:** `defer_symbol` returns `None` when a waiter is already registered
for the path (`symbol_retry.rs:42-49`), and `parse_completion_item.rs:166-168` then returns the
error immediately. Two consumers asking for one document (which is exactly what happens — the
breadcrumb and the popup both call `lspSymbols`) means **the second one can never be deferred**,
and the comment at `parse_completion_item.rs:165` ("the first one's re-issue covers it") does not
hold, because the first one's re-issue answers the first one's promise, not the second's.

## Which tests passed while the feature was broken, and why they could not catch it

All of these passed at `ecb0d8f` (alpha.109) with the feature dead:

| test                                                                        | file                            | why it could not catch it                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `one_outstanding_waiter_per_document_and_one_wake`                          | `symbol_retry.rs:84`            | Asserts the map bookkeeping only. It calls `wake_deferred_symbol` by hand, so it never asks whether any production path calls it on open.                                                                                                                                                       |
| `clearing_a_waiter_lets_a_later_failure_wait_once`                          | `symbol_retry.rs:103`           | Same: the ledger in isolation.                                                                                                                                                                                                                                                                  |
| `a_document_change_wakes_the_waiter`                                        | `symbol_retry.rs:123`           | Proves `change_document` wakes a waiter — but it _calls_ `change_document` first. It proves the trigger works when fired; it cannot prove anything fires it on an open.                                                                                                                         |
| `only_content_modified_is_recognised`                                       | `symbol_retry.rs:72`            | String parsing of the error only.                                                                                                                                                                                                                                                               |
| `-32801 ContentModified shows the normal empty state, not an error`         | `StructurePalette.test.tsx:111` | **The most damaging one.** It injects a `-32801` rejection through the `load` seam and asserts the panel prints "returned no symbols". That asserts the exact false sentence the bug produces. The test was written to protect the silence fix, and it now pins the wrong behaviour as correct. |
| `-32801 ContentModified leaves the breadcrumb quiet and the symbol row out` | `Breadcrumb.test.tsx:93`        | Same shape: asserts the symbol row is absent after a `-32801`, i.e. asserts the empty breadcrumb is correct.                                                                                                                                                                                    |
| `-32801 ContentModified is retryable, never wording`                        | `errors.test.ts:29`             | Tests the classifier, not whether a retry happens. `retryable` is the _name_ of the class; nothing in the codebase acts on it.                                                                                                                                                                  |

The gap is structural, and there are three distinct holes:

1. **Every retry test drives the trigger instead of asking what fires it.** `symbol_retry.rs:123`
   calls `change_document` itself. No test opens a document and then asserts that a symbol request
   which lost the race eventually answers _with no further call from the test_. That is precisely
   the user's scenario and precisely what is missing.
2. **No test crosses the seam.** The Rust tests stop at `defer_symbol`; the React tests stop at the
   `load` seam with a hand-thrown error. Nothing drives `open document → request symbols → server
answers` end to end, which the brief asked for and which is the only shape that can see a
   request that is never re-issued. `scripts/lsp-smoke.ts` speaks to a server but never sends
   `textDocument/documentSymbol`.
3. **Two tests assert the broken outcome as the expected one.** `StructurePalette.test.tsx:111` and
   `Breadcrumb.test.tsx:93` both encode "a `-32801` means an empty surface" as the contract. A
   correct fix must change them, because the whole point is that a `-32801` on open must end in
   symbols, not in the empty sentence.

## Where the log is missing a breadcrumb

`src-tauri/src/logging/breadcrumbs.rs` has entries for `lsp_started`, `lsp_failed` and `lsp_exited`
only. There is **no line for a symbol request, a `-32801`, a deferral, a wake, or a give-up**, so
`~/Library/Logs/quarry/quarry.log` can never explain this failure — it shows only server
start/stop. The brief asks to say so if the log is empty at that moment: it is, and it is empty by
construction, not for lack of a failure. A fix should add one line per deferral outcome at minimum.

## What a correct fix has to address

Not a longer timeout (`SYMBOL_DEFER_BOUND` is not the limiter, hypothesis 2). The deferral is the
problem, so the deferral changes:

1. **A symbol request on open must not depend on a `didChange`.** Either make `lsp_symbols` wait
   for the open to settle and re-ask itself on a bounded schedule that does _not_ require a
   buffer change (the measured answer comes back in ~300 ms, so a single delayed re-ask is
   cheap), or remove the race by having `ensure_open` and the shell's open agree on one text so no
   mid-request change is possible.
2. **Make the second consumer work.** `defer_symbol` returning `None` must not mean "return the
   error"; every awaiting consumer needs its own answer, or the re-issue must be shared.
3. **Do not print "returned no symbols" for a cancelled request.** `structureStatus` needs a state
   for "cancelled, retrying", distinct from "the server returned nothing".
4. **Add the log line**, so the next report of this has evidence instead of a silence.
5. **Replace the two tests that assert the breakage**, and add the end-to-end test the brief asks
   for: open a document, request symbols while the race is live, assert symbols arrive without the
   test sending any further change.

## Reproductions kept

`~/dev/rdm/quarry-symbols-probe/` holds the LSP probes and the real-server transcript
(`probe-order-real.ts` is the decisive one: `same` → 2 symbols, `change` → `-32801`). The React
seam probes were deleted after use; they are reproducible from the snippets quoted above.
