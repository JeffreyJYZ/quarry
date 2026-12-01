import { useCallback, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { searchProject, type SearchReport } from "@/lib/project/api";
import { describeError } from "@/lib/project/errors";
import { type SearchOptions, searchFlags, transformQuery } from "@/lib/search/model";
import { whenCurrent } from "@/lib/search/stale";

export type SearchRun = {
	/** Run `value` now; the newest run wins and an older answer is dropped. */
	run: (value: string) => Promise<void>;
	/** Re-run the query the listed rows came from, so a replaced row disappears. */
	refresh: () => Promise<void>;
	/** The query the listed rows answer, which is not always the text in the input. */
	ranQuery: string | null;
	ranFlags: string | null;
};

/**
 * The backend half of the palette: running one query and keeping only its answer.
 *
 * The state it drives lives in the palette, so a run can be started from the input, from a toggle
 * that changed, or from a replace that needs the rows re-read — three callers, one place that owns
 * the sequence number.
 */
export function useSearchRun({
	root,
	options,
	wholeWord,
	flagSignature,
	setReport,
	setError,
	setBusy,
	setActive,
}: {
	root: string;
	options: SearchOptions;
	wholeWord: boolean;
	flagSignature: string;
	setReport: Dispatch<SetStateAction<SearchReport | null>>;
	setError: Dispatch<SetStateAction<string | null>>;
	setBusy: Dispatch<SetStateAction<boolean>>;
	setActive: Dispatch<SetStateAction<number>>;
}): SearchRun {
	const [ranQuery, setRanQuery] = useState<string | null>(null);
	const [ranFlags, setRanFlags] = useState<string | null>(null);
	const sequence = useRef(0);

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
		[root, options, wholeWord, flagSignature, setReport, setError, setBusy, setActive],
	);

	// `ranQuery`, never the input: a refresh must answer the query the rows describe, even when the
	// user has already started typing something else in the box.
	const refresh = useCallback(async () => {
		if (ranQuery !== null && ranQuery !== "") {
			await run(ranQuery);
		}
	}, [ranQuery, run]);

	return { run, refresh, ranQuery, ranFlags };
}
