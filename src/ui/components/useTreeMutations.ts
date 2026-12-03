import { useCallback, useState } from "react";
import type { FileEntry } from "@/lib/project/api";
import { describeError } from "@/lib/project/errors";
import { createDir, createFile, deletePath, movePath, renamePath } from "@/lib/project/fileOps";
import { fileName, parentDir } from "@/lib/project/paths";
import type { EditState } from "./FileTreeTypes";

export type TreeMutationsOptions = {
	root: string;
	/** Forget a directory's cached listing and read it again. */
	refreshDir: (path: string) => void;
	openFile: (entry: FileEntry) => void;
	onFileRenamed?: (oldPath: string, newPath: string) => void;
	onFileDeleted?: (path: string) => void;
	onNotice?: (message: string) => void;
};

/**
 * The three mutations the tree can make, and the two confirmations they wait on.
 *
 * The backend owns the refusals — an existing name, a name with a separator — so a rejection is
 * surfaced through `onNotice` instead of being pre-checked here and drifting from it.
 */
export function useTreeMutations({
	root,
	refreshDir,
	openFile,
	onFileRenamed,
	onFileDeleted,
	onNotice,
}: TreeMutationsOptions) {
	const [editing, setEditing] = useState<EditState | null>(null);
	const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
	const [createdPath, setCreatedPath] = useState<string | null>(null);

	const commitEdit = useCallback(
		async (targetOrParent: string, name: string, kind: EditState["kind"]) => {
			if (name === "") {
				setEditing(null);
				return;
			}
			try {
				if (kind === "create-file") {
					const created = await createFile(root, targetOrParent, name);
					refreshDir(targetOrParent);
					// A file made for the user is one they asked to work in, so it opens.
					openFile({ path: created, name: fileName(created), isDir: false });
				} else if (kind === "create-dir") {
					const created = await createDir(root, targetOrParent, name);
					refreshDir(targetOrParent);
					setCreatedPath(created);
				} else if (kind === "rename") {
					const newPath = await renamePath(root, targetOrParent, name);
					refreshDir(parentDir(targetOrParent) ?? root);
					onFileRenamed?.(targetOrParent, newPath);
				}
			} catch (error) {
				onNotice?.(describeError(error));
			} finally {
				setEditing(null);
			}
		},
		[root, refreshDir, onFileRenamed, onNotice, openFile],
	);

	/** Move an entry into a folder. Returns the new path, or null when the backend refused it. */
	const moveEntry = useCallback(
		async (source: string, targetDir: string): Promise<string | null> => {
			try {
				const moved = await movePath(root, source, targetDir);
				refreshDir(parentDir(source) ?? root);
				refreshDir(targetDir);
				// The same remap rename uses: an open tab must save to the path its file now has.
				onFileRenamed?.(source, moved);
				return moved;
			} catch (error) {
				onNotice?.(describeError(error));
				return null;
			}
		},
		[root, refreshDir, onFileRenamed, onNotice],
	);

	const confirmDelete = useCallback(
		async (path: string) => {
			setDeleteConfirm(null);
			try {
				await deletePath(root, path);
				refreshDir(parentDir(path) ?? root);
				onFileDeleted?.(path);
			} catch (error) {
				onNotice?.(describeError(error));
				// The delete failed, so the row is still there: read the directory again rather than
				// leaving a listing that never learns the file survived.
				refreshDir(parentDir(path) ?? root);
			}
		},
		[root, refreshDir, onFileDeleted, onNotice],
	);

	return {
		editing,
		deleteConfirm,
		createdPath,
		setEditing,
		setDeleteConfirm,
		setCreatedPath,
		commitEdit,
		moveEntry,
		confirmDelete,
	};
}
