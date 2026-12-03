# CTest: the third test suite

## Why

quarry's test dock has two sources, Cargo and gtest. A CMake project that registers tests with
`add_test` shows **zero** tests while `ctest -N` in its build directory lists them; `enable_testing()`
changes nothing in quarry. Measured 2026-12-01: `ctest -N` → `Total Tests: 2`, quarry → `items: []`.

CLion lists these, so this is the parity gap, not a nicety.

## What to build

- **A `ctest` module beside `src-tauri/src/test_task/gtest`.** Find the build directory by looking for
  `CTestTestfile.cmake` — the project's `build/` first, then the directories `CMakeCache.txt` and
  `compile_commands.json` point at. Run `ctest --test-dir <build> -N` through the same
  `capture_program` the gtest list uses, with a timeout, and parse `  Test #N: <name>`.
  `resolve::command` already finds `/opt/homebrew/bin/ctest`.
- **The trap that made the first probe lie:** for a CMake project `build_root` is the _source_
  directory, where `ctest -N` correctly reports `Total Tests: 0`. Never run ctest there; pass
  `--test-dir`.
- **A `ctest` branch in `dispatch::list`** for `Cmake | CompileCommands`, and no double note: a CMake
  project must not print an empty-gtest note and an empty-CTest note at once. When there is no
  `CTestTestfile.cmake`, say that instead of nothing.
- **Run routing by suite, not by name shape.** `gtest/parse.rs` treats any dotted, `::`-free name as
  gtest, so a CTest case named `GTestSuite.CaseA` would go to `--gtest_filter` and `PlainCase` would go
  to Cargo. `TestItem` already carries `suite`; make the run pick on it and execute
  `ctest --test-dir <build> -R '^<name>$'`.
- **The frontend label.** `TestItem.suite` is documented as only `cargo` or `gtest`
  (`src-tauri/src/types/launchfile.rs`, `src/lib/project/api/search.ts`); add `ctest`. `groupByBinary`
  already groups on `binary`, so the panel needs no new shape.

Keep gtest and Cargo exactly as they are; a CMake project with GoogleTest must still list its cases
through `--gtest_list_tests`, and must not now show duplicates from CTest.

## Verification

A fixture proves it, not a claim: `enable_testing()`, `add_executable`, `add_test`, configured with
`/opt/homebrew/bin/cmake`, then `list_tests` returns the cases and a run reports passed. Add a second
fixture with `enable_testing()` missing and assert the note explains it. Do not touch the user's
projects and never run anything under `/Users/jyz/dev/robotics`.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- Files under 200 lines, split by module directory. Rust under `src-tauri/src`, frontend under `src/`.
- **Every cargo command passes `CARGO_TARGET_DIR=/Users/jyz/dev/monorepos/quarry/src-tauri/target`** —
  a worktree with its own target compiles the whole tree again.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, file-size, unstyled classes;
  plus `cargo nextest` and `clippy -D warnings`.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- Work in `/Users/jyz/dev/worktrees/quarry/ctest` on `feat/038-ctest`; `node_modules` is symlinked.
  Never work in the shared checkout.
- Do not start a dev server, and never launch the app.
