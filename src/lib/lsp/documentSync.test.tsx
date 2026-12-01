import { beforeEach, describe, expect, mock, test } from "bun:test";
import { act, cleanup, render, waitFor } from "@/test/render";

/**
 * What the shell tells the server about the active file, and — the defect — what it must not.
 *
 * A tab is created before its buffer loads, so its text is briefly `""`. Sending that as a `didOpen`
 * announces the file as empty, and clangd then answers `documentSymbol` with `[]` for it: the panel
 * draws "no symbols" for a file that plainly has some, and every later ask short-circuits because
 * the document is "already open". The hook is what decides that, so it is tested directly.
 */

const opened: { path: string; text: string }[] = [];
const changed: { path: string; text: string }[] = [];

const actual = await import("@/lib/project/api");

mock.module("@/lib/project/api", () => ({
	...actual,
	lspOpenDocument: async (_root: string, path: string, text: string) => {
		opened.push({ path, text });
		return 1;
	},
	lspChangeDocument: async (_root: string, path: string, text: string) => {
		changed.push({ path, text });
		return 2;
	},
	lspCloseDocument: async () => undefined,
}));

const { useDocumentSync } = await import("@/lib/lsp/documentSync");

const FILE = "/p/src/main.cpp";
const STATUSES = {
	"rust-analyzer": { phase: "absent" } as const,
	clangd: { phase: "ready", status: { root: "/p", server: "clangd", version: null } } as const,
};

function Probe(props: { text: string }) {
	useDocumentSync({
		root: "/p",
		path: FILE,
		text: props.text,
		report: () => undefined,
		ready: true,
		statuses: STATUSES,
	});
	return null;
}

beforeEach(() => {
	opened.length = 0;
	changed.length = 0;
});

describe("useDocumentSync", () => {
	test("an empty buffer is never announced, and the file is opened once its text arrives", async () => {
		const view = render(<Probe text="" />);

		// Give the effect every chance to misbehave before the buffer loads.
		await act(async () => {
			await new Promise((done) => setTimeout(done, 20));
		});
		expect(opened).toEqual([]);

		const source = "int main() { return 0; }\n";
		view.rerender(<Probe text={source} />);

		await waitFor(() => expect(opened.length).toBe(1));
		expect(opened[0]?.path).toBe(FILE);
		expect(opened[0]?.text).toBe(source);
		expect(changed).toEqual([]);
	});

	test("a buffer that already has text is announced as it stands", async () => {
		const source = "fn main() {}\n";
		render(<Probe text={source} />);

		await waitFor(() => expect(opened.length).toBe(1));
		expect(opened[0]?.text).toBe(source);
	});

	test("emptying an open file is a real edit and still reaches the server", async () => {
		const source = "fn main() {}\n";
		const view = render(<Probe text={source} />);
		await waitFor(() => expect(opened.length).toBe(1));

		view.rerender(<Probe text="" />);

		await waitFor(() => expect(changed.length).toBe(1));
		expect(changed[0]?.text).toBe("");
	});

	cleanup();
});
