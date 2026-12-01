import { describe, expect, test } from "bun:test";
import type { WindowSession } from "@/lib/project/api";
import { DEFAULT_PREFERENCES } from "@/lib/consts/settings";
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
		panelOpen: false,
		dockTab: "run",
		runConfigurations: [{ name: "app", program: "/p/app", args: "", cwd: "/p", env: [] }],
		runForms: [{ root: "/p", program: "/p/custom", args: "", cwd: "/p", env: [] }],
		preferences: DEFAULT_PREFERENCES,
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

	// The split that removes the bug: a window's own project, tabs and panels are one window's, so
	// they must never reach the file every window shares.
	test("leaves the window's own state to the window entry", () => {
		const settings = settingsFromSnapshot(snapshot());
		for (const field of [
			"lastRoot",
			"openFiles",
			"activeFile",
			"railCollapsed",
			"gitOpen",
			"dockTab",
			"dockExpanded",
		]) {
			expect(Object.keys(settings), `${field} belongs to one window`).not.toContain(field);
		}
	});

	test("no project open clears the legacy root instead of writing a stale one", () => {
		expect(settingsFromSnapshot({ ...snapshot(), project: null }).lastRoot).toBeUndefined();
	});
});

describe("windowSessionFrom", () => {
	test("carries this window's project, tabs, panels and geometry", () => {
		const session = windowSessionFrom(snapshot(), "window-2", {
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
			dockExpanded: false,
			dockTab: "run",
			geometry: { x: 10, y: 20, width: 1200, height: 800, maximized: false },
		});
	});

	// The guard that would have caught the original bug: a field a restore applies but a write drops
	// stays on the first window's copy forever, so the second window comes back without it.
	const CHANGES: Record<keyof WindowSession, (next: SessionSnapshot) => void> = {
		label: () => {},
		root: (next) => {
			next.project = { ...next.project!, root: "/other" };
		},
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
		geometry: () => {},
	};

	test("every window field a restore applies reaches the entry", () => {
		const base = windowSessionFrom(snapshot(), "main", null);
		for (const [field, change] of Object.entries(CHANGES)) {
			// `label` and `geometry` are passed in rather than read from the snapshot, so they are
			// held to their own assertion below instead of a snapshot change.
			if (field === "label" || field === "geometry") continue;
			const next = snapshot();
			change(next);
			expect(
				windowSessionFrom(next, "main", null),
				`${field} is restored but never written`,
			).not.toEqual(base);
		}
		expect(windowSessionFrom(snapshot(), "window-3", null).label).toBe("window-3");
		expect(windowSessionFrom(snapshot(), "main", null).geometry).toBeNull();
	});

	test("a window with no project writes no root, so it restores empty", () => {
		expect(
			windowSessionFrom({ ...snapshot(), project: null }, "window-3", null).root,
		).toBeNull();
	});
});
