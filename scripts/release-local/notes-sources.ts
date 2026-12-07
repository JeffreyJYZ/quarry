/**
 * The process-backed half of release notes.
 *
 * git supplies the range: the last tag reachable from the commit being released, which exists locally
 * even though the tag being cut does not. Tags are fetched first, so a clone missing older releases
 * cannot walk back to a tag whose changes readers already had. gh supplies PR titles and bodies; the
 * `(#NNN)` suffix in each subject is the only link needed. Every gh call is optional to the release.
 */

import { composeNotes, type NotesSources, type PullRequest } from "./notes";
import { AnchorMismatchError, previousTag, type Runner } from "./notes-anchor";
import { fail, REPO, run } from "./process";

/** Git and gh behind the notes; tests pass a fake runner with the same shape. */
export function createProcessSources(run: Runner): NotesSources {
	return {
		previousTag(commit: string): string {
			return previousTag(run, commit);
		},
		subjects(commit: string, previous: string): string[] {
			return run("git", [
				"log",
				"--no-merges",
				"--pretty=format:%s",
				`${previous}..${commit}`,
			])
				.split("\n")
				.map((line) => line.trim())
				.filter((line) => line !== "");
		},
		pullRequest(number: number): PullRequest | null {
			const raw = run("gh", [
				"pr",
				"view",
				String(number),
				"--repo",
				REPO,
				"--json",
				"title,body",
			]);
			const parsed = JSON.parse(raw) as Partial<PullRequest>;
			return {
				title: typeof parsed.title === "string" ? parsed.title : "",
				body: typeof parsed.body === "string" ? parsed.body : "",
			};
		},
		/**
		 * Whether this tag is the newest published release.
		 *
		 * A deleted release leaves a numeric gap with nothing published in it, so the anchor check
		 * must accept it. A clone missing tags still resolves an older anchor, which is not the
		 * newest published release, and that stays refused.
		 */
		isLatestRelease(tag: string): boolean {
			try {
				const raw = run("gh", [
					"release",
					"list",
					"--repo",
					REPO,
					"--limit",
					"1",
					"--json",
					"tagName",
				]);
				const parsed = JSON.parse(raw) as Array<{ tagName?: string }>;
				return parsed[0]?.tagName === tag;
			} catch {
				return false;
			}
		},
	};
}

export const processSources: NotesSources = createProcessSources(run);

/** Notes for the range ending at `commit`; git failures leave the old minimal body. */
export function notesFromGit(commit: string, version: string): string {
	// One fetch per notes composition, which is once per release or dry run. Without it a stale clone
	// resolves an old anchor silently even when the tag filter is right.
	run("git", ["fetch", "--tags", "--quiet"]);
	try {
		return composeNotes(commit, version, processSources);
	} catch (error) {
		if (error instanceof AnchorMismatchError) throw error;
		return "Local alpha build.";
	}
}

/** The version recorded at a tag, so a dry run never reads the working tree's already-bumped version. */
export function versionAtTag(tag: string): string {
	const raw = run("git", ["show", `${tag}:package.json`]);
	const version = (JSON.parse(raw) as { version?: unknown }).version;
	if (typeof version !== "string" || version === "") fail(`no version recorded at tag ${tag}`);
	return version;
}

/** Printable body for an existing tag; the release path uses `notesFromGit` with the built version. */
export function notesForTag(tag: string, commit: string = tag): string {
	return notesFromGit(commit, versionAtTag(tag));
}
