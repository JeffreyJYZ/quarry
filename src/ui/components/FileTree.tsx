import { useEffect, useRef, useState } from "react";
import type { FileEntry } from "@/lib/project/api";
import { dirsWithChanges } from "@/lib/tree/changed";
import {
	firstChildIndex,
	flattenRows,
	keyCommand,
	moveIndex,
	parentIndex,
	rowDomId,
} from "@/lib/tree/keys";
import { TreeLevel } from "./TreeLevel";
import TreeContextMenu from "./TreeContextMenu";
import type { TreeMenuTarget } from "./treeMenu";
import { type TreeAction, actionOf, useFileTree } from "./useFileTree";
import type { FileTreeProps } from "./FileTreeTypes";

export type { FileTreeProps } from "./FileTreeTypes";
export type { DirState, EditState } from "./FileTreeTypes";

type OpenMenu = { target: TreeMenuTarget; x: number; y: number } | null;

/** No diagnostics at all, so a tree rendered without the store draws no badge. */
const NO_TREE_PROBLEMS = { files: new Map(), dirs: new Map() };

export default function FileTree(props: FileTreeProps) {
	const {
		changeMap,
		dirs,
		expanded,
		highlightedPath,
		editing,
		deleteConfirm,
		createdPath,
		setCreatedPath,
		load,
		toggle,
		openFile,
		handleAction,
		commitEdit,
		confirmDelete,
		setEditing,
		setDeleteConfirm,
		drag,
	} = useFileTree(props);

	const { root, activePath } = props;
	const problems = props.problems ?? NO_TREE_PROBLEMS;
	const [menu, setMenu] = useState<OpenMenu>(null);
	const [selectedPath, setSelectedPath] = useState<string | null>(activePath);
	const treeRef = useRef<HTMLDivElement>(null);

	const rows = flattenRows(
		(path) => {
			const state = dirs[path];
			return state?.status === "ready" ? state.entries : undefined;
		},
		expanded,
		root,
	);
	const found = selectedPath === null ? -1 : rows.findIndex((row) => row.path === selectedPath);
	const activeIndex = found >= 0 ? found : rows.length > 0 ? 0 : -1;
	const active = activeIndex >= 0 ? rows[activeIndex] : undefined;
	const changedDirs = dirsWithChanges(changeMap);

	// The keyboard selection follows the file the editor shows, so the tree keeps one tab stop even
	// when a file was opened from quick open, goto or the outline.
	useEffect(() => {
		if (activePath !== null) setSelectedPath(activePath);
	}, [activePath]);

	const focusRow = (path: string) => {
		setSelectedPath(path);
		const node = treeRef.current?.querySelector<HTMLElement>(
			`[data-path="${CSS.escape(path)}"]`,
		);
		node?.focus();
	};

	// A folder the menu just created has no row until its parent is re-listed, so the selection and
	// the scroll both wait for that row to appear instead of racing the read. The pending path is
	// cleared once applied, so a later re-render does not scroll the tree back to it.
	useEffect(() => {
		if (createdPath === null) return;
		if (!rows.some((row) => row.path === createdPath)) return;
		setSelectedPath(createdPath);
		const node = treeRef.current?.querySelector<HTMLElement>(
			`[data-path="${CSS.escape(createdPath)}"]`,
		);
		node?.scrollIntoView({ block: "nearest" });
		setCreatedPath(null);
	}, [createdPath, rows, setCreatedPath]);

	/** One delegated handler: every key acts on the row that currently owns the tab stop. */
	const onTreeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
		if (!(event.target instanceof HTMLElement)) return;
		// The rename field and the delete confirmation own their keys.
		if (event.target.dataset.path === undefined) return;
		const command = keyCommand({ key: event.key, shiftKey: event.shiftKey });
		if (command === null) return;
		event.preventDefault();
		if (active === undefined) return;
		const entry: FileEntry = { path: active.path, name: active.name, isDir: active.isDir };
		const target: TreeMenuTarget = { kind: "row", entry };
		if (command.kind === "move") {
			const target = rows[moveIndex(activeIndex, command.delta, rows.length)];
			if (target !== undefined) focusRow(target.path);
		} else if (command.kind === "expand") {
			if (!active.isDir) return;
			if (!expanded.has(active.path)) {
				toggle(active.path);
				return;
			}
			const child = firstChildIndex(rows, activeIndex);
			const target = child === null ? undefined : rows[child];
			if (target !== undefined) focusRow(target.path);
		} else if (command.kind === "collapse") {
			if (active.isDir && expanded.has(active.path)) {
				toggle(active.path);
				return;
			}
			const parent = parentIndex(rows, activeIndex);
			const target = parent === null ? undefined : rows[parent];
			if (target !== undefined) focusRow(target.path);
		} else if (command.kind === "activate") {
			if (active.isDir) toggle(active.path);
			else openFile(entry);
		} else if (command.kind === "rename") {
			handleAction(target, "rename");
		} else {
			handleAction(target, "delete");
		}
	};

	return (
		<div
			className="tree-scroll"
			ref={treeRef}
			role="tree"
			aria-label="Explorer"
			tabIndex={-1}
			aria-activedescendant={active === undefined ? undefined : rowDomId(active.path)}
			onKeyDown={onTreeKeyDown}
			onContextMenu={(event) => {
				// A right click on the empty space below the tree acts on the project root.
				if (event.target !== event.currentTarget) return;
				event.preventDefault();
				setMenu({
					target: { kind: "root", root },
					x: event.clientX,
					y: event.clientY,
				});
			}}
		>
			<TreeLevel
				path={root}
				depth={0}
				dirs={dirs}
				expanded={expanded}
				activePath={activePath}
				highlightedPath={highlightedPath}
				selectedPath={active === undefined ? null : active.path}
				changedDirs={changedDirs}
				onRowFocus={setSelectedPath}
				onToggle={toggle}
				onRetry={load}
				onOpenFile={openFile}
				onMenu={(entry, x, y) => setMenu({ target: { kind: "row", entry }, x, y })}
				onCommitEdit={commitEdit}
				onCancelEdit={() => setEditing(null)}
				editing={editing}
				deleteConfirm={deleteConfirm}
				onConfirmDelete={confirmDelete}
				onCancelDelete={() => setDeleteConfirm(null)}
				changes={changeMap}
				problems={problems}
				drag={drag}
			/>
			{menu === null ? null : (
				<TreeContextMenu
					target={menu.target}
					x={menu.x}
					y={menu.y}
					onAction={(row) => handleAction(menu.target, actionOf(row))}
					onRestartLsp={props.onRestartLsp}
					onClose={() => setMenu(null)}
				/>
			)}
		</div>
	);
}

export type { TreeAction };
