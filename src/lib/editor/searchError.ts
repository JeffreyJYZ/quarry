import type { SearchOptions } from "@/lib/search/replace";
import { querySource, searchRegex } from "@/lib/search/replace";

/**
 * Why a pattern did not compile, or null when it did.
 *
 * `searchRegex` answers null on a bad pattern, so the bar had nothing to show and printed the
 * query back at the user. The engine's own message names the fault (`Unterminated group`), and it
 * is recovered by compiling the same source here rather than by widening the shared matcher.
 */
export function regexProblem(query: string, options: SearchOptions): string | null {
	if (searchRegex(query, options) !== null) return null;
	try {
		new RegExp(querySource(query, options));
		return "invalid regular expression";
	} catch (error) {
		return error instanceof Error ? error.message : "invalid regular expression";
	}
}
