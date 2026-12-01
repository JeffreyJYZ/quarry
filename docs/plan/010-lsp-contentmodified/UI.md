# The same `-32801` from the other two callers

Companion to `fix/lsp-contentmodified`, which owns the retry policy in the shared layer. This lane owns
**the surfaces that show the message**, and must land after (or with) it.

The error that reaches the user is:

```
symbols unavailable: clangd rejected textDocument/documentSymbol:
{"code":-32801,"message":"Request cancelled because the document was modified"}
```

`ContentModified` is "ask again", never something to show. The shared fix makes `-32801` silent and
retried once where the request is issued. This lane makes sure nothing above it re-introduces the
message:

1. **Audit every place a symbol failure becomes visible** — the breadcrumb's `setSymbolError`
   (`src/ui/breadcrumb/Breadcrumb.tsx`), the File Structure popup's error state, and the shared
   `symbolFailureNotice` helper they both call. A `-32801` must produce no notice and no empty-state
   error in either; the popup keeps "server returned nothing" for a genuine empty answer.
2. **Make the helper classify, not stringify**: one function that maps an LSP error to
   `retryable | silent | show`, with `-32801` (and any `ContentModified`/`RequestCancelled` code) in
   the first two buckets, so a third caller cannot invent its own wording. Tests per bucket.
3. **Never leave the panel stuck**: if the retry still fails, the popup shows its normal empty state
   rather than an error, and the breadcrumb simply omits the symbol row.

Do not change the Rust request path — that is the other lane's file set.

## Rules

- Files: `src/ui/breadcrumb/**`, `src/ui/structure/**`, `src/lib/lsp/**` (the notice helper only), and
  their tests.
- No file over 200 lines, tests included; tabs 4 wide, print width 100; `bun fmt` then `--check`.
- `bun test`, `bun check`, `bunx biome lint .`, `bun scripts/check-file-size.ts`,
  `bun scripts/unstyled-classes.ts`.
- Do not launch the app; no push, tag, release, PR or `bun run gate`.
- Write files as you go; 150 words plus red-then-green.
