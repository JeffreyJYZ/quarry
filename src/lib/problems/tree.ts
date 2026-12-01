import { type DiagnosticMap, diagnosticKey } from "@/lib/lsp/diagnostics";
import type { Diagnostic } from "@/lib/project/api";
import { parentDir } from "@/lib/project/paths";

/** How many problems a row carries, split the two ways the app already colours them. */
export type ProblemCount = { errors: number; warnings: number };

export const NO_PROBLEMS: ProblemCount = { errors: 0, warnings: 0 };

export type TreeProblems = {
	/** One entry per file the diagnostics store knows, omitting files with none. */
	files: Map<string, ProblemCount>;
	/** Every ancestor directory of each of those files, summed over its descendants. */
	dirs: Map<string, ProblemCount>;
};

function add(counts: ProblemCount, diagnostic: Diagnostic): void {
	if (diagnostic.severity === 1) counts.errors += 1;
	else if (diagnostic.severity === 2) counts.warnings += 1;
}

/**
 * The counts the explorer draws, derived once per diagnostics change.
 *
 * Only files the store holds a finding for appear, so a row with nothing known renders nothing at
 * all rather than a confident `0` — the store holds what the language server and the last build
 * reported, which is the open files, not the whole project.
 *
 * A diagnostic is counted once per file even when the server and the build both report it: the store
 * already merged them by `diagnosticKey`, and counting the merged list is what keeps a row's number
 * equal to the number of rows the problems panel would show for that file.
 */
export function treeProblems(map: DiagnosticMap): TreeProblems {
	const files = new Map<string, ProblemCount>();
	const dirs = new Map<string, ProblemCount>();
	for (const [path, list] of map) {
		if (list.length === 0) continue;
		const own: ProblemCount = { errors: 0, warnings: 0 };
		const seen = new Set<string>();
		for (const diagnostic of list) {
			const key = diagnosticKey(diagnostic);
			if (seen.has(key)) continue;
			seen.add(key);
			add(own, diagnostic);
		}
		if (own.errors === 0 && own.warnings === 0) continue;
		files.set(path, own);
		for (let dir = parentDir(path); dir !== null; dir = parentDir(dir)) {
			const total = dirs.get(dir);
			if (total === undefined) {
				dirs.set(dir, { errors: own.errors, warnings: own.warnings });
			} else {
				total.errors += own.errors;
				total.warnings += own.warnings;
			}
		}
	}
	return { files, dirs };
}

/** A file's own count; the tree's zero for a file the store holds nothing for. */
export function fileProblems(problems: TreeProblems, path: string): ProblemCount {
	return problems.files.get(path) ?? NO_PROBLEMS;
}

/** A folder's total, summed over every diagnosed file underneath it, collapsed or not. */
export function dirProblems(problems: TreeProblems, path: string): ProblemCount {
	return problems.dirs.get(path) ?? NO_PROBLEMS;
}

/** A row's own count: a folder aggregates its descendants, a file counts only itself. */
export function rowProblems(
	problems: TreeProblems,
	entry: { path: string; isDir: boolean },
): ProblemCount {
	return entry.isDir ? dirProblems(problems, entry.path) : fileProblems(problems, entry.path);
}

/** Whether a count has anything to draw: zero shows nothing, badge included. */
export function hasProblems(count: ProblemCount): boolean {
	return count.errors > 0 || count.warnings > 0;
}

/** The line a row's title carries, so the number is also readable without colour. */
export function problemsTitle(count: ProblemCount): string {
	const parts: string[] = [];
	if (count.errors > 0) parts.push(`${count.errors} error${count.errors === 1 ? "" : "s"}`);
	if (count.warnings > 0)
		parts.push(`${count.warnings} warning${count.warnings === 1 ? "" : "s"}`);
	return parts.join(", ");
}
