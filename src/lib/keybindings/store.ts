/**
 * The chords the running shell answers to, read at keystroke time.
 *
 * A module-level store rather than a context because the handlers that need it are window listeners
 * installed once per mount, spread across six hooks and two layers of components; a context would
 * have to be threaded through all of them to reach a `keydown`. Writing here on save is what makes a
 * rebinding take effect without a restart.
 */

import {
	type KeybindingMap,
	UNBOUND,
	baseKey,
	defaultKeybindings,
	normalizeChord,
} from "@/lib/keybindings/model";

let current: KeybindingMap = defaultKeybindings();

/** Publish the bindings the shell should answer to from the next keystroke. */
export function setChords(bindings: KeybindingMap): void {
	/* A caller may hand over overrides only, which is what the file holds; the defaults fill the
	   rest, so an empty map means "every documented chord" rather than "nothing bound". */
	current = { ...defaultKeybindings(), ...bindings };
}

/** The keystroke as a canonical chord, independent of the layout that reported it. */
export function eventChord(
	event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
): string | null {
	const parts: string[] = [];
	if (event.metaKey) parts.push("Cmd");
	if (event.ctrlKey) parts.push("Ctrl");
	if (event.altKey) parts.push("Alt");
	if (event.shiftKey) parts.push("Shift");
	parts.push(event.key === " " ? "Space" : baseKey(event.key));
	return normalizeChord(parts);
}

/**
 * True when the keystroke means `action`.
 *
 * A command the user cleared has no chord, so it never matches; that is what makes an unbound row
 * inert rather than falling back to its documented key.
 */
export function matchesAction(
	event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
	action: string,
): boolean {
	const chord = current[action];
	if (chord === undefined || chord === UNBOUND) return false;
	return eventChord(event) === chord;
}

/** Back to the documented chords; the tests use this so one case cannot leak into the next. */
export function resetChords(): void {
	current = defaultKeybindings();
}
