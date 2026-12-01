import { describe, expect, test } from "bun:test";
import type { WindowSession } from "@/lib/project/api";
import { emptyRestore, windowSessionFrom } from "@/ui/app/windowSession";
import type { SessionSnapshot } from "@/ui/app/sessionSettings";
import { DEFAULT_PREFERENCES } from "@/lib/consts/settings";
import { defaultKeybindings } from "@/lib/keybindings/model";

function snapshot(root: string, file: string): SessionSnapshot {
	return {
		project: {
			root,
			openedRoot: root,
			name: root.split("/").pop() ?? root,
			kind: "cmake",
			buildRoot: root,
			launchConfig: null,
		},
		buffers: [{ path: file, name: file.split("/").pop() ?? file, text: "x", loaded: "x" }],
		activePath: file,
		railCollapsed: false,
		gitOpen: false,
		terminalOpen: false,
		disasmOpen: false,
		splitOpen: false,
		splitPath: null,
		terminals: [],
		activeTerminal: 0,
		panelOpen: null,
		dockTab: "problems",
		runConfigurations: [],
		runForms: [],
		preferences: DEFAULT_PREFERENCES,
		keybindings: defaultKeybindings(),
		recentFiles: [],
		newProjectParent: "",
	};
}

describe("the persisted window set", () => {
	test("two windows with different projects persist as two distinct entries", () => {
		const first = windowSessionFrom(snapshot("/p/one", "/p/one/a.cpp"), "main", "/p/one", null);
		const second = windowSessionFrom(
			snapshot("/p/two", "/p/two/b.cpp"),
			"window-2",
			"/p/two",
			null,
		);
		const set: WindowSession[] = [first, second];

		expect(set.map((entry) => entry.label)).toEqual(["main", "window-2"]);
		expect(set.map((entry) => entry.root)).toEqual(["/p/one", "/p/two"]);
		expect(set.map((entry) => entry.openFiles[0])).toEqual(["/p/one/a.cpp", "/p/two/b.cpp"]);
		// The whole point: the second window's entry is not the first one with a different label.
		expect(first).not.toEqual(second);
	});

	test("a window that never recorded itself opens empty, not with another window's project", () => {
		const restore = emptyRestore();

		expect(restore.root).toBeNull();
		expect(restore.openFiles).toEqual([]);
		expect(restore.activeFile).toBeNull();
	});
});
