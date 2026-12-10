# A `quarry` command that opens a file or a folder

## What is wanted

Something like `code` or `zed`:

```
quarry                    # the app, as it would start from the Dock
quarry path/to/file.cpp   # opens that file, in its project
quarry path/to/folder     # opens that folder as the project
quarry path/to/file.cpp:42  # same, with the caret on line 42
```

Basic. It opens things; it is not a build tool and has no subcommands of its own.

## Establish before designing

- **Does the app already forward a second launch?** If `tauri-plugin-single-instance` is present and
  its callback reads argv, the CLI is mostly argument parsing plus finding the app bundle, and a
  second instance forwarding its own argv is the whole mechanism. If it is absent, that is the decision
  to make, not an implementation detail.
- **How a path reaches an already-running window today.** There is a `windows` API and a reopen path in
  the Rust side; check whether opening a path from outside is already expressible.
- **How the app is found on this machine**: `/Applications/quarry.app`, the repo's release bundle, or a
  dev build. A CLI that only works for one of those is not useful.

Write those three answers in the report before writing code.

## Scope

- One binary named `quarry`, built by cargo, installable somewhere on `PATH`. Document the install line
  in the README section that covers building.
- A path argument opens it in a running app; with no app running, the app starts with that path.
- A folder opens as the project. A file opens its project and the file in a tab. `file:line` puts the
  caret on the line.
- Never a second window for the same project — the existing window takes the path.
- No path, or a path that does not exist: say so on stderr and exit non-zero.

Do not add `--wait`, `--new-window`, `-g` or any other flag; the set above is the feature. Do not
change how the app is bundled, and do not touch the updater.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- Rust lives under `src-tauri/src`; keep every file under 200 lines and split by module directory.
- **Every cargo command passes `CARGO_TARGET_DIR=/Users/jyz/dev/monorepos/quarry/src-tauri/target`** —
  a worktree that builds its own target compiles the whole dependency tree a second time.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`, file-size, unstyled classes;
  Rust changes add `cargo nextest` and `clippy -D warnings`. The gate must pass on macOS; Windows and
  Linux compile in CI, so gate every `std::os::unix` behind `#[cfg(unix)]`.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- Work in `/Users/jyz/dev/worktrees/quarry/cli` on `feat/037-quarry-cli`; it is checked out at
  `origin/main` with `node_modules` symlinked. Never work in the shared checkout.
- Do not start a dev server. If you launch the app to prove the CLI, activate the checkout's debug
  binary only, and kill it by recorded PID in the same turn.

## Deliverable

A commit on `feat/037-quarry-cli`, the proof that a running app takes the second path instead of opening
a second window, tests for the argument parsing and the `file:line` split, and a report with the three
answers above, the files changed and the gate output.
