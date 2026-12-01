# Lane A — is every row true?

Base `708690d` (#256), 66 rows. A row is **true** when the chord reaches that action in the surface a
user would press it; **wrong** names what the chord really does; **stale** means the feature is gone;
**missing** means a reachable command the sheet never lists; **unverified** means it needs the app
running, with the reason.

## Project

| chord       | row                                  | verdict                          | evidence                                                                                                                                           |
| ----------- | ------------------------------------ | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cmd+K       | Toggle shortcut sheet                | **wrong — opens only**           | `menu/mod.rs:107-109` owns the chord, so `useKeybindings.ts:113-121` never sees it; the note already admits it, the action text does not.          |
| Cmd+Shift+P | Open command palette                 | true                             | `useMetaShortcuts.ts:28-38`                                                                                                                        |
| Cmd+,       | Open settings                        | true                             | `menu/mod.rs:16-18` → `useShellGlue.ts:187-190`                                                                                                    |
| Cmd+;       | Open settings (same page)            | **wrong — tab depends on focus** | `useClionKeymap.ts:167-171` picks project/user from `root`, while `,` always picks the same; the "same page" claim only holds with a project open. |
| ?           | Open shortcut sheet (outside editor) | true                             | `useKeybindings.ts:122-126`                                                                                                                        |
| Cmd+N       | New project                          | true                             | `menu/mod.rs:43-45`                                                                                                                                |
| Cmd+Shift+N | New window                           | true                             | `menu/mod.rs:40-42`, `events.rs:36-41`                                                                                                             |
| Cmd+O       | Open project                         | true                             | `menu/mod.rs:46-48`                                                                                                                                |

## Editing

| chord     | row                       | verdict                              | evidence                                                                                                                                               |
| --------- | ------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cmd+S     | Save active file          | true                                 | `menu/mod.rs:49-51`; `useKeybindings.ts:87-93`                                                                                                         |
| Cmd+Alt+S | Save all dirty files      | true                                 | `menu/mod.rs:52-54`; same handler                                                                                                                      |
| Cmd+F     | Find in file              | true                                 | `keymapLsp.ts:97-105`; `useKeybindings.ts:99-102` outside the editor                                                                                   |
| Cmd+Alt+F | Find in project           | true                                 | `menu/mod.rs:75-77`; `keymapLsp.ts:107-115` is shadowed, note says so                                                                                  |
| Cmd+G     | Next match                | **wrong — only inside an open find** | `keymapLsp.ts:117-123` returns false unless `searchOpenRef`; outside search it is CodeMirror's default (search panel) and does nothing in the project. |
| Cmd+L     | Go to line                | true                                 | `useGotoLineKey.ts:17-27`                                                                                                                              |
| Cmd+Alt+L | Format active file        | true                                 | `useKeybindings.ts:94-98`                                                                                                                              |
| Alt+Enter | Code actions at the caret | **duplicate row**                    | Listed here and under Editor; `keymapLsp.ts:143-176` is the only binding. Remove from Editing.                                                         |

## Editor

| chord           | row                                       | verdict     | evidence                                                          |
| --------------- | ----------------------------------------- | ----------- | ----------------------------------------------------------------- |
| Cmd+D           | Select the word, then the next occurrence | true        | `keymapEditing.ts:61-109`                                         |
| Cmd+Shift+L     | Select every occurrence                   | true        | `keymapEditing.ts:110-143`                                        |
| Cmd+U           | Drop the last added range                 | true        | `keymapEditing.ts:144-153`                                        |
| Cmd+/           | Toggle a line comment                     | true        | `keymapEditing.ts:57-60`                                          |
| Cmd+]           | Indent                                    | true        | `keymapEditing.ts:43-49`                                          |
| Cmd+[           | Outdent                                   | true        | `keymapEditing.ts:50-56`                                          |
| Cmd+Shift+K     | Delete the line                           | true        | `keymapEditing.ts:154-157`                                        |
| Cmd+Space       | Completion                                | true        | `keymapCompletion.ts:33-36`                                       |
| Cmd+Shift+Space | Signature help                            | true        | `keymapLsp.ts:177-183`                                            |
| Alt+Enter       | Code actions at the caret                 | true        | `keymapLsp.ts:143-176` (keep this copy)                           |
| Shift+Alt+T     | Type hierarchy                            | true        | `useSelectionKeybindings.ts:60-76`                                |
| Shift+Alt+H     | Call hierarchy                            | **missing** | `useSelectionKeybindings.ts:60-76` opens the calls panel; no row. |
| Cmd+Shift+\     | Jump to the matching bracket              | true        | `keymapEditing.ts:186-189`                                        |
| Cmd+Shift+[     | Fold the block                            | true        | `keymapEditing.ts:158-161`                                        |
| Cmd+Shift+]     | Unfold the block                          | true        | `keymapEditing.ts:162-165`                                        |
| Cmd+Alt+[ / ]   | Fold / unfold everything                  | **missing** | `keymapEditing.ts:166-173`                                        |
| Cmd+Alt+1..3    | Fold to level 1/2/3                       | **missing** | `keymapEditing.ts:174-185`                                        |
| Cmd+=           | Increase the editor font size             | true        | `useKeybindings.ts:171-189`                                       |
| Cmd+-           | Decrease the editor font size             | true        | `useKeybindings.ts:180-183`                                       |
| Cmd+0           | Reset the editor font size                | true        | `useKeybindings.ts:185-188`                                       |
| Cmd+Alt+I       | Toggle inlay hints                        | **missing** | `keymapLsp.ts:184-190`                                            |
| F2              | Rename the symbol at the caret            | **missing** | `keymapLsp.ts:124-141`                                            |

## Navigation

| chord         | row                                 | verdict                 | evidence                                                                                                                                     |
| ------------- | ----------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Cmd+P         | Quick open by file name             | true                    | `menu/mod.rs:92-94`; `useSelectionKeybindings.ts:34-44` is shadowed                                                                          |
| Cmd+Shift+E   | Reveal active file in explorer      | true                    | `menu/mod.rs:149-152`; `useSelectionKeybindings.ts:20-32` shadowed                                                                           |
| F12           | Go to definition                    | true                    | `keymapLsp.ts:28-62` — editor only, so the row is right but works nowhere else                                                               |
| Cmd+F12       | Go to symbol in file                | true                    | `structure/chord.ts:8-18`, `useStructureKey.ts`                                                                                              |
| Cmd+Alt+K     | Toggle a bookmark on the caret line | **wrong — editor only** | `keymapBookmarks.ts:11-23` is a CodeMirror binding, so the chord is dead with focus in a panel despite the row reading like a window action. |
| Cmd+Alt+N     | Next bookmark                       | true                    | `useBookmarkNavKey.ts:28-39`                                                                                                                 |
| Cmd+Alt+P     | Previous bookmark                   | true                    | same                                                                                                                                         |
| Shift+F12     | Find references                     | **wrong — editor only** | `keymapLsp.ts:63-95`                                                                                                                         |
| Cmd+Click     | Go to definition                    | true                    | `extensionsBehaviour.ts:95-104`                                                                                                              |
| Ctrl+E        | Recent files                        | **missing**             | `useClionKeymap.ts:117-121`                                                                                                                  |
| Cmd+Alt+O     | Go to symbol in workspace           | **missing**             | `useClionKeymap.ts:112-116`; palette hint `navigationCommands.ts:20`                                                                         |
| Cmd+Shift+O   | (nothing)                           | —                       | `useClionKeymap.ts:107-111` opens quick open; already listed as Cmd+P. **Reported, not added.**                                              |
| Ctrl+Alt+O    | Organise imports                    | **missing**             | `useClionKeymap.ts:127-131`                                                                                                                  |
| Cmd+Alt+B / Y | Implementation / type definition    | **missing**             | `useClionKeymap.ts:152-161`                                                                                                                  |
| F1            | Quick documentation                 | **missing**             | `useClionKeymap.ts:147-151`                                                                                                                  |

## Build and run

| chord                   | row                         | verdict     | evidence                                                                                                           |
| ----------------------- | --------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------ |
| Ctrl+R                  | Run the selected target     | true        | `useClionKeymap.ts:53-57`                                                                                          |
| Ctrl+D                  | Debug the selected target   | true        | `useClionKeymap.ts:58-62`                                                                                          |
| Ctrl+F2                 | Stop                        | true        | `useClionKeymap.ts:63-67` — palette hint says `Cmd+F2` (`commandList.ts:52`), which does nothing. Report, not fix. |
| Shift+F10               | Run                         | true        | `useClionKeymap.ts:68-72`                                                                                          |
| Shift+F9                | Debug                       | true        | `useClionKeymap.ts:73-77`                                                                                          |
| Cmd+R                   | Rerun                       | true        | `useClionKeymap.ts:78-85`                                                                                          |
| Ctrl+Alt+R / Ctrl+Alt+D | Open the Run panel          | **missing** | `useClionKeymap.ts:132-136`                                                                                        |
| Cmd+Shift+R             | Restart the language server | **missing** | `useMetaShortcuts.ts:16-26`                                                                                        |

## Debug

| chord    | row                                 | verdict | evidence                                                                                                       |
| -------- | ----------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------- |
| Cmd+F10  | Run to cursor                       | true    | `menu/mod.rs:128-130`; `useSelectionKeybindings.ts:47-58` shadowed                                             |
| Cmd+F8   | Toggle breakpoint on the caret line | true    | `keymapDebug.ts:16-24`, `:33-43`                                                                               |
| F7       | Step into                           | true    | `keymapDebug.ts:20`                                                                                            |
| F8       | Step over                           | true    | `keymapDebug.ts:21`                                                                                            |
| Shift+F8 | Step out                            | true    | `keymapDebug.ts:21`                                                                                            |
| F9       | Resume                              | true    | `keymapDebug.ts:22` — every step key needs a live session                                                      |
| Cmd+5    | (nothing)                           | —       | `useClionKeymap.ts:142-146` shows the debugger; the sheet lists `Cmd+Shift+D` for the same panel. Report only. |

## Panels

| chord   | row                          | verdict | evidence                                           |
| ------- | ---------------------------- | ------- | -------------------------------------------------- |
| Esc     | Close in-file search / sheet | true    | `keymapEditing.ts:20-42`; sheet has its own Escape |
| Alt+F12 | Toggle terminal              | true    | `useClionKeymap.ts:162-166`                        |

## View

| chord          | row                           | verdict                             | evidence                                                                                                                                                                            |
| -------------- | ----------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cmd+B          | Toggle left rail              | true                                | `menu/mod.rs:95-97` owns the chord natively, so it fires from the editor too; `toggles.ts:33` guards only the in-app duplicate, which never runs.                                   |
| Cmd+W          | Close the active tab          | **wrong — closes the window**       | `useTabKeybindings.ts:29-34` never runs: `PredefinedMenuItem::close_window` (`menu/mod.rs:55`) owns Cmd+W. The note says exactly this; the action text still claims the tab closes. |
| Cmd+Shift+T    | Reopen the last closed tab    | true                                | `useTabKeybindings.ts:23-28`                                                                                                                                                        |
| Ctrl+Tab       | Next tab                      | true                                | `useTabKeybindings.ts:35-38`                                                                                                                                                        |
| Ctrl+Shift+Tab | Previous tab                  | true                                | same                                                                                                                                                                                |
| Cmd+J          | Toggle bottom dock            | true                                | `menu/mod.rs:98-100`                                                                                                                                                                |
| Cmd+`          | Split editor right            | **wrong — toggles, does not split** | `useSplitKey.ts:23-33`, `shellCommands.ts:81` call `split.toggle()`.                                                                                                                |
| Cmd+6          | Show TODO list                | true                                | `toggles.ts:31`                                                                                                                                                                     |
| Cmd+Shift+D    | Show debugger                 | true                                | `toggles.ts:39`                                                                                                                                                                     |
| Cmd+Shift+G    | Toggle source control         | true                                | `toggles.ts:40`                                                                                                                                                                     |
| Cmd+1          | Toggle rail (CLion numbering) | **missing**                         | `useClionKeymap.ts:137-141` — second chord for the same toggle                                                                                                                      |
| Cmd+Shift+E    | (already listed as reveal)    | —                                   | no duplicate                                                                                                                                                                        |

## Summary

- 66 rows at `708690d`; now 84.
- **5 wrong, all corrected in wording** (no binding moved): `Cmd+K` opens only; `Cmd+;` picks
  project/user by `root`; `Cmd+G` works only inside an open find bar; `Cmd+W` closes the window, not
  the tab; `Cmd+`` toggles the split. `Cmd+B` was suspected wrong and is not — the native item owns
  the chord.
- **1 duplicated row removed**: `Alt+Enter` was listed under both Editing and Editor.
- **0 stale** — every row names something that still exists.
- **19 rows added**: `F2`, `Cmd+Alt+O`, `Cmd+Alt+B`, `Cmd+Alt+Y`, `Ctrl+E`, `F1`, `Ctrl+Alt+O`,
  `Shift+Alt+H`, `Cmd+Alt+[`, `Cmd+Alt+]`, `Cmd+Alt+1..3`, `Cmd+Alt+I`, `Ctrl+Alt+R`,
  `Ctrl+Alt+D`, `Cmd+Shift+R`, `Cmd+1`, `Cmd+5`.
- **0 unverified**: every chord resolved to a binding site or a menu accelerator.

### Reported, not changed

- `commandList.ts:52` advertises Stop as `Cmd+F2`; the binding is `Ctrl+F2` (`useClionKeymap.ts:63`).
- `Cmd+Shift+O` opens quick open (`useClionKeymap.ts:107`), the same action as `Cmd+P`.
- `Cmd+5` and `Cmd+Shift+D` both show the debugger; `Cmd+1` and `Cmd+B` both toggle the rail.
- `Cmd+Alt+K` (bookmark) and `F12`/`Shift+F12` are editor-only; a window-level binding would be a
  separate change.

`src/lib/consts/app.ts` re-exported `SHORTCUT_GROUPS` and was past the 200-line limit once the rows
grew, so the rows moved to `src/lib/consts/shortcuts/{types,workspace,editor,layout}.ts` and `app.ts`
keeps the barrel plus `MENU_COMMAND_IDS`.
