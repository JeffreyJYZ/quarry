import type { EditorView } from "@codemirror/view";

/** A word character, the set every editor uses for a "word" under the caret. */
const WORD = /[A-Za-z0-9_]/;

/** The text a find bar is seeded with: the selection, else the identifier under the caret. */
export function seedQuery(view: EditorView | null): string {
	if (view === null) return "";
	const { from, to } = view.state.selection.main;
	if (to > from) {
		// One line only: a multi-line selection is not a query anyone searches for.
		const selected = view.state.sliceDoc(from, to);
		return selected.includes("\n") ? "" : selected;
	}
	const line = view.state.doc.lineAt(from);
	const text = line.text;
	let start = from - line.from;
	let end = start;
	while (start > 0 && WORD.test(text[start - 1])) start -= 1;
	while (end < text.length && WORD.test(text[end])) end += 1;
	// A caret in whitespace or punctuation seeds nothing, rather than a stray character.
	return end > start ? text.slice(start, end) : "";
}
