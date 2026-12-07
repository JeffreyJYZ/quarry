import { type EditorState, type Extension, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";

/**
 * The caret line's background, painted only while nothing is selected.
 *
 * CodeMirror draws the selection layer under the content, and `cm-activeLine` sets a background
 * on the line itself, so the active tint composites over the selection and the caret line reads
 * darker than the rest of a selected block. A non-empty range therefore drops the mark: the
 * selection owns the background it covers. The gutter keeps `highlightActiveLineGutter`, a
 * separate class that stays as it was.
 */
const activeLineMark = Decoration.line({ class: "cm-activeLine" });

function activeLines(state: EditorState): DecorationSet {
	if (state.selection.ranges.some((range) => !range.empty)) return Decoration.none;
	const marks = [];
	let lastLineStart = -1;
	for (const range of state.selection.ranges) {
		const line = state.doc.lineAt(range.head);
		if (line.from > lastLineStart) {
			marks.push(activeLineMark.range(line.from));
			lastLineStart = line.from;
		}
	}
	return Decoration.set(marks);
}

const activeLineField = StateField.define<DecorationSet>({
	create: activeLines,
	update: (marks, transaction) =>
		transaction.docChanged || transaction.selection !== undefined
			? activeLines(transaction.state)
			: marks,
	provide: (field) => EditorView.decorations.from(field),
});

/** Replaces `highlightActiveLine()`, withholding the mark while a selection exists. */
export const activeLine: Extension = activeLineField;
