/**
 * Which layout toggle a window-level keydown means.
 *
 * The shell and the editor share one keyboard. CodeMirror is a contenteditable surface, so the
 * browser answers a bold chord itself and the editor's keymaps own other chords; those must not reach
 * a layout toggle while the caret is in a file. The chords themselves come from the binding store, so
 * a row rebound in the sheet moves the toggle with it.
 */

import { matchesAction } from "@/lib/keybindings/store";

export type LayoutToggle = "rail" | "dock" | "debugger" | "source-control" | "todo";

/** What holds the keyboard, as far as the layout toggles care. */
export type FocusKind = "other" | "editor" | "input" | "terminal";

type Chord = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

/** The row each toggle reads its chord from. */
const TOGGLE_ACTIONS: ReadonlyArray<[LayoutToggle, string]> = [
	["rail", "Toggle left rail"],
	["dock", "Toggle bottom dock"],
	["debugger", "Show debugger"],
	["source-control", "Toggle source control"],
	["todo", "Show TODO list"],
];

/**
 * Resolve a chord to its layout toggle, or null for every key the shell does not own here.
 *
 * The editor is itself a text field, so it is classified before any input test: only the unshifted
 * pair stands aside there, and the shifted pair is answered from inside a file.
 */
export function resolveLayoutToggle(event: Chord, focus: FocusKind): LayoutToggle | null {
	if (focus === "terminal") return null;
	const shifted = event.shiftKey;
	if (!shifted && (focus === "editor" || focus === "input")) {
		/* The one exception is a toggle whose chord the user chose themselves: a rebound key that
		   differs from the documented chord is theirs and answers from a file too. */
		const todo = matchesAction(event, "Show TODO list");
		return todo ? "todo" : null;
	}
	if (shifted && focus === "input") return null;
	for (const [toggle, action] of TOGGLE_ACTIONS) {
		if (matchesAction(event, action)) return toggle;
	}
	return null;
}
