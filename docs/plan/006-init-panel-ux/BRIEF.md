# The Initialize panel should be an invitation, not a form

Screenshot of `0.1.0-alpha.105`: a folder with no project shows a card titled **"This folder is not a
project"**, a paragraph, then the entire picker — four kind rows with descriptions and a language
standard select — already expanded, filling the editor area, ending in CANCEL / INITIALIZE.

That reads badly for two reasons, and both are fixable in this panel alone:

1. **It decides for you before you asked.** The state is a refusal ("not a project") followed by a form
   you did not open. A folder that is simply empty is not an error, and the first thing it should offer
   is one action.
2. **It takes the whole surface** to say one thing. An empty state should be quiet and small; the form
   is the second step, not the first impression.

## What to build

- **Collapsed state (default):** a short heading that states the fact without scolding — the folder has
  no project yet — one sentence naming what would be created, and a single primary button,
  **Initialize project**. Nothing else: no kind rows, no standard select, no Cancel.
- **Expanded state (after the button):** the existing picker appears, with the four kinds, the standard
  control, and Cancel / Initialize. Cancel returns to the collapsed state rather than closing the
  project. Reuse the components and classes already there; this is a layout change, not a rewrite.
- Keep the backend as the authority on emptiness: a refusal still reaches the notice channel, and the
  collapsed button is never disabled by a guess.
- The panel stays the empty-state of the editor surface — centred, but sized to its content rather than
  filling the pane. It must look deliberate next to an editor tab strip, not like a modal that lost its
  backdrop.

## Proof

DOM tests for the state machine (collapsed by default, expands on the button, Cancel collapses, a
refusal returns to collapsed with the message in the notice channel), a snapshot-free assertion that
the picker's rows do not exist while collapsed, and `bun scripts/unstyled-classes.ts` at 0.

## Rules

- Files: `src/ui/projects/**` (the panel, its stylesheet, its tests) and nothing else. Do not touch
  `src-tauri/**`, `src/lib/**` or the release/notes work other lanes are doing.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`,
  `bun scripts/unstyled-classes.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus red-then-green.
