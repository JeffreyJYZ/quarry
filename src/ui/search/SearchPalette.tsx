import { previewFlags, resultSummary, searchFlags } from "@/lib/search/model";
import type { FileBuffer } from "@/lib/project/buffer";
import { useDialogFocus } from "@/ui/app/useDialogFocus";
import "@/ui/search/search.css";
import { GlobRow } from "./GlobRow";
import { SearchHead } from "./SearchHead";
import { SearchReplace } from "./SearchReplace";
import { SearchResults } from "./SearchResults";
import { useGlobs } from "./useGlobs";
import { useReplace } from "./useReplace";
import { useSearchQuery } from "./useSearchQuery";
import { useSearchToggles } from "./useSearchToggles";

export type SearchPaletteProps = {
	root: string;
	/** Opens one absolute path through the app's existing open-by-path flow. */
	onOpen: (path: string, line: number, column: number, text: string) => void;
	onClose: () => void;
	/** Prefill the input on mount (used by Cmd+Shift+F). */
	initialQuery?: string;
	/** Open buffers, so a replace never overwrites a dirty tab. */
	buffers?: readonly FileBuffer[];
	/**
	 * Files the replace rewrote on disk, so the app can drop its in-memory copy.
	 *
	 * Without it an open tab keeps the pre-replace text, and the next save writes that back over the
	 * replacement. The palette names the paths; reloading is the app's job.
	 */
	onFilesReplaced?: (paths: string[]) => void;
};

export default function SearchPalette({
	root,
	onOpen,
	onClose,
	initialQuery,
	buffers = [],
	onFilesReplaced,
}: SearchPaletteProps) {
	const toggles = useSearchToggles();
	const globs = useGlobs();
	const search = useSearchQuery({
		root,
		initialQuery,
		onOpen,
		options: toggles.options,
		wholeWord: toggles.wholeWord,
		filter: globs.filter,
	});
	const replace = useReplace({
		root,
		trimmed: search.trimmed,
		report: search.report,
		options: toggles.options,
		buffers,
		onFilesReplaced,
		// Every replace re-runs the query it listed, so a replaced row disappears instead of
		// pointing at a hit that no longer exists.
		onReplaced: search.refresh,
		setBusy: search.setBusy,
		setError: search.setError,
	});
	const { panelRef, onKeyDown } = useDialogFocus(true, {
		initialFocus: ".search-input",
		onClose,
	});

	let state: string;
	let stateClass = "search-state";
	if (search.error !== null) {
		state = search.error;
		stateClass = "search-state error";
	} else if (search.busy) {
		state = "searching…";
	} else if (search.trimmed === "") {
		state = "Type a pattern, then Enter. Regex is passed through.";
	} else if (search.invalid) {
		state = "invalid regular expression";
		stateClass = "search-state error";
	} else if (search.stale) {
		// The input changed since the last run: say so rather than listing rows that answer the
		// previous query.
		state = "Press Enter to search this project.";
	} else if (search.report === null) {
		state = "Press Enter to search this project.";
	} else if (search.rows.length === 0) {
		// A glob filter that removed every row must not read as "the project has no match".
		state =
			search.unfiltered > 0
				? `No matches under the glob filter (${search.unfiltered} without it).`
				: "No matches.";
	} else {
		state = resultSummary(search.report, search.rows.length, search.fileCount);
	}

	const flags = searchFlags(toggles.options);
	const title = `case-sensitive: ${toggles.caseSensitive ? "on" : "off"}; regex: ${
		toggles.regex ? "on" : "off"
	}; whole word: ${toggles.wholeWord ? "on" : "off"}; sends caseSensitive=${flags.caseSensitive}, fixedStrings=${flags.fixedStrings}${
		toggles.wholeWord ? " (whole word wraps query and forces fixedStrings false)" : ""
	}`;

	return (
		<div
			className="search-palette"
			role="dialog"
			aria-modal="true"
			aria-label="Project search"
			tabIndex={-1}
			ref={panelRef}
			onKeyDown={onKeyDown}
		>
			<SearchHead
				query={search.query}
				onQueryChange={search.setQuery}
				inputRef={search.inputRef}
				title={title}
				toggles={toggles}
				showReplace={replace.showReplace}
				onToggleReplace={() => replace.setShowReplace((v) => !v)}
				onMove={search.move}
				onSubmit={search.submit}
			/>
			<GlobRow
				includeText={globs.includeText}
				excludeText={globs.excludeText}
				summary={globs.summary}
				onInclude={globs.setIncludeText}
				onExclude={globs.setExcludeText}
				onClear={globs.clear}
			/>
			<SearchReplace
				showReplace={replace.showReplace}
				replacement={replace.replacement}
				onReplacementChange={replace.setReplacement}
				onPreview={replace.doPreview}
				onReplaceAll={() => void replace.doReplaceAll()}
				preview={replace.preview}
				trimmed={search.trimmed}
				flags={previewFlags(toggles.options)}
				summary={replace.replaceSummary}
			/>

			<p className={stateClass} role="status">
				{state}
			</p>

			{search.rows.length > 0 && !search.stale ? (
				<SearchResults
					groups={search.groups}
					active={search.active}
					onActive={search.setActive}
					onOpen={onOpen}
					onReplaceOne={(path, line, column) =>
						void replace.doReplaceOne(path, line, column)
					}
					onReplaceFile={(path) => void replace.doReplaceFile(path)}
					listRef={search.listRef}
				/>
			) : null}

			<div className="search-foot">
				<span>↑↓ move</span>
				<span>enter run or open</span>
				<span>esc close</span>
			</div>
		</div>
	);
}
