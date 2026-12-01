import {
	type KeybindingMap,
	UNBOUND,
	defaultKeybindings,
	documentedChords,
	normalizeChord,
} from "@/lib/keybindings/model";
import { describeRefusal, refusalFor } from "@/lib/keybindings/refusal";

/**
 * Apply a proposed binding, or say why it cannot be.
 *
 * Returns the next map on success and the sentence to show on refusal, so the caller can render the
 * reason without catching anything. `UNBOUND` clears the command rather than restoring a default.
 */
export function commitBinding(
	bindings: KeybindingMap,
	action: string,
	chord: string,
): { next: KeybindingMap } | { refusal: string } {
	if (!(action in defaultKeybindings())) {
		return { refusal: `${action} is not a command this build can rebind.` };
	}
	if (chord === UNBOUND) return { next: { ...bindings, [action]: UNBOUND } };
	const normalized = normalizeChord(chord);
	if (normalized === null) return { refusal: `${chord} is not a chord.` };
	/* The conflict set is every chord the sheet prints, menu rows included: one of those is answered
	   by AppKit before the window, so an in-app binding on it would never run. */
	const taken = { ...documentedChords(), ...bindings };
	const refusal = refusalFor(action, normalized, taken);
	if (refusal !== null) return { refusal: describeRefusal(refusal) };
	return { next: { ...bindings, [action]: normalized } };
}
