# 037 — `quarry` CLI

## The three questions

1. **Second-launch forwarding did not exist.** `src-tauri/src/lib.rs` registered opener, dialog,
   updater and process plugins but not `tauri-plugin-single-instance`; no argv callback existed.
   Added `tauri-plugin-single-instance = "2"` and registered it as the _first_ plugin. Its callback
   parses argv and routes the request. When no instance is listening, a launch with the request in
   argv reaches the same route through `boot::install`.
2. **No external path command existed.** The Rust side had `windows::new_window`,
   `windows::reveal_window`, `project::open_project` and session restore from `settings.json`;
   nothing accepted a path from outside. The frontend already had `openRoot`, `openPath` and
   navigation/reveal in `useWorkspace`, so the backend only queues a request for one window label
   and the webview calls that existing activation path after its session restores.
3. **App discovery had two real targets on this machine.** `/Applications/quarry.app` (alpha.112,
   bundle id `land.jyz.quarry`) and the repo's universal release bundle under
   `src-tauri/target/universal-apple-darwin/release/bundle/macos/quarry.app` both exist; no debug
   binary was present. The CLI finds a running instance through the plugin's socket, otherwise
   tries LaunchServices by bundle id, falls back to `/Applications/quarry.app`, and accepts
   `QUARRY_APP` (a `.app`) or `QUARRY_BIN` (a raw binary) overrides. Bundling and updater untouched.

## Design

- `quarry` with no argument starts or activates the app.
- `quarry <path>` canonicalizes the path and refuses a missing one on stderr with exit 1.
- With an app running, the CLI writes the plugin's exact frame (`cwd\0\0<argv joined by \0>`) to
  `/tmp/land_jyz_quarry_si.sock`. No second process starts and no window is activated.
- With no socket, the CLI launches the app with `--quarry-open <absolute-path> [--quarry-line N]`.
  A cold start reads that argv after windows restore; a launch into an already-running app is
  forwarded by the single-instance plugin.
- The user-facing `file:line` split happens in the CLI, so a colon in a real filename cannot be
  mistaken for a line. An existing file named `file:42` wins over the line reading.
- Both entry points land in `open_request::route`. It picks the live window whose recorded project
  root contains the path, most specific first; otherwise the `main` window with the path itself
  (folder) or its parent (file) as project. `new_window` is not on this path.
- The backend queues per window label and emits a small event. The webview drains its own queue
  after restore, switches project if needed, opens the tab and reveals `line - 1`.
- Two baseline lint failures at HEAD (non-null assertions in `derive.test.ts` and a descending CSS
  specificity in `todo.css`) were fixed so the repo gate can go green.

## Files changed

- `src-tauri/Cargo.toml`, `Cargo.lock` — single-instance plugin.
- `src-tauri/src/lib.rs`, `boot.rs`, `startup.rs` — plugin registration, startup dispatch, command.
- `src-tauri/src/open_request/` — argv contract, socket transport, per-window queue, routing,
  window selection and their tests.
- `src-tauri/cli/` — the CLI crate (`src/main.rs` plus its modules), path/line parsing, app lookup
  and tests. It moved out of `src-tauri/src/bin/quarry-cli/` after alpha.114: a second binary in the
  app package made Tauri's macOS bundler expect `quarry-cli` in the `universal-apple-darwin` output,
  which plain cargo cannot build. The app package has one binary again; `default-run = "quarry"`
  stays.
- `src/ui/app/useOpenPath.ts`, `useShellGlue.ts` — the webview side of the queue.
- `README.md` — build/install lines and behavior.
- `src/lib/themes/derive.test.ts`, `src/ui/todo/todo.css` — baseline lint fixes.

## Verification

`bun run gate` — all 11 steps passed on macOS:

- file size, types, scripts, docs dependencies, unstyled classes, format, lint
- `cargo fmt --check`, `cargo nextest`, `cargo clippy`, frontend tests

`cargo check --workspace --all-targets` and `cargo build --release -p quarry-cli` also passed, with
`CARGO_TARGET_DIR=/Users/jyz/dev/monorepos/quarry/src-tauri/target` on every cargo call. The CLI
build line is `cargo build --release -p quarry-cli --manifest-path src-tauri/Cargo.toml`; the gate
runs cargo checks, tests and clippy with `--workspace` or `--all` so the CLI crate is included.

`tauri build --bundles app --target universal-apple-darwin` bundles `quarry.app` and its updater
archive again with no missing-binary copy, and `bun run gate` passes all 11 steps with the CLI
tests included. `default-run = "quarry"` is unchanged.

Argument tests cover no argument, one path, a missing path, more than one path, `file:line`,
a Windows drive and a positive-line check. `open_request::tests_transport` binds a fake Unix
listener and asserts that the bytes the CLI writes are the plugin's exact frame
(`cwd\0\0<argv>`), that `parse_app_args` turns those bytes back into the path and line, and that a
missing listener is a miss rather than a launch. `open_request::tests::selection` proves that a
window whose project contains the path wins and that no new window is chosen. No app was launched
during the final proof, so no window or focus was taken.
