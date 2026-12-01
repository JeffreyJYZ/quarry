# Find and replace is broken end to end

Owner: _"the entire find and replace experience is broken."_ No detail given, so the first job is to
establish what "broken" means from the code and from evidence — then fix the whole path, not one symptom.

The surfaces are `src/ui/search/**` (`SearchPalette`, `SearchHead`, `SearchReplace`, `SearchResults`,
`useReplace`, `useSearchQuery`, `useSearchToggles`), the backend is `src-tauri/src/search/**`, and the
IPC wrapper is `src/lib/project/api/search.ts`.

## Diagnose first — enumerate every stage and say which fail

Walk the path and record the actual behaviour of each step:

1. typing a query, and whether results appear and update;
2. toggles (case / regex / whole word / globs) actually changing results;
3. clicking a result — does it open the file at the right line and column;
4. the replace field and its preview — does the preview list the right files and the right replacement
   text;
5. **Replace all** — does it write, does the summary report the right counts, does the open buffer
   update afterwards or go stale (an editor showing pre-replace text is a data-loss bug, not a display
   bug);
6. replace-one and any per-result replace;
7. what happens when the search is still running, when it was cancelled, and when the query matches
   nothing.

Report each as works / broken / untested with file:line evidence. Note the recent change: search moved
from a child `rg` process to in-process crates (`alpha.110`), so **anything that depended on the old
argv or the old JSON parser is a prime suspect** — `parse_match_line.rs` was deleted, and the result
shape must have stayed identical.

## Fix

- Fix every stage that is demonstrably broken, at its own layer.
- The buffer-after-replace staleness, if present, is the highest-severity item: replacing on disk while
  an editor still holds the old text means the next save silently reverts the replacement.
- Do not redesign the UI. Match the existing components and classes.
- Every fix gets a test that fails first. For the replace path, drive it end to end against a temp
  directory rather than mocking the backend, because that is the seam that was never covered.

## Rules

- Files: `src/ui/search/**`, `src/lib/project/api/search.ts`, `src-tauri/src/search/**`, plus the
  editor's post-replace refresh if that is where staleness lives. Nothing in the LSP or the release
  tooling.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`;
  `rustfmt --edition 2024` per Rust file.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`,
  `bun scripts/unstyled-classes.ts`, `cargo test`, `cargo clippy --all-targets -- -D warnings`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; the reply is the works/broken table plus red-then-green per fix.
