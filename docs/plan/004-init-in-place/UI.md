# Init in place: the empty-state button

When a folder opens and no project marker is found, the app reports `ProjectKind::Unknown`. That is
the state where the user expects an **Initialize project** button: pick Rust or C/C++, and the
folder they opened becomes a project in place.

## UI lane (this brief)

Contract with the backend, which another lane is adding right now:

```ts
// src/lib/project/api/<new file>.ts
initProject(root: string, kind: "rust-bin" | "rust-lib" | "c-cmake" | "cpp-cmake", standard: string)
  : Promise<ProjectInfo>   // invoke("init_project", { root, kind, standard })
```

- Wrapper in `src/lib/project/api/`, exported from the api index, tested by asserting the invoke name
  and payload (the neighbouring wrappers show the shape).
- **Empty state**: when the open project's kind is `unknown`, the editor surface shows a short,
  quiet panel instead of a blank area — one sentence about the folder having no project, and one
  primary **Initialize project** button. Clicking it reveals the four kinds (Rust binary, Rust
  library, C, C++) plus a standard control (the existing new-project dialog already has
  `src/ui/projects/kinds.ts` for exactly this list — reuse it, do not retype the kinds), then
  scaffolds through `initProject`.
- On success, feed the returned `ProjectInfo` into the same path that opening a project takes, so the
  tree, status bar and language servers pick it up without a restart. Find that path in the shell's
  project-open wiring rather than inventing a second one.
- On refusal (the folder is not empty, or a write fails), show the backend's message as a notice, not
  a silent no-op — the backend is the authority on emptiness, so the UI must not pre-check it in a
  way that can disagree.
- The panel must not appear for a folder that already has a project; `unknown` is the only trigger.
- No project open at all is a different state and stays as it is now.

## Rules

- Files: `src/ui/projects/**`, `src/ui/app/**`, `src/lib/project/api/**`, `src/lib/consts/app.ts` if a
  shortcut is genuinely needed (it probably is not). Nothing in `src-tauri/**`.
- No file over 200 lines, tests included. Tabs 4 wide, print width 100; `bun fmt` then `bun fmt --check`.
- Reuse the existing dialog pieces and class conventions; a new stylesheet is named for what it
  styles, and `bun scripts/unstyled-classes.ts` must print 0.
- Tests: the panel shows only for `unknown`; the button offers the four kinds; a successful init
  activates the returned project; a refusal surfaces the backend message.
- Verify: `bun test`, `bun check`, `bun fmt --check`, `bun scripts/check-file-size.ts`,
  `bunx biome lint .`, `bun run scripts/unstyled-classes.ts`.
- Never launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; no file contents in the reply. Final message: 150 words plus red-then-green.
