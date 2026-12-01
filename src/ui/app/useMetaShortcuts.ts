import { useEffect } from "react";
import { matchesAction } from "@/lib/keybindings/store";

/**
 * The two Cmd+Shift accelerators the shell owns.
 *
 * They live here rather than beside the rest of the keybindings because they fire on the capture
 * phase regardless of focus, while every other key decides whether the focused element disqualifies
 * it. Keeping them separate is also what keeps the main keybinding hook inside the file-size limit.
 */
export function useMetaShortcuts(options: {
	restartLsp: () => void;
	setCommandPaletteOpen: (open: boolean) => void;
}): void {
	const { restartLsp, setCommandPaletteOpen } = options;

	/**
	 * Cmd+Shift+R restarts the language servers. It has no sheet row, so it keeps its fixed chord:
	 * a command the sheet cannot offer is not one the user can rebind.
	 */
	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (!event.metaKey || event.ctrlKey || event.altKey || !event.shiftKey) return;
			if (event.key.toLowerCase() !== "r") return;
			event.preventDefault();
			restartLsp();
		};
		window.addEventListener("keydown", handleKeyDown, true);
		return () => window.removeEventListener("keydown", handleKeyDown, true);
	}, [restartLsp]);

	/** The palette chord opens the command palette. */
	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (!matchesAction(event, "Open command palette")) return;
			event.preventDefault();
			setCommandPaletteOpen(true);
		};
		window.addEventListener("keydown", handleKeyDown, true);
		return () => window.removeEventListener("keydown", handleKeyDown, true);
	}, [setCommandPaletteOpen]);
}
