import type { RefObject } from "react";
import { clipLine, type SearchGroup } from "@/lib/search/model";

/**
 * One row per occurrence, with the two narrow replace actions beside it.
 *
 * The row itself stays a button that opens the hit, so the keyboard path is unchanged; the two
 * actions are siblings rather than children, because a button inside a button is not a control a
 * browser will fire reliably. A file header carries the file-wide action, so "replace in this file"
 * names its file rather than repeating it on every row.
 */
export function SearchResults({
	groups,
	active,
	onActive,
	onOpen,
	onReplaceOne,
	onReplaceFile,
	listRef,
}: {
	groups: SearchGroup[];
	active: number;
	onActive: (index: number) => void;
	onOpen: (path: string, line: number, column: number, text: string) => void;
	/** Replace this row's one occurrence, or every occurrence in its file. */
	onReplaceOne: (path: string, line: number, column: number) => void;
	onReplaceFile: (path: string) => void;
	listRef: RefObject<HTMLDivElement | null>;
}) {
	return (
		<div className="search-results" ref={listRef}>
			{groups.map((group) => (
				<div className="search-group" key={group.path}>
					<div className="search-file" title={group.path}>
						<span className="search-file-name">{group.name}</span>
						<span className="search-file-dir">{group.dir}</span>
						<span className="search-file-count">{group.rows.length}</span>
						<button
							type="button"
							className="search-row-action"
							aria-label={`replace every hit in ${group.name}`}
							title={`replace every hit in ${group.name}`}
							onClick={() => onReplaceFile(group.path)}
						>
							in file
						</button>
					</div>
					{group.rows.map((row) => (
						<div
							className="search-row-line"
							key={`${row.match.line}:${row.match.column}:${row.index}`}
						>
							<button
								type="button"
								className={
									row.index === active ? "search-row active" : "search-row"
								}
								data-index={row.index}
								title={`${row.match.path}:${row.match.line}:${row.match.column}`}
								onClick={() =>
									onOpen(
										row.match.path,
										row.match.line,
										row.match.column,
										row.match.text,
									)
								}
								onMouseEnter={() => onActive(row.index)}
							>
								<span className="search-pos">
									{row.match.line}:{row.match.column}
								</span>
								<span className="search-text">{clipLine(row.match.text)}</span>
							</button>
							<button
								type="button"
								className="search-row-action"
								aria-label={`replace ${row.match.line}:${row.match.column} in ${group.name}`}
								title={`replace ${row.match.line}:${row.match.column} in ${group.name}`}
								onClick={() =>
									onReplaceOne(row.match.path, row.match.line, row.match.column)
								}
							>
								replace
							</button>
						</div>
					))}
				</div>
			))}
		</div>
	);
}
