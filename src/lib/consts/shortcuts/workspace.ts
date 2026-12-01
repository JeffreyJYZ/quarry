import type { ShortcutGroup } from "./types";

/** Project, editing and navigation: the chords a reader uses before touching the editor. */
export const WORKSPACE_GROUPS: ShortcutGroup[] = [
	{
		title: "Project",
		entries: [
			{
				keys: ["Cmd", "K"],
				action: "Open the shortcut sheet",
				menu: true,
				note: "View ▸ Show shortcuts owns this chord, so it opens the sheet and never closes it.",
			},
			{ keys: ["Cmd", "Shift", "P"], action: "Open command palette" },
			{ keys: ["Cmd", ","], action: "Open settings", menu: true },
			{
				keys: ["Cmd", ";"],
				action: "Open settings",
				note: "Picks the project page when a project is open, the user page otherwise.",
			},
			{ keys: ["?"], action: "Open shortcut sheet (outside the editor and any field)" },
			{
				keys: ["Cmd", "N"],
				action: "New project",
				menu: true,
				note: "The in-app generate binding on this chord never runs and has no other route.",
			},
			{
				keys: ["Cmd", "Shift", "N"],
				action: "New window",
				menu: true,
				note: 'File ▸ New Window owns this chord, so the in-app binding never runs; the palette row "New window" opens one instead.',
			},
			{
				keys: ["Cmd", "O"],
				action: "Open project",
				menu: true,
				note: 'The in-app go to class binding on this chord never runs; the palette row "Go to symbol in workspace…" opens that list.',
			},
		],
	},
	{
		title: "Editing",
		entries: [
			{ keys: ["Cmd", "S"], action: "Save active file", menu: true },
			{ keys: ["Cmd", "Alt", "S"], action: "Save every dirty file", menu: true },
			{ keys: ["Cmd", "F"], action: "Find in file" },
			{
				keys: ["Cmd", "Alt", "F"],
				action: "Find in project",
				menu: true,
				note: "The in-app in-file replace binding on this chord never runs and has no other route.",
			},
			{ keys: ["Cmd", "G"], action: "Next match, while the in-file find bar is open" },
			{ keys: ["Cmd", "L"], action: "Go to line" },
			{ keys: ["Cmd", "Alt", "L"], action: "Format active file" },
			{ keys: ["F2"], action: "Rename the symbol at the caret" },
		],
	},
	{
		title: "Navigation",
		entries: [
			{ keys: ["Cmd", "P"], action: "Quick open by file name", menu: true },
			{
				keys: ["Cmd", "Shift", "O"],
				action: "Quick open by file name",
				note: "CLion's Go to File chord, kept as an alias of Cmd+P rather than a second picker.",
			},
			{ keys: ["Cmd", "Shift", "E"], action: "Reveal active file in explorer", menu: true },
			{ keys: ["F12"], action: "Go to definition", note: "Editor only." },
			{ keys: ["Cmd", "Click"], action: "Go to definition", note: "Editor only." },
			{ keys: ["Shift", "F12"], action: "Find references", note: "Editor only." },
			{ keys: ["Cmd", "F12"], action: "Go to symbol in file" },
			{ keys: ["Cmd", "Alt", "O"], action: "Go to symbol in workspace" },
			{ keys: ["Cmd", "Alt", "B"], action: "Go to implementation", note: "Editor only." },
			{ keys: ["Cmd", "Alt", "Y"], action: "Go to type definition", note: "Editor only." },
			{ keys: ["Ctrl", "E"], action: "Recent files" },
			{ keys: ["F1"], action: "Quick documentation", note: "Editor only." },
			{ keys: ["Ctrl", "Alt", "O"], action: "Organise imports" },
			{
				keys: ["Cmd", "Alt", "K"],
				action: "Toggle a bookmark on the caret line",
				note: "Editor only.",
			},
			{ keys: ["Cmd", "Alt", "N"], action: "Next bookmark" },
			{ keys: ["Cmd", "Alt", "P"], action: "Previous bookmark" },
		],
	},
];
