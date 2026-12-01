# Window restore: what a restore will get wrong

Audit of branch `probe/window-restore-audit` at `5be4730`, read against `feat/window-restore`'s brief without touching it. Every claim names a file and line in this tree.

## 1. What is persisted today, and who writes it

**One global file, one schema, no window identity anywhere.** `SETTINGS_FILE = "settings.json"` (`src-tauri/src/settings/settings_file.rs:10`), resolved under `app_config_dir()` (`src-tauri/src/settings/settings_core.rs:83-88`), which on this machine is `~/Library/Application Support/land.jyz.quarry/settings.json`.

The stored shape is flat and singular: `last_root`, `open_files`, `active_file`, `rail_collapsed`, `debug_open`, `git_open`, `dock_tab`, `dock_expanded`, `recent_roots`, `run_configurations`, `run_forms`, `recent_files`, `new_project_parent`, `preferences` (`src-tauri/src/settings/settings_core.rs:12-59`). Nothing in it is keyed by window label.

**Two windows do overwrite each other today, and it is a bug, not a schema that only needs widening.** Every window mounts the same hook (`src/ui/app/useShellGlue.ts:163-181` → `useSessionPersistence`), which reads the file once (`useSessionPersistence.ts:57`) and writes the whole document back on a 400 ms debounce (`:18`, `:169`) and on `visibilitychange → hidden` (`:175-181`). There is no window-label check: `rg "getCurrentWindow|window.label" src/` finds only `useFullscreen.ts:2,20`. So window B's kick-off write replaces window A's project, tabs and active file with B's. Last writer wins.

Three consequences the sibling must design around:

- **The write is a read-modify-write with no lock.** `settingsForWrite` spreads the value captured at launch and lays this window's fields on top (`src/lib/project/api/settings.ts:58-60`). The Rust side renames atomically per write (`settings_core.rs:96-132`, `atomic_write.rs:74-87`), so no file is ever torn — but two concurrent read-modify-writes still lose one window's fields.
- **`recentRoots` is written by a different path and will be clobbered.** `rememberRoot` does its own read-modify-write in Rust on every project open (`src-tauri/src/settings/remember_root_value.rs:29-41`), and `recentRoots` is _not_ in the session snapshot (`sessionSettings.ts:6-19`, `useShellSnapshot.ts:20-33`). The next debounced session write restores the launch-time list, so another window's just-opened project disappears from Recents.
- **A typed new key must be added to `SETTINGS_KEYS`, or one bad value resets the whole file.** An _unknown_ key is harmless — it lands in `#[serde(flatten)] extra` and round-trips verbatim (`settings_core.rs:56-58`, proven by the `futureFlag` cases at `tests_2.rs:34-38` and `tests_read_repair.rs:135`). But the moment `windows` becomes a typed field, a malformed value fails deserialization, and `parse_tolerant` can only name the culprit when it is in `SETTINGS_KEYS` (`src-tauri/src/settings/settings_read.rs:22-37`, `:105-127`); an unlisted typed field makes it return `None`, which falls through to `reset_settings` and moves the file to `.bad` with defaults behind it (`settings_read.rs:64-66`, `:130-140`). That would silently close every window the user had open — the exact failure this work exists to prevent. The alternative is to keep the list untyped inside `extra`, which cannot fail this way but also cannot be validated.

## 2. What each window owns, and what survives a restart now

| Per-window state                                          | Persisted today                                                                                     | Where                                                                                                                  |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Project root                                              | yes, globally (one value for all windows)                                                           | `sessionSettings.ts:31` → `last_root`                                                                                  |
| Open tabs                                                 | yes, globally                                                                                       | `sessionSettings.ts:32` → `open_files`                                                                                 |
| Active tab                                                | yes, globally                                                                                       | `sessionSettings.ts:33` → `active_file`                                                                                |
| Left rail collapsed                                       | yes, globally                                                                                       | `sessionSettings.ts:34`                                                                                                |
| Git panel open                                            | yes, globally                                                                                       | `sessionSettings.ts:35`                                                                                                |
| Dock tab / dock expanded                                  | yes, globally                                                                                       | `sessionSettings.ts:36-37`; `null` means "follow error count" (`settings_core.rs:35-37`)                               |
| Panel sizes (rail, dock, terminal, outline, disasm-width) | yes, but user-wide, not per window                                                                  | `preferences.panelSizes`, `useSettings.ts:106-111`                                                                     |
| Window geometry, maximised, fullscreen                    | **no** — nothing reads or writes it                                                                 | no `outer_position`/`monitor` match in `src-tauri/src`; no `tauri-plugin-window-state` in `src-tauri/Cargo.toml:21-38` |
| Terminal panel open                                       | **no** — `terminalOpen` is local state                                                              | `src/ui/app/usePanels.ts:18`                                                                                           |
| Terminal tabs, cwd, scrollback, live process              | **no** — nothing about a PTY is stored                                                              | `src/ui/app/sessionSettings.ts:6-19` has no terminal field                                                             |
| Disassembly split open/width                              | **no**                                                                                              | `usePanels.ts:20,22`                                                                                                   |
| Split editor open, which file, its width                  | **no** — `useSplit` keeps all three in local state, so even `panelSizes.splitWidth` is unused there | `src/ui/app/useSplit.ts:37-39`                                                                                         |
| Editor scroll and caret per tab                           | **no**                                                                                              | absent from `sessionSettings.ts:6-19`                                                                                  |
| Settings page open / which tab                            | no, correctly                                                                                       | `usePanels.ts:23-25`                                                                                                   |

New windows are built from constants, not from geometry: `WIDTH 1360`, `HEIGHT 880` (`src-tauri/src/windows/contract.rs:15-18`) applied in `open_window` (`src-tauri/src/windows/mod.rs:31-35`). The first window comes from the same numbers in `src-tauri/tauri.conf.json:13-24`. So today every extra window is the same size and the OS picks its position; a restore needs a new persistence path _and_ new builder arguments.

## 3. Where restore runs, and the empty-window flash

Restore has no launch-time home in Rust. It is a React effect inside every window's first render: `useShell` → `useShellGlue` → `useSessionPersistence` (`src/ui/app/useShell.ts:144`, `src/ui/app/useShellGlue.ts:163`), mounted from `src/ui/App.tsx:6`. The Rust `setup` only builds the menu and the Dock item (`src-tauri/src/lib.rs:187-192`); it reads no settings and creates no windows. `RunEvent::Ready` only prints a startup mark (`src-tauri/src/lifecycle.rs:20-27`).

That means a window is shown **before** its state exists, and the gap is not one frame:

1. the window paints with `project === null` — `src/ui/main.tsx:21` marks `first-paint`;
2. `readSettings` is an IPC round trip (`useSessionPersistence.ts:57`);
3. `openProject` is another (`:73`);
4. then `readTextFile` per tab, **sequentially** (`:82-107`), so a 14-tab session — the size of the one in this machine's real `settings.json`, measured `openFiles.length === 14` — is 14 round trips before the window looks restored.

Restoring N windows multiplies that by N unless restore moves to a plan computed in Rust and applied in the builder, or the windows are created hidden and shown after their own state lands. Neither exists today; `open_window` builds and shows in one call (`windows/mod.rs:44-47`).

**A second, related defect the brief does not mention:** a window created by New Window _immediately overwrites itself_ with the persisted session, because restore runs unconditionally in every window. "New Window" therefore opens the last project rather than an empty window. Whatever the restore path becomes must skip restore for a deliberately-created window, or the two features fight.

## 4. Failure modes

**Project moved or deleted.** `openProject` rejects, and the catch at `useSessionPersistence.ts:123-135` rewrites the file with `lastRoot: null, openFiles: [], activeFile: null` and **tells nobody** — no `onNotice` call on that path, unlike the unreadable-tab path at `:109-116`. So a missing root today silently becomes "no project" _and_ erases the record. A per-window restore must invert that: keep the entry, restore the window without the project, and report in that window, as the brief demands (`BRIEF.md:16-18`). Note the strictness upstream: `open_project` canonicalises and fails (`src-tauri/src/project/cargo_manifest.rs:26-31`), so a moved directory is an error, not a fallback.

**Off-screen after a monitor change.** Nothing in the tree reads monitor geometry, and `core:default` is the only window permission granted (`src-tauri/capabilities/default.json:6-15`), so a restore that starts writing `x`/`y` must also work out which monitors exist and clamp into one. A persisted position on a disconnected display is otherwise a window the user cannot reach, and on macOS the app keeps running with it (`lifecycle.rs:8-11`).

**Two windows restoring the same project.** Filesystem access is fine — the allowed-root registry is process-global and a set (`src-tauri/src/workspace/roots.rs:15-19,25-34`). But the language server is **one session per `{kind}::{root}`** (`src/lib/lsp/served.ts:38-40`, map at `src-tauri/src/lsp/handshake_timeout.rs:49-51`, claimed once at `start_lsp.rs:100-107`). Two windows on one root therefore share it, and the _first_ window to unmount or change root calls `stopLsp` (`src/lib/lsp/session.ts:60-70`), killing the server the other window is still using. Same class: closing one window does not kill children — only the last close does (`src-tauri/src/lifecycle.rs:28-36`, `src-tauri/src/shutdown/mod.rs:56-66`) — so a restored set must not assume per-window teardown.

**A terminal with a live process at quit.** PTYs are process-owned, not window-owned, and are killed when the last window closes (`shutdown/mod.rs:44-51`, `pty/impl_ptystate.rs:49-57`). A live process does not survive, and since nothing about a terminal is persisted, a restore reopens nothing: the user's running build is simply gone. The honest options are "reopen a shell in the same cwd" or "say the process was stopped"; silently showing an empty terminal panel is the worst of the three. A stored cwd that no longer exists is already a hard error (`src-tauri/src/pty/validate_cwd.rs:15-28`), so a restore must handle it rather than fail quietly.

## 5. Zed and VS Code, established from docs only

- **Zed** has `restore_on_startup` with `last_session` ("restore all workspaces that were open when quitting Zed"), `last_workspace` and `none` — the same three-way choice this brief wants, defaulting to restoring the set. Zed also has an open bug where **New Window ignores `restore_on_startup` and opens Launchpad** (`zed-industries/zed#60720`), which is the exact collision named in §3.
- **VS Code** defaults `window.restoreWindows` to `all` — every window from the previous session is restored — and added `preserve` in 1.52 to force it even when the last window was closed by other means. `none` and `one` are the opt-outs.

The pattern both share, and the one thing we are missing outright: **a setting, with "restore the last set" as the default**, rather than an unconditional behaviour with no escape hatch. Neither product persists terminal _processes_; both reopen the shell, which supports the §4 conclusion.

## Headlines

1. One global `settings.json`, flat and unkeyed; every window writes it, so windows overwrite each other today — this is a bug plus a schema change, not just a schema change.
2. Root, tabs, active tab and panel flags survive globally; geometry, terminals, disassembly and the split pane are lost even for one window, and nothing reads a monitor.
3. Restore is a per-window React effect after first paint with sequential file reads, so N windows means N empty flashes; a New Window also overwrites itself with the last session.
4. Four named failures: a missing root silently erases its own record; geometry has no monitor clamp; two windows on one root share an LSP session that the first one to unmount kills; no terminal survives.
5. Zed and VS Code both make "restore the last set" a defaulted setting; neither restores processes.
