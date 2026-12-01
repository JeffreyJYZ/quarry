import { describe, expect, test } from "bun:test";
import { closeBrackets } from "@codemirror/autocomplete";
import { cpp } from "@codemirror/lang-cpp";
import { history, insertNewlineAndIndent } from "@codemirror/commands";
import { indentOnInput, indentUnit } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import "@/test/dom";
import { expandBracketPair } from "@/lib/editor/commands";
import { cppEditing } from "@/lib/editor/cppEditing";

/**
 * Enter inside a `switch` body.
 *
 * The rows are the reported bug (`case X:` opened no deeper), the `default:` twin, a braced case
 * body, a statement after `break;`, a nested switch, and the two comment rows the audit found wrong
 * — a trailing `//` after a statement and a comment line inside a case. Each one runs the app's own
 * Enter path, `expandBracketPair` then `insertNewlineAndIndent`, so a passing row is the indent a
 * person sees.
 */

const extensions = () => [
	cpp(),
	closeBrackets(),
	history(),
	indentOnInput(),
	indentUnit.of("    "),
	cppEditing(),
];

const SWITCH = "void f() {\n    switch (x) {\n";

/** Enter at `caret`, returning the document and the indent of the line the caret ends on. */
function enterAt(doc: string, caret = doc.length): { text: string; indent: number } {
	const view = new EditorView({
		state: EditorState.create({ doc, selection: { anchor: caret }, extensions: extensions() }),
		parent: document.body,
	});
	expandBracketPair(view) || insertNewlineAndIndent(view);
	const text = view.state.doc.toString();
	const line = view.state.doc.lineAt(view.state.selection.main.head);
	const indent = line.text.length - line.text.trimStart().length;
	view.destroy();
	return { text, indent };
}

describe("Enter in a switch body", () => {
	test("a `case 1:` label opens a body one level inside the label", () => {
		const { indent } = enterAt(`${SWITCH}        case 1:`);
		expect(indent).toBe(12);
	});

	test("`case X:`, `case SomeType::kValue:` and `default:` behave the same", () => {
		for (const label of ["case X:", "case SomeType::kValue:", "default:"]) {
			const { indent } = enterAt(`${SWITCH}        ${label}`);
			expect({ label, indent }).toEqual({ label, indent: 12 });
		}
	});

	test("the label itself stays on the switch's content indent", () => {
		const { text } = enterAt(`${SWITCH}        case 1:`);
		expect(text).toBe(`${SWITCH}        case 1:\n            `);
	});

	test("a label typed on a fresh line is reindented to the switch's content indent", () => {
		// The body of the previous case is one level under its label; a new label typed there must
		// come back to the switch's own case indent. The plan layer owns this, because the language's
		// `indentOnInput` regex never matches `case 2:`.
		const doc = `${SWITCH}        case 1:\n            break;\n            case 2`;
		const view = new EditorView({
			state: EditorState.create({
				doc,
				selection: { anchor: doc.length },
				extensions: extensions(),
			}),
			parent: document.body,
		});
		view.dispatch({
			changes: { from: doc.length, insert: ":" },
			selection: { anchor: doc.length + 1 },
			userEvent: "input.type",
		});
		expect(view.state.doc.lineAt(view.state.doc.length).text).toBe("        case 2:");
		view.destroy();
	});

	test("a comment line holding `case` is left where it is", () => {
		// `// case 2:` is a LineComment, not a CaseStatement, so the colon typed at its end must not
		// pull it to the switch's label indent.
		const doc = `${SWITCH}        case 1:\n            break;\n            // case 2:`;
		const view = new EditorView({
			state: EditorState.create({
				doc,
				selection: { anchor: doc.length },
				extensions: extensions(),
			}),
			parent: document.body,
		});
		view.dispatch({
			changes: { from: doc.length, insert: " " },
			selection: { anchor: doc.length + 1 },
			userEvent: "input.type",
		});
		expect(view.state.doc.lineAt(view.state.doc.length).text).toBe("            // case 2: ");
		view.destroy();
	});

	test("a braced case body keeps the brace rules: body one level in, brace on the label", () => {
		const pair = `${SWITCH}        case 1: {}`;
		const { text, indent } = enterAt(pair, pair.length - 1);
		expect(indent).toBe(12);
		expect(text).toBe(`${SWITCH}        case 1: {\n            \n        }`);
	});

	test("a statement after `break;` stays in the case body", () => {
		const { indent } = enterAt(`${SWITCH}        case 1:\n            break;`);
		expect(indent).toBe(12);
	});

	test("a trailing `//` comment after a statement stays in the case body", () => {
		const { indent } = enterAt(`${SWITCH}        case 1:\n            g(); // note`);
		expect(indent).toBe(12);
	});

	test("a comment line inside a case stays in the case body", () => {
		const { indent } = enterAt(`${SWITCH}        case 1:\n            // note`);
		expect(indent).toBe(12);
	});

	test("a nested switch indents at its own depth", () => {
		const doc = `${SWITCH}        case 1:\n            switch (y) {\n                case 2:`;
		expect(enterAt(doc).indent).toBe(20);
	});

	test("an `if` block inside a case keeps the language's brace rule", () => {
		const doc = `${SWITCH}        case 1:\n            if (q) {`;
		expect(enterAt(doc).indent).toBe(16);
	});

	test("a `case` in a comment does not open a body", () => {
		// The row a text-matching fix fails: a comment is not a CaseStatement, and there is no case
		// before it, so the switch body's own indent is the answer.
		const { indent } = enterAt(`${SWITCH}        // case 1:`);
		expect(indent).toBe(8);
	});

	test("a label outside a switch is untouched", () => {
		expect(enterAt("void f() {\n    done:").indent).toBe(4);
	});
});
