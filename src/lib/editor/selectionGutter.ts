import { type EditorState, type Extension, RangeSet } from "@codemirror/state";
import { GutterMarker, gutterLineClass } from "@codemirror/view";

/** The gutter class on every line a selection range touches. */
export const selectedLineGutterClass = "cm-selectedLineGutter";

/** One class-only marker: the gutter element needs a tint, not content. */
class SelectedLineMarker extends GutterMarker {
	readonly elementClass = selectedLineGutterClass;
}

const selectedLineMarker = new SelectedLineMarker();

/**
 * The lines the selection intersects, one marker per line.
 *
 * The end is read at `to - 1`: a range that ends on a line boundary selects no character of the
 * next line, so a whole-line selection must not light the line after it. A line shared by two
 * ranges is marked once, and ranges are walked in document order so the markers stay sorted.
 */
export function selectedLineRanges(
	state: EditorState,
): { from: number; to: number; value: GutterMarker }[] {
	const ranges: { from: number; to: number; value: GutterMarker }[] = [];
	let last = 0;
	for (const range of state.selection.ranges) {
		if (range.empty) continue;
		const first = state.doc.lineAt(range.from).number;
		const final = state.doc.lineAt(range.to - 1).number;
		for (let number = Math.max(first, last + 1); number <= final; number++) {
			ranges.push(selectedLineMarker.range(state.doc.line(number).from));
		}
		last = Math.max(last, final);
	}
	return ranges;
}

/** Lights the gutter of every line inside a selection, the way the text already is. */
export const selectionGutter: Extension = gutterLineClass.compute(["selection", "doc"], (state) =>
	RangeSet.of(selectedLineRanges(state), true),
);
