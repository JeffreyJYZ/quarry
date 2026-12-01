/**
 * The commands whose chord the window reads at keystroke time.
 *
 * Everything else in the sheet is either a native menu accelerator (AppKit answers it first) or a
 * CodeMirror binding compiled into the editor's keymap (a `Compartment` per row is a different
 * mechanism again). Offering an editor for a row nothing listens to would save a chord that never
 * fires, which is the exact bug this page exists to avoid, so those rows stay read-only.
 *
 * The names are the sheet rows' own `action` text, because that is the key a binding is stored under
 * and the label a refusal names; `src/lib/keybindings/model.test.ts` checks each one still exists.
 */
export const REBINDABLE_ACTIONS: readonly string[] = [
	"Toggle the split editor",
	"Reopen the last closed tab",
	"Next tab",
	"Previous tab",
	"Go to line",
	"Open command palette",
	"Toggle left rail",
	"Toggle bottom dock",
	"Show debugger",
	"Toggle source control",
	"Show TODO list",
	"Open settings",
];

/** True when this row's chord is read by the window, so the sheet may offer to change it. */
export function isRebindable(action: string): boolean {
	return REBINDABLE_ACTIONS.includes(action);
}
