/** The shape of a window's terminal tabs, as it survives a quit. */

/**
 * What a restore can honestly give back.
 *
 * A shell's output cannot be replayed, so a tab is a title and the directory its shell started in.
 * Every restored tab gets a fresh process; nothing here means "the same shell is still running".
 */
export type TerminalTabShape = {
	/** The user's rename, or `null` to fall back to the directory's short form. */
	title: string | null;
	/** Absolute directory the shell starts in. */
	cwd: string;
};

/** What one session contributes: only the tabs that really had a process, never a failed row. */
type Shaped = { cwd: string; title: string | null; error: string | null };

/** The tabs a window had, in strip order, for the entry it writes at quit. */
export function tabShapeOf(sessions: readonly Shaped[]): TerminalTabShape[] {
	return sessions
		.filter((session) => session.error === null)
		.map((session) => ({ title: session.title, cwd: session.cwd }));
}

/**
 * Where the restored tabs' active tab is.
 *
 * A stored index past the end — a file edited by hand, or a tab that was closed just before the
 * save — falls back to the first tab, so a restore never activates a tab that does not exist.
 */
export function activeTabIndex(stored: number, count: number): number {
	if (count === 0) return 0;
	if (!Number.isInteger(stored) || stored < 0 || stored >= count) return 0;
	return stored;
}

/** What one restored tab asks its panel to open: where, under which title, and whether it is active. */
export type TabStart = { cwd?: string; title: string | null; activate: boolean };

/**
 * The tabs a panel should open for a restored window.
 *
 * With nothing stored, one shell in the project root, as every panel has always opened. With a
 * stored shape, one fresh shell per tab in its own directory, exactly one of them active. A shell's
 * output cannot come back, so this restores the tabs and never the processes behind them.
 */
export function tabStarts(
	restored: { tabs: readonly TerminalTabShape[]; active: number } | null,
): TabStart[] {
	if (restored === null) return [{ title: null, activate: true }];
	const active = activeTabIndex(restored.active, restored.tabs.length);
	return restored.tabs.map((tab, index) => ({
		cwd: tab.cwd,
		title: tab.title,
		activate: index === active,
	}));
}
