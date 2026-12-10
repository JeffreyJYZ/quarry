# Forty branches with no merged PR

## Context

Every worktree is gone and every branch whose PR merged is deleted. Forty local branches remain,
none with a merged PR, all older work. Some are superseded, some may hold something real. The rule
for today's two applies to all of them: judge by the merged diff and by a run, then land it or delete
it with the reason.

The list is in `docs/plan/050-branch-sweep/BRANCHES.txt`.

## Method, in this order

1. **Classify cheaply, without building.** For each branch, merge it in memory:

    ```
    git merge-tree --write-tree main <branch>
    ```

    If it exits 0 and prints a tree that equals `git rev-parse main^{tree}`, the branch adds nothing
    and is deleted on that evidence alone. Conflicts mean it needs a real look, not that it is junk.

2. **Inspect what survives.** For the rest, `git diff --stat main...<branch>` and read the files: is
   this a change main already has under another name, an experiment, or additive work?
3. **Run only what is additive.** Apply to the shared checkout one branch at a time, merge `origin/main`,
   run `bun run gate`. A branch whose gate fails gets one honest attempt at fixing it when the fix is
   mechanical; otherwise it is deleted with the failure quoted.
4. **Land what is good.** One PR per branch that survives, or group the small ones if they touch
   disjoint files. Delete the branch and its remote ref once its PR merges.

`release/alpha.59`, `release/alpha.75` and `verify/live` are almost certainly dead by definition; confirm
and delete without ceremony.

## Rules that decide the calls

- A branch is deleted only when the evidence says it adds nothing: an empty merged diff, a gate that
  fails for a reason main already fixed, or a feature main already has.
- A branch with unverified work stays until it is either landed or proven superseded. Never park it.
- `probe/*` branches from the audits are the most likely to be superseded, because the reports and
  screenshots were committed straight to main.
- Do not touch `main`, do not force-push, do not delete a branch whose PR is still open.

## House rules

- `rg`, never `grep`/`find`. Never scan from `/`, `~` or the repo root.
- Every cargo command passes `CARGO_TARGET_DIR=/Users/jyz/dev/monorepos/quarry/src-tauri/target`.
- Work in the shared checkout only; no worktrees.
- No em dashes in anything written.
- One branch at a time in the checkout so two evaluations cannot interleave.
- Do not launch the app.

## Deliverable

`docs/plan/050-branch-sweep/RESULT.md` with one line per branch: deleted (reason) or landed (PR number).
Plus the final `git branch` count and the gate output for anything landed.
