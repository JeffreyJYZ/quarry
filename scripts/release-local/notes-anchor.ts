/**
 * The tag that anchors release notes, and the guard on its age.
 *
 * `git describe` walks past tags a clone does not have. With no tag filter it also accepts a tag that
 * belongs to something else. Both make a release body cover changes readers already had, so the
 * anchor is resolved from the app's own tag shapes and refused when it sits more than one release
 * behind the version being cut.
 */

import { expectedTag } from "./versions";

export type Runner = (command: string, args: string[]) => string;

const APP_TAG_MATCHES = ["quarry-alpha*", "v*"] as const;
const ALPHA_TAG = /^quarry-alpha(\d+)$/;
const STABLE_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;
const ALPHA_VERSION = /^\d+\.\d+\.\d+-alpha\.(\d+)$/;
const STABLE_VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

/** A tag the app actually cut, never a nearer tag from another tool or project. */
export function isAppTag(tag: string): boolean {
	return ALPHA_TAG.test(tag) || STABLE_TAG.test(tag);
}

/** The refusal when a tag cannot anchor the version being cut. */
export class AnchorMismatchError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "AnchorMismatchError";
	}
}

interface Release {
	kind: "alpha" | "stable";
	number: number;
}

function releaseOf(value: string): Release | null {
	const alpha = ALPHA_VERSION.exec(value) ?? ALPHA_TAG.exec(value);
	if (alpha !== null) return { kind: "alpha", number: Number(alpha[1]) };
	const stable = STABLE_VERSION.exec(value) ?? STABLE_TAG.exec(value);
	if (stable !== null) {
		return {
			kind: "stable",
			number: Number(stable[1]) * 1_000_000 + Number(stable[2]) * 1_000 + Number(stable[3]),
		};
	}
	return null;
}

/**
 * Refuse an anchor more than one release older than the version being cut.
 *
 * Both tags go into the message because the reader needs to see the range git was about to use.
 * Different tag families are not comparable, so they are left alone rather than guessed at. A gap
 * is allowed when the anchor is the newest published release: that means the numbers between it and
 * this release were cut and then deleted, not that the clone is stale.
 */
export function assertAnchor(previous: string, version: string, anchorIsLatest = false): void {
	if (!isAppTag(previous)) {
		throw new AnchorMismatchError(
			`release anchor ${previous || "(none)"} is not a quarry release tag; expected ${expectedTag(version)}`,
		);
	}
	const anchor = releaseOf(previous);
	const current = releaseOf(version);
	if (anchor === null || current === null || anchor.kind !== current.kind) return;
	if (anchorIsLatest) return;
	if (current.number - anchor.number > 1) {
		throw new AnchorMismatchError(
			`release anchor ${previous} is more than one release older than ${expectedTag(version)}; refusing to write notes across ${previous}..${expectedTag(version)}`,
		);
	}
}

/** The last app tag reachable from `commit`, with an unrelated nearer tag ignored. */
export function previousTag(run: Runner, commit: string): string {
	const atCommit = run("git", ["tag", "--points-at", commit])
		.split("\n")
		.map((tag) => tag.trim())
		.filter(isAppTag);
	const anchor = atCommit.length === 0 ? commit : `${commit}^`;
	const describe = [
		"describe",
		"--tags",
		"--abbrev=0",
		...APP_TAG_MATCHES.flatMap((pattern) => ["--match", pattern]),
		anchor,
	];
	return run("git", describe).trim();
}
