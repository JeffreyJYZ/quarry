import "@/test/dom";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { act, renderHook, waitFor } from "@testing-library/react";
import { setLspContext } from "@/lib/lsp/context";
import type { CodeAction } from "@/lib/project/api";

const commandCalls: string[] = [];

mock.module("@/lib/project/api/lsp", () => ({
	lspExecuteCommand: async (session: string) => {
		commandCalls.push(session);
		return null;
	},
}));

import { useCodeActionMenu } from "@/ui/editor/useCodeActionMenu";

const ROOT = "/p";

const COMMAND_ACTION: CodeAction = {
	title: "Add import",
	kind: "quickfix",
	edits: [],
	command: "rust-analyzer.addImport",
};

function menu(path: string) {
	const notices: string[] = [];
	const hook = renderHook(() =>
		useCodeActionMenu({
			pathRef: { current: path },
			onApplyEdits: { current: null },
			onNotice: { current: (message: string) => notices.push(message) },
		}),
	);
	return { hook, notices };
}

beforeEach(() => {
	commandCalls.length = 0;
	setLspContext(ROOT, new Set(["rust-analyzer"]));
});

afterEach(() => {
	setLspContext(null, new Set());
});

describe("code action command session", () => {
	test("executes against the session serving the document", async () => {
		const { hook } = menu("/p/src/main.rs");
		act(() => {
			hook.result.current.apply(COMMAND_ACTION);
		});
		await waitFor(() => expect(commandCalls).toEqual(["rust-analyzer::/p"]));
	});

	test("executes nothing when no server serves the document", async () => {
		setLspContext(ROOT, new Set(["clangd"]));
		const { hook } = menu("/p/src/main.rs");
		act(() => {
			hook.result.current.apply(COMMAND_ACTION);
		});
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(commandCalls).toEqual([]);
	});
});
