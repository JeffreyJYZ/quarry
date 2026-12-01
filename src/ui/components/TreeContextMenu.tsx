import ContextMenu, { type MenuItem } from "./ContextMenu";
import { type TreeMenuRow, type TreeMenuTarget, treeMenuRows } from "./treeMenu";

/**
 * The file tree's right-click menu.
 *
 * The rows come from `treeMenuRows`, because what is on offer depends on the target: the empty space
 * below the tree is the project root, which can be created in but not renamed or deleted.
 */
export default function TreeContextMenu({
	target,
	x,
	y,
	onAction,
	onRestartLsp,
	onClose,
}: {
	target: TreeMenuTarget;
	x: number;
	y: number;
	onAction: (row: TreeMenuRow) => void;
	onRestartLsp?: () => void;
	onClose: () => void;
}) {
	const items: MenuItem[] = treeMenuRows(target).map((row, index) => ({
		label: row.label,
		danger: row.kind === "delete",
		separated: row.kind === "rename" && index > 0,
		onSelect: () => onAction(row),
	}));
	if (onRestartLsp !== undefined && target.kind === "row") {
		items.push({ label: "Restart language server", separated: true, onSelect: onRestartLsp });
	}

	return <ContextMenu x={x} y={y} items={items} onClose={onClose} />;
}
