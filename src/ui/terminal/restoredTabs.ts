import type { TerminalTabShape } from "@/lib/terminal/tabShape";

/**
 * The terminal tabs a window should open with, handed from the restore to the panel.
 *
 * The panel mounts lazily — the terminal is only created once its dock region renders — which is
 * after the restore has already finished, so the shape cannot be a prop read at restore time. It is
 * parked here, keyed by window label so two windows never take each other's tabs, and taken once:
 * a second mount (a close and reopen of the panel) opens a fresh shell as it always has.
 */
export type RestoredTabs = {
	tabs: TerminalTabShape[];
	active: number;
};

const pending = new Map<string, RestoredTabs>();

/** Record what this window's terminal should come back as. */
export function parkRestoredTabs(label: string, restored: RestoredTabs): void {
	if (restored.tabs.length === 0) return;
	pending.set(label, restored);
}

/** Take this window's restored tabs, if nothing has taken them yet. */
export function takeRestoredTabs(label: string): RestoredTabs | null {
	const found = pending.get(label);
	if (found === undefined) return null;
	pending.delete(label);
	return found;
}
