import { beforeEach, describe, expect, mock, test } from "bun:test";
import { act, cleanup, render, waitFor } from "@/test/render";
import type { ServerKind } from "@/lib/lsp/served";

/**
 * The background pass must fill the same push stream without pretending to be the editor.
 * These tests drive the hook against a canned file list and a canned watcher, so every message it
 * puts on the wire is visible.
 */

type Open = { session: string; path: string; text: string };
const opened: Open[] = [];
const changed: Open[] = [];
const closed: Array<{ session: string; path: string }> = [];
const texts = new Map<string, string>();
let changedHandler: ((event: { root: string; paths: string[] }) => Promise<void>) | null = null;
const RUNNING = new Set<ServerKind>(["clangd"]);

const actual = await import("@/lib/project/api");

mock.module("@/lib/project/api", () => ({
	...actual,
	listFiles: async () => ["/p/src/a.cpp", "/p/src/b.hpp", "/p/src/readme.md", "/p/src/owned.cpp"],
	readTextFile: async (path: string) => ({ text: texts.get(path) ?? "source", encoding: null }),
	lspOpenDocument: async (session: string, path: string, text: string) => {
		opened.push({ session, path, text });
		return 1;
	},
	lspChangeDocument: async (session: string, path: string, text: string) => {
		changed.push({ session, path, text });
		return 2;
	},
	lspCloseDocument: async (session: string, path: string) => {
		closed.push({ session, path });
	},
	onFsChanged: async (handler: (event: { root: string; paths: string[] }) => Promise<void>) => {
		changedHandler = handler;
		return () => {};
	},
}));

const { useBackgroundDocuments } = await import("@/lib/lsp/useBackgroundDocuments");

function Probe(props: { root: string | null; editorPaths: string[]; enabled?: boolean }) {
	useBackgroundDocuments({
		root: props.root,
		buildRoot: "/p/build",
		cmakeBuildDir: null,
		editorBuffers: props.editorPaths.map((path) => ({ path })),
		enabled: props.enabled ?? true,
		running: RUNNING,
		report: () => undefined,
	});
	return null;
}

beforeEach(() => {
	opened.length = 0;
	changed.length = 0;
	closed.length = 0;
	changedHandler = null;
	texts.clear();
});

describe("useBackgroundDocuments", () => {
	test("opens served files the editor has not opened, once each", async () => {
		render(<Probe root="/p" editorPaths={["/p/src/owned.cpp"]} />);
		await waitFor(() => expect(opened).toHaveLength(2));
		expect(opened.map((entry) => entry.path)).toEqual(["/p/src/a.cpp", "/p/src/b.hpp"]);
		expect(opened[0]?.session).toBe("clangd::/p");
		expect(opened[0]?.text).toBe("source");
	});

	test("a disk change re-sends the document instead of leaving it stale", async () => {
		render(<Probe root="/p" editorPaths={[]} />);
		await waitFor(() => expect(opened).toHaveLength(3));
		texts.set("/p/src/a.cpp", "edited on disk");
		await act(async () => {
			await changedHandler?.({ root: "/p", paths: ["/p/src/a.cpp"] });
		});
		expect(changed).toEqual([
			{ session: "clangd::/p", path: "/p/src/a.cpp", text: "edited on disk" },
		]);
		expect(opened).toHaveLength(3);
	});

	test("a real editor open takes the document over", async () => {
		const view = render(<Probe root="/p" editorPaths={[]} />);
		await waitFor(() => expect(opened).toHaveLength(3));
		view.rerender(<Probe root="/p" editorPaths={["/p/src/a.cpp"]} />);
		texts.set("/p/src/a.cpp", "buffer text");
		await act(async () => {
			await changedHandler?.({ root: "/p", paths: ["/p/src/a.cpp"] });
		});
		expect(changed).toEqual([]);
		expect(closed).toEqual([]);
	});

	test("closing the project closes every document the pass announced", async () => {
		const view = render(<Probe root="/p" editorPaths={[]} />);
		await waitFor(() => expect(opened).toHaveLength(3));
		view.unmount();
		expect(closed.map((entry) => entry.path).sort()).toEqual([
			"/p/src/a.cpp",
			"/p/src/b.hpp",
			"/p/src/owned.cpp",
		]);
	});

	test("the off switch opens nothing", async () => {
		render(<Probe root="/p" editorPaths={[]} enabled={false} />);
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 20));
		});
		expect(opened).toEqual([]);
	});

	cleanup();
});
