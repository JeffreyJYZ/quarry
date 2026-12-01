/**
 * The three replaces the palette can run, as plain async functions over one context.
 *
 * They live outside the hook so each path's rules read in one place, and so every one of them ends
 * in `finish` — the reload `#254` proved is needed. A path that wrote a file without reloading it
 * would leave the open tab holding pre-replace text, and the next save would write that back over
 * the replacement.
 */

import { replaceProject, type SearchReport } from "@/lib/project/api";
import type { FileBuffer } from "@/lib/project/buffer";
import { describeError } from "@/lib/project/errors";
import { dirtyReplaceMessage, dirtyReplaceTargets } from "@/lib/search/dirty";
import {
	isPreviewStale,
	type PreviewSnapshot,
	previewFlags,
	type SearchOptions,
	searchFlags,
	transformQuery,
} from "@/lib/search/model";
import { blockedByDirty, replaceEveryInFile, replaceOneAt } from "@/lib/search/write";

export type ReplaceContext = {
	root: string;
	trimmed: string;
	replacement: string;
	options: SearchOptions;
	buffers: readonly FileBuffer[];
	report: SearchReport | null;
	preview: PreviewSnapshot | null;
	setBusy: (busy: boolean) => void;
	setError: (error: string | null) => void;
	/** One line naming what landed; `null` clears it. */
	setSummary: (summary: string | null) => void;
	finish: (paths: string[], count: number, files: number, suffix?: string) => Promise<void>;
	/** Re-run the query the rows came from, so a replaced row disappears. */
	refresh: () => Promise<void>;
};

/** Every match in the project, through the backend command that walks the tree. */
export async function replaceAllAction(ctx: ReplaceContext): Promise<void> {
	if (isPreviewStale(ctx.preview, ctx.trimmed, ctx.replacement, previewFlags(ctx.options))) {
		ctx.setError("preview is stale: run preview again before replacing");
		return;
	}
	// The backend rewrites files straight from disk, so a dirty tab would be clobbered before its
	// text ever reached the disk. Refuse the whole replace and name every file at risk.
	const blocked = dirtyReplaceTargets(
		ctx.buffers,
		(ctx.report?.matches ?? []).map((match) => match.path),
	);
	if (blocked.length > 0) {
		ctx.setError(dirtyReplaceMessage(blocked));
		return;
	}
	// The backend owns regex parsing, so an invalid pattern is refused when it compiles. The palette
	// says so up front instead of sending a query that can only fail.
	if (ctx.options.regex || ctx.options.wholeWord) {
		try {
			new RegExp(transformQuery(ctx.trimmed, ctx.options));
		} catch {
			ctx.setError("invalid regular expression");
			return;
		}
	}
	const flags = searchFlags(ctx.options);
	ctx.setBusy(true);
	ctx.setError(null);
	try {
		const res = await replaceProject(
			ctx.root,
			transformQuery(ctx.trimmed, ctx.options),
			ctx.replacement,
			flags.caseSensitive,
			flags.fixedStrings,
		);
		if (res.errors.length > 0) {
			ctx.setError(res.errors.join("; "));
		}
		// The report is capped, so a replace that reached past the cap names only the files it
		// listed; the watcher's batch is the backstop for the rest.
		const rewritten =
			res.files_changed > 0
				? [...new Set((ctx.report?.matches ?? []).map((match) => match.path))]
				: [];
		const suffix = res.errors.length > 0 ? `; ${res.errors.length} errors` : "";
		await ctx.finish(rewritten, res.replacements, res.files_changed, suffix);
	} catch (failure) {
		ctx.setError(describeError(failure));
	} finally {
		ctx.setBusy(false);
	}
}

/** One occurrence in one file. */
export async function replaceOneAction(
	ctx: ReplaceContext,
	path: string,
	line: number,
	column: number,
): Promise<void> {
	if (ctx.trimmed === "") return;
	const blocked = blockedByDirty(ctx.buffers, path);
	if (blocked !== null) {
		ctx.setError(blocked);
		return;
	}
	ctx.setBusy(true);
	ctx.setError(null);
	try {
		const outcome = await replaceOneAt(
			path,
			line,
			column,
			ctx.trimmed,
			ctx.replacement,
			ctx.options,
		);
		// A hit the file no longer has writes nothing; say so instead of reporting a bogus count.
		if (outcome.count === 0) {
			ctx.setSummary("no replacement: that hit is already gone");
			await ctx.refresh();
			return;
		}
		await ctx.finish(outcome.paths, 1, 1);
	} catch (failure) {
		ctx.setError(describeError(failure));
	} finally {
		ctx.setBusy(false);
	}
}

/** Every occurrence in one file, leaving the rest of the project alone. */
export async function replaceFileAction(ctx: ReplaceContext, path: string): Promise<void> {
	if (ctx.trimmed === "") return;
	const blocked = blockedByDirty(ctx.buffers, path);
	if (blocked !== null) {
		ctx.setError(blocked);
		return;
	}
	ctx.setBusy(true);
	ctx.setError(null);
	try {
		const outcome = await replaceEveryInFile(path, ctx.trimmed, ctx.replacement, ctx.options);
		if (outcome.count === 0) {
			ctx.setSummary("no replacement: this file no longer matches");
			await ctx.refresh();
			return;
		}
		await ctx.finish(outcome.paths, outcome.count, 1);
	} catch (failure) {
		ctx.setError(describeError(failure));
	} finally {
		ctx.setBusy(false);
	}
}
