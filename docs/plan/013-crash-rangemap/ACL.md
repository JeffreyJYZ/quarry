# `Command plugin:window|start_dragging not allowed by ACL`

In `~/Library/Logs/quarry/quarry.log`, repeated for weeks and up to today:

```
ERROR [ui] Thrown: Command plugin:window|start_dragging not allowed by ACL
    caught by unhandledrejection, document length 2665
```

It does not crash the app — it is an unhandled rejection each time — but it means a user gesture that
should start a window drag does nothing, and the log fills with an error every attempt.

## Diagnose

1. Find the call site (`startDragging()` from `@tauri-apps/api/window`, or the plugin's JS binding) with
   file:line, and say which gesture reaches it — title bar drag, tab drag, splitter drag.
2. Read `src-tauri/capabilities/default.json` and confirm the permission is genuinely missing, rather
   than being an auth-scope problem that adding the permission will not fix. There is a precedent in
   this repo: `updater:allow-download` and `updater:allow-install` had to be listed separately because
   `allow-download-and-install` covered only one command — so check whether this is the same shape.
3. If the app has no legitimate need for a programmatic drag (a native title bar handles it), the
   correct fix is removing the call, not granting a permission the app should not have. Decide from the
   code and say which of the two it is.

## Fix

- Whichever way the diagnosis lands, the outcome must be: the gesture works, **or** the dead call is
  gone. A permission added for code that should not exist is the worse outcome.
- No unhandled rejection may remain — if a call site stays, it must handle failure.
- A test that reads the shipped `capabilities/default.json` and asserts the pairing the code needs, the
  same way `src/lib/updates/capabilities.test.ts` pins the updater commands.

## Rules

- Files: `src-tauri/capabilities/default.json`, the calling component and its test. Nothing else.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus what you changed and why.
