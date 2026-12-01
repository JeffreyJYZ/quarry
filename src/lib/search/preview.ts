/**
 * The replace preview: what the writer would do to each matched line, before it does it.
 *
 * Kept beside the matcher because the whole point is agreement with it — a preview built from a
 * different case rule or a different reading of "one replacement per line" shows an edit that never
 * happens, which is worse than no preview at all.
 */

import { PREVIEW_LIMIT } from "@/lib/consts/search";
import { applyReplacement, type SearchOptions } from "@/lib/search/replace";

export { PREVIEW_LIMIT } from "@/lib/consts/search";

export type PreviewLine = {
	path: string;
	line: number;
	oldText: string;
	newText: string;
};

export type PreviewSnapshot = {
	query: string;
	replacement: string;
	/** The toggles the preview was built with: a replace under other flags would write other text. */
	flags: string;
	lines: PreviewLine[];
	truncated: boolean;
};

/** The toggle state a preview or a replace depends on, as one comparable string. */
export function previewFlags(options: SearchOptions): string {
	return `${options.caseSensitive}|${options.regex}|${options.wholeWord}`;
}

/**
 * Apply one replacement to a single line. Regex mode honours `$1`/`${name}` capture references;
 * literal mode inserts the replacement verbatim. Toggles come through options.
 */
export function buildPreview(
	matches: { path: string; line: number; text: string }[],
	query: string,
	replacement: string,
	options: SearchOptions,
	limit: number = PREVIEW_LIMIT,
): { lines: PreviewLine[]; truncated: boolean } {
	const lines: PreviewLine[] = [];
	let truncated = false;
	// The backend reports one match per occurrence, so two hits on one line arrive twice. The writer
	// rewrites a line once, so the preview lists it once too; otherwise a single edit looks like two.
	const seen = new Set<string>();
	for (const m of matches) {
		const key = `${m.path}\u0000${m.line}`;
		if (seen.has(key)) continue;
		if (lines.length >= limit) {
			truncated = true;
			break;
		}
		seen.add(key);
		lines.push({
			path: m.path,
			line: m.line,
			oldText: m.text,
			newText: applyReplacement(m.text, query, replacement, options),
		});
	}
	if (matches.length > limit) {
		truncated = true;
	}
	return { lines, truncated };
}

/** Whether a snapshot still describes what the writer would do with the query, text and toggles now. */
export function isPreviewStale(
	snapshot: { query: string; replacement: string; flags?: string } | null,
	query: string,
	replacement: string,
	flags?: string,
): boolean {
	if (snapshot === null) {
		return true;
	}
	if (snapshot.query !== query || snapshot.replacement !== replacement) {
		return true;
	}
	// A toggle changed after the preview was built, so the files it listed are not the files the
	// writer would touch under the new flags.
	return flags !== undefined && snapshot.flags !== undefined && snapshot.flags !== flags;
}
