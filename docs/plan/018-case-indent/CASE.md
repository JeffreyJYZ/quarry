# Enter after `case X:` does not indent

Report: typing a `case X:` label and pressing Enter gives a new line at the **same** indent as the label,
not one level inside it.

Confirmed from the code: there is no `case` handling at all — `src/lib/editor/cppPlan.ts` and
`cppScope.ts` decide indentation for blocks, braces and access specifiers, and `rg 'case'` over
`src/lib/editor` returns nothing relevant. So the label falls through to plain block indentation, which
is the bug rather than an unfinished feature.

## The behaviour to implement (C/C++ conventions, matching CLion)

- Enter at the end of `case 1:` / `case X:` / `default:` opens a line indented **one level deeper** than
  the label.
- For a braced case body (`case 1: {` … Enter) the usual brace rules apply and the closing `}` lines up
  with the case label.
- Enter after a `break;` / `return` / `continue;` inside a case does **not** dedent out of the case — the
  next statement is another statement of the same body.
- A following `case` label typed on its own line gets the **switch's** indent (that is the user's own
  typing, but if the editor has an auto-dedent rule for labels, it must land on the switch level, not
  under the previous case).
- `default:` behaves exactly like a `case`.
- Nested switches use the same rule at their own depth.
- Strings and comments containing `case` must not trigger it — decide by the parsed token/scope, not by a
  regex over the raw line, or the fix will indent inside `// case 1:` comments.

## Where it belongs

Follow how the existing plan already works: `cppPlan` computes what an edit should leave behind and
`cppScope` knows the enclosing construct. Add `switch`/`case` as a recognised scope so the label's depth
is derived, rather than special-casing the text of the line at the call site.

## Proof

Red then green, in the same style as `cppEditing.repro.test.ts`: for each of `case 1:`, `case X:`,
`default:`, a braced case body, `break;` inside a case, a nested switch, and a `// case 1:` comment, run
the real Enter handler and assert the resulting indent. The comment case is the one a text-matching fix
would fail.

## Rules

- Files: `src/lib/editor/cpp*.ts` and their tests. Nothing in `src/ui/**` or `src-tauri/**`.
- No file over 200 lines, tests included — split as needed; tabs 4 wide, print width 100; `bun fmt` then
  `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus the red-then-green table.
