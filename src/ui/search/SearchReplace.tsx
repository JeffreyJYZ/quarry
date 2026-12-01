import {
	clipLine,
	isPreviewStale,
	PREVIEW_LIMIT,
	type PreviewLine,
	type PreviewSnapshot,
} from "@/lib/search/model";

export function SearchReplace({
	showReplace,
	replacement,
	onReplacementChange,
	onPreview,
	onReplaceAll,
	preview,
	trimmed,
	flags,
	summary,
}: {
	showReplace: boolean;
	replacement: string;
	onReplacementChange: (value: string) => void;
	onPreview: () => void;
	onReplaceAll: () => void;
	preview: PreviewSnapshot | null;
	trimmed: string;
	/** The toggles now in force, so a preview built under others is reported as stale. */
	flags: string;
	summary: string | null;
}) {
	return (
		<>
			{showReplace ? (
				<div className="search-replace-row">
					<input
						className="search-input"
						value={replacement}
						placeholder="replacement"
						aria-label="Replacement"
						spellCheck={false}
						autoComplete="off"
						onInput={(event) => onReplacementChange(event.currentTarget.value)}
					/>
					<button type="button" className="search-toggle" onClick={onPreview}>
						preview
					</button>
					<button type="button" className="search-toggle" onClick={onReplaceAll}>
						replace all
					</button>
				</div>
			) : null}
			{preview !== null ? (
				<div className="search-preview">
					{preview.lines.map((p: PreviewLine) => (
						<div
							className="search-preview-line"
							// One entry per file and line: the preview folds repeated occurrences on a
							// line into the single rewrite the writer performs.
							key={`${p.path}:${p.line}`}
						>
							<span className="search-pos">
								{p.path}:{p.line}
							</span>
							<span className="search-text">{clipLine(p.oldText)}</span>
							<span className="search-text">→ {clipLine(p.newText)}</span>
						</div>
					))}
					{preview.truncated ? (
						<p className="search-state">preview truncated (cap {PREVIEW_LIMIT})</p>
					) : null}
					{isPreviewStale(preview, trimmed, replacement, flags) ? (
						<p className="search-state error">
							Preview is stale: run Preview again before Replace.
						</p>
					) : null}
				</div>
			) : null}
			{summary !== null ? <p className="search-state">{summary}</p> : null}
		</>
	);
}
