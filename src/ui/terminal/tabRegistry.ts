import { tabShapeOf, type TerminalTabShape } from "@/lib/terminal/tabShape";

/**
 * The tabs each window's terminal panel currently has.
 *
 * The panel owns its sessions and lives inside the dock region, which mounts lazily, so the shell
 * cannot read them through props. It publishes the shape here instead and the session snapshot reads
 * it — one small registry rather than drilling a controller through every layer.
 */
type Live = { tabs: TerminalTabShape[]; active: number };

const live = new Map<string, Live>();

/** Record what a window's terminal panel holds now; called whenever a tab opens, closes or is selected. */
export function publishTabs(label: string, tabs: TerminalTabShape[], active: number): void {
	live.set(label, { tabs, active });
}

/** The shape this window's snapshot should write, empty until its panel has opened. */
export function publishedTabs(label: string): Live {
	return live.get(label) ?? { tabs: [], active: 0 };
}

/** Shape the live sessions and publish them in one call, which is what the panel does. */
export function publishSessions(
	label: string,
	sessions: readonly { cwd: string; title: string | null; error: string | null }[],
	active: number,
): void {
	publishTabs(label, tabShapeOf(sessions), active);
}
