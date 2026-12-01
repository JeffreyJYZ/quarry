# The What's new panel cannot reach the API

Opening the panel on `0.1.0-alpha.105` shows **"No release notes published for this version"**, but the
release has a body and `latest.json` carries the same text:

```
curl -sSL https://github.com/JeffreyJYZ/quarry/releases/download/quarry-alpha105/latest.json
{"version":"0.1.0-alpha.105","notes":"Changes since quarry-alpha104:\n\n- feat(ui): …","pub_date":…}
```

The panel reads it from `https://api.github.com/repos/JeffreyJYZ/quarry/releases/tags/quarry-alpha105`
through a webview `fetch` (`src/lib/updates/notes.ts`, `fetchReleaseNotes`). The window's CSP in
`src-tauri/tauri.conf.json` allows only:

```json
"connect-src": "'self' ipc: http://ipc.localhost"
```

so the request never leaves the webview. The `catch` in `fetchReleaseNotes` returns `null`, which the
panel renders as "no notes". **Diagnose before changing anything**: if the real cause is something else
(the tag mapping, the JSON shape, a thrown parse), say so — the CSP is the prime suspect, not a proven one.

## What to deliver

1. Make the panel able to read the release it is asking for, with the narrowest permission that works:
   adding the GitHub API origin to `connect-src` in `tauri.conf.json` is acceptable; routing through a
   Rust command is better if it can be done without a new HTTP stack. Do not widen the policy to
   `https:` wholesale, and do not touch any other CSP directive.
2. A test that fails today and passes after: the CSP the app ships must allow the exact origin the
   notes URL is built from, so a future CSP tightening or a URL change cannot silently blank the panel
   again. Read `tauri.conf.json` in the test and assert against the same constant the URL uses — never a
   copied string in both places.
3. If the fallback is worth keeping, make the empty state honest: "could not read notes" and "this
   release has no notes" are different sentences, and only the second is true when the fetch was
   refused. Decide from the code; if a refusal is indistinguishable from an empty body today, fix that
   too.

## Rules

- Files: `src-tauri/tauri.conf.json`, `src/lib/updates/**`, one test beside it. Nothing in
  `scripts/**` (another lane owns release-note text) and nothing in `src/ui/**`.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bun scripts/check-file-size.ts`, `bunx biome lint .`.
- Do not launch the app; do not publish. No push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus the red-then-green output.
