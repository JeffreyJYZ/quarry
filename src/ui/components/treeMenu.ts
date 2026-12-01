import type { FileEntry } from "@/lib/project/api";

/**
 * What a right click landed on.
 *
 * The empty space below the tree is a target of its own: it means the project root, so it can be
 * created in but never renamed or deleted. Modelling that as `null` entry is what kept the root
 * offering Rename and Delete, which the backend refuses outright.
 */
export type TreeMenuTarget = { kind: "row"; entry: FileEntry } | { kind: "root"; root: string };

export type TreeMenuRow =
	| { kind: "open"; label: string }
	| { kind: "create"; label: string; action: "new-file" | "new-folder" }
	| { kind: "rename"; label: string }
	| { kind: "delete"; label: string }
	| { kind: "reveal"; label: string };

/**
 * The rows a target offers, in menu order.
 *
 * A directory gets the create pair, a file gets Open, and only a row gets Rename/Delete/Reveal:
 * the project root is not a row, so the root target is deliberately narrower rather than a row with
 * three disabled entries.
 */
export function treeMenuRows(target: TreeMenuTarget): TreeMenuRow[] {
	if (target.kind === "root") {
		return [
			{ kind: "create", label: "New file", action: "new-file" },
			{ kind: "create", label: "New folder", action: "new-folder" },
		];
	}
	const { entry } = target;
	const rows: TreeMenuRow[] = [];
	if (entry.isDir) {
		rows.push({ kind: "create", label: "New file", action: "new-file" });
		rows.push({ kind: "create", label: "New folder", action: "new-folder" });
	} else {
		rows.push({ kind: "open", label: "Open" });
	}
	rows.push({ kind: "rename", label: "Rename" });
	rows.push({ kind: "delete", label: "Delete" });
	rows.push({ kind: "reveal", label: "Reveal in Finder" });
	return rows;
}

/** The directory a target creates into. */
export function targetDir(target: TreeMenuTarget): string {
	return target.kind === "root" ? target.root : target.entry.path;
}

/** The row a target renames, deletes or reveals; the root has none. */
export function targetPath(target: TreeMenuTarget): string | null {
	return target.kind === "root" ? null : target.entry.path;
}
