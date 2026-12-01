import "@/test/render";
import { describe, expect, mock, test } from "bun:test";
import { deleteLineBoundaryBackward } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { renderHook } from "@testing-library/react";
import { occurrencesField } from "@/lib/editor/occurrences";
import { useOccurrenceHighlights } from "@/ui/editor/useOccurrenceHighlights";

/**
 * The highlight answer is measured on the text the language server saw, and applied after a round
 * trip — so a buffer that was emptied in between (Cmd+Backspace on its only line) receives a range
 * whose line and character belong to the longer document.
 *
 * `src/ui/editor/useOccurrenceHighlights.ts` used to clamp the line alone and add `character` as
 * sent, which built `{from: 7, to: 10}` against a zero-length document. CodeMirror stored it, and the
 * view's next decoration diff mapped the chunk start through a changeset of length 0 — the reported
 * `Position 7 is out of range for changeset of length 0`. The hook must clamp both halves and drop a
 * range that no longer fits, so the field is never handed a position the document cannot hold.
 */

type LspRange = {
	start: { line: number; character: number };
	end: { line: number; character: number };
};

/** The answer the mocked server gives next; each test sets the range it is about. */
let answer: LspRange[] = [];
const staleHighlights = mock(async () => answer);
mock.module("@/lib/project/api", () => ({ lspDocumentHighlights: staleHighlights }));

/** A single-line buffer emptied by the reported gesture, then made the focused view. */
function emptiedFocusedView(): EditorView {
	const view = new EditorView({
		parent: document.createElement("div") as unknown as HTMLElement,
		state: EditorState.create({
			doc: "int x;",
			selection: { anchor: 6 },
			extensions: [occurrencesField],
		}),
	});
	deleteLineBoundaryBackward(view);
	// `runOccurrences` clears rather than asks while the view is unfocused, which would hide the bug
	// behind the early return instead of exercising the clamping.
	Object.defineProperty(view, "hasFocus", { get: () => true });
	return view;
}

describe("a document highlight answered for a buffer that was then emptied", () => {
	test("the hook stores no range past the live document", async () => {
		// The answer the server computed while the line was still there.
		answer = [{ start: { line: 0, character: 7 }, end: { line: 0, character: 10 } }];
		const view = emptiedFocusedView();
		expect(view.state.doc.length).toBe(0);
		const hook = renderHook(() =>
			useOccurrenceHighlights({
				viewRef: { current: view },
				rootRef: { current: "/p" },
				pathRef: { current: "/p/a.cpp" },
			}),
		);

		await hook.result.current.runOccurrences();

		// The whole decoration set, not just the part inside the document: a range stored past the
		// end is exactly what must not be there, so a bounded `between` would report nothing either
		// way and prove nothing.
		const stored: { from: number; to: number }[] = [];
		view.state.field(occurrencesField).between(0, Number.MAX_SAFE_INTEGER, (from, to) => {
			stored.push({ from, to });
		});
		expect(staleHighlights).toHaveBeenCalled();
		expect(stored).toEqual([]);
		// And the next dispatch, which diffs the decoration sets, does not throw.
		expect(() => view.dispatch({ selection: { anchor: 0 } })).not.toThrow();
		view.destroy();
	});

	test("a document that can hold the answer still draws it, clamped to its line", async () => {
		// A two-line answer for a two-line document: the start line, the end line.
		answer = [{ start: { line: 0, character: 0 }, end: { line: 1, character: 5 } }];
		const view = new EditorView({
			parent: document.createElement("div") as unknown as HTMLElement,
			state: EditorState.create({
				doc: "int x;\nint y;\n",
				selection: { anchor: 6 },
				extensions: [occurrencesField],
			}),
		});
		Object.defineProperty(view, "hasFocus", { get: () => true });
		const hook = renderHook(() =>
			useOccurrenceHighlights({
				viewRef: { current: view },
				rootRef: { current: "/p" },
				pathRef: { current: "/p/a.cpp" },
			}),
		);

		await hook.result.current.runOccurrences();

		const ranges: { from: number; to: number }[] = [];
		view.state.field(occurrencesField).between(0, view.state.doc.length, (from, to) => {
			ranges.push({ from, to });
		});
		// Line 1 runs 0..6; line 2 runs 7..12, so the end clamps to its fifth character.
		expect(ranges).toEqual([{ from: 0, to: 12 }]);
		view.destroy();
	});
});
