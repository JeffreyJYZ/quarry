import { useEffect } from "react";
import { matchesAction } from "@/lib/keybindings/store";

/** The chord a `KeyboardEvent` has to carry to toggle the split. */
type Chord = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

/**
 * `Mod+\` — the editor convention, and no native menu accelerator claims it.
 *
 * `Mod+Shift+\` is "jump to the matching bracket", so the plain chord is free. The chord itself is
 * the user's, read from the binding store, so rebinding the row in the sheet moves this handler too.
 */
export function isSplitChord(event: Chord): boolean {
	return matchesAction(event, "Toggle the split editor");
}

/**
 * The window-level binding.
 *
 * It listens on capture because the caret is usually inside one of the two editors, which handle
 * their own keys; the split is a shell action from either pane.
 */
export function useSplitKey(options: { toggle: () => void }): void {
	const { toggle } = options;
	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (!isSplitChord(event)) return;
			event.preventDefault();
			toggle();
		};
		window.addEventListener("keydown", handleKeyDown, true);
		return () => window.removeEventListener("keydown", handleKeyDown, true);
	}, [toggle]);
}
