import type { EditorView } from "@codemirror/view";
import { replaceOneChange } from "@/lib/editor/searchOne";
import { replacementChanges, type SearchOptions } from "@/lib/search/replace";

/**
 * Replace the active match in the live document, and say whether anything was replaced.
 *
 * The edit is built from the text as it is now, so a list measured before an edit cannot supply a
 * range the document no longer holds; `false` means the caller should measure again.
 */
export function replaceOneInView(
	view: EditorView,
	query: string,
	replacement: string,
	options: SearchOptions,
	index: number,
): boolean {
	const change = replaceOneChange(view.state.doc.toString(), query, replacement, options, index);
	if (change === null) return false;
	view.dispatch({ changes: change });
	return true;
}

/** Replace every match in the live document, and say whether anything was replaced. */
export function replaceAllInView(
	view: EditorView,
	query: string,
	replacement: string,
	options: SearchOptions,
): boolean {
	const changes = replacementChanges(view.state.doc.toString(), query, replacement, options);
	if (changes.length === 0) return false;
	view.dispatch({ changes });
	return true;
}
