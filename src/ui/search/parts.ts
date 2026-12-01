import { transformQuery } from "@/lib/search/model";
import type { SearchOptions } from "@/lib/search/model";

/** Session-wide toggle + last-query state so the palette remembers across open/close. */
export const searchSession = {
	caseSensitive: false,
	regex: true,
	wholeWord: false,
	lastQuery: "",
	/** Include/exclude glob patterns, one per line, kept so a filter survives a close. */
	includeText: "",
	excludeText: "",
};

export function invalidQuery(query: string, options: SearchOptions, wholeWord: boolean): boolean {
	const trimmedQuery = query.trim();
	if (trimmedQuery === "") {
		return false;
	}
	if (options.regex || wholeWord) {
		try {
			new RegExp(transformQuery(trimmedQuery, options));
			return false;
		} catch {
			return true;
		}
	}
	return false;
}

/**
 * Whether the listed rows answer a query the input no longer holds.
 *
 * Without this the palette keeps showing the previous query's matches under newly typed text, and a
 * click opens a row that describes something else. A report with nothing typed yet is also stale.
 */
export function rowsAreStale(
	report: { matches: unknown[] } | null,
	ranQuery: string | null,
	trimmed: string,
): boolean {
	if (trimmed === "") return report !== null;
	return report !== null && ranQuery !== trimmed;
}
