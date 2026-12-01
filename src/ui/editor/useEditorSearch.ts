import { useEffect, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import { collectMatches, type SearchMatch } from "@/lib/editor/search";
import { clearMatches, showMatches } from "@/lib/editor/searchPublish";
import { regexProblem } from "@/lib/editor/searchError";
import { matchNearCaret, nextIndex } from "@/lib/editor/searchOne";
import { replaceAllInView, replaceOneInView } from "@/lib/editor/searchReplace";
import { seedQuery } from "@/lib/editor/searchSeed";

/** In-file search and replace: matches are pushed into the search field as a decoration set. */
export function useEditorSearch(viewRef: { current: EditorView | null }) {
	const [searchOpen, setSearchOpen] = useState(false);
	const [replaceMode, setReplaceMode] = useState(false);
	const [query, setQuery] = useState("");
	const [replacement, setReplacement] = useState("");
	const [caseSensitive, setCaseSensitive] = useState(false);
	const [useRegex, setUseRegex] = useState(false);
	const [wholeWord, setWholeWord] = useState(false);
	const [matches, setMatches] = useState<SearchMatch[]>([]);
	const [active, setActive] = useState(0);
	const [error, setError] = useState<string | null>(null);

	const searchOpenRef = useRef(searchOpen);
	searchOpenRef.current = searchOpen;
	const queryRef = useRef(query);
	queryRef.current = query;
	const caseRef = useRef(caseSensitive);
	caseRef.current = caseSensitive;
	const regexRef = useRef(useRegex);
	regexRef.current = useRegex;
	const wholeRef = useRef(wholeWord);
	wholeRef.current = wholeWord;
	const replacementRef = useRef(replacement);
	replacementRef.current = replacement;
	const matchesRef = useRef(matches);
	matchesRef.current = matches;
	const activeRef = useRef(active);
	activeRef.current = active;
	const searchOptions = () => ({
		caseSensitive: caseRef.current,
		regex: regexRef.current,
		wholeWord: wholeRef.current,
		// The same rule the project palette and the file writer apply, so the bar and a replace
		// cannot disagree about what "ignore case" means.
		smartCase: true,
	});

	/** Matches measured on `text` now: a list from before an edit describes another document. */
	const findMatches = (text: string) => collectMatches(text, queryRef.current, searchOptions());

	const recompute = () => {
		const view = viewRef.current;
		if (view === null) return;
		if (!searchOpenRef.current || queryRef.current === "") {
			setMatches([]);
			setActive(0);
			setError(null);
			clearMatches(view);
			return;
		}
		const found = findMatches(view.state.doc.toString());
		if (found === null) {
			setMatches([]);
			setActive(0);
			setError(
				regexProblem(queryRef.current, searchOptions()) ?? "invalid regular expression",
			);
			clearMatches(view);
			return;
		}
		setError(null);
		setMatches(found);
		const index = matchNearCaret(view.state.selection.main.head, found);
		setActive(Math.max(index, 0));
		// No scroll here: this runs on every keystroke, and the match nearest the caret is on screen.
		showMatches(view, { matches: found, active: index }, false);
	};

	const open = (replace: boolean) => {
		const seeded = seedQuery(viewRef.current);
		setReplaceMode(replace);
		setSearchOpen(true);
		searchOpenRef.current = true;
		if (seeded !== "") {
			setQuery(seeded);
			queryRef.current = seeded;
		}
	};

	const close = () => {
		setSearchOpen(false);
		searchOpenRef.current = false;
		setMatches([]);
		setActive(0);
		setError(null);
		const view = viewRef.current;
		if (view !== null) {
			clearMatches(view);
			view.focus();
		}
	};

	const step = (delta: number) => {
		const view = viewRef.current;
		if (view === null) return;
		const current = findMatches(view.state.doc.toString()) ?? [];
		if (current.length === 0) {
			recompute();
			return;
		}
		const next = nextIndex(activeRef.current, delta, current.length);
		setActive(next);
		activeRef.current = next;
		setMatches(current);
		showMatches(view, { matches: current, active: next }, true);
	};

	const replaceOne = () => {
		const view = viewRef.current;
		if (view === null) return;
		replaceOneInView(
			view,
			queryRef.current,
			replacementRef.current,
			searchOptions(),
			activeRef.current,
		);
		// The count and the highlights belong to the document after the edit, not before it.
		recompute();
	};

	const replaceAll = () => {
		const view = viewRef.current;
		if (view === null) return;
		replaceAllInView(view, queryRef.current, replacementRef.current, searchOptions());
		recompute();
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: the query, flags and open state drive it
	useEffect(() => {
		if (!searchOpen) return;
		recompute();
	}, [searchOpen, query, caseSensitive, useRegex, wholeWord]);

	const changeQuery = (value: string) => {
		setQuery(value);
		queryRef.current = value;
	};
	const changeReplacement = (value: string) => {
		setReplacement(value);
		replacementRef.current = value;
	};
	const flip = (setter: (value: boolean) => void, ref: { current: boolean }, next: boolean) => {
		ref.current = next;
		setter(next);
	};

	return {
		changeQuery,
		changeReplacement,
		toggleCase: () => flip(setCaseSensitive, caseRef, !caseRef.current),
		toggleRegex: () => flip(setUseRegex, regexRef, !regexRef.current),
		toggleWholeWord: () => flip(setWholeWord, wholeRef, !wholeRef.current),
		searchOpen,
		searchOpenRef,
		replaceMode,
		query,
		queryRef,
		replacement,
		replacementRef,
		setReplacement,
		caseSensitive,
		caseRef,
		useRegex,
		regexRef,
		wholeWord,
		wholeRef,
		matches,
		matchesRef,
		active,
		error,
		open,
		close,
		step,
		replaceOne,
		replaceAll,
		recompute,
	};
}

export type EditorSearch = ReturnType<typeof useEditorSearch>;
