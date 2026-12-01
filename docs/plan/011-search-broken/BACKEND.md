# "I can't search" — locate ripgrep the way the format tools are located

Report: project search finds nothing even though `rg` is installed. The prime suspect is the one this
repo already hit for formatters: a Dock-launched app inherits launchd's `PATH`
(`/usr/bin:/bin:/usr/sbin:/sbin`), so a bare `rg` spawn fails or resolves to nothing while the same
command works in a terminal. `src-tauri/src/format/tool_search.rs` exists precisely for that and
searches `PATH`, then `/opt/homebrew/bin`, `/usr/local/bin`, `$HOME/.cargo/bin`.

## Diagnose first, then fix

1. Read how `search_project` spawns ripgrep (`src-tauri/src/search/**`): bare `Command::new("rg")`,
   an absolute path, or a resolved one? Reproduce the failure the way the app sees it — run the same
   spawn with `PATH=/usr/bin:/bin:/usr/sbin:/sbin` — and quote the actual error.
2. If it is the PATH problem, resolve `rg` through the existing helper rather than adding a second
   copy: reuse `tool_search` (move it to a shared location if importing it from `format` is awkward),
   and report which path it resolved to.
3. Report a clear message when ripgrep genuinely cannot be found — "ripgrep (rg) was not found; install
   it with `brew install ripgrep`" — instead of an empty result list, which is indistinguishable from
   "no matches". That distinction is the second half of "I can't search".
4. Tests: resolution succeeds with a GUI-like PATH given a fake `rg` on one of the fallback dirs;
   failure names ripgrep; a real search still returns matches.

Do not change the search UI or the query syntax — another lane owns those.

## Rules

- Files: `src-tauri/src/search/**`, plus the resolution helper if it needs a shared home
  (`src-tauri/src/format/tool_search.rs` → a shared module, with `format` updated).
- No file over 200 lines; `rustfmt --edition 2024` per file; Windows-clean.
- `cargo test`, `cargo clippy --all-targets -- -D warnings`, `bun scripts/check-file-size.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus red-then-green.
