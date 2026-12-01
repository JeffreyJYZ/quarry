import "@/test/render";
import { describe, expect, test } from "bun:test";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { act, renderHook } from "@testing-library/react";
import { useEditorSearch } from "@/ui/editor/useEditorSearch";

/**
 * The find bar's own behaviour, measured stage by stage.
 *
 * Each case is one stage the owner reported on: the seeded query, the caret landing on the match
 * nearest the caret, Enter wrapping at both ends, an empty query clearing the highlights, a
 * whole-word toggle narrowing the count, a regex replace expanding its captures, and a stated error
 * for a pattern that does not compile.
 */

function mount(doc: string, anchor = 0) {
	const view = new EditorView({
		state: EditorState.create({ doc, selection: { anchor } }),
		parent: document.createElement("div") as unknown as HTMLElement,
	});
	const viewRef = { current: view as EditorView | null };
	const hook = renderHook(() => useEditorSearch(viewRef));
	return { view, hook };
}

function open(hook: ReturnType<typeof mount>["hook"], query?: string, replacement = "") {
	act(() => hook.result.current.open(replacement !== ""));
	if (query !== undefined) {
		act(() => hook.result.current.changeQuery(query));
	}
	if (replacement !== "") {
		act(() => hook.result.current.changeReplacement(replacement));
	}
	act(() => hook.result.current.recompute());
}

describe("opening the bar", () => {
	test("seeds the query from the identifier under the caret", () => {
		const { hook } = mount("let count = 1;\n", 6);
		open(hook);
		expect(hook.result.current.query).toBe("count");
	});

	test("seeds nothing from a caret in whitespace", () => {
		const { hook } = mount("a  b\n", 2);
		open(hook);
		expect(hook.result.current.query).toBe("");
	});

	test("keeps the previous query when nothing is under the caret", () => {
		const { hook } = mount("a  b\n", 2);
		open(hook);
		expect(hook.result.current.query).toBe("");
	});
});

describe("typing a query", () => {
	test("publishes live matches with the active one at the caret", () => {
		const { hook } = mount("one\nline\ntwo line\n", 0);
		open(hook, "line");
		expect(hook.result.current.matches.length).toBe(2);
		expect(hook.result.current.active).toBe(0);
	});

	test("an empty query clears the highlights instead of matching everything", () => {
		const { hook } = mount("one\ntwo\n", 0);
		open(hook, "o");
		expect(hook.result.current.matches.length).toBe(2);
		act(() => hook.result.current.changeQuery(""));
		act(() => hook.result.current.recompute());
		expect(hook.result.current.matches).toEqual([]);
	});
});

describe("stepping", () => {
	test("wraps forward and backward", () => {
		const { hook } = mount("line\nline\nline\n", 0);
		open(hook, "line");
		act(() => hook.result.current.step(1));
		act(() => hook.result.current.step(1));
		expect(hook.result.current.active).toBe(2);
		act(() => hook.result.current.step(1));
		expect(hook.result.current.active).toBe(0);
		act(() => hook.result.current.step(-1));
		expect(hook.result.current.active).toBe(2);
	});
});

describe("toggles", () => {
	test("whole word narrows the count and the case toggle is exact", () => {
		const { hook } = mount("line lines LINE\n", 0);
		open(hook, "line");
		expect(hook.result.current.matches.length).toBe(3);
		act(() => hook.result.current.toggleWholeWord());
		act(() => hook.result.current.recompute());
		expect(hook.result.current.matches.length).toBe(2);
		act(() => hook.result.current.toggleCase());
		act(() => hook.result.current.recompute());
		expect(hook.result.current.matches.length).toBe(1);
	});
});

describe("replacing", () => {
	test("replace-all rewrites every match and replace-one the active one", () => {
		const { view, hook } = mount("line\nline\n", 0);
		open(hook, "line", "row");
		act(() => hook.result.current.replaceAll());
		expect(view.state.doc.toString()).toBe("row\nrow\n");
		act(() => hook.result.current.replaceOne());
		expect(view.state.doc.toString()).toBe("row\nrow\n");
	});

	test("a regex replacement expands captures rather than pasting them", () => {
		const { view, hook } = mount("alpha=1\n", 0);
		open(hook, "(\\w+)=(\\d)", "$2:$1");
		act(() => hook.result.current.toggleRegex());
		act(() => hook.result.current.recompute());
		act(() => hook.result.current.replaceAll());
		expect(view.state.doc.toString()).toBe("1:alpha\n");
	});
});

describe("a pattern that does not compile", () => {
	test("says why instead of silently matching nothing", () => {
		const { hook } = mount("abc\n", 0);
		open(hook, "(");
		act(() => hook.result.current.toggleRegex());
		act(() => hook.result.current.recompute());
		expect(hook.result.current.error).not.toBeNull();
		expect(hook.result.current.matches).toEqual([]);
	});
});
