import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { SearchReport } from "@/lib/project/api";
import type { GlobFilter } from "@/lib/search/globs";
import type { SearchGroup, SearchOptions, SearchRow } from "@/lib/search/model";
import { rowsFor } from "@/lib/search/rows";
import { invalidQuery, rowsAreStale, searchSession } from "./parts";
import { useSearchRun } from "./useSearchRun";

export type SearchQuery = {
	query: string;
	setQuery: Dispatch<SetStateAction<string>>;
	report: SearchReport | null;
	/** How many matches the backend returned before the glob filter narrowed them. */
	unfiltered: number;
	error: string | null;
	setError: Dispatch<SetStateAction<string | null>>;
	busy: boolean;
	setBusy: Dispatch<SetStateAction<boolean>>;
	active: number;
	setActive: Dispatch<SetStateAction<number>>;
	ranQuery: string | null;
	/** The rows belong to a query the input no longer holds, so they must not be listed or opened. */
	stale: boolean;
	trimmed: string;
	invalid: boolean;
	groups: SearchGroup[];
	rows: SearchRow[];
	fileCount: number;
	inputRef: RefObject<HTMLInputElement | null>;
	listRef: RefObject<HTMLDivElement | null>;
	move: (step: number) => void;
	submit: () => void;
	/** Re-run the query the listed rows came from, after the palette rewrote a file. */
	refresh: () => Promise<void>;
};

export function useSearchQuery({
	root,
	initialQuery,
	onOpen,
	options,
	wholeWord,
	filter,
}: {
	root: string;
	initialQuery?: string;
	onOpen: (path: string, line: number, column: number, text: string) => void;
	options: SearchOptions;
	wholeWord: boolean;
	/** The glob lists in force; the rows are narrowed by them without a second backend call. */
	filter: GlobFilter;
}): SearchQuery {
	const [query, setQuery] = useState(initialQuery ?? searchSession.lastQuery);
	const [report, setReport] = useState<SearchReport | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [active, setActive] = useState(0);
	const inputRef = useRef<HTMLInputElement | null>(null);
	const listRef = useRef<HTMLDivElement | null>(null);

	// One list feeds the summary, the highlight and the rows: a filter applied to only one of them
	// would let enter open a row the user cannot see.
	const listed = useMemo(() => rowsFor(report, root, filter), [report, root, filter]);
	const { groups, rows, fileCount } = listed;
	const unfiltered = report === null ? 0 : report.matches.length;

	const invalid = invalidQuery(query, options, wholeWord);
	const flagSignature = `${options.caseSensitive}|${options.regex}|${options.wholeWord}`;
	const search = useSearchRun({
		root,
		options,
		wholeWord,
		flagSignature,
		setReport,
		setError,
		setBusy,
		setActive,
	});

	useEffect(() => {
		const host = listRef.current;
		if (host === null) {
			return;
		}
		host.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
	}, [active]);

	useEffect(() => {
		searchSession.lastQuery = query;
	}, [query]);

	// The glob filter can empty the list after the highlight sat on a row it no longer holds, so a
	// narrowed or replaced set clamps back into range instead of leaving enter pointing past its end.
	useEffect(() => {
		if (rows.length === 0) {
			if (active !== 0) setActive(0);
			return;
		}
		if (active >= rows.length) setActive(rows.length - 1);
	}, [rows.length, active]);

	const move = (step: number) => {
		if (rows.length === 0) {
			return;
		}
		setActive((current) => (current + step + rows.length) % rows.length);
	};

	const trimmed = query.trim();
	const stale = rowsAreStale(report, search.ranQuery, trimmed);

	const submit = () => {
		// A toggle changed since this query ran, so the rows describe another set of flags: re-run
		// instead of opening whichever row used to be first.
		if (
			trimmed === "" ||
			report === null ||
			search.ranQuery !== trimmed ||
			search.ranFlags !== flagSignature
		) {
			void search.run(trimmed);
			return;
		}
		const row = rows[active];
		if (row !== undefined) {
			onOpen(row.match.path, row.match.line, row.match.column, row.match.text);
		}
	};

	return {
		query,
		setQuery,
		report,
		unfiltered,
		error,
		setError,
		busy,
		setBusy,
		active,
		setActive,
		ranQuery: search.ranQuery,
		stale,
		trimmed,
		invalid,
		groups,
		rows,
		fileCount,
		inputRef,
		listRef,
		move,
		submit,
		refresh: search.refresh,
	};
}
