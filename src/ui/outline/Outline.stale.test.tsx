import "@/test/dom";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { act, cleanup, render, waitFor } from "@testing-library/react";

type Loaded = {
	name: string;
	kind: number;
	range: { start: { line: number; character: number }; end: { line: number; character: number } };
	depth: number;
};

const MAIN: Loaded = {
	name: "main",
	kind: 12,
	range: { start: { line: 3, character: 0 }, end: { line: 9, character: 1 } },
	depth: 0,
};

/** Per-file answers, so one file can be empty and its neighbour populated. */
let answers: Record<string, Loaded[]> = {};

mock.module("@/lib/project/api", () => ({
	lspSymbols: async (_session: string, path: string) => answers[path] ?? [],
}));

import { setLspContext } from "@/lib/lsp/context";
import { NO_SYMBOLS } from "@/lib/outline/structure";
import Outline from "@/ui/outline/Outline";

beforeEach(() => {
	setLspContext(null, new Set());
	answers = {};
});

afterEach(() => {
	cleanup();
});

/** What the panel says right now, read from the document rather than from a detached node. */
function shownText(): string {
	return document.body.textContent ?? "";
}

describe("an outline that has just changed file", () => {
	test("the previous file's empty line is gone the moment the file changes", async () => {
		act(() => setLspContext("/p", new Set(["clangd"])));
		const view = render(
			<Outline root="/p" activePath="/p/src/empty.cpp" onNavigate={() => {}} />,
		);

		await waitFor(() => expect(shownText()).toContain(NO_SYMBOLS));

		// A file whose answer has not arrived yet: nothing from the old file may still be on screen.
		answers = { "/p/src/other.cpp": [MAIN] };
		view.rerender(<Outline root="/p" activePath="/p/src/other.cpp" onNavigate={() => {}} />);

		expect(shownText()).not.toContain(NO_SYMBOLS);
		await waitFor(() => expect(shownText()).toContain("main"));
	});

	test("the previous file's rows are gone before the next answer arrives", async () => {
		answers = { "/p/src/main.cpp": [MAIN] };
		act(() => setLspContext("/p", new Set(["clangd"])));
		const view = render(
			<Outline root="/p" activePath="/p/src/main.cpp" onNavigate={() => {}} />,
		);

		await waitFor(() => expect(shownText()).toContain("main"));

		view.rerender(<Outline root="/p" activePath="/p/src/slow.cpp" onNavigate={() => {}} />);

		// `main` was the previous file's symbol. Until the new answer lands the panel must not
		// claim it, or a symbol from one file reads as a symbol of the next.
		expect(view.container.querySelectorAll(".outline-row").length).toBe(0);
	});

	test("closing the file drops the message with it", async () => {
		act(() => setLspContext("/p", new Set(["clangd"])));
		const view = render(
			<Outline root="/p" activePath="/p/src/empty.cpp" onNavigate={() => {}} />,
		);

		await waitFor(() => expect(shownText()).toContain(NO_SYMBOLS));

		view.rerender(<Outline root="/p" activePath={null} onNavigate={() => {}} />);

		expect(shownText()).not.toContain(NO_SYMBOLS);
		expect(shownText()).toContain("No file open.");
	});
});
