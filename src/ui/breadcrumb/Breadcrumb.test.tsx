import "@/test/dom";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { act, cleanup, render, waitFor } from "@testing-library/react";

type Loaded = {
	name: string;
	kind: number;
	range: { start: { line: number; character: number }; end: { line: number; character: number } };
	depth: number;
};

let handler: (session: string, path: string) => Promise<Loaded[]> = async () => {
	throw new Error("language server refused the request");
};
const loads: string[] = [];

mock.module("@/lib/project/api", () => ({
	lspSymbols: (session: string, path: string) => {
		loads.push(path);
		return handler(session, path);
	},
}));

import { setLspContext } from "@/lib/lsp/context";
import Breadcrumb from "@/ui/breadcrumb/Breadcrumb";

const MAIN: Loaded = {
	name: "main",
	kind: 12,
	range: { start: { line: 3, character: 0 }, end: { line: 9, character: 1 } },
	depth: 0,
};

beforeEach(() => {
	setLspContext(null, new Set());
	loads.length = 0;
	handler = async () => {
		throw new Error("language server refused the request");
	};
});

afterEach(() => {
	cleanup();
});

describe("a breadcrumb whose symbol read fails", () => {
	test("keeps the path and names the failed operation instead of showing an empty chain", async () => {
		setLspContext("/p", new Set(["rust-analyzer"]));
		const view = render(
			<Breadcrumb
				root="/p"
				activePath="/p/src/main.rs"
				cursor={{ line: 1, character: 0 }}
				onNavigate={() => {}}
			/>,
		);

		await waitFor(() => expect(view.getByText(/symbols unavailable/)).toBeTruthy());
		expect(view.getByText(/symbols unavailable/).textContent).toContain(
			"language server refused the request",
		);
		expect(view.container.querySelectorAll(".breadcrumb-symbol").length).toBe(0);
		expect(view.getByText("main.rs")).toBeTruthy();
	});

	test("a session a restart tore down stays quiet, and the next running set asks again", async () => {
		handler = async (session) => {
			throw new Error(`no language server session for ${session}`);
		};
		act(() => setLspContext("/p", new Set(["clangd"])));
		const view = render(
			<Breadcrumb
				root="/p"
				activePath="/p/src/main.cpp"
				cursor={{ line: 3, character: 2 }}
				onNavigate={() => {}}
			/>,
		);

		await waitFor(() => expect(loads.length).toBe(1));
		await act(async () => {});
		expect(view.container.querySelector(".breadcrumb-error")).toBeNull();
		expect(view.container.querySelectorAll(".breadcrumb-symbol").length).toBe(0);

		// The failed attempt was not cached, so a change in the running set asks again and fills in.
		handler = async () => [MAIN];
		act(() => setLspContext("/p", new Set(["clangd", "rust-analyzer"])));

		await waitFor(() => expect(view.getByText("main")).toBeTruthy());
		expect(loads.length).toBe(2);
	});

	test("-32801 ContentModified leaves the breadcrumb quiet and the symbol row out", async () => {
		handler = async () => {
			throw new Error(
				'clangd rejected textDocument/documentSymbol: {"code":-32801,"message":"Request cancelled because the document was modified"}',
			);
		};
		setLspContext("/p", new Set(["clangd"]));
		const view = render(
			<Breadcrumb
				root="/p"
				activePath="/p/src/main.cpp"
				cursor={{ line: 3, character: 2 }}
				onNavigate={() => {}}
			/>,
		);

		await waitFor(() => expect(loads.length).toBe(1));
		await act(async () => {});
		expect(view.container.querySelector(".breadcrumb-error")).toBeNull();
		expect(view.container.querySelectorAll(".breadcrumb-symbol").length).toBe(0);
		expect(view.getByText("main.cpp")).toBeTruthy();
	});

	// The other half of the same contract: once the backend has stopped re-asking it says what
	// happened, and the breadcrumb has to read it. Silence here is what made "empty symbols" the
	// only symptom anyone could see.
	test("a server still preparing the file says so in the breadcrumb", async () => {
		handler = async () => {
			throw new Error("clangd is still preparing /p/src/main.cpp: no symbols yet");
		};
		setLspContext("/p", new Set(["clangd"]));
		const view = render(
			<Breadcrumb
				root="/p"
				activePath="/p/src/main.cpp"
				cursor={{ line: 3, character: 2 }}
				onNavigate={() => {}}
			/>,
		);

		await waitFor(() => expect(view.getByText(/still preparing/)).toBeTruthy());
		expect(view.getByText(/still preparing/).textContent).toContain("no symbols yet");
		expect(view.getByText("main.cpp")).toBeTruthy();
	});

	// The state that used to be indistinguishable from both of those: the ask was retried, so
	// nothing has failed and nothing has been answered. The breadcrumb stays quiet but says so,
	// instead of looking like a file with no symbols in it.
	test("a retried ask reads as pending, not as an empty file", async () => {
		handler = async () => {
			throw new Error(
				'clangd rejected textDocument/documentSymbol: {"code":-32801,"message":"Request cancelled because the document was modified"}',
			);
		};
		setLspContext("/p", new Set(["clangd"]));
		const view = render(
			<Breadcrumb
				root="/p"
				activePath="/p/src/main.cpp"
				cursor={{ line: 1, character: 0 }}
				onNavigate={() => {}}
			/>,
		);

		await waitFor(() => expect(view.getByText("symbols pending…")).toBeTruthy());
		expect(view.container.querySelector(".breadcrumb-error")).toBeNull();
	});
});
