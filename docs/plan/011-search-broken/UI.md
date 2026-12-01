# "I can't search" — what the user sees when a search finds nothing

Companion to the backend lane that fixes ripgrep resolution. This lane owns the surfaces, and the
question it must answer from the code is: **when a search returns nothing, can the user tell why?**

Three cases exist and today they probably all look the same:

1. no matches — the query genuinely hit nothing;
2. ripgrep missing or failing — the tool never ran;
3. the search was cancelled or errored mid-flight.

## What to change

- **A failure must say so.** Whatever channel a failed search produces (a rejected invoke, an error
  payload, a backend notice), the panel must render it as a message rather than an empty result list.
  Distinguish "no matches for `x`" from "search failed: <reason>" in the empty state itself.
- **A query that is still running must not read as empty.** If there is a loading state, keep it until
  the result arrives; if there is not one, say how long you waited instead of claiming zero results.
- **Keep the palette/filter behaviour intact** — this is about search results, not the quick-open list.
- Do not pre-guess the backend's error shape: read what `search_project` actually returns and render
  exactly that, including the code when there is one.

## Proof

DOM tests: a rejected search renders the failure text and not "no matches"; a successful search with
zero rows renders "no matches for <query>"; the two are distinguishable in the rendered output.

## Rules

- Files: `src/ui/**` search and panel components and their tests; `src/lib/**` only where the API
  wrapper must pass an error through. Nothing in `src-tauri/**`.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`,
  `bun scripts/unstyled-classes.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus red-then-green.
