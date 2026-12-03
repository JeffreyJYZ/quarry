import { useCallback, useMemo } from "react";
import type { FileEntry } from "@/lib/project/api";
import { isUnder } from "@/lib/project/paths";
import { decodeTreeDrag, encodeTreeDrag, hasTreeDrag } from "@/lib/tree/drag";
import type { TreeDragHandlers } from "./FileTreeTypes";

type TreeDragOptions = {
	moveEntry: (source: string, targetDir: string) => Promise<string | null>;
	expanded: ReadonlySet<string>;
	toggle: (path: string) => void;
	revealMoved: (path: string) => void;
	onNotice?: (message: string) => void;
};

/** Row drag and drop, kept out of `useFileTree` so that hook stays under the size cap. */
export function useTreeDrag({
	moveEntry,
	expanded,
	toggle,
	revealMoved,
	onNotice,
}: TreeDragOptions): TreeDragHandlers {
	const moveTo = useCallback(
		async (source: string, targetDir: string) => {
			// A folder cannot land in itself or below itself. The backend checks this too; refusing
			// here gives the user a message before a recursive move is even attempted.
			if (isUnder(source, targetDir)) {
				onNotice?.("cannot move a folder into itself or its descendant");
				return;
			}
			const moved = await moveEntry(source, targetDir);
			if (moved === null) return;
			// A collapsed target has no row yet; expand it so the moved file is actually visible.
			if (!expanded.has(targetDir)) toggle(targetDir);
			revealMoved(moved);
		},
		[expanded, moveEntry, onNotice, revealMoved, toggle],
	);

	return useMemo<TreeDragHandlers>(
		() => ({
			onStart: (event, entry) => encodeTreeDrag(entry, event.dataTransfer),
			onOver: (event, entry) => {
				if (!entry.isDir || !hasTreeDrag(event.dataTransfer)) return;
				event.preventDefault();
				event.dataTransfer.dropEffect = "move";
			},
			onLeave: () => undefined,
			onDrop: (event, entry: FileEntry) => {
				if (!entry.isDir || !hasTreeDrag(event.dataTransfer)) return;
				event.preventDefault();
				const source = decodeTreeDrag(event.dataTransfer);
				if (source === null) return;
				void moveTo(source.path, entry.path);
			},
		}),
		[moveTo],
	);
}
