/**
 * Rebindable commands, the chord format they are stored in, and the rules a new chord must pass.
 *
 * A command is named by the sheet row's `action`, which is already the stable identifier the sheet
 * renders and its tests look up. The stored form is a canonical chord string (`"Cmd+Alt+L"`), so a
 * settings file stays readable by hand and a malformed entry can be dropped without losing the rest.
 */

import { SHORTCUT_GROUPS, type ShortcutEntry } from "@/lib/consts/app";

/**
 * Every chord the sheet documents, addressed by the row's action text.
 *
 * The empty string is a deliberate value: the command has no chord and never fires.
 */
export type KeybindingMap = Record<string, string>;

/** The value a command carries when the user cleared its chord. */
export const UNBOUND = "";

/** The row a clear sets, and what the sheet prints in place of a chord. */
export const UNBOUND_LABEL = "Unbound";

/** The chord a command answers to right now, or the documented one when nothing rebound it. */
export function effectiveChord(
	bindings: KeybindingMap,
	action: string,
	fallback: string[],
): string {
	if (action in bindings) return bindings[action];
	return normalizeChord(fallback) ?? fallback.join("+");
}

/** One rebindable row as the sheet offers it. */
export type KeybindingRow = {
	action: string;
	keys: string[];
	/** True when a native menu accelerator owns the chord, so the row is read-only. */
	menu: boolean;
	note?: string;
};

/**
 * Chords macOS owns before any window sees them.
 *
 * They cannot be offered: AppKit answers them itself, so an in-app binding on one would look saved
 * and never run. The list is the one the brief names.
 */
export const SYSTEM_CHORDS: readonly string[] = ["Cmd+`", "Cmd+Tab", "Cmd+Space", "Cmd+Q", "Cmd+W"];

/** Modifier names in the order the sheet renders them, so one chord has one spelling. */
const MODIFIER_ORDER = ["Cmd", "Ctrl", "Alt", "Shift"];

/** A modifier's canonical spelling, given whatever a `KeyboardEvent` or a file wrote. */
function canonicalModifier(name: string): string | null {
	const lower = name.toLowerCase();
	if (lower === "cmd" || lower === "meta" || lower === "command") return "Cmd";
	if (lower === "ctrl" || lower === "control") return "Ctrl";
	if (lower === "alt" || lower === "option") return "Alt";
	if (lower === "shift") return "Shift";
	return null;
}

/** A printable key's canonical spelling, so `a` and `A` are one chord. */
function canonicalKey(name: string): string {
	if (name.length === 1) return name.toUpperCase();
	const lower = name.toLowerCase();
	if (lower === "escape") return "Esc";
	if (lower === " ") return "Space";
	return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * The canonical form of a chord, or null when it is not one.
 *
 * `["Shift", "Cmd", "l"]` and `"Cmd+Shift+L"` both answer `"Cmd+Shift+L"`, which is what lets a
 * stored value and a captured keystroke be compared as strings.
 */
export function normalizeChord(input: string | readonly string[]): string | null {
	const parts = (typeof input === "string" ? input.split("+") : [...input])
		.map((part) => part.trim())
		.filter((part) => part !== "");
	if (parts.length === 0) return null;
	const modifiers = new Set<string>();
	let key: string | null = null;
	for (const part of parts) {
		const modifier = canonicalModifier(part);
		if (modifier !== null) {
			modifiers.add(modifier);
			continue;
		}
		/* Two non-modifier keys can never be one chord, so the second is a mistake. */
		if (key !== null) return null;
		key = canonicalKey(part);
	}
	if (key === null) return null;
	const ordered = MODIFIER_ORDER.filter((name) => modifiers.has(name));
	return [...ordered, key].join("+");
}

/**
 * A key as the sheet spells it, when the browser reported the shifted character instead.
 *
 * `Cmd+Shift+\` arrives with `key` `"|"` on a US layout, so without this the captured chord would
 * never equal the documented one and every punctuation rebind would look like a conflict with
 * itself.
 */
const SHIFTED_KEY: Readonly<Record<string, string>> = {
	"|": "\\",
	"{": "[",
	"}": "]",
	":": ";",
	'"': "'",
	"<": ",",
	">": ".",
	"?": "/",
	"~": "`",
	_: "-",
	"+": "=",
	"!": "1",
	"@": "2",
	"#": "3",
	$: "4",
	"%": "5",
	"^": "6",
	"&": "7",
	"*": "8",
	"(": "9",
	")": "0",
};

/** The base key behind whatever the browser reported. */
export function baseKey(key: string): string {
	return SHIFTED_KEY[key] ?? key;
}

/** The chord a keystroke means, or null for a bare modifier or an unrepresentable key. */
export function chordFromEvent(
	event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
): string | null {
	const key = event.key;
	if (key === "Meta" || key === "Control" || key === "Alt" || key === "Shift") return null;
	if (key === "Dead" || key === "Unidentified" || key === "Process") return null;
	const parts: string[] = [];
	if (event.metaKey) parts.push("Cmd");
	if (event.ctrlKey) parts.push("Ctrl");
	if (event.altKey) parts.push("Alt");
	if (event.shiftKey) parts.push("Shift");
	parts.push(baseKey(key));
	return normalizeChord(parts);
}

/**
 * The chord each action answers to right now: every in-app row, with a native menu row left out
 * because the window never reads it.
 */
export function defaultKeybindings(): KeybindingMap {
	return chordsWhere((entry) => entry.menu !== true);
}

/**
 * Every chord the sheet prints, menu rows included.
 *
 * A rebind may not take one of these: the menu would answer it before the window, so the in-app
 * command would look bound and never fire. That is why the conflict set is wider than the set the
 * store answers.
 */
export function documentedChords(): KeybindingMap {
	return chordsWhere(() => true);
}

/** The first documented chord per action, for the rows the caller keeps. */
function chordsWhere(keep: (entry: ShortcutEntry) => boolean): KeybindingMap {
	const map: KeybindingMap = {};
	for (const group of SHORTCUT_GROUPS) {
		for (const entry of group.entries) {
			if (!keep(entry)) continue;
			const chord = normalizeChord(entry.keys);
			if (chord === null) continue;
			/* An action with two documented chords keeps the first; both rows render the resolved
			   chord, so a rebind replaces the pair rather than half of it. */
			if (!(entry.action in map)) map[entry.action] = chord;
		}
	}
	return map;
}
