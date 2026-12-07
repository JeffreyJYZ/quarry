/**
 * What stays out of the first section, and what order the rest appears in.
 *
 * The classifier in `notes.ts` answers "feature or fix". It cannot answer "would a reader feel
 * this": a change to the notes themselves, or to the tooling that cuts a release, wears a `feat:` or
 * `fix:` prefix and used to be advertised as a capability. Exclusion is deliberately narrow — a
 * list of phrases about the notes and the release, never a second taxonomy — and an excluded entry
 * still appears unedited under "Behind the scenes".
 *
 * Order is about the part of quarry a person touches, not the commit date. The table below is the
 * only source of that order; each row carries the reason it sits where it does. Scope comes from
 * the conventional prefix first, then from an alias for the scopes this repo actually uses, then
 * from a word in the subject. An entry with none of those goes last, and equal ranks keep the
 * subject order git gave us.
 */

import { stripPrefix } from "./notes-sentence";

/**
 * Phrases that make a subject release meta rather than a user-visible change. `notes` also covers
 * "release notes"; `bump` covers "version bump". The last three name the CLI crate and bundling —
 * the `fix:` that used to lead with "move quarry-cli out of the app crate so the app bundles again"
 * is release tooling, not a feature.
 */
const META_PHRASES: readonly string[] = [
	"notes",
	"note anchor",
	"changelog",
	"release note",
	"version bump",
	"bump",
	"release tooling",
	"quarry-cli",
	"crate",
	"bundl",
];

/** Match on the stripped subject, case-insensitively, so the prefix cannot hide a meta phrase. */
export function isReleaseMeta(subject: string): boolean {
	const text = stripPrefix(subject).toLowerCase();
	return META_PHRASES.some((phrase) => text.includes(phrase));
}

/** One row per scope, most-felt first. The reason is why a reader would notice it. */
export const SCOPE_ORDER: ReadonlyArray<{ scope: string; reason: string }> = [
	{ scope: "editor", reason: "editing is the daily loop" },
	{ scope: "explorer", reason: "finding and moving files comes next" },
	{ scope: "search", reason: "search runs across every session" },
	{ scope: "symbols", reason: "symbol answers change what code you can navigate" },
	{ scope: "diagnostics", reason: "problems in files you did not open still matter" },
	{ scope: "debugger", reason: "debugging is a whole workflow, less often than editing" },
	{ scope: "terminal", reason: "a shell is frequent but secondary to the code" },
	{ scope: "test", reason: "tests run at the edge of the edit loop" },
	{ scope: "panel", reason: "a panel is one surface among several" },
	{ scope: "dock", reason: "the dock is consulted, not lived in" },
	{ scope: "window", reason: "window behaviour is noticed on open and restore" },
	{ scope: "settings", reason: "settings are changed once, then forgotten" },
	{ scope: "cli", reason: "the command line is a narrower audience" },
	{ scope: "ui", reason: "generic chrome is felt least, and only in passing" },
];

/** Repo prefixes that name a table scope in different words; `lsp` is left to the subject. */
const SCOPE_ALIASES: Readonly<Record<string, string>> = {
	tree: "explorer",
	windows: "window",
	menu: "window",
	shortcuts: "settings",
	keys: "settings",
	term: "terminal",
	cli: "cli",
	build: "cli",
};

function hasWord(text: string, word: string): boolean {
	return new RegExp(`\\b${word}\\b`).test(text);
}

/** The scope a subject touches, or null for an unnamed one. */
export function scopeFor(subject: string): string | null {
	const trimmed = subject.trim().replace(/\s*\(#\d+\)\s*$/, "");
	const prefix = /^[a-z]+\(([^)]+)\):/i.exec(trimmed)?.[1]?.toLowerCase() ?? null;
	if (prefix !== null) {
		if (SCOPE_ORDER.some((row) => row.scope === prefix)) return prefix;
		const alias = SCOPE_ALIASES[prefix];
		if (alias !== undefined) return alias;
	}
	const text = stripPrefix(subject).toLowerCase();
	for (const row of SCOPE_ORDER) {
		if (hasWord(text, row.scope)) return row.scope;
	}
	return null;
}

function rankOf(subject: string): number {
	const scope = scopeFor(subject);
	const index = scope === null ? -1 : SCOPE_ORDER.findIndex((row) => row.scope === scope);
	return index === -1 ? SCOPE_ORDER.length : index;
}

/**
 * Scope order with ties resolved by the original position, so the sort cannot shuffle equals.
 * Only the visible section calls this; internal subjects keep their subject order.
 */
export function byScope<T extends { subject: string }>(entries: readonly T[]): T[] {
	return entries
		.map((entry, index) => ({ entry, index, rank: rankOf(entry.subject) }))
		.sort((a, b) => a.rank - b.rank || a.index - b.index)
		.map((item) => item.entry);
}
