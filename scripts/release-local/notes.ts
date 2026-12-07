/**
 * Composing release notes from merged pull requests.
 *
 * A release body used to open with an index and three flat lists of PR titles, so a build fix read as
 * equal to a new capability and every entry spoke in conventional-commit language. Now the reader
 * meets one plain sentence per visible change first; commit subjects and PR numbers follow in a
 * separate section for whoever wants the detail. GitHub is optional: every lookup degrades to the
 * subjects git already gave us, so a release that publishes is worth more than no release at all.
 */

import { assertAnchor } from "./notes-anchor";
import { byScope, isUserVisible } from "./notes-order";
import { plainSentence } from "./notes-sentence";

export interface PullRequest {
	title: string;
	body: string;
}

/** What composition needs from the outside; the release wires git and gh, tests wire fixtures. */
export interface NotesSources {
	previousTag(commit: string): string;
	subjects(commit: string, previous: string): string[];
	pullRequest(number: number): PullRequest | null;
	/** True when the anchor is the newest published release, which allows a gap left by a deletion. */
	isLatestRelease?: (tag: string) => boolean;
}

export type Group = "fixes" | "features" | "under";

export interface Entry {
	subject: string;
	number: number | null;
	group: Group | null;
}

const HEAVY = new Set(["chore", "test", "docs", "refactor", "style", "ci", "build", "perf"]);

/** Two sections over the groups `groupFor` already defines; no second taxonomy. */
const SECTIONS: Array<{ heading: string; groups: Group[]; plain: boolean }> = [
	{ heading: "What you'll notice", groups: ["features", "fixes"], plain: true },
	{ heading: "Behind the scenes", groups: ["under"], plain: false },
];

/** A version bump says nothing to a reader and belongs in no group. */
export function isVersionBump(subject: string): boolean {
	return /^chore(?:\([^)]*\))?:\s*bump to\b/i.test(subject);
}

/** The prefix decides the group; that prefix is present even when gh cannot be reached. */
export function groupFor(subject: string): Group | null {
	if (isVersionBump(subject)) return null;
	const type = /^([a-z]+)(?:\([^)]*\))?:/i.exec(subject)?.[1]?.toLowerCase() ?? "";
	if (type === "fix" || type === "hotfix") return "fixes";
	if (HEAVY.has(type)) return "under";
	return "features";
}

export function prNumber(subject: string): number | null {
	const match = /\(#(\d+)\)\s*$/.exec(subject);
	return match === null ? null : Number(match[1]);
}

export function entryFrom(subject: string): Entry {
	const group = groupFor(subject);
	// A change about the notes or the release still earns its raw subject, but never the first section.
	return {
		subject,
		number: prNumber(subject),
		group: group === null ? null : isUserVisible(subject) ? group : "under",
	};
}

/** The first paragraph that is prose, not a heading, list or fence. */
export function firstProseParagraph(body: string): string {
	for (const block of body.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
		const lines = block
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line !== "");
		if (lines.length === 0) continue;
		if (/^(#{1,6}\s|[-*+]\s|\d+\.\s|```|>)/.test(lines[0] ?? "")) continue;
		return lines.join(" ");
	}
	return "";
}

/** One line, with the dmg name built from the version of the tag being released. */
export function updateLine(version: string): string {
	return `quarry self-updates; restart when a new version is offered. For a manual install, download quarry_${version}_universal.dmg from this release.`;
}

/**
 * The markdown body for one range.
 *
 * Every visible feature and fix becomes one plain sentence under the first heading, capabilities
 * before rough edges because `groupFor` puts features first here, then by the scope table in
 * `notes-order.ts` so a person touches the first row before the last. Subjects about the notes or
 * the release move to the second heading unedited, beside the internal ones. The update line
 * always closes.
 */
export function composeNotes(commit: string, version: string, sources: NotesSources): string {
	const previous = sources.previousTag(commit);
	assertAnchor(previous, version, sources.isLatestRelease?.(previous) ?? false);
	const subjects = sources.subjects(commit, previous);
	const entries = subjects.map(entryFrom).filter((entry) => entry.group !== null);
	if (entries.length === 0) return `No user-visible changes since ${previous}.`;

	const prs = new Map<number, PullRequest>();
	const seen = new Set<number>();
	for (const entry of entries) {
		if (entry.number === null || seen.has(entry.number)) continue;
		seen.add(entry.number);
		try {
			const pr = sources.pullRequest(entry.number);
			if (pr !== null) prs.set(entry.number, pr);
		} catch {
			// an unreadable PR is a bare subject, never a failed release
		}
	}

	const lines: string[] = [];
	for (const section of SECTIONS) {
		const hasAny = entries.some(
			(entry) => entry.group !== null && section.groups.includes(entry.group),
		);
		if (!hasAny) continue;
		lines.push(`## ${section.heading}`, "");
		for (const group of section.groups) {
			const grouped = entries.filter((item) => item.group === group);
			for (const entry of section.plain ? byScope(grouped) : grouped) {
				if (!section.plain) {
					lines.push(`- ${entry.subject}`);
					continue;
				}
				const pr = entry.number === null ? null : (prs.get(entry.number) ?? null);
				const title = pr?.title.trim() ? pr.title : entry.subject;
				const paragraph = pr === null ? "" : firstProseParagraph(pr.body);
				const suffix = entry.number === null ? "" : ` (#${entry.number})`;
				lines.push(`- ${plainSentence(paragraph, title)}${suffix}`);
			}
		}
		lines.push("");
	}

	lines.push("## How to update", "", updateLine(version));
	return lines.join("\n");
}
