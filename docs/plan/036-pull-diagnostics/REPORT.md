# 036 project-wide diagnostics — measurement and chosen path

## Why the path changed

The user first chose a pull path: ask clangd about each project file. That is impossible here. Both
clangd builds on this machine reject `textDocument/diagnostic` with `-32601 method not found`, for a
never-opened file and for one already parsed, and neither advertises `diagnosticProvider`.

The user then chose the other path: open the project's own source files in the background so the
existing push path fills the Problems store. The pull measurement is kept below as the evidence.

## The pull measurement (rejected path)

Client declared `{"textDocument":{"diagnostic":{}}}` at initialize. The server answered with 31
capability keys and no `diagnosticProvider`; `textDocument.diagnostic` was absent.

```json
--> {"jsonrpc":"2.0","id":103,"method":"textDocument/diagnostic","params":{"textDocument":{"uri":"file:///…/src/main.cpp"}}}
<-- {"jsonrpc":"2.0","id":103,"error":{"code":-32601,"message":"method not found"}}
```

clangd's own log: `reply:textDocument/diagnostic(103) 0 ms, error: -32601: method not found`.
`src/mathx.cpp`, `include/mathx.hpp`, a parsed `didOpen` file, a repeat ask, and
`workspace/diagnostic` all got the same reply.

| Binary                              | Version                | `diagnosticProvider` | Pull ask |
| ----------------------------------- | ---------------------- | -------------------- | -------- |
| `clangd` on PATH (Xcode)            | Apple clangd 21.0.0    | null                 | `-32601` |
| `/opt/homebrew/opt/llvm/bin/clangd` | Homebrew clangd 23.1.6 | null                 | `-32601` |

- Three unopened asks: 50, 51, 52 ms wall each (the probe client's 50 ms poll interval; clangd logs
  `0 ms` for every reply).
- Full pull probe: 1,863 ms and 1,911 ms including configure, build, startup and all asks.
- No full report or unchanged-chunk shape exists: the method is rejected before a result is made.

Reproduce: `bun run scripts/lsp-pull-probe.ts [path/to/clangd]`.

## The background-open measurement (chosen path)

`bun run scripts/lsp-background-probe.ts` on the repo's own CMake fixture, with the product's
hand-off flags read from `src-tauri/src/lsp/handoff/compose.rs`:

```
  before     0 publish(es) with no file opened
  open       src/main.cpp     1ms (send only)
  open       src/mathx.cpp    0ms (send only)
  open       include/mathx.hpp 0ms (send only)
  published  4 publish(es) for 3 opened files
  total      623ms including configure, build and startup
```

Sending is sub-millisecond per file; the pass is bounded at 200 files, 4 in flight, with a macrotask
between batches. The probe kills its clangd child and removes its temp project in `finally`.

## What was built

- `src/lib/lsp/backgroundDocuments.ts` — candidate selection: served extensions, running servers,
  editor buffers excluded, build trees excluded, sorted, capped at 200.
- `src/lib/lsp/backgroundRunner.ts` — bounded, cancellable batches with a macrotask yield.
- `src/lib/lsp/useBackgroundDocuments.ts` — one pass per project open; `didOpen` from disk;
  `didChange` for a disk change seen on `fs://changed`; `didClose` on project close, off switch,
  or disappearance; drops a document when a real editor open takes it over. No diagnostics store
  code is touched — the pushed rows keep landing where they always did.
- Settings: `backgroundDocuments` in `Preferences`, default true, with a checkbox in the user
  preferences. The Rust settings struct keeps unknown preference keys in its `extra` map, so this
  stays a frontend-only setting without a new backend field.
- Wiring: `useShellDiagnostics` runs the hook with the project's build roots and every editor buffer
  path; `useShell` supplies them from the workspace and settings. `useShellRunControls` holds the
  run-control block that `useShell` would otherwise carry past the 200-line limit.

No dev server was started. No push, tag or release.

## Tests

- `src/lib/lsp/backgroundDocuments.test.ts` — extension/server filtering, editor and build exclusions,
  cap and stable order, path-prefix boundaries.
- `src/lib/lsp/backgroundRunner.test.ts` — concurrency bound, macrotask yield between batches,
  one failure does not end the pass, cancellation stops before the next batch.
- `src/lib/lsp/useBackgroundDocuments.test.tsx` — opens unvisited files once, skips editor buffers,
  re-sends on disk change, takes over on a real open, closes on project close, off switch opens none.
- `src/ui/app/useShellDiagnostics.test.tsx` — mock extended for the new hook.

`bun test`: 1700 pass, 0 fail. `bun check`: no type errors in 857 files. `bunx biome lint`: 0 errors
(29 pre-existing warnings, 4 infos).

Final gate, with the shared cargo target
(`CARGO_TARGET_DIR=/Users/jyz/dev/monorepos/quarry/src-tauri/target bun run gate`):

```
  PASS  file size (200 lines)
  PASS  types (bun check)
  PASS  cargo fmt --check
  PASS  types (scripts)
  PASS  docs dependencies
  PASS  unstyled classes
  PASS  format (bun fmt --check)
  PASS  lint (biome)
  PASS  frontend tests
  PASS  cargo nextest
  PASS  cargo clippy
  11 of 11 steps passed
```

An earlier gate run failed only on a full local cargo target (disk exhaustion) and an unused type in
the probe; both were fixed before the run above. One later run failed a single unrelated
`commentString` case; it passed in isolation and the immediate re-run above was fully green.
