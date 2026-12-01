# Still "No symbols." on alpha.111

Screenshot after `0.1.0-alpha.111`: the structure/breadcrumb area reads **"No symbols."** for an open
C++ file. The log for that session contains **no symbol breadcrumb at all** — `rg -n symbol
~/Library/Logs/quarry/quarry.log` returns nothing, so either the breadcrumbs that `#247` claimed to add
never ship, or the symbol path never runs in this situation.

Installed app is `0.1.0-alpha.111` (`defaults read /Applications/quarry.app/Contents/Info.plist
CFBundleShortVersionString`), and the log shows clangd starting for the project:
`[lsp] start clangd clangd::/Users/jyz/dev/robotics/hw/2026-11-20/cpp`.

## Two questions, in this order

1. **Does the request even happen?** `#247` moved the wake to any server frame and re-asks once. Confirm
   from the code whether a `documentSymbol` request is issued on open at all, and whether the breadcrumb
   and the popup each ask. If the previous fix's code is in the shipped bundle (check the built JS for a
   distinguishing string rather than trusting the tag), say so.
2. **If it happens and clangd answers, where is the answer lost?** The parser may reject the shape
   clangd returns for this file — a `Grid` class defined in a header included as `.cpp`, nested
   `struct`/`class` members, or an empty `SymbolKind`. A real answer dropped by a strict parser looks
   exactly like "no symbols".

## The reproduction you must use

The project is `/Users/jyz/dev/robotics/hw/2026-11-20/cpp` — a CMake project with `src/main.cpp` and
`src/grid.cpp`. Run a real `clangd` against it the way the app does (same argv, `compile_commands.json`
present under `build/`), send `initialize` → `initialized` → `textDocument/didOpen` →
`textDocument/documentSymbol`, and **quote clangd's actual response**. That single exchange settles both
questions: either it returns symbols (so our client is at fault) or it returns empty (so the request or
the document state is at fault).

## Then fix

- If the client drops a valid answer, the parser is the bug: accept the shapes clangd actually sends.
- If the request never goes out, the trigger is the bug.
- Whatever the cause, the UI must distinguish **"the server returned nothing"** from **"the request
  failed"** — `No symbols.` for both is what made this take three attempts.
- Add the breadcrumb that `#247` promised and verify it appears in the log by running the same path in a
  test.

## Rules

- Files: `src-tauri/src/lsp/**`, `src/ui/structure/**`, `src/ui/breadcrumb/**`, `src/lib/lsp/**` and
  their tests.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`;
  `rustfmt --edition 2024` per Rust file; Windows-clean.
- `cargo test`, `cargo clippy --all-targets -- -D warnings`, `bun test`, `bun check`,
  `bun scripts/check-file-size.ts`, `bunx biome lint .`.
- Do not launch the app. You **may** run `clangd` directly against the fixture project — that is the
  measurement, not a GUI probe. Kill it by recorded PID.
- No push, tag, release, PR or `bun run gate`. Write files as you go; 200 words plus clangd's raw answer.
