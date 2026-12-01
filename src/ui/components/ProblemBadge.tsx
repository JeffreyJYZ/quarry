import { type ProblemCount, hasProblems, problemsTitle } from "@/lib/problems/tree";

/**
 * A row's problem count, drawn inside the badge slot the git letter already uses.
 *
 * Zero renders nothing at all: a `0` on every clean file is noise, and a badge that appears only
 * when there is something to read is what makes the tree answer "where are the warnings". The
 * numbers carry a title as well, so the count is readable without relying on the two colours.
 */
export default function ProblemBadge({ count }: { count: ProblemCount }) {
	if (!hasProblems(count)) return null;
	return (
		<span className="tree-problems" title={problemsTitle(count)}>
			{count.errors > 0 ? <span className="tree-problem error">{count.errors}</span> : null}
			{count.warnings > 0 ? (
				<span className="tree-problem warning">{count.warnings}</span>
			) : null}
		</span>
	);
}
