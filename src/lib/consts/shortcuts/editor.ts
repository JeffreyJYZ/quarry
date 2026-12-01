import type { ShortcutGroup } from "./types";

/** The editor's own keys, then the run and debug chords. */
export const EDITOR_GROUPS: ShortcutGroup[] = [
	{
		title: "Editor",
		entries: [
			{ keys: ["Cmd", "D"], action: "Select the word, then the next occurrence" },
			{ keys: ["Cmd", "Shift", "L"], action: "Select every occurrence" },
			{ keys: ["Cmd", "U"], action: "Drop the last added range" },
			{ keys: ["Cmd", "/"], action: "Toggle a line comment" },
			{ keys: ["Cmd", "]"], action: "Indent" },
			{ keys: ["Cmd", "["], action: "Outdent" },
			{ keys: ["Cmd", "Shift", "K"], action: "Delete the line" },
			{ keys: ["Cmd", "Space"], action: "Completion" },
			{ keys: ["Cmd", "Shift", "Space"], action: "Signature help" },
			{ keys: ["Alt", "Enter"], action: "Code actions at the caret" },
			{ keys: ["Shift", "Alt", "T"], action: "Type hierarchy" },
			{ keys: ["Shift", "Alt", "H"], action: "Call hierarchy" },
			{ keys: ["Cmd", "Shift", "\\"], action: "Jump to the matching bracket" },
			{ keys: ["Cmd", "Shift", "["], action: "Fold the block" },
			{ keys: ["Cmd", "Shift", "]"], action: "Unfold the block" },
			{ keys: ["Cmd", "Alt", "["], action: "Fold everything" },
			{ keys: ["Cmd", "Alt", "]"], action: "Unfold everything" },
			{ keys: ["Cmd", "Alt", "1"], action: "Fold to level 1" },
			{ keys: ["Cmd", "Alt", "2"], action: "Fold to level 2" },
			{ keys: ["Cmd", "Alt", "3"], action: "Fold to level 3" },
			{ keys: ["Cmd", "Alt", "I"], action: "Toggle inlay hints" },
			{ keys: ["Cmd", "="], action: "Increase the editor font size" },
			{ keys: ["Cmd", "-"], action: "Decrease the editor font size" },
			{ keys: ["Cmd", "0"], action: "Reset the editor font size" },
		],
	},
	{
		title: "Build and run",
		entries: [
			{ keys: ["Ctrl", "R"], action: "Run the selected target" },
			{ keys: ["Ctrl", "D"], action: "Debug the selected target" },
			{ keys: ["Ctrl", "F2"], action: "Stop" },
			{ keys: ["Shift", "F10"], action: "Run" },
			{ keys: ["Shift", "F9"], action: "Debug" },
			{ keys: ["Cmd", "R"], action: "Rerun" },
			{ keys: ["Ctrl", "Alt", "R"], action: "Open the Run panel" },
			{ keys: ["Ctrl", "Alt", "D"], action: "Open the Run panel" },
			{
				keys: ["Cmd", "Shift", "R"],
				action: "Restart the language server",
				note: "Stops every server for the project root and starts it again.",
			},
		],
	},
	{
		title: "Debug",
		entries: [
			{ keys: ["Cmd", "F10"], action: "Run to cursor", menu: true },
			{ keys: ["Cmd", "F8"], action: "Toggle breakpoint on the caret line" },
			{
				keys: ["F7"],
				action: "Step into",
				note: "The step keys answer only while a session is live.",
			},
			{ keys: ["F8"], action: "Step over" },
			{ keys: ["Shift", "F8"], action: "Step out" },
			{ keys: ["F9"], action: "Resume" },
		],
	},
];
