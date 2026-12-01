import type { ServerKind } from "@/lib/lsp/served";
import { useRef } from "react";
import type { EditorView } from "@codemirror/view";
import { lspDocumentHighlights } from "@/lib/project/api";
import { servedByRunningServer, sessionId } from "@/lib/lsp/served";
import { ALL_SERVER_KINDS } from "@/lib/consts/lsp";

import { toLspPosition } from "@/lib/editor/positions";
import { setOccurrences } from "@/lib/editor/occurrences";

/** The document highlights under the caret: cleared while typing, refetched once the caret rests. */
export function useOccurrenceHighlights(options: {
	viewRef: { current: EditorView | null };
	rootRef: { current: string | null };
	pathRef: { current: string | null };
	runningRef?: { current: ReadonlySet<ServerKind> };
}) {
	const { viewRef, rootRef, pathRef } = options;
	const runningRef = options.runningRef ?? {
		current: new Set(ALL_SERVER_KINDS),
	};
	const occSeqRef = useRef(0);
	const occTimerRef = useRef<number | null>(null);
	const occPosRef = useRef<number | null>(null);

	const clearOccurrences = () => {
		const view = viewRef.current;
		if (view !== null) view.dispatch({ effects: setOccurrences.of(null) });
	};

	const runOccurrences = async () => {
		const view = viewRef.current;
		const currentRoot = rootRef.current;
		const currentPath = pathRef.current;
		if (view === null || currentRoot === null || currentPath === null) {
			clearOccurrences();
			return;
		}
		if (!view.hasFocus) {
			clearOccurrences();
			return;
		}
		const pos = view.state.selection.main.head;
		occPosRef.current = pos;
		const mySeq = occSeqRef.current;
		const { line, character } = toLspPosition(view, pos);
		const kind = servedByRunningServer(currentPath, runningRef.current);
		if (kind === null) {
			clearOccurrences();
			return;
		}
		const sid = sessionId(kind, currentRoot);
		let ranges: Awaited<ReturnType<typeof lspDocumentHighlights>> = [];
		try {
			ranges = await lspDocumentHighlights(sid, currentPath, line, character);
		} catch {
			ranges = [];
		}
		if (mySeq !== occSeqRef.current) return;
		const liveView = viewRef.current;
		if (liveView === null || liveView.state.selection.main.head !== pos) {
			clearOccurrences();
			return;
		}
		const items = ranges
			.map((range) => {
				const startLine = liveView.state.doc.line(
					Math.min(Math.max(range.start.line + 1, 1), liveView.state.doc.lines),
				);
				const endLine = liveView.state.doc.line(
					Math.min(Math.max(range.end.line + 1, 1), liveView.state.doc.lines),
				);
				// Both halves are clamped against the live document, not just the line: the answer
				// was measured on the text the server saw, and this buffer may have been emptied
				// since (Cmd+Backspace on its only line). A character offset from the longer
				// document added to a clamped line builds a position past the end of this one.
				const from = startLine.from + Math.min(range.start.character, startLine.length);
				const to = endLine.from + Math.min(range.end.character, endLine.length);
				const strong = from <= pos && pos <= to;
				return { from, to, strong };
			})
			.filter((item) => item.to > item.from && item.to <= liveView.state.doc.length);
		liveView.dispatch({ effects: setOccurrences.of(items) });
	};

	const scheduleOccurrences = () => {
		occSeqRef.current += 1;
		if (occTimerRef.current !== null) {
			window.clearTimeout(occTimerRef.current);
			occTimerRef.current = null;
		}
		occTimerRef.current = window.setTimeout(() => {
			occTimerRef.current = null;
			void runOccurrences();
		}, 250);
	};

	return {
		occSeqRef,
		occTimerRef,
		occPosRef,
		clearOccurrences,
		runOccurrences,
		scheduleOccurrences,
	};
}
