import "@/test/render";
import { describe, expect, test } from "bun:test";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { collectMatches } from "@/lib/editor/search";
import { nextIndex, replaceOneChange } from "@/lib/editor/searchOne";
import { seedQuery } from "@/lib/editor/searchSeed";
import { regexProblem } from "@/lib/editor/searchError";

/** A real EditorView, which is what every one of these reads. */
function view(doc: string, anchor = 0, head = anchor): EditorView {
	return new EditorView({
		state: EditorState.create({ doc, selection: { anchor, head } }),
		parent: document.createElement("div") as unknown as HTMLElement,
	});
}

const literal = { caseSensitive: false, regex: false, wholeWord: false };

describe("seedQuery", () => {
	test("takes the identifier under a collapsed caret", () => {
		expect(seedQuery(view("let count = 1;\n", 6))).toBe("count");
	});

	test("takes a single-line selection as it stands", () => {
		expect(seedQuery(view("a needle here\n", 2, 8))).toBe("needle");
	});

	test("seeds nothing from whitespace, or from a multi-line selection", () => {
		expect(seedQuery(view("a  b\n", 2))).toBe("");
		expect(seedQuery(view("one\ntwo\n", 0, 7))).toBe("");
	});

	test("a view that is not mounted yet seeds nothing", () => {
		expect(seedQuery(null)).toBe("");
	});
});

describe("nextIndex", () => {
	test("wraps at both ends", () => {
		expect(nextIndex(2, 1, 3)).toBe(0);
		expect(nextIndex(0, -1, 3)).toBe(2);
		expect(nextIndex(0, 1, 3)).toBe(1);
	});

	test("an empty list has no index", () => {
		expect(nextIndex(0, 1, 0)).toBe(-1);
	});
});

describe("replaceOneChange", () => {
	test("finds the nth match in the live text", () => {
		const change = replaceOneChange("line one line two", "line", "row", literal, 1);
		expect(change).toEqual({ from: 9, to: 13, insert: "row" });
	});

	test("a regex replacement expands its captures, like replace-all", () => {
		const change = replaceOneChange(
			"alpha=1",
			"(\\w+)=(\\d)",
			"$2:$1",
			{ ...literal, regex: true },
			0,
		);
		expect(change?.insert).toBe("1:alpha");
	});

	test("an index past the live matches builds no edit", () => {
		expect(replaceOneChange("one line", "line", "row", literal, 4)).toBeNull();
	});

	test("an invalid pattern builds no edit", () => {
		expect(replaceOneChange("abc", "(", "x", { ...literal, regex: true }, 0)).toBeNull();
	});
});

describe("regexProblem", () => {
	test("names the engine's fault instead of echoing the query", () => {
		const message = regexProblem("(", { ...literal, regex: true });
		expect(message).not.toBeNull();
		expect(message).not.toContain("invalid regular expression: (");
	});

	test("a pattern that compiles has no problem", () => {
		expect(regexProblem("line", literal)).toBeNull();
	});
});

describe("scale", () => {
	test("thousands of matches on a very long line stay bounded and immediate", () => {
		const line = "ab ".repeat(200_000);
		const started = performance.now();
		const found = collectMatches(line, "ab", { ...literal, smartCase: true });
		expect(found).not.toBeNull();
		// The scan is capped, so a pathological document cannot build a list that hangs the bar.
		expect(found?.length).toBe(10_001);
		expect(performance.now() - started).toBeLessThan(2_000);
	});

	test("smart case keeps an uppercase literal exact, as the writer does", () => {
		const options = { ...literal, smartCase: true };
		expect(collectMatches("line LINE", "LINE", options)?.length).toBe(1);
		expect(collectMatches("line LINE", "line", options)?.length).toBe(2);
	});
});
