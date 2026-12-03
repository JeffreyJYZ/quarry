/**
 * The drag payload between two Explorer rows.
 *
 * A private MIME type is the whole boundary: external files dropped from the OS carry text/uri-list
 * but never this type, so a drag from outside the window cannot move anything. Reading the payload
 * is only safe on `drop` — browsers hide it during `dragover`, which is why acceptance checks the
 * type list alone.
 */

export const TREE_DRAG_MIME = "application/x-quarry-tree-entry";

export type TreeDragEntry = { path: string; isDir: boolean };

export function encodeTreeDrag(entry: TreeDragEntry, data: DataTransfer | null): void {
	if (data === null) return;
	data.setData(TREE_DRAG_MIME, JSON.stringify(entry));
	data.effectAllowed = "move";
}

export function hasTreeDrag(data: DataTransfer | null): boolean {
	return data !== null && Array.from(data.types).includes(TREE_DRAG_MIME);
}

export function decodeTreeDrag(data: DataTransfer | null): TreeDragEntry | null {
	if (data === null) return null;
	const raw = data.getData(TREE_DRAG_MIME);
	if (raw === "") return null;
	try {
		const parsed: unknown = JSON.parse(raw);
		if (typeof parsed !== "object" || parsed === null) return null;
		const entry = parsed as Partial<TreeDragEntry>;
		if (typeof entry.path !== "string" || entry.path === "") return null;
		return { path: entry.path, isDir: entry.isDir === true };
	} catch {
		return null;
	}
}
