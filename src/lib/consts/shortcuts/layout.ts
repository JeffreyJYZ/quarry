import type { ShortcutGroup } from "./types";

/** Panels and view toggles, in the order the sheet shows them. */
export const LAYOUT_GROUPS: ShortcutGroup[] = [
	{
		title: "Panels",
		entries: [
			{ keys: ["Esc"], action: "Close the in-file find bar, the code menu or the sheet" },
			{ keys: ["Alt", "F12"], action: "Toggle terminal" },
		],
	},
	{
		title: "View",
		entries: [
			{
				keys: ["Cmd", "B"],
				action: "Toggle left rail",
				menu: true,
				note: "View ▸ Toggle rail owns this chord, so it answers with focus in the editor too.",
			},
			{
				keys: ["Cmd", "1"],
				action: "Toggle left rail",
				note: "The CLion number, answered in the window like a tool-window key.",
			},
			{
				keys: ["Cmd", "W"],
				action: "Close the window",
				menu: true,
				note: "File ▸ Close Window is a predefined macOS item whose chord is Cmd+W, so the in-app close-tab binding never runs. Esc and the tab's × close a tab.",
			},
			{ keys: ["Cmd", "Shift", "T"], action: "Reopen the last closed tab" },
			{ keys: ["Ctrl", "Tab"], action: "Next tab" },
			{ keys: ["Ctrl", "Shift", "Tab"], action: "Previous tab" },
			{ keys: ["Cmd", "J"], action: "Toggle bottom dock", menu: true },
			{ keys: ["Cmd", "\\"], action: "Toggle the split editor" },
			{ keys: ["Cmd", "6"], action: "Show TODO list" },
			{ keys: ["Cmd", "Shift", "D"], action: "Show debugger" },
			{ keys: ["Cmd", "5"], action: "Show debugger" },
			{ keys: ["Cmd", "Shift", "G"], action: "Toggle source control" },
		],
	},
];
