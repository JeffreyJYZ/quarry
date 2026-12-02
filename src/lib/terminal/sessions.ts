import { feedChunk } from "@/lib/terminal/ansi";
import { DEFAULT_FONT_SIZE } from "@/lib/terminal/fontSize";
import { segments } from "@/lib/project/paths";

/** Session bookkeeping for the terminal panel: pure helpers, no React. */

import { MAX_LINES } from "@/lib/consts/terminal";

export { MAX_LINES } from "@/lib/consts/terminal";

export type Session = {
	id: number;
	ptyId: string | null;
	pid: number | null;
	cwd: string;
	title: string | null;
	lines: string[];
	dropped: number;
	exited: number | null;
	error: string | null;
	opening: boolean;
	fontSize: number;
};

export function emptySession(id: number, cwd: string, fontSize = DEFAULT_FONT_SIZE): Session {
	return {
		id,
		ptyId: null,
		pid: null,
		cwd,
		title: null,
		lines: [],
		dropped: 0,
		exited: null,
		error: null,
		opening: true,
		fontSize,
	};
}

export function describe(err: unknown): string {
	if (err instanceof Error) return err.message;
	if (typeof err === "string") return err;
	return String(err);
}

export function appendData(prev: Session, data: string): Session {
	const next = feedChunk(prev.lines, data);
	let dropped = prev.dropped;
	if (next.length > MAX_LINES) {
		const overflow = next.length - MAX_LINES;
		dropped += overflow;
		return { ...prev, lines: next.slice(next.length - MAX_LINES), dropped };
	}
	return { ...prev, lines: next, dropped };
}

/** Two trailing path segments, so a tab stays narrow on a deep checkout. */
export function shortCwd(cwd: string): string {
	const parts = segments(cwd);
	return `…/${parts.slice(-2).join("/")}`;
}

/** Visible tab name: a user rename wins, otherwise the directory's short form. */
export function tabLabel(session: Session): string {
	return session.title ?? shortCwd(session.cwd);
}

/**
 * Two shells opened in the same directory otherwise carry the same label, with only a hairline
 * underline to tell them apart. Add a position only when names collide, so a lone tab keeps its
 * name and a renamed tab keeps the name the user chose.
 */
export function displayLabels(sessions: Session[]): string[] {
	const labels = sessions.map(tabLabel);
	const counts = new Map<string, number>();
	for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
	return labels.map((label, index) =>
		(counts.get(label) ?? 0) > 1 ? `${label} ${index + 1}` : label,
	);
}

/** A raw PTY chunk, for a renderer that needs bytes rather than the parsed line model. */
export type RawOutputHandler = (ptyId: string, data: string) => void;

/** The PTY's grid size for a host element, with the minimums a shell needs. */ export function ptySize(
	element: HTMLElement | null,
): { rows: number; cols: number } {
	const width = element ? element.clientWidth : 800;
	const height = element ? element.clientHeight : 200;
	return {
		cols: Math.max(20, Math.floor(width / 8)),
		rows: Math.max(8, Math.floor(height / 18)),
	};
}
