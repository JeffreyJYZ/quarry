import { describe, expect, test } from "bun:test";
import type { WindowSession } from "@/lib/project/api";
import { DEFAULT_PREFERENCES } from "@/lib/consts/settings";
import { defaultKeybindings } from "@/lib/keybindings/model";
import { settingsFromSnapshot, type SessionSnapshot } from "@/ui/app/sessionSettings";
import { windowSessionFrom } from "@/ui/app/windowSession";

function snapshot(): SessionSnapshot {
	return {
		project: {
			root: "/p",
			openedRoot: "/p",
			name: "p",
			kind: "cmake",
			buildRoot: "/p",
			launchConfig: null,
		},
		buffers: [
			{ path: "/p/a.cpp", name: "a.cpp", text: "one", loaded: "one" },
			{ path: "/p/b.cpp", name: "b.cpp", text: "two", loaded: "two" },
		],
		activePath: "/p/b.cpp",
		railCollapsed: true,
		gitOpen: true,
		terminalOpen: false,
		disasmOpen: false,
		splitOpen: false,
		splitPath: null,
		terminals: [],
		activeTerminal: 0,
		panelOpen: false,
		dockTab: "run",
		runConfigurations: [{ name: "app", program: "/p/app", args: "", cwd: "/p", env: [] }],
		runForms: [{ root: "/p", program: "/p/custom", args: "", cwd: "/p", env: [] }],
		preferences: DEFAULT_PREFERENCES,
		keybindings: defaultKeybindings(),
		recentFiles: ["/p/a.cpp"],
		newProjectParent: "/Users/jyz/dev",
	};
}

describe("settingsFromSnapshot", () => {
	test("writes every user-wide field the launch would restore", () => {
		const settings = settingsFromSnapshot(snapshot());
		expect(settings.runConfigurations).toEqual([
			{ name: "app", program: "/p/app", args: "", cwd: "/p", env: [] },
		]);
		expect(settings.runForms).toEqual([
			{ root: "/p", program: "/p/custom", args: "", cwd: "/p", env: [] },
		]);
		expect(settings.preferences).toEqual(DEFAULT_PREFERENCES);
		expect(settings.recentFiles).toEqual(["/p/a.cpp"]);
		expect(settings.newProjectParent).toBe("/Users/jyz/dev");
	});

	test("writes only the rebindings, so restoring defaults clears the block", () => {
		expect(settingsFromSnapshot(snapshot()).keybindings).toEqual({});
		const rebound = snapshot();
		rebound.keybindings = { ...defaultKeybindings(), "Go to line": "Cmd+Alt+L" };
		expect(settingsFromSnapshot(rebound).keybindings).toEqual({ "Go to line": "Cmd+Alt+L" });
	});

	// The split that removes the bug: a window's own project, tabs and panels are one window's, so
	// they must never reach the file every window shares.
	test("leaves the window's own state to the window entry", () => {
		const settings = settingsFromSnapshot(snapshot());
		const keys = Object.keys(settings);
		for (const field of [
			"lastRoot",
			"openFiles",
			"activeFile",
			"railCollapsed",
			"gitOpen",
			"dockTab",
			"dockExpanded",
		]) {
			expect(keys, `${field} belongs to one window`).not.toContain(field);
		}
	});
});

describe("windowSessionFrom", () => {
	test("carries this window's project, tabs, panels and geometry", () => {
		const session = windowSessionFrom(snapshot(), "window-2", "/p", {
			x: 10,
			y: 20,
			width: 1200,
			height: 800,
			maximized: false,
		});

		expect(session).toEqual({
			label: "window-2",
			root: "/p",
			openFiles: ["/p/a.cpp", "/p/b.cpp"],
			activeFile: "/p/b.cpp",
			railCollapsed: true,
			gitOpen: true,
			terminalOpen: false,
			disasmOpen: false,
			splitOpen: false,
			splitPath: null,
			terminals: [],
			activeTerminal: 0,
			dockExpanded: false,
			dockTab: "run",
			geometry: { x: 10, y: 20, width: 1200, height: 800, maximized: false },
		});
	});

	// The guard that would have caught the original bug: a field a restore applies but a write drops
	// stays on the first window's copy forever, so the second window comes back without it.
	const CHANGES: Record<string, (next: SessionSnapshot) => void> = {
		openFiles: (next) => {
			next.buffers = [{ path: "/p/c.cpp", name: "c.cpp", text: "", loaded: "" }];
		},
		activeFile: (next) => {
			next.activePath = "/p/a.cpp";
		},
		railCollapsed: (next) => {
			next.railCollapsed = false;
		},
		gitOpen: (next) => {
			next.gitOpen = false;
		},
		dockExpanded: (next) => {
			next.panelOpen = null;
		},
		dockTab: (next) => {
			next.dockTab = "problems";
		},
		splitOpen: (next) => {
			next.splitOpen = true;
			next.splitPath = "/p/b.cpp";
		},
		terminals: (next) => {
			next.terminals = [
				{ title: "build", cwd: "/p" },
				{ title: null, cwd: "/p/src" },
			];
			next.activeTerminal = 1;
		},
	};

	test("every window field a restore applies reaches the entry", () => {
		const base = windowSessionFrom(snapshot(), "main", "/p", null);
		for (const [field, change] of Object.entries(CHANGES)) {
			const next = snapshot();
			change(next);
			expect(
				windowSessionFrom(next, "main", "/p", null),
				`${field} is restored but never written`,
			).not.toEqual(base);
		}
	});

	test("the root is passed in, so a project that would not open keeps its own", () => {
		expect(windowSessionFrom(snapshot(), "main", "/p/gone", null).root).toBe("/p/gone");
		expect(windowSessionFrom(snapshot(), "main", null, null).root).toBeNull();
	});

	test("two windows on different projects produce distinct entries", () => {
		const first = windowSessionFrom(snapshot(), "main", "/p", null);
		const second: WindowSession = windowSessionFrom(snapshot(), "window-2", "/other", null);

		expect(first.label).not.toBe(second.label);
		expect(first.root).not.toBe(second.root);
	});
});
