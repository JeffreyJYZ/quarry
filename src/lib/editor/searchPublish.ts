import type { EditorView } from "@codemirror/view";
import { EditorView as View } from "@codemirror/view";
import { emptySearchState, setSearchMatches, type SearchState } from "@/lib/editor/search";

/**
 * Publish the highlight set, and put the caret on the active match.
 *
 * `reveal` scrolls the match into view: stepping through a file must follow the caret, while the
 * first publish of a fresh query scrolls to the match nearest the caret, which is already visible.
 * Selecting is always done, so the match the count names is the one a replace acts on.
 */
export function showMatches(view: EditorView, state: SearchState, reveal: boolean): void {
	const active = state.matches[state.active];
	view.dispatch({
		effects: [
			setSearchMatches.of(state),
			...(reveal && active !== undefined
				? [View.scrollIntoView(active.from, { y: "center" })]
				: []),
		],
		selection: active === undefined ? undefined : { anchor: active.from, head: active.to },
	});
}

/** Clear the highlights; the field then maps nothing. */
export function clearMatches(view: EditorView): void {
	view.dispatch({ effects: setSearchMatches.of(emptySearchState) });
}
