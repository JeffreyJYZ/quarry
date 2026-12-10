import "@/test/dom";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { cleanup, render, waitFor } from "@testing-library/react";
import { setLspContext } from "@/lib/lsp/context";

const prepareCalls: string[] = [];

mock.module("@/lib/project/api", () => ({
	lspCallHierarchyPrepare: async (session: string) => {
		prepareCalls.push(session);
		return [];
	},
	lspCallHierarchyCalls: async () => [],
}));

import CallsPanel from "@/ui/calls/CallsPanel";

const ROOT = "/p";
const CURSOR = { line: 3, character: 4 };
const NOOP = () => {};

beforeEach(() => {
	prepareCalls.length = 0;
	setLspContext(ROOT, new Set(["clangd"]));
});

afterEach(() => {
	cleanup();
	setLspContext(null, new Set());
});

describe("call hierarchy session", () => {
	test("asks clangd's composed session for a C++ file", async () => {
		render(
			<CallsPanel
				root={ROOT}
				path="/p/src/main.cpp"
				cursor={CURSOR}
				onNavigate={NOOP}
				onClose={NOOP}
			/>,
		);
		await waitFor(() => expect(prepareCalls).toEqual(["clangd::/p"]));
	});

	test("asks nothing when rust-analyzer is not running", async () => {
		setLspContext(ROOT, new Set());
		const view = render(
			<CallsPanel
				root={ROOT}
				path="/p/src/main.rs"
				cursor={CURSOR}
				onNavigate={NOOP}
				onClose={NOOP}
			/>,
		);
		expect(view.getByText("No language server for this file")).toBeTruthy();
		expect(prepareCalls).toEqual([]);
	});
});
