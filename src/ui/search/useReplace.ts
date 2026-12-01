import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { SearchReport } from "@/lib/project/api";
import type { FileBuffer } from "@/lib/project/buffer";
import {
	buildPreview,
	type PreviewSnapshot,
	previewFlags,
	type SearchOptions,
} from "@/lib/search/model";
import {
	replaceAllAction,
	replaceFileAction,
	replaceOneAction,
	type ReplaceContext,
} from "./replaceActions";

export type SearchReplace = {
	showReplace: boolean;
	setShowReplace: Dispatch<SetStateAction<boolean>>;
	replacement: string;
	setReplacement: Dispatch<SetStateAction<string>>;
	preview: PreviewSnapshot | null;
	replaceSummary: string | null;
	doPreview: () => void;
	doReplaceAll: () => Promise<void>;
	/** Replace one row's occurrence, then let the caller refresh the rows it came from. */
	doReplaceOne: (path: string, line: number, column: number) => Promise<void>;
	/** Replace every occurrence inside one file, leaving every other file alone. */
	doReplaceFile: (path: string) => Promise<void>;
};

export function useReplace({
	root,
	trimmed,
	report,
	options,
	buffers,
	onFilesReplaced,
	onReplaced,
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
	/** Called after every replace, so the palette re-runs the query it listed. */
	onReplaced?: () => Promise<void> | void;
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

	/** Report what landed, reload the rewritten files, then re-run the query. */
	const finish = async (paths: string[], count: number, files: number, suffix = "") => {
		setReplaceSummary(`${files} files changed, ${count} replacements made${suffix}`);
		onFilesReplaced?.(paths);
		await onReplaced?.();
	};

	const ctx: ReplaceContext = {
		root,
		trimmed,
		replacement,
		options,
		buffers,
		report,
		preview,
		setBusy,
		setError,
		setSummary: setReplaceSummary,
		finish,
		refresh: async () => {
			await onReplaced?.();
		},
	};

	return {
		showReplace,
		setShowReplace,
		replacement,
		setReplacement,
		preview,
		replaceSummary,
		doPreview,
		doReplaceAll: () => replaceAllAction(ctx),
		doReplaceOne: (path, line, column) => replaceOneAction(ctx, path, line, column),
		doReplaceFile: (path) => replaceFileAction(ctx, path),
	};
}
