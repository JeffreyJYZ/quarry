import { describe, expect, test } from "bun:test";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import "@/test/dom";
import { DEFAULT_THEME } from "@/lib/consts/themes";
import { activeLine } from "@/lib/editor/activeLine";
import { quarryTheme } from "@/lib/editor/theme";

const DOC = "one\ntwo\nthree\nfour";

const viewFor = (anchor: number, head = anchor): EditorView =>
	new EditorView({
		state: EditorState.create({
			doc: DOC,
			selection: { anchor, head },
			extensions: [quarryTheme, activeLine],
		}),
		parent: document.body,
	});

const lines = (view: EditorView): HTMLElement[] => [
	...view.contentDOM.querySelectorAll<HTMLElement>(".cm-line"),
];

/** What the view paints on a line: the selection from the state, the active mark from the DOM. */
type Paint = { selected: boolean; active: boolean };

function paint(view: EditorView, index: number): Paint {
	const line = view.state.doc.line(index + 1);
	return {
		selected: view.state.selection.ranges.some(
			(range) => !range.empty && range.from <= line.to && range.to > line.from,
		),
		active: lines(view)[index].classList.contains("cm-activeLine"),
	};
}

type Rgb = readonly [number, number, number];

/** `#rrggbb` or `#rrggbbaa` as channels plus alpha, all in 0..1. */
function rgba(hex: string): readonly [number, number, number, number] {
	const digits = hex.length === 9 ? hex.slice(1) : `${hex.slice(1)}ff`;
	const channels = [0, 2, 4, 6].map((at) => Number.parseInt(digits.slice(at, at + 2), 16) / 255);
	return [channels[0], channels[1], channels[2], channels[3]];
}

function opaque(hex: string): Rgb {
	const [r, g, b] = rgba(hex);
	return [r, g, b];
}

/** Source-over compositing: `top` painted onto `bottom`. */
function over(top: string, bottom: Rgb): Rgb {
	const [r, g, b, alpha] = rgba(top);
	return [
		r * alpha + bottom[0] * (1 - alpha),
		g * alpha + bottom[1] * (1 - alpha),
		b * alpha + bottom[2] * (1 - alpha),
	];
}

/** The colour a line ends up as: the editor background, then selection, then active line. */
function colourOf({ selected, active }: Paint): Rgb {
	let colour = opaque(DEFAULT_THEME.tokens.bg);
	if (selected) colour = over(DEFAULT_THEME.tokens.selection, colour);
	if (active) colour = over(DEFAULT_THEME.tokens.activeLine, colour);
	return colour;
}

/** Relative luminance, enough to order two colours by brightness. */
function luminance([r, g, b]: Rgb): number {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe("active line inside a selection", () => {
	test("a caret with no selection marks its line", () => {
		const view = viewFor(0);
		expect(paint(view, 0)).toEqual({ selected: false, active: true });
		expect(paint(view, 1)).toEqual({ selected: false, active: false });
		view.destroy();
	});

	test("a line inside a selection carries no active-line mark", () => {
		const view = viewFor(0, DOC.indexOf("two") + 2);
		expect(paint(view, 0).selected).toBe(true);
		expect(paint(view, 1)).toEqual({ selected: true, active: false });
		view.destroy();
	});

	test("collapsing the selection restores the mark at once", () => {
		const view = viewFor(0, DOC.indexOf("two") + 2);
		expect(paint(view, 0).active).toBe(false);
		view.dispatch({ selection: { anchor: DOC.indexOf("three") } });
		expect(paint(view, 2)).toEqual({ selected: false, active: true });
		view.destroy();
	});

	test("the selected caret line paints the same colour as a selected line that is not active", () => {
		const view = viewFor(DOC.indexOf("four"), 0);
		const caret = view.state.doc.lineAt(view.state.selection.main.head).number - 1;
		const other = caret === 0 ? 1 : 0;
		expect(paint(view, caret)).toEqual({ selected: true, active: false });
		expect(paint(view, other)).toEqual({ selected: true, active: false });
		expect(paint(view, 3).selected).toBe(false);
		expect(colourOf(paint(view, caret))).toEqual(colourOf(paint(view, other)));
		view.destroy();
	});

	test("the old layering is why the caret line looked darker", () => {
		const selected: Paint = { selected: true, active: false };
		const selectedAndActive: Paint = { selected: true, active: true };
		expect(luminance(colourOf(selectedAndActive))).toBeLessThan(luminance(colourOf(selected)));
	});
});
