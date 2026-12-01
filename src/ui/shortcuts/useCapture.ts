import { useCallback, useEffect, useState } from "react";
import { chordFromEvent } from "@/lib/keybindings/model";

/** What a capture session ends with: a chord to bind, a clear, or nothing at all. */
export type CaptureResult = { chord: string } | { clear: true } | { cancel: true };

/**
 * Listen for one chord, once.
 *
 * The listener is on the window in the capture phase so the chord is seen before the app's own
 * handlers act on it — otherwise rebinding `Cmd+S` would save the file instead of being recorded.
 * Escape cancels and Backspace or Delete on its own clears, which is the sheet's contract.
 */
export function useCapture(options: {
	active: boolean;
	onResult: (result: CaptureResult) => void;
}): void {
	const { active, onResult } = options;
	useEffect(() => {
		if (!active) return;
		const handle = (event: KeyboardEvent) => {
			event.preventDefault();
			event.stopPropagation();
			if (event.key === "Escape") {
				onResult({ cancel: true });
				return;
			}
			/*
			 * Backspace on its own clears; with a modifier it is a chord like any other, so
			 * `Cmd+Backspace` can be bound rather than always wiping the row.
			 */
			const plain = !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
			if (plain && (event.key === "Backspace" || event.key === "Delete")) {
				onResult({ clear: true });
				return;
			}
			const chord = chordFromEvent(event);
			if (chord === null) return;
			onResult({ chord });
		};
		window.addEventListener("keydown", handle, true);
		return () => window.removeEventListener("keydown", handle, true);
	}, [active, onResult]);
}

/** Which row is capturing, and the message its last attempt left behind. */
export function useCaptureState(onCommit: (action: string, chord: string) => string | null) {
	const [capturing, setCapturing] = useState<string | null>(null);
	const [message, setMessage] = useState<{ action: string; text: string } | null>(null);

	const start = useCallback((action: string) => {
		setMessage(null);
		setCapturing(action);
	}, []);

	const finish = useCallback(
		(result: CaptureResult) => {
			const action = capturing;
			setCapturing(null);
			if (action === null) return;
			if ("cancel" in result) return;
			if ("clear" in result) {
				const refusal = onCommit(action, "");
				if (refusal !== null) setMessage({ action, text: refusal });
				return;
			}
			const refusal = onCommit(action, result.chord);
			if (refusal !== null) setMessage({ action, text: refusal });
		},
		[capturing, onCommit],
	);

	return { capturing, message, start, finish, clearMessage: () => setMessage(null) };
}
