/**
 * Turning a subject or a PR paragraph into one sentence a reader can scan.
 *
 * The first release section speaks to someone deciding whether to update; the second keeps the raw
 * subject for whoever wants the detail. No new dependency: this is string work over what git and gh
 * already return.
 */

const CONVENTIONAL = new Set([
	"build",
	"chore",
	"ci",
	"docs",
	"feat",
	"fix",
	"hotfix",
	"perf",
	"refactor",
	"revert",
	"style",
	"test",
]);

const STOP = new Set([
	"and",
	"are",
	"but",
	"for",
	"from",
	"have",
	"into",
	"its",
	"not",
	"one",
	"that",
	"the",
	"this",
	"was",
	"were",
	"with",
	"your",
]);

/** `feat(scope):`, `fix:`, `chore(release):` and bare prose all survive; an empty strip keeps the original. */
export function stripPrefix(text: string): string {
	const trimmed = text.trim().replace(/\s*\(#\d+\)\s*$/, "");
	const type = /^([a-z]+)(?:\([^)]*\))?:\s*/i.exec(trimmed)?.[1]?.toLowerCase() ?? "";
	if (!CONVENTIONAL.has(type)) return trimmed;
	const rest = trimmed.replace(/^[a-z]+(?:\([^)]*\))?:\s*/i, "").trim();
	return rest === "" ? trimmed : rest;
}

function words(text: string): Set<string> {
	const found =
		stripPrefix(text)
			.toLowerCase()
			.match(/[a-z][a-z0-9_-]{3,}/g) ?? [];
	return new Set(found.filter((word) => !STOP.has(word)));
}

/** A bug report describes the old state, not what a reader gets; it is not a release sentence. */
const PAST = /\b(?:was|were|had|did|offered|showed|never|used|left|stayed|meant|failed|broke)\b/i;

/** A paragraph qualifies only when it is one short plain sentence about the same new state. */
function scannable(paragraph: string, subject: string): boolean {
	if (paragraph === "" || paragraph.length > 160) return false;
	if (paragraph.includes("/") || /[:`*#]/.test(paragraph) || !/[.!?]$/.test(paragraph)) {
		return false;
	}
	if (PAST.test(paragraph)) return false;
	const hints = words(paragraph);
	const shared = [...words(subject)].filter((word) => hints.has(word)).length;
	return shared >= 2;
}

function capitalize(text: string): string {
	const capped = text.replace(/^[a-z]/, (letter) => letter.toUpperCase());
	return /[.!?]$/.test(capped) ? capped : `${capped}.`;
}

/** The PR paragraph when it already reads as a plain sentence, otherwise the subject. */
export function plainSentence(paragraph: string, subject: string): string {
	return capitalize(stripPrefix(scannable(paragraph, subject) ? paragraph : subject));
}
