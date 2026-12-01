# Explorer right-click: create a file or folder in the project root

Report: right-clicking in the explorer offers no way to create a file or folder at the project root.

Context that matters: `create_file`, `create_dir`, `rename_path` and `delete_path` already exist as
commands (`src-tauri/src/files/**`, registered in `lib.rs`), so this is most likely a missing menu, a
missing root target, or both — establish which before building anything.

## What to establish first

1. Does the explorer have a context menu at all, and what rows does it show today (`src/ui/explorer/**`
   or wherever the tree lives)? Name the component and the rows.
2. Is there an existing "new file" / "new folder" path reachable some other way — the command palette,
   a header button, `Cmd+N`? If so, the bug is that the menu does not offer it, and the fix is to reuse
   that path rather than write a second one.
3. Does a right-click on **empty space below the tree** (the root area) even produce a menu, or only a
   right-click on a row? That distinction is probably the whole report.

## What to build

- Right-click on a **directory row** and on the **empty area below the tree** (which means the project
  root) offers: **New File**, **New Folder**, and — on a row only — **Rename**, **Delete**, **Reveal in
  Finder**. On the empty area, rename and delete make no sense; do not show them disabled, just omit.
- Choosing New File/Folder prompts for a name inline in the tree (best) or in a small dialog (acceptable
  if inline is a large change — say which you chose and why). Enter creates, Escape cancels.
- Creating a file opens it; creating a folder expands its parent and, if the tree shows it, selects the
  new row.
- An existing name is refused with a message, never overwritten — the backend already refuses; surface
  its message rather than a silent no-op.
- A name containing `/` is refused the same way.

Reuse the existing commands. Do not add a second create path next to one that already works.

## Proof

DOM tests: the menu appears with the right rows for a directory row and for empty space; New File
creates and opens; New Folder creates and appears; an existing name reports the refusal; Escape cancels
without creating. Drive them against the real components, and use a temp directory rather than mocking
creation, so the file actually lands where the test says.

## Rules

- Files: the explorer component tree and its tests; `src-tauri/src/files/**` only if a command genuinely
  needs a parameter it lacks.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`;
  `rustfmt --edition 2024` per Rust file.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`,
  `bun scripts/unstyled-classes.ts` at 0.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus the rows you found and red-then-green.
