/**
 * One occurrence, and one file, replaced from the project palette.
 *
 * Both go through `replacementChanges`, so the row a user clicks and the text that lands on disk
 * are computed by the same matcher the project writer uses: smart case, `$1` expansion, whole word
 * and the literal/regex split all come from that one place rather than a second reading of the
 * query.
 */

import { type SearchOptions, type TextChange, replacementChanges } from "@/lib/search/replace";

/** Where a 1-based line starts, `\r\n`, `\n` and a lone `\r` each counting as one terminator. */
function lineStart(text: string, line: number): number {
	let start = 0;
	let current = 1;
	for (let index = 0; index < text.length && current < line; index += 1) {
		const character = text[index];
		if (character === "\r") {
			if (text[index + 1] === "\n") index += 1;
			start = index + 1;
			current += 1;
		} else if (character === "\n") {
			start = index + 1;
			current += 1;
		}
	}
	return start;
}

/** Where a line's own text stops: its first terminator, or the end of the file. */
function lineEnd(text: string, start: number): number {
	let end = start;
	while (end < text.length && text[end] !== "\r" && text[end] !== "\n") end += 1;
	return end;
}

/**
 * The character offset a 1-based byte column counts to, inside one line.
 *
 * The backend reports bytes, the editor counts characters, so the column is walked rather than
 * subtracted: a hit after a multi-byte character would otherwise land several characters early.
 */
function characterOffset(line: string, column: number): number {
	const encoder = new TextEncoder();
	const limit = Math.max(column - 1, 0);
	let bytes = 0;
	let characters = 0;
	for (const symbol of line) {
		if (bytes >= limit) break;
		bytes += encoder.encode(symbol).length;
		characters += symbol.length;
	}
	return characters;
}

/** `text` with every match replaced; the same edits the project writer would make to this file. */
export function replaceEveryInText(
	text: string,
	query: string,
	replacement: string,
	options: SearchOptions,
): { text: string; count: number } {
	const changes = replacementChanges(text, query, replacement, options);
	let out = text;
	for (const change of [...changes].reverse()) {
		out = out.slice(0, change.from) + change.insert + out.slice(change.to);
	}
	return { text: out, count: changes.length };
}

/**
 * `text` with the single occurrence at `line`/`column` replaced.
 *
 * The match is chosen by its own offset rather than by ordinal, so a row still replaces the hit it
 * named even when an earlier occurrence on the same line was already rewritten.
 */
export function replaceOneInText(
	text: string,
	query: string,
	replacement: string,
	options: SearchOptions,
	line: number,
	column: number,
): { text: string; changed: boolean } {
	const start = lineStart(text, line);
	const end = lineEnd(text, start);
	if (start >= end && text.length > 0) {
		return { text, changed: false };
	}
	const lineText = text.slice(start, end);
	const wanted = characterOffset(lineText, column);
	const changes: TextChange[] = replacementChanges(lineText, query, replacement, options);
	const hit = changes.find((change) => change.from === wanted);
	if (hit === undefined) {
		return { text, changed: false };
	}
	const shifted = { from: start + hit.from, to: start + hit.to, insert: hit.insert };
	return {
		text: text.slice(0, shifted.from) + shifted.insert + text.slice(shifted.to),
		changed: true,
	};
}
