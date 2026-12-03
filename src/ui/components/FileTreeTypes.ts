import type { DragEvent } from "react";
import type { FileEntry } from "@/lib/project/api";
import type { GitStatusEntry } from "@/lib/project/api";
import type { TreeProblems } from "@/lib/problems/tree";
import type { WatchBatch } from "@/lib/project/watch";

export type DirState =
	| { status: "loading" }
	| { status: "ready"; entries: FileEntry[] }
	| { status: "error"; message: string };

export type EditState =
	| { kind: "create-file"; parent: string }
	| { kind: "create-dir"; parent: string }
	| { kind: "rename"; target: string };

/** Row drag and drop, owned by the tree hook and forwarded through every level. */
export type TreeDragHandlers = {
	onStart: (event: DragEvent<HTMLElement>, entry: FileEntry) => void;
	onOver: (event: DragEvent<HTMLElement>, entry: FileEntry) => void;
	onLeave: (event: DragEvent<HTMLElement>) => void;
	onDrop: (event: DragEvent<HTMLElement>, entry: FileEntry) => void;
};

export type FileTreeProps = {
	root: string;
	activePath: string | null;
	onOpenFile: (entry: FileEntry) => void;
	onFileRenamed?: (oldPath: string, newPath: string) => void;
	onFileDeleted?: (path: string) => void;
	onNotice?: (message: string) => void;
	/** Right-click action: stop and start the language server for the open project. */
	onRestartLsp?: () => void;
	changes?: Record<string, GitStatusEntry["status"]>;
	revealToken?: number;
	/** The latest batch of externally changed paths, so listed directories can be read again. */
	watch?: WatchBatch | null;
	/** Per-file and per-folder diagnostic counts, from the store the problems panel reads. */
	problems?: TreeProblems;
};

export type { FileEntry, GitStatusEntry };
