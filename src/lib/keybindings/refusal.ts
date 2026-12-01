/**
 * What a proposed chord means: accepted, or the reason it cannot be.
 *
 * Kept as data rather than an exception so the sheet can render the reason in place and a test can
 * assert on the outcome without catching anything.
 */

import { SYSTEM_CHORDS, normalizeChord } from "@/lib/keybindings/model";

export type Refusal =
	/** macOS owns the chord, so no in-app binding on it could ever run. */
	| { kind: "system"; chord: string }
	/** Another command already answers to it; naming that command is what makes the refusal useful. */
	| { kind: "conflict"; chord: string; other: string }
	/** A bare key with no modifier would swallow typing, so only function keys are offered alone. */
	| { kind: "bare"; chord: string };

const FUNCTION_KEY = /^F([1-9]|1\d|2[0-4])$/;
const MODIFIERS = new Set(["Cmd", "Ctrl", "Alt", "Shift"]);

/** True when the chord carries no modifier, which is only safe for a function key. */
export function isBareChord(chord: string): boolean {
	return !chord.split("+").some((part) => MODIFIERS.has(part)) && !FUNCTION_KEY.test(chord);
}

/**
 * Whether `chord` may be bound to `action`, given every other binding.
 *
 * `bindings` is the resolved map, so a command whose own chord is being replaced does not conflict
 * with itself.
 */
export function refusalFor(
	action: string,
	chord: string,
	bindings: Readonly<Record<string, string>>,
): Refusal | null {
	const normalized = normalizeChord(chord);
	if (normalized === null) return { kind: "bare", chord };
	if (SYSTEM_CHORDS.includes(normalized)) return { kind: "system", chord: normalized };
	if (isBareChord(normalized)) return { kind: "bare", chord: normalized };
	for (const [other, bound] of Object.entries(bindings)) {
		if (other === action) continue;
		if (bound === normalized) return { kind: "conflict", chord: normalized, other };
	}
	return null;
}

/** The sentence the sheet shows under a refused row. */
export function describeRefusal(refusal: Refusal): string {
	if (refusal.kind === "system") {
		return `${refusal.chord} belongs to macOS and cannot be rebound here.`;
	}
	if (refusal.kind === "conflict") {
		return `${refusal.chord} is already used by ${refusal.other}.`;
	}
	return `${refusal.chord} needs a modifier, or a function key.`;
}
