# A new terminal should start at the project root

Owner: _"why does the terminal start in src"_ — with `src/main.cpp` open, a new terminal opens in
`src/`, not the project root.

Cause: `src/ui/terminal/useTerminalSessions.ts:50-53` chooses
`parentDir(activePath) ?? root` — the active file's directory when a file is open, the root otherwise.
The same rule appears in `useTerminalRestart.ts` when a terminal is restarted, so both paths must change
together or a restart would silently move the shell to a different place than a fresh open.

## Change

- A new terminal starts in the **project root**, whatever file is open.
- Restarting a session keeps the directory that session was opened in — do not "fix" a restart into
  jumping to the root; a restart should not move your shell. If the stored cwd is missing, the root is
  the fallback.
- If a "open terminal here" convenience already exists anywhere (a context-menu item, a palette row),
  leave it alone — this is about the default, not about removing a deliberate way to pick a directory.

## Proof

Tests: a session created with an active file inside `src/` starts at the root; with no active file it
starts at the root too; a restart reuses the stored cwd rather than recomputing it, and falls back to
the root only when that stored path no longer exists. Red first — today the first test fails because it
gets `src`.

## Rules

- Files: `src/ui/terminal/**` only, plus their tests.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus red-then-green.
