import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { currentWindowLabel, MAIN_WINDOW_LABEL } from "@/lib/project/api/windows";

/** The wrapper source, which is the one place a command name is spelled. */
const source = readFileSync(join(import.meta.dir, "windows.ts"), "utf8");

/** Every `invoke("name")` in the wrapper, in file order. */
function invokedCommands(): string[] {
	return [...source.matchAll(/invoke(?:<[^>]*>)?\(\s*"([a-z0-9_]+)"/g)].flatMap((match) =>
		match[1] === undefined ? [] : [match[1]],
	);
}

describe("window session wrappers", () => {
	// Outside Tauri — a plain browser, a unit test — there is no live window to ask, and the conf's
	// label is the honest answer: one window is exactly what exists there.
	test("this window's label falls back to the conf's label outside Tauri", () => {
		expect(currentWindowLabel()).toBe(MAIN_WINDOW_LABEL);
	});

	test("the conf's window is named main, which a legacy file is restored into", () => {
		expect(MAIN_WINDOW_LABEL).toBe("main");
	});

	test("the wrappers invoke the window-session commands, new_window and the reveal", () => {
		expect(invokedCommands()).toEqual([
			"new_window",
			"read_window_sessions",
			"read_window_session",
			"write_window_session",
			"forget_window_session",
			// A restored window is built hidden; this is what puts it on screen.
			"reveal_window",
		]);
	});

	test("the reveal passes the label, so a window never shows another", () => {
		expect(source).toContain('invoke<void>("reveal_window", { label })');
	});

	// The arguments are what the Rust side deserialises, so the shape is pinned by name rather than
	// left to a reviewer noticing that `label` became `root`.
	test("the label is passed as label and the entry as session", () => {
		expect(source).toContain('invoke<WindowSession | null>("read_window_session", { label })');
		expect(source).toContain('invoke<void>("write_window_session", { session })');
		expect(source).toContain('invoke<void>("forget_window_session", { label })');
	});

	test("is exported from the api index the shell imports", async () => {
		const api = await import("@/lib/project/api");
		expect(typeof api.readWindowSessions).toBe("function");
		expect(typeof api.writeWindowSession).toBe("function");
		expect(typeof api.forgetWindowSession).toBe("function");
		expect(typeof api.currentWindowLabel).toBe("function");
	});
});
