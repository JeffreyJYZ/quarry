/**
 * The include/exclude patterns of the project palette.
 *
 * A pattern is matched against the path relative to the project root, in the same shape a user
 * writes in an editor's search box: `*.rs`, `src/**`, `**&#47;test&#47;**`. Both lists are plain text,
 * one pattern per line, so a pattern can never be a hidden setting the user cannot see.
 *
 * This filters the rows the backend returned. The backend's own walk has no include/exclude
 * argument to forward, so a pattern can only narrow what came back, never widen it past the cap.
 */

import type { SearchMatch } from "@/lib/project/api";

/** A pattern list as the user typed it: one entry per line, blank lines and `#` comments dropped. */
export function readPatterns(text: string): string[] {
	return text
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line !== "" && !line.startsWith("#"));
}

/** A pattern list back as text, so the field shows exactly what is active. */
export function describePatterns(patterns: readonly string[]): string {
	return patterns.join("\n");
}

/** The one sentence naming the filter in force, or `null` when neither list has an entry. */
export function globSummary(include: readonly string[], exclude: readonly string[]): string | null {
	const parts: string[] = [];
	if (include.length > 0) parts.push(`include ${include.join(", ")}`);
	if (exclude.length > 0) parts.push(`exclude ${exclude.join(", ")}`);
	return parts.length === 0 ? null : parts.join(" · ");
}

const CACHE = new Map<string, RegExp>();

/**
 * A glob compiled to a regular expression, `*` never crossing a `/` and `**` crossing everything.
 *
 * `?` is one character, `**` any number of segments, and everything else is literal — characters
 * that mean something to the regex engine are escaped, so `a.b` cannot match `axb`.
 */
export function globPattern(glob: string): RegExp {
	const cached = CACHE.get(glob);
	if (cached !== undefined) return cached;
	let source = "";
	let index = 0;
	while (index < glob.length) {
		const character = glob[index];
		if (character === "*") {
			if (glob[index + 1] === "*") {
				// `**/` also matches no directory at all, so `**/*.rs` covers a top-level file.
				if (glob[index + 2] === "/") {
					source += "(?:.*/)?";
					index += 3;
					continue;
				}
				source += ".*";
				index += 2;
				continue;
			}
			source += "[^/]*";
			index += 1;
			continue;
		}
		if (character === "?") {
			source += "[^/]";
			index += 1;
			continue;
		}
		source += character.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		index += 1;
	}
	const compiled = new RegExp(`^${source}$`);
	CACHE.set(glob, compiled);
	return compiled;
}

/** Whether `relative` answers any of `patterns`; an empty list answers nothing. */
export function answersGlobs(relative: string, patterns: readonly string[]): boolean {
	if (patterns.length === 0) return false;
	return patterns.some((pattern) => globPattern(pattern).test(relative));
}

/** Path of `path` under `root`, in forward slashes, whatever separator the platform reported. */
export function relativeTo(root: string, path: string): string {
	const trimmedRoot = root.replace(/[\\/]+$/, "");
	if (!path.startsWith(trimmedRoot)) return path.replace(/\\/g, "/");
	return path
		.slice(trimmedRoot.length)
		.replace(/^[\\/]+/, "")
		.replace(/\\/g, "/");
}

export type GlobFilter = { include: readonly string[]; exclude: readonly string[] };

/** The matches both lists accept: the include list narrows, the exclude list removes. */
export function filterMatches(
	matches: readonly SearchMatch[],
	root: string,
	filter: GlobFilter,
): SearchMatch[] {
	if (filter.include.length === 0 && filter.exclude.length === 0) return [...matches];
	return matches.filter((match) => {
		const relative = relativeTo(root, match.path);
		// An empty include list is no filter at all, not "nothing is included"; an empty exclude list
		// removes nothing. Both are checked by length rather than by the matcher's answer.
		if (filter.include.length > 0 && !answersGlobs(relative, filter.include)) return false;
		if (filter.exclude.length > 0 && answersGlobs(relative, filter.exclude)) return false;
		return true;
	});
}
