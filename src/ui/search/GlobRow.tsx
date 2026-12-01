/**
 * The glob control: include and exclude patterns, what is active, and one action that clears both.
 *
 * The patterns are plain text, one per line, so a filter can never be a hidden setting: what the
 * field holds is exactly what narrows the rows. The summary line under them names both lists in
 * force, and `clear` empties the two fields and the filter together.
 */

export function GlobRow({
	includeText,
	excludeText,
	summary,
	onInclude,
	onExclude,
	onClear,
}: {
	includeText: string;
	excludeText: string;
	summary: string | null;
	onInclude: (value: string) => void;
	onExclude: (value: string) => void;
	onClear: () => void;
}) {
	return (
		<div className="search-globs">
			<div className="search-glob-fields">
				<input
					className="search-input search-glob-input"
					value={includeText}
					placeholder="include: *.rs, src/**"
					aria-label="Include globs"
					spellCheck={false}
					autoComplete="off"
					onInput={(event) => onInclude(event.currentTarget.value)}
				/>
				<input
					className="search-input search-glob-input"
					value={excludeText}
					placeholder="exclude: **/test/**, *.md"
					aria-label="Exclude globs"
					spellCheck={false}
					autoComplete="off"
					onInput={(event) => onExclude(event.currentTarget.value)}
				/>
				<button
					type="button"
					className={summary === null ? "search-toggle" : "search-toggle active"}
					title={summary ?? "no glob filter"}
					disabled={summary === null}
					onClick={onClear}
				>
					clear globs
				</button>
			</div>
			{summary !== null ? <p className="search-glob-summary">{summary}</p> : null}
		</div>
	);
}
