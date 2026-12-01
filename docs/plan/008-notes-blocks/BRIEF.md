# The What's new panel draws every line as a bullet

Screenshot of `0.1.0-alpha.107`: the panel renders the whole release body as one flat bullet list —
the summary paragraph, the words **Fixes**, **Features** and **How to update**, each entry title and
each entry paragraph all get a dot, with identical weight and no hierarchy. Inline markdown leaks too:
`latest.json` shows its backticks, and `*"No release notes published"*` shows its asterisks.

Cause: `parseNotes` (`src/lib/updates/notes.ts`) flattens markdown to `string[]`, dropping the marker,
and `ReleaseNotes.tsx` draws each string as `<li>`. Structure is thrown away one line before the render
that needed it.

## What to build

Replace the string list with **blocks**, parsed once and rendered by kind:

- `heading` — a `##` section (`Fixes`, `Features`, `How to update`): small, upper-case, unrelated to
  bullets, no dot.
- `entry` — a `- ` item whose text ends in `(#NNN)`: the title, in normal weight, with the number
  visually quiet.
- `body` — an indented paragraph under an entry: muted, no dot, tighter line height than a title.
- `lead` — the opening `N changes: …` sentence: plain paragraph, slightly larger than body text, no dot.

Inline markdown is stripped at parse time, not left to the DOM: `` `code` `` loses its backticks,
`**bold**` and `*italic*` keep their words, and a link's text survives without its URL.

Keep the existing behaviour that matters: a fetch failure still says so, an empty body still says so,
and the two remain different sentences (this is the gap the CSP fix left open — fix it here if it is
the same file, otherwise report it rather than reaching into another lane's scope).

## Proof

Unit tests on the parser (a real body from `gh release view quarry-alpha107 --json body` as the
fixture: one lead, two headings, three entries with bodies) and DOM tests on the panel (no `<li>` for a
heading or a lead; backticks and asterisks absent from the rendered text; entries carry their body as a
muted sibling). Red first — the current parser returns flat strings, so the block tests cannot pass.

## Rules

- Files: `src/lib/updates/**` and `src/ui/updates/**`, plus their tests and the notes stylesheet.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`,
  `bun scripts/unstyled-classes.ts` at 0.
- Do not launch the app; do not change the CSP or `scripts/**`. No push, tag, release, PR or gate.
- Write files as you go; 150 words plus red-then-green.
