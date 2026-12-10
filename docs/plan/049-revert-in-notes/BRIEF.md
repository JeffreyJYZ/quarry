# A reverted change still announces itself

## What happened

`alpha.117`'s notes claimed _Light selected lines in the line-number gutter (#292)_ as a feature. That
change was reverted by `#295` inside the same range, so the build does not contain it. A reader updating
because of that line updates for something they will not get.

A revert commit is titled `Revert "…" (#295)`. It carries no conventional type, so the classifier puts it
behind the scenes and its reverted subject stays in the first section as if it had shipped.

## What to build

When a range contains a revert of a subject, the reverted entry is dropped from both sections. The
revert itself stays behind the scenes as its own subject, so the history is still visible.

- match a revert by the quoted subject inside `Revert "…"`, whitespace-insensitive, and by its PR number
  when the quoted text differs
- drop only the entry being reverted, never its neighbours
- if a subject is reverted and then re-applied in the same range, keep it: the build has it. Detect that
  by a later commit carrying the same subject
- an unparseable `Revert` line is left alone rather than guessed at

## Proof

A test with three subjects, `feat(editor): x (#1)`, `Revert "feat(editor): x" (#2)`, `fix(ui): y (#3)`,
must produce a body with `y` alone in the first section and both `x` and the revert behind the scenes.
A second test with a re-apply after the revert keeps `x`.

## House rules

- `rg`, never `grep`/`find`. Never scan from `/`, `~` or the repo root.
- Files under 200 lines; `notes.ts` is close, so a new module beside it is expected.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`.
- No em dashes in the commit body or the report.
- Do not push, tag or release.
- Work in the shared checkout `/Users/jyz/dev/monorepos/quarry` on `fix/049-revert-in-notes` off
  `origin/main`.

## Deliverable

A commit on `fix/049-revert-in-notes`, the two tests, and the recomposed `alpha.117` body in the report
showing `#292` gone and `#296` kept.
