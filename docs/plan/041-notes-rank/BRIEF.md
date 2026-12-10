# Notes: drop the entries that are about the notes, and rank by what people touch

## Two defects in `alpha.115`'s published body

The first section is "What you'll notice", and it contained:

```
- Drag a file onto a folder to move it. (#288)
- Lead notes with what users notice. (#287)
```

1. **A change about the changelog itself was advertised as a feature.** The classifier reads the commit
   type, so `feat(release):` lands in the visible section with no judgement about whether a user can
   feel it. `fix(cli): move quarry-cli out of the app crate so the app bundles again` is the same class
   of mistake from the other side.
2. **Order is commit date, not impact.** The list is newest-first inside each group, so `Reopen every
window on any launch` sits eighth while a build fix leads.

## What to build

**An exclusion, not a taxonomy.** A subject about notes, changelog, release notes, version bumps or the
release tooling never belongs in the first section, whatever its type. Match on the stripped subject,
case-insensitively: `notes`, `changelog`, `release notes`, `version bump`, `bump`, `release tooling`.
When such an entry is a real change it still appears in the second section, unedited.

**A rank order, held in one table.** Inside each group, order by scope, most-felt first. The order is a
constant array with a documented reason per entry, not a sort by date:

```
editor, explorer, search, symbols, diagnostics, debugger, terminal,
test, panel, dock, window, settings, cli, ui, anything unnamed
```

An entry with no scope falls after every known one, and ties keep their original order (a stable sort —
do not let the sort shuffle equals).

**Nothing else changes**: stripping, capitalisation, the PR number suffix, the "Behind the scenes"
section, the "How to update" line, and the degraded case where no PR can be read.

## Proof

Run the composer over `alpha.115`'s range and paste the result: `Lead notes with what users notice` and
`Move quarry-cli out of the app crate` must be gone from the first section, and the first section must
start with what people actually touch rather than the newest commit.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- Files under 200 lines; `notes.ts` is already near it, so a new module beside it is expected.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- A long run is started and the turn ends; you are resumed when it finishes.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- Work in the shared checkout `/Users/jyz/dev/monorepos/quarry` on `feat/041-notes-rank` off
  `origin/main`. Nothing else is running there.
- Do not start a dev server, never launch the app.

## Deliverable

A commit on `feat/041-notes-rank`, tests that pin the exclusion and the order, and the recomposed
`alpha.115` body in the report.
