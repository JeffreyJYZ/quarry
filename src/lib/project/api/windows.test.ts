import { beforeEach, describe, expect, mock, test } from "bun:test";

/** Every `invoke` the wrappers made, so the command names can be asserted rather than assumed. */
const calls: { command: string; args: unknown }[] = [];

// Spread the real modules: the api index also pulls in modules that reach the Tauri runtime at load
// time, so a stub holding only `invoke` fails the import graph.
const core = await import("@tauri-apps/api/core");
const windowModule = await import("@tauri-apps/api/window");
mock.module("@tauri-apps/api/core", () => ({
	...core,
	invoke: (command: string, args?: unknown) => {
		calls.push({ command, args });
		return Promise.resolve("window-2");
	},
}));
mock.module("@tauri-apps/api/window", () => ({
	...windowModule,
	getCurrentWindow: () => ({ label: "window-2" }),
}));

import {
	currentWindowLabel,
	forgetWindowSession,
	MAIN_WINDOW_LABEL,
	newWindow,
	readWindowSession,
	readWindowSessions,
	writeWindowSession,
} from "@/lib/project/api/windows";
import type { WindowSession } from "@/lib/project/api/windows";

const session: WindowSession = {
	label: "window-2",
	root: "/p",
	openFiles: [],
	activeFile: null,
	railCollapsed: false,
	gitOpen: false,
	dockExpanded: null,
	dockTab: "problems",
	geometry: null,
};

describe("window session wrappers", () => {
	beforeEach(() => {
		calls.length = 0;
	});

	test("this window's label comes from the live window", () => {
		expect(currentWindowLabel()).toBe("window-2");
	});

	test("the conf's window is named main, which a legacy file is restored into", () => {
		expect(MAIN_WINDOW_LABEL).toBe("main");
	});

	test("a new window still invokes new_window", async () => {
		expect(await newWindow()).toBe("window-2");
		expect(calls.map((call) => call.command)).toEqual(["new_window"]);
	});

	test("the set, one entry and a save each invoke their own command", async () => {
		await readWindowSessions();
		await readWindowSession("window-2");
		await writeWindowSession(session);
		await forgetWindowSession("window-2");

		expect(calls).toEqual([
			{ command: "read_window_sessions", args: undefined },
			{ command: "read_window_session", args: { label: "window-2" } },
			{ command: "write_window_session", args: { session } },
			{ command: "forget_window_session", args: { label: "window-2" } },
		]);
	});

	test("is exported from the api index the shell imports", async () => {
		const api = await import("@/lib/project/api");
		expect(typeof api.readWindowSessions).toBe("function");
		expect(typeof api.writeWindowSession).toBe("function");
		expect(typeof api.forgetWindowSession).toBe("function");
	});
});
