/**
 * The rows the palette lists: the backend's matches, narrowed by the glob filter, then grouped.
 *
 * Narrowing happens here rather than in `useSearchQuery` so the summary, the highlight index and
 * the rows a click can reach all come from one list — a filter applied to only some of them would
 * let `enter` open a row the user cannot see.
 */

import type { SearchReport } from "@/lib/project/api";
import { type GlobFilter, filterMatches } from "@/lib/search/globs";
import { groupMatches, type SearchGroup, type SearchRow } from "@/lib/search/model";

export type RowSet = { groups: SearchGroup[]; rows: SearchRow[]; fileCount: number };

const EMPTY: RowSet = { groups: [], rows: [], fileCount: 0 };

export function rowsFor(report: SearchReport | null, root: string, filter: GlobFilter): RowSet {
	if (report === null) return EMPTY;
	const matches = filterMatches(report.matches, root, filter);
	const groups = groupMatches(matches);
	return {
		groups,
		rows: groups.flatMap((group) => group.rows),
		fileCount: new Set(matches.map((match) => match.path)).size,
	};
}
