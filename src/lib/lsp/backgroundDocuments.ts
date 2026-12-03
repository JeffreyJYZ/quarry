/** Which project files a background pass opens, and how that pass is bounded. */

import { serverKindForPath, type ServerKind } from "@/lib/lsp/served";

/** A project's whole tree is never sent at once: 200 files is enough to fill a small Problems list. */
export const MAX_BACKGROUND_DOCUMENTS = 200;
/** Four opens in flight, so one tree walk cannot saturate the server or the event loop. */
export const BACKGROUND_CONCURRENCY = 4;
/** A macrotask between batches; microtask awaits alone would starve painting. */
export const BACKGROUND_BATCH_YIELD_MS = 0;

export type BackgroundCandidate = { kind: ServerKind; path: string };

export type BackgroundCandidateOptions = {
	/** Output trees the project names, which the shared ignore list may not name. */
	buildRoots: readonly (string | null)[];
	/** Files the editor holds: a real open takes over a background document. */
	editorPaths: readonly string[];
	/** Only servers that are answering get documents. */
	running: ReadonlySet<ServerKind>;
	cap?: number;
};

/** Whether `path` is `dir` itself or sits below it, compared on whole path components. */
export function isWithin(path: string, dir: string | null): boolean {
	if (dir === null || dir === "") return false;
	const prefix = dir.endsWith("/") ? dir : `${dir}/`;
	return path === dir || path.startsWith(prefix);
}

/**
 * Source files of the running servers, minus editor buffers and build output, sorted and capped.
 *
 * `list_files` already prunes the shared ignore list (`target`, `node_modules`, `.git`, `dist`,
 * `cmake-build-*`); the extra `buildRoots` filter covers directories the project names itself.
 */
export function backgroundCandidates(
	files: readonly string[],
	options: BackgroundCandidateOptions,
): BackgroundCandidate[] {
	const owned = new Set(options.editorPaths);
	const cap = options.cap ?? MAX_BACKGROUND_DOCUMENTS;
	const chosen: BackgroundCandidate[] = [];
	for (const path of [...files].sort()) {
		if (chosen.length >= cap) break;
		if (owned.has(path) || options.buildRoots.some((dir) => isWithin(path, dir))) continue;
		const kind = serverKindForPath(path);
		if (kind === null || !options.running.has(kind)) continue;
		chosen.push({ kind, path });
	}
	return chosen;
}
