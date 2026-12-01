import { expandReplacement, searchRegex, type SearchOptions } from "@/lib/search/replace";

/** The index a step lands on, wrapping at both ends of a non-empty list. */
export function nextIndex(active: number, delta: number, count: number): number {
	if (count <= 0) return -1;
	return (((active + delta) % count) + count) % count;
}

/**
 * The match a fresh query starts on: the first one the caret touches or sits before, else the
 * first in the document. Starting at 0 made every search jump back to the top of the file.
 */
export function matchNearCaret(caret: number, matches: readonly { to: number }[]): number {
	if (matches.length === 0) return -1;
	const ahead = matches.findIndex((match) => match.to >= caret);
	return ahead === -1 ? 0 : ahead;
}

/**
 * The one edit a replace-one makes, or null when the match is no longer there.
 *
 * The match is re-scanned from the live text, so a list measured before an edit cannot supply a
 * range the document no longer holds. A regex query expands `$1`/`$&` from the match it replaces,
 * which is what replace-all does; inserting the template verbatim made the two buttons disagree.
 */
export function replaceOneChange(
	text: string,
	query: string,
	replacement: string,
	options: SearchOptions,
	index: number,
): { from: number; to: number; insert: string } | null {
	const re = searchRegex(query, options);
	if (re === null || query === "" || index < 0) return null;
	re.lastIndex = 0;
	let seen = 0;
	let match = re.exec(text);
	while (match !== null) {
		if (match[0].length === 0) {
			re.lastIndex += 1;
			match = re.exec(text);
			continue;
		}
		if (seen === index) {
			return {
				from: match.index,
				to: match.index + match[0].length,
				insert: options.regex ? expandReplacement(match, replacement) : replacement,
			};
		}
		seen += 1;
		match = re.exec(text);
	}
	return null;
}
