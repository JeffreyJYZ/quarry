import type { FileEntry, GitStatusEntry } from "@/lib/project/api";
import { rowProblems, type TreeProblems } from "@/lib/problems/tree";
import type { DirState, EditState, TreeDragHandlers } from "./FileTreeTypes";
import { indent } from "./FileTreeIcons";
import { CreateInputRow } from "./TreeCreateInput";
import TreeLevelNote from "./TreeLevelNote";
import { TreeRow } from "./TreeRow";

export type TreeLevelProps = {
	path: string;
	depth: number;
	dirs: Record<string, DirState>;
	expanded: Set<string>;
	activePath: string | null;
	highlightedPath: string | null;
	/** The single row that owns the tab stop and `aria-selected`. */
	selectedPath: string | null;
	changedDirs: ReadonlySet<string>;
	onRowFocus: (path: string) => void;
	onToggle: (path: string) => void;
	onRetry: (path: string) => void;
	onOpenFile: (entry: FileEntry) => void;
	onMenu: (entry: FileEntry, x: number, y: number) => void;
	onCommitEdit: (parent: string, name: string, kind: EditState["kind"]) => void;
	onCancelEdit: () => void;
	editing: EditState | null;
	deleteConfirm: string | null;
	onConfirmDelete: (path: string) => void;
	onCancelDelete: () => void;
	changes: Record<string, GitStatusEntry["status"]>;
	/** The counts this level draws, derived once by the tree and passed down. */
	problems: TreeProblems;
	drag: TreeDragHandlers;
};

export function TreeLevel({
	path,
	depth,
	dirs,
	expanded,
	activePath,
	highlightedPath,
	selectedPath,
	changedDirs,
	onRowFocus,
	onToggle,
	onRetry,
	onOpenFile,
	onMenu,
	onCommitEdit,
	onCancelEdit,
	editing,
	deleteConfirm,
	onConfirmDelete,
	onCancelDelete,
	changes,
	problems,
	drag,
}: TreeLevelProps) {
	const state = dirs[path];
	const creatingHere = editing !== null && "parent" in editing && editing.parent === path;
	if (!state || state.status !== "ready" || (state.entries.length === 0 && !creatingHere)) {
		return <TreeLevelNote state={state} depth={depth} path={path} onRetry={onRetry} />;
	}
	const showCreateInput =
		editing?.kind.startsWith("create") === true &&
		editing !== null &&
		"parent" in editing &&
		editing.parent === path;

	return (
		<ul className="tree" role="presentation">
			{/* The new-file row sits at the top of the folder it is being made in, where CLion and VS
			    Code put it; at the bottom it landed screens away from the folder that was right-clicked. */}
			{showCreateInput &&
			editing !== null &&
			"parent" in editing &&
			editing.parent === path ? (
				<li role="none">
					<CreateInputRow
						depth={depth}
						parent={path}
						kind={editing.kind}
						onCommit={onCommitEdit}
						onCancel={onCancelEdit}
					/>
				</li>
			) : null}
			{state.entries.map((entry) => {
				const isOpen = entry.isDir && expanded.has(entry.path);
				const status = changes[entry.path];
				const isRenaming =
					editing !== null && editing.kind === "rename" && editing.target === entry.path;
				const isDeleting = deleteConfirm === entry.path;
				return (
					<li key={entry.path} role="none">
						{isRenaming ? (
							<div className="tree-row edit-row" style={indent(depth)}>
								<input
									className="tree-input"
									ref={(node) => node?.focus()}
									defaultValue={entry.name}
									onKeyDown={(event) => {
										if (event.key === "Enter") {
											const value = (
												event.target as HTMLInputElement
											).value.trim();
											onCommitEdit(entry.path, value, "rename");
										} else if (event.key === "Escape") {
											onCancelEdit();
										}
									}}
									onBlur={() => onCancelEdit()}
								/>
							</div>
						) : isDeleting ? (
							<div className="tree-row delete-row" style={indent(depth)}>
								<span className="tree-name">delete {entry.name}?</span>
								<button
									type="button"
									ref={(node) => node?.focus()}
									onClick={() => onConfirmDelete(entry.path)}
								>
									delete
								</button>
								<button type="button" onClick={onCancelDelete}>
									cancel
								</button>
							</div>
						) : (
							<TreeRow
								entry={entry}
								depth={depth}
								isOpen={isOpen}
								selected={entry.path === selectedPath}
								tabIndex={entry.path === selectedPath ? 0 : -1}
								status={status}
								activePath={activePath}
								highlightedPath={highlightedPath}
								hasChangeUnder={changedDirs.has(entry.path)}
								problems={rowProblems(problems, entry)}
								onToggle={onToggle}
								onOpenFile={onOpenFile}
								onMenu={onMenu}
								onFocus={() => onRowFocus(entry.path)}
								drag={drag}
							/>
						)}
						{isOpen ? (
							<TreeLevel
								path={entry.path}
								depth={depth + 1}
								dirs={dirs}
								expanded={expanded}
								activePath={activePath}
								highlightedPath={highlightedPath}
								selectedPath={selectedPath}
								changedDirs={changedDirs}
								onRowFocus={onRowFocus}
								onToggle={onToggle}
								onRetry={onRetry}
								onOpenFile={onOpenFile}
								onMenu={onMenu}
								onCommitEdit={onCommitEdit}
								onCancelEdit={onCancelEdit}
								editing={editing}
								deleteConfirm={deleteConfirm}
								onConfirmDelete={onConfirmDelete}
								onCancelDelete={onCancelDelete}
								changes={changes}
								problems={problems}
								drag={drag}
							/>
						) : null}
					</li>
				);
			})}
		</ul>
	);
}
