import "@/test/dom";
import { afterEach, describe, expect, mock, test } from "bun:test";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { RefObject } from "react";
import type { FileBuffer } from "@/lib/project/buffer";
import type { Settings, WindowSession } from "@/lib/project/api";
import type { SessionSnapshot } from "@/ui/app/sessionSettings";

const settings: Settings = {
	lastRoot: null,
	openFiles: [],
	activeFile: null,
};

/** Every label the restore revealed: the window was built hidden and this is what shows it. */
const revealed: string[] = [];

const windows: WindowSession[] = [
	{
		label: "main",
		root: "/p",
		openFiles: ["/p/a.rs", "/p/too-big.rs", "/p/b.rs"],
		activeFile: "/p/b.rs",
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
	},
];

mock.module("@/lib/project/api", () => ({
	readSettings: async () => settings,
	readTextFile: async (path: string) => {
		if (path === "/p/too-big.rs") throw new Error("File is too large to open");
		return { text: `text of ${path}`, encoding: "utf8" as const };
	},
	settingsForWrite: (preserved: Record<string, unknown>, known: Settings) => ({
		...preserved,
		...known,
	}),
	writeSettings: async () => {},
	writeWindowSession: async () => {},
	revealWindow: async (label: string) => {
		revealed.push(label);
	},
	currentWindowLabel: () => "main",
	readWindowSession: async (label: string) =>
		windows.find((session) => session.label === label) ?? null,
	openProject: async (root: string) => ({
		root,
		name: "p",
		kind: "cargo",
		buildRoot: root,
		launchConfig: null,
	}),
	rememberRoot: async (root: string) => [root, "/older"],
}));

import { useSessionPersistence } from "@/ui/app/useSessionPersistence";
import { takeRestoredTabs } from "@/ui/terminal/restoredTabs";

function settersOf(buffers: FileBuffer[], notices: string[], splits: unknown[] = []) {
	return {
		onPreferences: () => {},
		onKeybindings: () => {},
		onRailCollapsed: () => {},
		onGitOpen: () => {},
		onTerminalOpen: () => {},
		onDisasmOpen: () => {},
		onPanelOpen: () => {},
		onRecentRoots: (_roots: string[]) => {},
		onRecentFiles: () => {},
		onNewProjectParent: () => {},
		onDockTab: () => {},
		onSplit: (open: boolean, path: string | null) => {
			splits.push({ open, path });
		},
		onRunConfigurations: () => {},
		onRunForms: () => {},
		onProject: () => {},
		onBuffers: (updater: (current: FileBuffer[]) => FileBuffer[]) => {
			buffers.splice(0, buffers.length, ...updater(buffers));
		},
		onActivePath: () => {},
		onNotice: (message: string) => notices.push(message),
	};
}

describe("useSessionPersistence restore", () => {
	afterEach(() => {
		cleanup();
	});

	test("one unreadable tab keeps the rest and names the failure", async () => {
		const buffers: FileBuffer[] = [];
		const notices: string[] = [];
		const snapshotRef = { current: null } as unknown as RefObject<SessionSnapshot>;

		const { result } = renderHook(() =>
			useSessionPersistence({ snapshotRef, setters: settersOf(buffers, notices) }),
		);
		await waitFor(() => expect(result.current.restoredRef.current).toBe(true));

		expect(buffers.map((buffer) => buffer.path)).toEqual(["/p/a.rs", "/p/b.rs"]);
		expect(notices).toEqual(["could not reopen 1 tab: too-big.rs: File is too large to open"]);
		// The window was built hidden, so the restore must have shown it.
		expect(revealed).toContain("main");
	});

	test("a restored project joins the recent roots", async () => {
		const recent: string[][] = [];
		const setters = settersOf([], []);
		setters.onRecentRoots = (roots: string[]) => {
			recent.push(roots);
		};
		const snapshotRef = { current: null } as unknown as RefObject<SessionSnapshot>;

		const { result } = renderHook(() => useSessionPersistence({ snapshotRef, setters }));
		await waitFor(() => expect(result.current.restoredRef.current).toBe(true));

		// The launch-time read lands first; the restored open must then put the project on top.
		expect(recent.at(-1)).toEqual(["/p", "/older"]);
	});

	test("the split is put back and the terminal tabs wait for the panel that draws them", async () => {
		const base = windows[0];
		if (base === undefined) throw new Error("the fixture window is missing");
		windows[0] = {
			...base,
			openFiles: ["/p/a.rs", "/p/b.rs"],
			splitOpen: true,
			splitPath: "/p/b.rs",
			terminals: [
				{ title: "build", cwd: "/p" },
				{ title: null, cwd: "/p/src" },
			],
			activeTerminal: 1,
		};
		const buffers: FileBuffer[] = [];
		const splits: { open: boolean; path: string | null }[] = [];
		const snapshotRef = { current: null } as unknown as RefObject<SessionSnapshot>;

		const { result } = renderHook(() =>
			useSessionPersistence({
				snapshotRef,
				setters: settersOf(buffers, [], splits),
			}),
		);
		await waitFor(() => expect(result.current.restoring).toBe(false));
		windows[0] = base;

		expect(splits).toEqual([{ open: true, path: "/p/b.rs" }]);
		expect(takeRestoredTabs("main")).toEqual({
			tabs: [
				{ title: "build", cwd: "/p" },
				{ title: null, cwd: "/p/src" },
			],
			active: 1,
		});
	});
});
