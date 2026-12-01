import { describe, expect, mock, test } from "bun:test";
import type { FileBuffer } from "@/lib/project/buffer";
import type { WindowSession } from "@/lib/project/api";

mock.module("@/lib/project/api", () => ({
	readTextFile: async (path: string) => ({ text: `text of ${path}`, encoding: "utf8" as const }),
	openProject: async (root: string) => {
		if (root === "/p/gone") throw new Error("directory does not exist: /p/gone");
		return { root, name: "p", kind: "cargo", buildRoot: root, launchConfig: null };
	},
}));

import { restoreWindow } from "@/ui/app/sessionRestore";

function session(overrides: Partial<WindowSession> = {}): WindowSession {
	return {
		label: "main",
		root: "/p",
		openFiles: ["/p/a.cpp"],
		activeFile: "/p/a.cpp",
		railCollapsed: false,
		gitOpen: false,
		dockExpanded: null,
		dockTab: "problems",
		geometry: null,
		...overrides,
	};
}

function handlers() {
	const buffers: FileBuffer[] = [];
	const projects: string[] = [];
	const active: (string | null)[] = [];
	return {
		buffers,
		projects,
		active,
		api: {
			onProject: (project: { root: string }) => projects.push(project.root),
			onBuffers: (updater: (current: FileBuffer[]) => FileBuffer[]) => {
				buffers.splice(0, buffers.length, ...updater(buffers));
			},
			onActivePath: (path: string | null) => active.push(path),
		},
	};
}

describe("restoreWindow", () => {
	test("a window whose project was deleted opens without it and says why", async () => {
		const handlersForWindow = handlers();
		const notices = await restoreWindow(
			session({ root: "/p/gone", openFiles: ["/p/gone/a.cpp"] }),
			handlersForWindow.api,
			() => false,
		);

		expect(handlersForWindow.projects).toEqual([]);
		expect(handlersForWindow.buffers).toEqual([]);
		expect(notices).toHaveLength(1);
		expect(notices[0]).toContain("/p/gone");
		expect(notices[0]).toContain("directory does not exist");
	});

	test("a live project restores its tabs and the active one", async () => {
		const handlersForWindow = handlers();
		const notices = await restoreWindow(session(), handlersForWindow.api, () => false);

		expect(handlersForWindow.projects).toEqual(["/p"]);
		expect(handlersForWindow.buffers.map((buffer) => buffer.path)).toEqual(["/p/a.cpp"]);
		// Clearing first, then the restored tab: the shell must not keep the previous window's tabs.
		expect(handlersForWindow.active).toEqual([null, "/p/a.cpp"]);
		expect(notices).toEqual([]);
	});

	test("a window with no project restores nothing and stays quiet", async () => {
		const handlersForWindow = handlers();
		const notices = await restoreWindow(
			session({ root: null, openFiles: [], activeFile: null }),
			handlersForWindow.api,
			() => false,
		);

		expect(handlersForWindow.projects).toEqual([]);
		expect(notices).toEqual([]);
	});
});

/** The two-window case end to end: each entry restores into its own shell. */
describe("two windows restoring together", () => {
	test("each entry opens its own project and its own tab", async () => {
		const first = handlers();
		const second = handlers();
		const set = [
			session({ label: "main", root: "/p/one", openFiles: ["/p/one/a.cpp"] }),
			session({
				label: "window-2",
				root: "/p/two",
				openFiles: ["/p/two/b.cpp"],
				activeFile: "/p/two/b.cpp",
			}),
		];

		await restoreWindow(set[0]!, first.api, () => false);
		await restoreWindow(set[1]!, second.api, () => false);

		expect(first.projects).toEqual(["/p/one"]);
		expect(second.projects).toEqual(["/p/two"]);
		expect(first.buffers.map((buffer) => buffer.path)).toEqual(["/p/one/a.cpp"]);
		expect(second.buffers.map((buffer) => buffer.path)).toEqual(["/p/two/b.cpp"]);
	});
});
