# Init in place: scaffold into the directory you opened

Today `create_project(parent, name, kind, standard)` builds `<parent>/<name>` and refuses when that
path exists, so an empty folder you already opened cannot become a project. The ask: open an empty
dir, see an **Initialize project** button, pick Rust or C/C++, and get a project in that very folder.

## Rust lane (this brief)

Add one command and its tests, in `src-tauri/src/new_project/**` plus registration in
`src-tauri/src/lib.rs`.

```rust
// command name: init_project
pub fn init_project(root: String, kind: String, standard: String) -> Result<ProjectInfo, String>
```

Rules, all of which need a test:

- `root` must be absolute and a directory; otherwise refuse with a message naming the problem.
- **Scaffold into `root` itself** — same files, same contents, same per-kind layout that
  `create_project` writes. Reuse `templates.rs` and `resolve_standard`; do not copy the file bodies,
  because two copies of a starter template drift the same way two copies of anything do.
- **Refuse a directory that already holds anything meaningful.** Allowed occupants: nothing at all,
  or only a `.quarry/` directory, or only `.DS_Store`/`.git` entries. Everything else is a refusal
  that names up to three offenders so the dialog can say why.
- Never overwrite an existing file. If a write would land on an existing path, that is the refusal
  above, not a silent replace.
- Return exactly what `open_project` returns for that directory afterwards, so the caller can
  activate the project without a second round trip.
- The four kinds stay `rust-bin`, `rust-lib`, `c-cmake`, `cpp-cmake`, and the existing refusal text
  for an unknown kind is the one to reuse.

Keep `create_project` behaving exactly as it does now — its tests are the contract and none may be
edited to accommodate this.

## Rules

- Files: `src-tauri/src/new_project/**`, `src-tauri/src/lib.rs`. Nothing in `src/ui/**` or
  `src/lib/**` (another lane owns those).
- No file over 200 lines, tests included; split by responsibility.
- `rustfmt --edition 2024` on each touched file; Windows-clean (no unix-only APIs).
- Verify: `cargo test`, `cargo clippy --all-targets -- -D warnings`,
  `bun run scripts/check-file-size.ts`.
- Never launch the app. No push, tag, release, PR or `bun run gate`.
- Write files as you go; no file contents in the reply. Final message: 150 words plus the test names.
