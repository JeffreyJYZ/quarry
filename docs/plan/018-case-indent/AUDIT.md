# Enter/indent behaviour audit — measured

Probe: `src/lib/editor/zz-probe-indent-audit.test.ts` (deleted after the audit) built the same
extensions `createEditorView` installs for indentation (`@codemirror/lang-cpp` / `lang-rust`,
`closeBrackets`, `indentOnInput`, `indentUnit` 4, `tabSize` 4, `cppEditing`), placed the caret, then ran
the app's Enter path verbatim: `expandBracketPair(view) || insertNewlineAndIndent(view)` — the same call
`keymapCompletion.ts` binds. Indent is read off the new line at the caret.

"Expected" is not remembered: C/C++ comes from `xcrun clang-format` (LLVM base, `IndentWidth: 4`,
`IndentCaseLabels: false`, `AccessModifierOffset: -4`, `NamespaceIndentation: All`) and Rust from
`rustfmt --edition 2024`, each run on the same construct with a placeholder statement, so the number is
reproducible.

## C/C++

| Construct                                       | Indent | Verdict                 | Probe                                             |
| ----------------------------------------------- | ------ | ----------------------- | ------------------------------------------------- |
| `int main() {`                                  | 4      | correct                 | `main()` + Enter                                  |
| `if (x) {`                                      | 8      | correct                 | `if` at 4 + Enter                                 |
| `} else {`                                      | 8      | correct                 | `else {` at 4 + Enter                             |
| `class A {`                                     | 4      | correct                 | `class A {` + Enter                               |
| `struct S {`                                    | 4      | correct                 | `struct S {` + Enter                              |
| `public:` in a class                            | 4      | correct                 | `public:⏎` in a class at 0                        |
| `private:`                                      | 4      | correct                 | same                                              |
| `protected:`                                    | 4      | correct                 | same                                              |
| `case 1:`                                       | 8      | **wrong (expected 12)** | `switch` at 4, `case 1:` at 8 + Enter             |
| `case X:`                                       | 8      | **wrong (expected 12)** | `case SOME_NAME:` at 8 + Enter                    |
| `default:`                                      | 8      | **wrong (expected 12)** | `default:` at 8 + Enter                           |
| `case 1: {`                                     | 12     | correct                 | braced body, `}` lands at 8                       |
| `break;` in a case                              | 8      | **wrong (expected 12)** | `case 1:` at 8, `break;` at 12 + Enter            |
| statement in a case                             | 8      | **wrong (expected 12)** | `g();` at 12 + Enter                              |
| `case 1: // note`                               | 8      | **wrong (expected 12)** | label with trailing comment + Enter               |
| `// case 1:` inside a case                      | 8      | **wrong (expected 12)** | comment line in a case body                       |
| nested switch, inner `case 2:`                  | 16     | **wrong (expected 20)** | inner switch at 12, label at 16 + Enter           |
| `namespace n {`                                 | 4      | correct                 | + Enter                                           |
| `enum class E {`                                | 4      | correct                 | + Enter                                           |
| `switch (x) {`                                  | 8      | correct                 | + Enter                                           |
| `for (;;) {` / `while (x) {` / `do {` / `try {` | 8      | correct                 | each + Enter                                      |
| lambda `[&]() {`                                | 8      | correct                 | + Enter                                           |
| line ending `//`                                | 4      | correct                 | `int x; // note` + Enter                          |
| line ending inside `/* */`                      | 4      | correct                 | `/* note` + Enter                                 |
| `#if 0` in a function                           | 4      | correct                 | + Enter                                           |
| `#define X \`                                   | 0      | correct                 | + Enter                                           |
| `}` alone (dedent)                              | 4      | correct                 | typed on an indented blank line, aligns with `if` |
| `};` closing a class                            | 0      | correct                 | typed on an indented blank line, `;` added        |
| goto label `done:`                              | 0      | correct                 | clang-format also puts it at 0                    |
| string `"case 1:"`                              | 4      | correct                 | not mistaken for a label                          |

## Rust

| Construct           | Indent | Verdict | Probe                             |
| ------------------- | ------ | ------- | --------------------------------- |
| `fn f() {`          | 4      | correct | + Enter                           |
| `match x {`         | 8      | correct | arms at 8, matches rustfmt        |
| `Foo => {`          | 12     | correct | + Enter                           |
| `Foo =>` (no brace) | 12     | correct | rustfmt indents the expression +4 |
| `impl X for Y {`    | 4      | correct | + Enter                           |
| `.method(\|a\| {`   | 8      | correct | + Enter                           |
| `// comment`        | 4      | correct | + Enter                           |
| `}` dedent          | 0      | correct | typed on an indented blank line   |
| `if x {`            | 8      | correct | + Enter                           |
| `let x = Foo {`     | 8      | correct | struct literal + Enter            |

Rust has no wrong row. Nothing here is `unreached`: every row is driven by the same handler the
keymap binds, with no app window.

## Why the case rows are wrong — and it is not "no case handling"

`@codemirror/lang-cpp` already ships the rule: `CaseStatement: context => context.baseIndent +
context.unit`. It answers 12 at the _start_ and _middle_ of a case body, and 8 at the _end_ of the last
statement in the body, because the CaseStatement node then ends exactly at the caret and
`resolveStack(pos)` no longer includes it — the switch's `CompoundStatement` answers instead with 8.
An empty `case 1:` is the same boundary taken to its limit: the node is `[36,43]`, zero body, so Enter
at 43 reads the switch body.

Two consequences for the fix lane:

1. The rule to add is "at a position that ends a case label or its last statement, indent one unit past
   the label" — not a new label parser.
2. A text/regex fix at the call site will indent inside `// case 1:` comments and is the wrong layer.

Everything else in the matrix is CodeMirror's own language data working as designed. `cppPlan.ts` is not
involved: it only fires for a typed `{`, `}` or a colon that matches `ACCESS_SPECIFIER`, and none of the
wrong rows go through it.

## Is the plan layer general, or per-construct?

Per-construct, and it is a thin pile rather than a model. `cppPlan.ts` has three literal cases — a typed
`{`/`{}` (`autoClosedScopeEnd`), a typed `}` (`planForBrace`), and a colon matching one regex
(`ACCESS_SPECIFIER`) — and the only general idea is a four-name set in `cppScope.ts`
(`ClassSpecifier`, `StructSpecifier`, `UnionSpecifier`, `EnumSpecifier`) that answers "what indent does
this class-like scope sit at". Ordinary Enter/indent does **not** pass through the plan at all: it is
CodeMirror's `indentService`, driven by queued `indentNodeProp` tables from `lang-cpp` and `lang-rust`.
So `case` is neither a new `planForBrace`-style branch nor a new line in a table the repo owns — the
table already has the row and the row is skipped at the boundary. The general model to build is an
indent query that survives a position sitting exactly at a node's end, and adding constructs to it
should be data. If the fix lane puts `case` in `cppPlan.ts` it will be the fifth special case and it will
not cover `break;` or a trailing comment.
