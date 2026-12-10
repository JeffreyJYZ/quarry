# Release notes anchored on a tag from four releases ago

## What happened

`alpha.115`'s published body listed changes going back to `alpha.111`. The build was correct: the notes
for `alpha.115` should have covered three commits.

`previousTag` in `scripts/release-local/notes-sources.ts` resolves the anchor with
`git describe --tags --abbrev=0 <commit>`. Its comment already knows the tag for the commit being
released does not exist yet, and handles that. What it does not handle is a clone that is missing older
release tags: this checkout had `quarry-alpha111` and not `quarry-alpha112`, `113` or `114`, so describe
walked further back and returned a tag four releases old. Nothing failed, nothing warned, and the
release shipped a body covering changes users already had.

Verified now: `git fetch --tags` brought the three tags, and `git describe --tags --abbrev=0 4dc30e7`
answers `quarry-alpha114` as it should.

## What to build

- **Fetch tags before resolving**, once per run, so a stale clone cannot shrink the range.
- **Match only the app's own tag shape** (`quarry-alpha*`, `v*`), so an unrelated tag that happens to be
  nearer can never become the anchor.
- **Fail loudly when the anchor looks wrong**: if the resolved tag is more than one release older than
  the version being cut, that is not a range, that is a bug. Compare the numeric alpha (or the major
  release) and refuse with the two tags named.

## Proof

A test with a fake `run` that returns `quarry-alpha111` for a release of `0.1.0-alpha.115` must fail the
compose, with both tags in the message. A test with `quarry-alpha114` must pass and cover exactly the
commits after it.

## House rules

- `rg`, never `grep`/`find`; `fd` instead of `find`. Never scan from `/`, `~` or the repo root.
- Files under 200 lines.
- Gates: `bun check`, `bun fmt --check`, `bunx biome lint`, `bun test`.
- DO NOT WASTE TURNS: do as much as possible in one turn, batch every independent call, chain dependent
  steps, never yield between them.
- A long run is started and the turn ends; you are resumed when it finishes.
- Do not push, tag or release. Commit on your branch and report the commit and what you verified.
- Work in the shared checkout `/Users/jyz/dev/monorepos/quarry` on `fix/042-notes-anchor` off
  `origin/main`. Nothing else is running there.
- Never use an em dash in anything another person reads: no commit body, no release text.

## Deliverable

A commit on `fix/042-notes-anchor`, the two tests above, and a report naming the exact line that
resolved the wrong anchor.
