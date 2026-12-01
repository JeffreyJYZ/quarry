import { useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { type GlobFilter, globSummary, readPatterns } from "@/lib/search/globs";
import { searchSession } from "./parts";

export type Globs = {
	/** What the fields hold, exactly as typed, so a half-finished pattern is never rewritten. */
	includeText: string;
	excludeText: string;
	setIncludeText: Dispatch<SetStateAction<string>>;
	setExcludeText: Dispatch<SetStateAction<string>>;
	/** The parsed lists the rows are filtered by. */
	filter: GlobFilter;
	/** The sentence naming both lists, or `null` when neither is set. */
	summary: string | null;
	/** Drop both lists, and both fields with them. */
	clear: () => void;
};

export function useGlobs(): Globs {
	const [includeText, setIncludeText] = useState(searchSession.includeText);
	const [excludeText, setExcludeText] = useState(searchSession.excludeText);
	const filter = useMemo<GlobFilter>(
		() => ({ include: readPatterns(includeText), exclude: readPatterns(excludeText) }),
		[includeText, excludeText],
	);
	const summary = useMemo(
		() => globSummary(filter.include, filter.exclude),
		[filter.include, filter.exclude],
	);

	// The palette remembers its patterns across open/close like its query, so a filter is not
	// silently forgotten every time the palette closes.
	searchSession.includeText = includeText;
	searchSession.excludeText = excludeText;

	return {
		includeText,
		excludeText,
		setIncludeText,
		setExcludeText,
		filter,
		summary,
		clear: () => {
			setIncludeText("");
			setExcludeText("");
		},
	};
}
