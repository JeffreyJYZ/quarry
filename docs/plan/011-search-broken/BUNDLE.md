# Bundle ripgrep into the app instead of finding one

Owner decision: search must not depend on a `PATH` lookup of `rg` at all — **ship a ripgrep with the
bundle**. This replaces the earlier "resolve rg the way formatters are resolved" plan.

## The choice to make first, and state it

There are two ways to have a ripgrep the app can call, and the lane must pick one and say why:

- **The `ripgrep` crate as a library** (crates.io, the same code as the `rg` binary): no binary to
  ship, no codesigning decision, works identically on every target, and the search loop moves into
  Rust in-process. Cost: `search_core.rs` currently drives a child process and parses
  `--vimgrep`-style lines, so this is a real refactor of one module — with `ignore`, `grep-searcher`
  and `grep-regex` doing what the flags do today.
- **A bundled `rg` binary** (Tauri `bundle.externalBin`): keeps the child-process design and the
  existing parser untouched, costs a per-platform binary in the bundle, must be signed and notarised
  with the app, and needs a build step per target (`linux`, `windows`, `macOS arm64`/`x64`).

Prefer the library if `search_core`'s flags map cleanly onto `grep-searcher` — that removes the whole
class of "the tool is missing" before it can happen, and removes a process spawn per search. If the
flag surface (glob filters, hidden-file rules, binary detection, max results, cancellation) does not
map cleanly, say exactly which flag blocked it and take the binary route.

## Either way

- The app must never report an empty result because a tool was missing; either search works or it says
  why it failed.
- Cancellation must still work — the current design kills the child on cancel; an in-process search
  needs its own stop flag checked per batch.
- Respect the repo's existing behaviour: skip `.gitignore`d paths, honour `.quarry` exclusions, cap
  results, and keep the result shape `search_core` returns today (`path`, line, column, preview).
- A test that proves the app searches **with no `rg` on `PATH` at all** — run it with
  `PATH=/usr/bin:/bin:/usr/sbin:/sbin` and assert matches come back. That test is the whole point of
  this change; without it the guarantee is unproven.

## Rules

- Files: `src-tauri/src/search/**`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` (only if the
  binary route is chosen), `src-tauri/build.rs` (only if a fetch step is needed). Nothing in `src/ui/**`.
- No file over 200 lines — split the search implementation across modules as needed.
- `rustfmt --edition 2024` per touched file; Windows-clean, no unix-only APIs.
- `cargo test`, `cargo clippy --all-targets -- -D warnings`, `bun scripts/check-file-size.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go. Report: which route, why, the flag-by-flag mapping if the library route, and
  the red-then-green output from the no-`PATH` test.
