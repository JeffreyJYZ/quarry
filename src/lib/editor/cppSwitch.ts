import { indentService, type IndentContext, indentUnit, syntaxTree } from "@codemirror/language";
import type { SyntaxNode } from "@lezer/common";
import type { EditorState, Line } from "@codemirror/state";

/**
 * Where a `case`/`default` label and the body under it sit.
 *
 * Lezer's C++ grammar parses `case 1:` as a `CaseStatement` whose children are the statements of
 * that body, so a label's depth comes from the tree and never from the text of the line: a
 * `// case 1:` comment, a string holding "case" and a goto label are not a `CaseStatement`.
 *
 * The language's own prop indents a `CaseStatement` one unit from a base that already includes the
 * label, so the label and its body land on one column. The label must sit one unit in from the
 * `switch` line and the body one further, which is the C/C++ convention.
 *
 * A caret at the end of a label is *at that node's boundary*, and `resolveInner` there falls out of
 * the `CaseStatement` into the switch body — which is why the language's prop answers with the
 * body's indent and the label never moves. So the construct is looked up from the switch body, the
 * one node a boundary position can still be attributed to.
 */

const inSwitch = (node: SyntaxNode): boolean =>
	node.name === "CompoundStatement" && node.parent?.name === "SwitchStatement";

function innermost(state: EditorState, pos: number, side: -1 | 1): SyntaxNode | null {
	return syntaxTree(state).resolveInner(Math.min(pos, state.doc.length), side);
}

/** The innermost switch body holding `pos`, from either side of the position. */
function bodyAt(state: EditorState, pos: number): SyntaxNode | null {
	for (const side of [-1, 1] as const) {
		for (let node = innermost(state, pos, side); node !== null; node = node.parent) {
			if (inSwitch(node)) return node;
		}
	}
	return null;
}

function ownIndent(state: EditorState, node: SyntaxNode): number {
	const line = state.doc.lineAt(node.from);
	return line.text.length - line.text.trimStart().length;
}

const unit = (state: EditorState): number => state.facet(indentUnit).length;

/** The body's children, in document order. */
function children(body: SyntaxNode): SyntaxNode[] {
	const found: SyntaxNode[] = [];
	for (let child = body.firstChild; child !== null; child = child.nextSibling) found.push(child);
	return found;
}

/** A label node whose own line is `at`, or null when the line carries none. */
function labelOnLine(body: SyntaxNode, at: Line): SyntaxNode | null {
	for (const child of children(body)) {
		if (child.name === "CaseStatement" && child.from >= at.from && child.from <= at.to)
			return child;
	}
	return null;
}

/** The last label of the body that starts before `pos`. */
function labelBefore(body: SyntaxNode, pos: number): SyntaxNode | null {
	let found: SyntaxNode | null = null;
	for (const child of children(body)) {
		if (child.name === "CaseStatement" && child.from < pos) found = child;
	}
	return found;
}

/** Whether a brace block deeper than the switch body holds `pos`; there its own rules are better. */
function inDeeperBlock(state: EditorState, pos: number, body: SyntaxNode): boolean {
	for (const side of [-1, 1] as const) {
		for (
			let node = innermost(state, pos, side);
			node !== null && node !== body;
			node = node.parent
		) {
			if (node.name === "CompoundStatement") return true;
		}
	}
	return false;
}

/**
 * The indent a `case`/`default` label sitting at `pos` earns — the switch's content indent — or null
 * when `pos` is not on such a label.
 *
 * The language's `indentOnInput` regex never matches `case 2:`, so re-indenting a finished label is
 * the plan layer's job rather than the indent service's.
 */
export function labelLineIndent(state: EditorState, pos: number): number | null {
	const body = bodyAt(state, pos);
	if (body === null || body.parent === null) return null;
	if (labelOnLine(body, state.doc.lineAt(pos)) === null) return null;
	return ownIndent(state, body.parent) + unit(state);
}

/** `options` is internal in the typings, and `simulateBreak` is the only way to see the pressed Enter. */
const simulatedBreak = (context: IndentContext): number | undefined =>
	(context as unknown as { options?: { simulateBreak?: number } }).options?.simulateBreak;

/**
 * The indent service C/C++ files get.
 *
 * It answers only inside a switch body, and only for a line break pressed at the end of a label,
 * where the body opens one unit inside the label. Everything else returns nothing, so braces,
 * statements and every other construct keep the language's rules.
 */
export const cppSwitchIndent = indentService.of((context, pos) => {
	const state = context.state;
	if (simulatedBreak(context) !== pos) return undefined;
	const body = bodyAt(state, pos);
	if (body === null || inDeeperBlock(state, pos, body)) return undefined;
	const switchNode = body.parent;
	if (switchNode === null) return undefined;
	const labelIndent = ownIndent(state, switchNode) + unit(state);
	const label = labelOnLine(body, state.doc.lineAt(pos)) ?? labelBefore(body, pos);
	return label === null ? undefined : labelIndent + unit(state);
});
