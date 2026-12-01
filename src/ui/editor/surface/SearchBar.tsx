import { useEffect, useRef } from "react";
import type { EditorSearch } from "@/ui/editor/useEditorSearch";
import "./searchBar.css";

/** A field interaction that also ends the search: Enter steps, Escape closes. */
function keyAction(search: EditorSearch, event: React.KeyboardEvent<HTMLInputElement>) {
	if (event.key === "Enter") {
		event.preventDefault();
		search.step(event.shiftKey ? -1 : 1);
	}
	if (event.key === "Escape") {
		event.preventDefault();
		search.close();
	}
}

/** The in-file find and replace bar, floated over the surface. */
export default function SearchBar({ search }: { search: EditorSearch }) {
	// Opening the bar takes the caret off the editor, so the query is typed here next. `autoFocus`
	// is not used: biome flags it, and a plain effect also survives a re-mount.
	const queryField = useRef<HTMLInputElement | null>(null);
	useEffect(() => {
		queryField.current?.focus();
		queryField.current?.select();
	}, []);

	return (
		<div className="cm-search-bar">
			<input
				ref={queryField}
				className="search-input"
				aria-label="find"
				value={search.query}
				onChange={(event) => search.changeQuery(event.target.value)}
				onKeyDown={(event) => keyAction(search, event)}
			/>
			<span className="search-count">
				{search.matches.length === 0
					? search.error !== null
						? ""
						: "0 of 0"
					: `${search.active + 1} of ${search.matches.length}`}
			</span>
			{search.error !== null ? <span className="search-error">{search.error}</span> : null}
			<button type="button" onClick={() => search.step(-1)} aria-label="previous">
				Prev
			</button>
			<button type="button" onClick={() => search.step(1)} aria-label="next">
				Next
			</button>
			<button
				type="button"
				className={search.caseSensitive ? "search-bar-toggle active" : "search-bar-toggle"}
				onClick={search.toggleCase}
				aria-label="case sensitive"
				aria-pressed={search.caseSensitive}
			>
				Aa
			</button>
			<button
				type="button"
				className={search.wholeWord ? "search-bar-toggle active" : "search-bar-toggle"}
				onClick={search.toggleWholeWord}
				aria-label="whole word"
				aria-pressed={search.wholeWord}
			>
				ab
			</button>
			<button
				type="button"
				className={search.useRegex ? "search-bar-toggle active" : "search-bar-toggle"}
				onClick={search.toggleRegex}
				aria-label="regex"
				aria-pressed={search.useRegex}
			>
				.*
			</button>
			{search.replaceMode ? (
				<>
					<input
						className="replace-input"
						aria-label="replace"
						value={search.replacement}
						onChange={(event) => search.changeReplacement(event.target.value)}
						onKeyDown={(event) => keyAction(search, event)}
					/>
					<button type="button" onClick={search.replaceOne}>
						Replace
					</button>
					<button type="button" onClick={search.replaceAll}>
						Replace all
					</button>
				</>
			) : null}
			<button type="button" onClick={search.close} aria-label="close">
				Close
			</button>
		</div>
	);
}
