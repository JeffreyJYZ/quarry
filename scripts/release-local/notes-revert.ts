/**
 * Folding reverts out of a release range.
 *
 * A revert is titled `Revert "…" (#N)` and carries no conventional type, so the classifier files it
 * behind the scenes while the change it undoes stays announced as if the build had it. The range is
 * folded before classification: a reverted subject leaves both sections, the revert line stays as
 * its own behind-the-scenes entry, and the history is still readable from it.
 *
 * Matching is by the quoted subject, whitespace-insensitive, or by its PR number when the quoted
 * title drifted from the merged one. A later commit carrying the same subject means the change was
 * re-applied, so it is kept: the build has it after all. A `Revert` line that cannot be read is left
 * alone rather than guessed at.
 */

/** The PR number at the end of a subject, or null. */
export function prNumber(subject: string): number | null {
	const match = /\(#(\d+)\)\s*$/.exec(subject);
	return match === null ? null : Number(match[1]);
}

const REVERT = /^revert\s+"(.+)"(?:\s+\(#\d+\))?\s*$/i;

interface Revert {
	/** The quoted subject, whitespace collapsed. */
	quoted: string;
	/** The PR number the quoted subject ends with, when it carries one. */
	number: number | null;
}

/** Whitespace-insensitive form, so a wrapped or re-spaced title still matches. */
function normalize(subject: string): string {
	return subject.replace(/\s+/g, " ").trim();
}

/** The subject a `Revert "…"` line quotes, or null when the line cannot be read as a revert. */
export function parseRevert(subject: string): Revert | null {
	const match = REVERT.exec(normalize(subject));
	if (match === null) return null;
	const quoted = normalize(match[1] ?? "");
	if (quoted === "") return null;
	return { quoted, number: prNumber(quoted) };
}

/** The nearest earlier subject a revert undoes: same quoted text, PR number, or title. */
function targetOf(subjects: readonly string[], index: number, revert: Revert): number {
	for (let earlier = index - 1; earlier >= 0; earlier--) {
		const candidate = normalize(subjects[earlier] ?? "");
		if (candidate === revert.quoted) return earlier;
		if (revert.number !== null && prNumber(candidate) === revert.number) return earlier;
	}
	// A GitHub revert quotes the title without the squash suffix the merged subject carries.
	for (let earlier = index - 1; earlier >= 0; earlier--) {
		if (core(subjects[earlier] ?? "") === core(revert.quoted)) return earlier;
	}
	return -1;
}

/** The subject without its trailing PR number, so a re-apply under a new PR still counts. */
function core(subject: string): string {
	return normalize(subject).replace(/\s*\(#\d+\)\s*$/, "");
}

/** Whether the range carries the subject again after the revert, which means it was re-applied. */
function reapplied(subjects: readonly string[], after: number, target: string): boolean {
	const wanted = core(target);
	return subjects.slice(after + 1).some((subject) => core(subject) === wanted);
}

/**
 * The range with each subject a later revert undoes removed; revert lines stay.
 *
 * Expects the order git log prints, newest first: a revert only undoes a subject older than itself,
 * and a subject counts as re-applied when a newer commit carries it again.
 */
export function withoutReverted(subjects: readonly string[]): string[] {
	const chronological = [...subjects].reverse();
	const dropped = new Set<number>();
	chronological.forEach((subject, index) => {
		const revert = parseRevert(subject);
		if (revert === null) return;
		const target = targetOf(chronological, index, revert);
		if (target === -1 || dropped.has(target)) return;
		if (!reapplied(chronological, index, chronological[target] ?? "")) dropped.add(target);
	});
	return subjects.filter((_, index) => !dropped.has(subjects.length - 1 - index));
}
