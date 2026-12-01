import "@/test/dom";
import { describe, expect, test } from "bun:test";
import { deleteLineBoundaryBackward } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { occurrencesField, setOccurrences } from "@/lib/editor/occurrences";

/**
 * The reported crash: `Position 7 is out of range for changeset of length 0`.
 *
 * The gesture is an ordinary one — a buffer holding a single line, the caret at its end, and
 * Cmd+Backspace, which deletes to the line start and so empties the document to length 0. The
 * gesture on its own is safe. What is not is the document highlight the language server answers with
 * a moment later: `useOccurrenceHighlights.ts` clamps the answer's *line* to the live document but
 * adds its `character` unclamped, so a range measured on the longer document is stored against the
 * empty one. CodeMirror keeps such a decoration until the view diffs its decorations, and that diff
 * maps a chunk position through a changeset computed on the empty document, which throws.
 *
 * The invariant: a range stored against a document it does not fit is refused at the field, so no
 * later transaction can be asked to map a position the document never had.
 */

const STALE_FROM_ONE_LINE = { from: 7, to: 10 };

function emptiedView(): EditorView {
	const host = document.createElement("div");
	document.body.appendChild(host);
	const view = new EditorView({
		parent: host,
		state: EditorState.create({
			doc: "int x;",
			selection: { anchor: 6 },
			extensions: [occurrencesField],
		}),
	});
	// The gesture from the report: caret at the end of the file's only line.
	deleteLineBoundaryBackward(view);
	return view;
}

describe("a highlight measured on a buffer that was then emptied", () => {
	test("the gesture alone empties the document and keeps the caret inside it", () => {
		const view = emptiedView();
		expect(view.state.doc.toString()).toBe("");
		expect(view.state.doc.length).toBe(0);
		expect(view.state.selection.main.head).toBe(0);
		view.destroy();
	});

	test("a stale highlight is refused, so the next dispatch maps nothing (7 into 0)", () => {
		const view = emptiedView();
		view.dispatch({ effects: setOccurrences.of([{ ...STALE_FROM_ONE_LINE, strong: true }]) });

		// The answer arrived for the document that still had text; the highlight fits this one.
		expect(view.state.field(occurrencesField)).toBeDefined();
		// Any later dispatch diffs the decoration sets; a stored range past the document is what
		// made that diff throw `Position 7 is out of range for changeset of length 0`.
		expect(() => view.dispatch({ selection: { anchor: 0 } })).not.toThrow();
		expect(view.state.selection.main.head).toBe(0);
		view.destroy();
	});

	test("the same range on a document it fits is still drawn", () => {
		const host = document.createElement("div");
		document.body.appendChild(host);
		const view = new EditorView({
			parent: host,
			state: EditorState.create({ doc: "int x;\nint y;\n", extensions: [occurrencesField] }),
		});
		view.dispatch({ effects: setOccurrences.of([{ from: 0, to: 6, strong: true }]) });
		const starts: number[] = [];
		view.state.field(occurrencesField).between(0, view.state.doc.length, (from: number) => {
			starts.push(from);
		});
		expect(starts).toEqual([0]);
		expect(() => view.dispatch({ selection: { anchor: 0 } })).not.toThrow();
		view.destroy();
	});
});
