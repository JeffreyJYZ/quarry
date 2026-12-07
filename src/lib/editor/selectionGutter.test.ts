import "@/test/render";
import { describe, expect, test } from "bun:test";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView, highlightActiveLineGutter, lineNumbers } from "@codemirror/view";
import { selectedLineGutterClass, selectionGutter } from "@/lib/editor/selectionGutter";

const DOC = ["one", "two", "three", "four", "five", "six"].join("\n");

function viewWith(selection: EditorSelection | { anchor: number; head?: number }): EditorView {
	return new EditorView({
		state: EditorState.create({
			doc: DOC,
			selection,
			extensions: [
				EditorState.allowMultipleSelections.of(true),
				lineNumbers(),
				highlightActiveLineGutter(),
				selectionGutter,
			],
		}),
		parent: document.createElement("div") as unknown as HTMLElement,
	});
}

/** Every drawn line number and the classes its gutter element carries. */
function gutterLines(view: EditorView): Map<number, string[]> {
	const lines = new Map<number, string[]>();
	for (const element of view.dom.querySelectorAll(".cm-lineNumbers .cm-gutterElement")) {
		// The hidden spacer only reserves the gutter's width; it is not a line.
		if ((element as HTMLElement).style.visibility === "hidden") continue;
		const number = Number(element.textContent);
		if (Number.isFinite(number)) lines.set(number, [...element.classList]);
	}
	return lines;
}

function selectedLines(view: EditorView): number[] {
	return [...gutterLines(view)]
		.filter(([, classes]) => classes.includes(selectedLineGutterClass))
		.map(([number]) => number)
		.sort((a, b) => a - b);
}

describe("the selection in the line-number gutter", () => {
	test("lights every line the selection touches, partly selected ones included", () => {
		const view = viewWith({ anchor: viewLine(2) + 1, head: viewLine(4) + 2 });
		expect(selectedLines(view)).toEqual([2, 3, 4]);
	});

	test("a selection ending on a line boundary does not light the next line", () => {
		const view = viewWith({ anchor: viewLine(2), head: viewLine(4) });
		expect(selectedLines(view)).toEqual([2, 3]);
	});

	test("a caret with no selection lights nothing", () => {
		const view = viewWith({ anchor: viewLine(3) + 1 });
		expect(selectedLines(view)).toEqual([]);
	});

	test("several ranges light the union of their lines", () => {
		const view = viewWith(
			EditorSelection.create([
				EditorSelection.range(viewLine(2) + 1, viewLine(3) + 1),
				EditorSelection.range(viewLine(5) + 2, viewLine(5) + 3),
			]),
		);
		expect(selectedLines(view)).toEqual([2, 3, 5]);
	});

	test("one line outside the selection keeps no selection class", () => {
		const view = viewWith({ anchor: viewLine(2) + 1, head: viewLine(3) + 1 });
		const lines = gutterLines(view);
		expect(lines.get(1)).not.toContain(selectedLineGutterClass);
		expect(lines.get(4)).not.toContain(selectedLineGutterClass);
	});

	test("the caret's line keeps its active class beside the selection one", () => {
		const view = viewWith({ anchor: viewLine(2) + 1, head: viewLine(4) + 2 });
		const active = gutterLines(view).get(4) ?? [];
		expect(active).toContain("cm-activeLineGutter");
		expect(active).toContain(selectedLineGutterClass);
	});

	test("the selection follows a later dispatch", () => {
		const view = viewWith({ anchor: viewLine(2) + 1, head: viewLine(2) + 2 });
		view.dispatch({ selection: { anchor: viewLine(1), head: viewLine(5) } });
		expect(selectedLines(view)).toEqual([1, 2, 3, 4]);
	});
});

/** The start offset of a 1-based line in DOC. */
function viewLine(number: number): number {
	return DOC.split("\n")
		.slice(0, number - 1)
		.reduce((offset, text) => offset + text.length + 1, 0);
}
