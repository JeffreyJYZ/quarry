/**
 * The user's keybindings: what the file holds, and what a proposed change resolves to.
 *
 * Stored beside `preferences` in the user settings file rather than inside it, so a malformed block
 * costs only the bindings and never the editor and terminal preferences next door.
 */

import {
	type KeybindingMap,
	UNBOUND,
	defaultKeybindings,
	normalizeChord,
} from "@/lib/keybindings/model";

/**
 * A map of the overrides the file holds, so an untouched command falls back to its documented chord.
 *
 * `UNBOUND` survives, because a cleared row is a decision the user made, not a malformed value.
 */
export function normalizeKeybindings(input: unknown): KeybindingMap {
	const defaults = defaultKeybindings();
	if (typeof input !== "object" || input === null || Array.isArray(input)) return {};
	const map: KeybindingMap = {};
	for (const [action, value] of Object.entries(input as Record<string, unknown>)) {
		/* Only a command the window reads can be rebound, and only to a real chord. */
		if (!(action in defaults) || typeof value !== "string") continue;
		if (value === UNBOUND) {
			map[action] = UNBOUND;
			continue;
		}
		const chord = normalizeChord(value);
		if (chord === null) continue;
		map[action] = chord;
	}
	return map;
}

/** The chord a command answers to right now, or its documented one when nothing rebound it. */
export function effectiveChord(
	bindings: KeybindingMap,
	action: string,
	fallback: string[],
): string {
	if (action in bindings) return bindings[action];
	return normalizeChord(fallback) ?? fallback.join("+");
}

/**
 * Only the chords that differ from the documented ones, which is all the file needs to hold.
 *
 * An entry is kept when the command answers something other than what the table documents for it,
 * which also stores a cleared row and a command the table no longer lists.
 */
export function overridesOnly(bindings: KeybindingMap): KeybindingMap {
	const documented = defaultKeybindings();
	const map: KeybindingMap = {};
	for (const [action, chord] of Object.entries(bindings)) {
		if (documented[action] !== chord) map[action] = chord;
	}
	return map;
}
