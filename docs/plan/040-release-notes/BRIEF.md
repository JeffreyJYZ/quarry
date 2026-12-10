# Release notes: what the user feels first, the plumbing after

## What to change

`scripts/release-local/notes.ts` composes the body of every GitHub release. Today it leads with a
summary index, then three groups — features, fixes, and "under the hood" — all rendered the same way,
each entry a PR title with its conventional-commit prefix intact (`fix(ui): read the debugger and
settings hints…`).

Two things are wrong with that for a reader:

1. **The first thing they see is not what they feel.** A build fix and a missing feature are listed as
   equals, and the technical ones are noise to anyone deciding whether to update.
2. **The titles are in our language, not theirs.** `fix(ui):`, `chore(release):`, scopes and paths mean
   nothing to someone who just wants to know what changed in the app.

## What it should be

**First section — what they will notice.** Every feature and fix, as one plain sentence each, no
prefix, no scope, no file path, no PR number in front. The order is by how much a user feels it: a new
capability before a rough edge, a rough edge before an internal correction. Keep the sentence short
enough to scan — the PR body's first paragraph is usually written this way already, so prefer it and
fall back to the title.

**Second section — behind the scenes.** Everything internal — build, docs, tests, refactor, dependency,
release plumbing — as plain commit subjects, unedited, because this section is for whoever wants the
detail. Each with its PR number if there is one.

**Then** the existing "How to update" line, unchanged.

If a change is genuinely both (a refactor that also fixes behaviour), it belongs in the first section
and is not repeated below.

## Constraints

- The classification already exists in `groupFor`: features and fixes are the first section, `under` is
  the second. Do not invent a second taxonomy.
- Stripping a conventional prefix must handle `feat(scope):`, `fix:`, `chore(release):` and a bare
  sentence with no prefix at all. If stripping leaves an empty string, keep the original.
- A sentence must not start with a lowercase letter after the prefix is removed.
- No new dependency. `notes.test.ts` already covers this file — extend it, and make the old shape fail.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- Files under 200 lines; `notes.ts` is 158 so it may need splitting rather than growing.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`.
- DO NOT WASTE TURNS: do as much as possible in one turn — batch every independent call, chain
  dependent steps, never yield between them.
- A long build or test run is started and then the turn ends; you are resumed when it finishes.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- Work in the shared checkout `/Users/jyz/dev/monorepos/quarry` on `feat/040-release-notes` off
  `origin/main`. Nothing else is running there.
- Do not start a dev server, never launch the app.

## Deliverable

A commit on `feat/040-release-notes`, a test that pins the section order and the prefix stripping, and
a sample body pasted into the report so the wording can be judged without running a release.
