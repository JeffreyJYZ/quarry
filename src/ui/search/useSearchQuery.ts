import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { searchProject, type SearchReport } from "@/lib/project/api";
import { describeError } from "@/lib/project/errors";
import {
	groupMatches,
	type SearchGroup,
	type SearchOptions,
	type SearchRow,
	searchFlags,
	transformQuery,
} from "@/lib/search/model";
import { whenCurrent } from "@/lib/search/stale";
import { invalidQuery, rowsAreStale, searchSession } from "./parts";

export type SearchQuery = {
	query: string;
	setQuery: Dispatch<SetStateAction<string>>;
	report: SearchReport | null;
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
};

export function useSearchQuery({
	root,
	initialQuery,
	onOpen,
	options,
	wholeWord,
}: {
	root: string;
	initialQuery?: string;
	onOpen: (path: string, line: number, column: number, text: string) => void;
	options: SearchOptions;
	wholeWord: boolean;
}): SearchQuery {
	const [query, setQuery] = useState(initialQuery ?? searchSession.lastQuery);
	const [report, setReport] = useState<SearchReport | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [active, setActive] = useState(0);
	const [ranQuery, setRanQuery] = useState<string | null>(null);
	const [ranFlags, setRanFlags] = useState<string | null>(null);
	const inputRef = useRef<HTMLInputElement | null>(null);
	const listRef = useRef<HTMLDivElement | null>(null);
	const sequence = useRef(0);

	const fileCount = useMemo(
		() => (report === null ? 0 : new Set(report.matches.map((m) => m.path)).size),
		[report],
	);
	const groups = useMemo(() => (report === null ? [] : groupMatches(report.matches)), [report]);
	const rows = useMemo(() => groups.flatMap((group) => group.rows), [groups]);

	const invalid = invalidQuery(query, options, wholeWord);

	const flagSignature = `${options.caseSensitive}|${options.regex}|${options.wholeWord}`;

	const run = useCallback(
		async (value: string) => {
			const next = value.trim();
			sequence.current += 1;
			const ticket = sequence.current;
			if (next === "") {
				setReport(null);
				setError(null);
				setBusy(false);
				setRanQuery("");
				setActive(0);
				return;
			}
			const transformed = transformQuery(next, options);
			if (wholeWord) {
				try {
					new RegExp(transformed);
				} catch {
					setReport(null);
					setRanQuery(next);
					setActive(0);
					setError("invalid regular expression");
					setBusy(false);
					return;
				}
			}
			setBusy(true);
			setError(null);
			try {
				const flags = searchFlags(options);
				const result = await searchProject(
					root,
					transformed,
					undefined,
					flags.caseSensitive,
					flags.fixedStrings,
				);
				whenCurrent(ticket, sequence.current, () => {
					setReport(result);
					setRanQuery(next);
					setRanFlags(flagSignature);
					setActive(0);
				});
			} catch (failure) {
				whenCurrent(ticket, sequence.current, () => {
					setReport(null);
					setRanQuery(next);
					setActive(0);
					setError(describeError(failure));
				});
			} finally {
				whenCurrent(ticket, sequence.current, () => setBusy(false));
			}
		},
		[root, options, wholeWord, flagSignature],
	);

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

	const move = (step: number) => {
		if (rows.length === 0) {
			return;
		}
		setActive((current) => (current + step + rows.length) % rows.length);
	};

	const trimmed = query.trim();

	const stale = rowsAreStale(report, ranQuery, trimmed);

	const submit = () => {
		// A toggle changed since this query ran, so the rows describe another set of flags: re-run
		// instead of opening whichever row used to be first.
		if (
			trimmed === "" ||
			report === null ||
			ranQuery !== trimmed ||
			ranFlags !== flagSignature
		) {
			void run(trimmed);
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
		error,
		setError,
		busy,
		setBusy,
		active,
		setActive,
		ranQuery,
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
	};
}
