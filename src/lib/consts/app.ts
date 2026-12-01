/** Every accelerator the app answers to, grouped the way the sheet displays them. */

import { EDITOR_GROUPS } from "./shortcuts/editor";
import { LAYOUT_GROUPS } from "./shortcuts/layout";
import type { ShortcutGroup } from "./shortcuts/types";
import { WORKSPACE_GROUPS } from "./shortcuts/workspace";

export type { ShortcutEntry, ShortcutGroup } from "./shortcuts/types";

/** The shortcut sheet's groups, in display order. */
export const SHORTCUT_GROUPS: ShortcutGroup[] = [
	...WORKSPACE_GROUPS,
	...EDITOR_GROUPS,
	...LAYOUT_GROUPS,
];

/** Menu ids the shell dispatches; anything else arriving on the event is ignored. */
export const MENU_COMMAND_IDS: ReadonlySet<string> = new Set([
	"check-updates",
	"open-settings",
	"new-project",
	"open-project",
	"save",
	"save-all",
	"find-in-project",
	"quick-open",
	"toggle-rail",
	"toggle-dock",
	"toggle-terminal",
	"toggle-source-control",
	"toggle-debug",
	"toggle-blame",
	"show-shortcuts",
	"build",
	"run",
	"stop-run",
	"run-to-cursor",
	"refresh-git",
	"reveal-active-file",
]);
