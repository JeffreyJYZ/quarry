import { describe, expect, mock, test } from "bun:test";
import type { FileBuffer } from "@/lib/project/buffer";
import type { ProjectInfo, WindowSession } from "@/lib/project/api";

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
		terminalOpen: false,
		disasmOpen: false,
		splitOpen: false,
		splitPath: null,
		terminals: [],
		activeTerminal: 0,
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
			onProject: (project: ProjectInfo) => projects.push(project.root),
			onBuffers: (updater: (current: FileBuffer[]) => FileBuffer[]) => {
				buffers.splice(0, buffers.length, ...updater(buffers));
			},
			onActivePath: (path: string | null) => active.push(path),
		},
	};
}

describe("restoreWindow", () => {
	test("a window whose project was deleted opens without it, says why, and keeps the root", async () => {
		const forWindow = handlers();
		const result = await restoreWindow(
			session({ root: "/p/gone", openFiles: ["/p/gone/a.cpp"] }),
			forWindow.api,
			() => false,
		);

		expect(forWindow.projects).toEqual([]);
		expect(forWindow.buffers).toEqual([]);
		expect(result.notices).toHaveLength(1);
		expect(result.notices[0]).toContain("/p/gone");
		expect(result.notices[0]).toContain("directory does not exist");
		expect(result.failedRoot).toBe("/p/gone");
	});

	test("a live project restores its tabs and the active one", async () => {
		const forWindow = handlers();
		const result = await restoreWindow(session(), forWindow.api, () => false);

		expect(forWindow.projects).toEqual(["/p"]);
		expect(forWindow.buffers.map((buffer) => buffer.path)).toEqual(["/p/a.cpp"]);
		// Clearing first, then the restored tab: the shell must not keep the previous window's tabs.
		expect(forWindow.active).toEqual([null, "/p/a.cpp"]);
		expect(result.notices).toEqual([]);
		expect(result.failedRoot).toBeNull();
	});

	test("a window with no project restores nothing and stays quiet", async () => {
		const forWindow = handlers();
		const result = await restoreWindow(
			session({ root: null, openFiles: [], activeFile: null }),
			forWindow.api,
			() => false,
		);

		expect(forWindow.projects).toEqual([]);
		expect(result.notices).toEqual([]);
		expect(result.failedRoot).toBeNull();
	});
});

/** The two-window case end to end: each entry restores into its own shell. */
describe("two windows restoring together", () => {
	test("each entry opens its own project and its own tab", async () => {
		const first = handlers();
		const second = handlers();
		const one = session({ label: "main", root: "/p/one", openFiles: ["/p/one/a.cpp"] });
		const two = session({ label: "window-2", root: "/p/two", openFiles: ["/p/two/b.cpp"] });

		await restoreWindow(one, first.api, () => false);
		await restoreWindow(two, second.api, () => false);

		expect(first.projects).toEqual(["/p/one"]);
		expect(second.projects).toEqual(["/p/two"]);
		expect(first.buffers.map((buffer) => buffer.path)).toEqual(["/p/one/a.cpp"]);
		expect(second.buffers.map((buffer) => buffer.path)).toEqual(["/p/two/b.cpp"]);
	});
});
