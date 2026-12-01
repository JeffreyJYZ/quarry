import type { DirState } from "./FileTreeTypes";
import { indent } from "./FileTreeIcons";

/**
 * What a level shows instead of rows: a listing in flight, a folder that could not be read, or one
 * that holds nothing. Split from `TreeLevel` so the row rendering stays one readable block.
 */
export default function TreeLevelNote({
	state,
	depth,
	onRetry,
	path,
}: {
	state: DirState | undefined;
	depth: number;
	path: string;
	onRetry: (path: string) => void;
}) {
	const noteStyle = indent(depth + 1);
	if (!state || state.status === "loading") {
		return (
			<p className="tree-note" style={noteStyle}>
				loading...
			</p>
		);
	}
	if (state.status === "error") {
		return (
			<button
				type="button"
				className="tree-note error"
				style={noteStyle}
				title={state.message}
				onClick={() => onRetry(path)}
			>
				{state.message} (retry)
			</button>
		);
	}
	return (
		<p className="tree-note" style={noteStyle}>
			empty
		</p>
	);
}
