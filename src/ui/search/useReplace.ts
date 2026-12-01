import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { SearchReport } from "@/lib/project/api";
import type { FileBuffer } from "@/lib/project/buffer";
import { describeError } from "@/lib/project/errors";
import { dirtyReplaceMessage, dirtyReplaceTargets } from "@/lib/search/dirty";
import {
	buildPreview,
	isPreviewStale,
	type PreviewSnapshot,
	previewFlags,
	type SearchOptions,
	searchFlags,
	transformQuery,
} from "@/lib/search/model";
import { replaceProject } from "@/lib/project/api";

export type SearchReplace = {
	showReplace: boolean;
	setShowReplace: Dispatch<SetStateAction<boolean>>;
	replacement: string;
	setReplacement: Dispatch<SetStateAction<string>>;
	preview: PreviewSnapshot | null;
	replaceSummary: string | null;
	doPreview: () => void;
	doReplaceAll: () => Promise<void>;
};

export function useReplace({
	root,
	trimmed,
	report,
	options,
	buffers,
	onFilesReplaced,
	setBusy,
	setError,
}: {
	root: string;
	trimmed: string;
	report: SearchReport | null;
	options: SearchOptions;
	buffers: readonly FileBuffer[];
	/**
	 * Called with every path the replace rewrote, once the write is done.
	 *
	 * The backend edits files straight from disk, so an open tab still holds the pre-replace text.
	 * Without this the next save would write that old text back over the replacement, silently
	 * undoing it — the one data-loss path in find-and-replace.
	 */
	onFilesReplaced?: (paths: string[]) => void;
	setBusy: Dispatch<SetStateAction<boolean>>;
	setError: Dispatch<SetStateAction<string | null>>;
}): SearchReplace {
	const [showReplace, setShowReplace] = useState(false);
	const [replacement, setReplacement] = useState("");
	const [preview, setPreview] = useState<PreviewSnapshot | null>(null);
	const [replaceSummary, setReplaceSummary] = useState<string | null>(null);

	const doPreview = () => {
		if (report === null || trimmed === "") {
			return;
		}
		const built = buildPreview(
			report.matches.map((m) => ({ path: m.path, line: m.line, text: m.text })),
			trimmed,
			replacement,
			options,
		);
		setPreview({
			query: trimmed,
			replacement,
			flags: previewFlags(options),
			lines: built.lines,
			truncated: built.truncated,
		});
		setReplaceSummary(null);
	};

	const doReplaceAll = async () => {
		if (isPreviewStale(preview, trimmed, replacement, previewFlags(options))) {
			setError("preview is stale: run preview again before replacing");
			return;
		}
		// The backend rewrites files straight from disk, so a dirty tab would be clobbered before
		// its text ever reached the disk. Refuse the whole replace and name every file at risk.
		const blocked = dirtyReplaceTargets(
			buffers,
			(report?.matches ?? []).map((match) => match.path),
		);
		if (blocked.length > 0) {
			setError(dirtyReplaceMessage(blocked));
			return;
		}
		const flags = searchFlags(options);
		// The backend owns regex parsing, so an invalid pattern is refused when it compiles. The
		// palette says so up front instead of sending a query that can only fail.
		if (options.regex || options.wholeWord) {
			try {
				new RegExp(transformQuery(trimmed, options));
			} catch {
				setError("invalid regular expression");
				return;
			}
		}

		setBusy(true);
		setError(null);
		try {
			const res = await replaceProject(
				root,
				transformQuery(trimmed, options),
				replacement,
				flags.caseSensitive,
				flags.fixedStrings,
			);
			const errPart = res.errors.length > 0 ? `; ${res.errors.length} errors` : "";
			setReplaceSummary(
				`${res.files_changed} files changed, ${res.replacements} replacements made${errPart}`,
			);
			if (res.errors.length > 0) {
				setError(res.errors.join("; "));
			}
			// Disk now holds different text than the open tabs do. Take it immediately: the watcher's
			// batch arrives a debounce later, and a keystroke in that window makes the tab a conflict,
			// so the pre-replace text would win and the next save would revert the replacement.
			if (res.files_changed > 0) {
				const rewritten = [...new Set((report?.matches ?? []).map((match) => match.path))];
				// The report is capped, so a replace that reached past the cap names only the files it
				// listed; the watcher's batch is the backstop for the rest.
				onFilesReplaced?.(rewritten);
			}
		} catch (failure) {
			setError(describeError(failure));
		} finally {
			setBusy(false);
		}
	};

	return {
		showReplace,
		setShowReplace,
		replacement,
		setReplacement,
		preview,
		replaceSummary,
		doPreview,
		doReplaceAll,
	};
}
