# The panel diagnoses instead of inviting

Owner, verbatim: _"I clicked the init proj btn and then I'm gonna select stuff but the 'this folder
not a project' thing is still there when I'm literally trying to init alr."_

The panel is right to show the whole picker — that was confirmed good and **must stay**. What is wrong
is the heading: it is a static diagnosis (**"This folder is not a project"**) sitting above a form the
user is already filling in. Clicking INITIALIZE does not change it, so the one line that should now be
about the action still reads as a rejection.

## Change

- **Heading states the action, not the verdict**: something in the voice of **"Initialize this
  folder"**. No sentence anywhere in the panel calls the folder "not a project".
- **The missing markers become the supporting line**, where they belong: what quarry looked for and
  did not find, in one clause, not as the headline.
- Keep everything else as it is: the four kinds with their descriptions, the standard control,
  CANCEL and INITIALIZE, the panel filling the editor area, the backend as the authority on emptiness.
  Do not add a collapsed first step; do not move CANCEL/INITIALIZE.
- While initializing, the heading stays put and only the button reports progress — the sentence must not
  flicker into a third state.
- A backend refusal (a folder that is not empty) shows its message where errors already go, and the
  heading stays as it is; that is a different situation and must not be re-labelled as "not a project".

## Proof

DOM tests: the panel never renders the words "not a project"; the heading is present before and after a
successful click (until the panel unmounts because the project is now real); a refusal surfaces its
message without changing the heading. Plus `bun scripts/unstyled-classes.ts` at 0.

## Rules

- Files: `src/ui/projects/**` only (the panel, its tests). Do not touch `src-tauri/**`, `src/lib/**`,
  `src/ui/app/**`, or the release-note and CSP work other lanes own.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`,
  `bun scripts/unstyled-classes.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus red-then-green.
