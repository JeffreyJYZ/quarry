# Flaky: stopping a build does not always reap its process group

Observed once, on the `chore/alpha-103` branch's gate run, under the gate's parallel load:

```
FAIL [3.070s] quarry build_task::tests_build::build_state_tests::stop_build_kills_the_process_group_not_just_the_shell
  panicked at src/build_task/tests_build.rs:67:
  the group survived the stop, so the grandchild kept running
```

It passes alone, three runs out of three, in 0.03s. That ratio is the whole problem: it is slow
only when the machine is busy, so a plain re-run tells you nothing and CI will redden at random.

## What to settle

Decide from the code, not from a stopwatch:

1. does the test race the product (the reap is bounded by `KILL_GRACE` / `teardown::until_gone`, so a
   loaded box can legitimately exceed a fixed wait, and the test is asserting too early)? or
2. does the product have a real window where the group survives the stop — a grandchild that is
   started but not yet in the group, a pid reused, a kill that races the spawn?

A test that widens a sleep hides (2). A test that waits on an observable condition distinguishes them
without guessing, and if the answer is (2) the fix belongs in the product.

## Proof required

Reproduce it on purpose: make the machine busy (the gate's own parallel test run is the real
conditions), or drive the race directly, and show the failure before the fix. Then show it green
repeatedly — at least 20 consecutive runs, and at least one full `cargo nextest` run on a loaded
machine.

## Rules

- Files: `src-tauri/src/build_task/**` only, including its tests and helpers. No frontend, no
  `src-tauri/src/teardown.rs` (read it, but a change there needs a different reason).
- No file over 200 lines; `rustfmt --edition 2024` on each touched file.
- `cargo test`, `cargo clippy --all-targets -- -D warnings`, `bun run scripts/check-file-size.ts`.
- Never launch the app. No push, tag, release, PR or `bun run gate`.
- Keep any sleep-based wait out of the fix; say in the report what condition you waited on instead.
- Write files as you go; no file contents in the reply. Final message: 150 words plus the
  failing-then-passing evidence.
