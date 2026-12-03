import { useCallback, useEffect, useRef, useState } from "react";
import { useReveal } from "./useReveal";
import { type FileEntry, listDir } from "@/lib/project/api";
import { describeError } from "@/lib/project/errors";
import { revealPath } from "@/lib/project/reveal";
import { type TreeMenuRow, type TreeMenuTarget, targetDir } from "./treeMenu";
import { planToggle } from "@/lib/tree/toggle";
import { useTreeDrag } from "./useTreeDrag";
import { useTreeMutations } from "./useTreeMutations";
import { useWatchRefresh } from "./useWatchRefresh";
import type { DirState, EditState, FileTreeProps } from "./FileTreeTypes";

export type TreeAction = "new-file" | "new-folder" | "rename" | "delete" | "reveal" | "open";

/** The action a menu row stands for, so the menu and the hook share one vocabulary. */
export function actionOf(row: TreeMenuRow): TreeAction {
	return row.kind === "create" ? row.action : row.kind;
}

export function useFileTree({
	root,
	activePath,
	onOpenFile,
	onFileRenamed,
	onFileDeleted,
	onNotice,
	changes,
	revealToken,
	watch,
}: FileTreeProps) {
	const changeMap = changes ?? {};
	const [dirs, setDirs] = useState<Record<string, DirState>>({});
	const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
	const [highlightedPath, setHighlightedPath] = useState<string | null>(null);
	const pending = useRef<Set<string>>(new Set());
	const settled = useRef<Set<string>>(new Set());
	const promises = useRef<Map<string, Promise<void>>>(new Map());
	const highlightTimer = useRef<number | null>(null);

	const load = useCallback((path: string): Promise<void> => {
		const existing = promises.current.get(path);
		if (existing !== undefined) return existing;
		if (settled.current.has(path)) return Promise.resolve();
		pending.current.add(path);
		setDirs((current) => ({ ...current, [path]: { status: "loading" } }));
		const promise = listDir(path)
			.then((entries) => {
				pending.current.delete(path);
				settled.current.add(path);
				setDirs((current) => ({ ...current, [path]: { status: "ready", entries } }));
			})
			.catch((error: unknown) => {
				pending.current.delete(path);
				setDirs((current) => ({
					...current,
					[path]: { status: "error", message: describeError(error) },
				}));
				throw error;
			});
		promises.current.set(path, promise);
		return promise;
	}, []);

	// A settled listing is a cache, so forgetting it is what lets the next read go to disk.
	const forgetDir = useCallback((path: string) => {
		settled.current.delete(path);
		promises.current.delete(path);
	}, []);

	const refreshDir = useCallback(
		(path: string) => {
			forgetDir(path);
			void load(path).catch((error: unknown) => {
				onNotice?.(`refresh failed: ${describeError(error)}`);
			});
		},
		[forgetDir, load, onNotice],
	);

	useEffect(() => {
		void load(root).catch(() => {
			/* root load failure surfaces through the tree */
		});
	}, [load, root]);

	// An external change re-lists only the directories already on screen, so the expansion the user
	// set up survives the refresh.
	useWatchRefresh(watch, settled, refreshDir);

	const toggle = useCallback(
		(path: string) => {
			const plan = planToggle(expanded, path);
			setExpanded(plan.expanded);
			if (plan.relist) {
				// The folder may have been renamed or edited while it was collapsed, so its settled
				// listing is forgotten before the read instead of being reused.
				forgetDir(path);
				void load(path).catch(() => {
					/* surfaces through the tree */
				});
			}
			setHighlightedPath(null);
		},
		[expanded, load, forgetDir],
	);

	const openFile = useCallback(
		(entry: FileEntry) => {
			setHighlightedPath(null);
			onOpenFile(entry);
		},
		[onOpenFile],
	);

	const {
		editing,
		deleteConfirm,
		createdPath,
		setCreatedPath,
		setEditing,
		setDeleteConfirm,
		commitEdit,
		moveEntry,
		confirmDelete,
	} = useTreeMutations({ root, refreshDir, openFile, onFileRenamed, onFileDeleted, onNotice });

	const drag = useTreeDrag({
		moveEntry,
		expanded,
		toggle,
		revealMoved: setCreatedPath,
		onNotice,
	});

	/** Opens the create field in `dir`, expanding it first so the field has a row to sit on. */
	const startCreate = useCallback(
		(dir: string, kind: EditState["kind"]) => {
			setExpanded((current) => new Set(current).add(dir));
			const label = kind === "create-file" ? "new file" : "new folder";
			void load(dir).catch((error: unknown) => {
				onNotice?.(`${label} failed: ${describeError(error)}`);
			});
			setEditing({ kind, parent: dir } as EditState);
		},
		[load, setEditing, onNotice],
	);

	const handleAction = useCallback(
		(target: TreeMenuTarget, action: TreeAction) => {
			const path = target.kind === "root" ? null : target.entry.path;
			if (action === "new-file") {
				startCreate(targetDir(target), "create-file");
			} else if (action === "new-folder") {
				startCreate(targetDir(target), "create-dir");
			} else if (action === "rename") {
				if (path !== null) setEditing({ kind: "rename", target: path });
			} else if (action === "delete") {
				if (path !== null) setDeleteConfirm(path);
			} else if (action === "reveal") {
				if (path !== null) {
					void revealPath(path).catch((error: unknown) => {
						onNotice?.(describeError(error));
					});
				}
			} else if (target.kind === "row" && !target.entry.isDir) {
				openFile(target.entry);
			}
		},
		[startCreate, openFile, setEditing, setDeleteConfirm, onNotice],
	);

	useReveal(root, activePath, revealToken, load, setExpanded, setHighlightedPath, highlightTimer);

	useEffect(() => {
		return () => {
			if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
		};
	}, []);

	return {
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
	};
}
