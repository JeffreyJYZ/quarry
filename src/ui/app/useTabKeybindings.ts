import { useEffect } from "react";
import { matchesAction } from "@/lib/keybindings/store";
import { inTerminal } from "@/ui/app/focusGuard";

/**
 * Close the active tab, walk the strip, reopen the last closed tab.
 *
 * Cmd+W is swallowed even when the editor has focus: in a webview it otherwise reaches the window
 * and closes it, which loses every unsaved buffer at once. A terminal is the exception: every key
 * typed into it belongs to the shell, so none of these chords may touch the editor's tabs.
 *
 * The strip's three chords come from the binding store, so a row rebound in the sheet moves this
 * handler with it. Close keeps its fixed chord: the sheet documents Cmd+W as the window's close,
 * which is the menu's row and not one the user can rebind.
 */
export function useTabKeybindings({
	closeActiveTab,
	cycleTab,
	reopenClosedTab,
}: {
	closeActiveTab: () => void;
	cycleTab: (step: number) => void;
	reopenClosedTab: () => void;
}) {
	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (inTerminal()) return;
			if (matchesAction(event, "Reopen the last closed tab")) {
				event.preventDefault();
				reopenClosedTab();
				return;
			}
			if (
				event.metaKey &&
				!event.ctrlKey &&
				!event.altKey &&
				!event.shiftKey &&
				event.key.toLowerCase() === "w"
			) {
				event.preventDefault();
				closeActiveTab();
				return;
			}
			if (matchesAction(event, "Next tab")) {
				event.preventDefault();
				cycleTab(1);
				return;
			}
			if (matchesAction(event, "Previous tab")) {
				event.preventDefault();
				cycleTab(-1);
			}
		};
		window.addEventListener("keydown", handleKeyDown, true);
		return () => window.removeEventListener("keydown", handleKeyDown, true);
	}, [closeActiveTab, cycleTab, reopenClosedTab]);
}
