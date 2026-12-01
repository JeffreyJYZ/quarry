import "@/test/dom";
import { afterEach, describe, expect, mock, test } from "bun:test";
import { cleanup, fireEvent, renderHook } from "@testing-library/react";
import { SHORTCUT_GROUPS } from "@/lib/consts/app";
import { type ClionKeymapContext, useClionKeymap } from "@/ui/app/useClionKeymap";

/**
 * Cmd+Shift+O is CLion's Go to File chord, and Cmd+P is the menu's own file picker chord.
 *
 * Both land on the one quick-open overlay on purpose: CLion splits GotoClass (Cmd+O), GotoSymbol
 * (Cmd+Alt+O) and GotoFile (Cmd+Shift+O) and quarry reuses the existing picker instead of building a
 * second list, while Cmd+P stays the convention the menu accelerator advertises. An alias, not a
 * duplicate that needs one side deleted.
 */
function keymap() {
	const setQuickOpenOpen = mock((_open: boolean) => {});
	const context: ClionKeymapContext = {
		root: "/tmp/project",
		activePath: "/tmp/project/main.rs",
		cursor: { line: 0, character: 0 },
		running: null,
		debug: {
			status: "idle",
			step: mock(() => {}),
			continueRun: mock(() => {}),
			launch: mock(() => {}),
		},
		run: mock(() => {}),
		debugNow: mock(() => {}),
		stop: mock(() => {}),
		toggleBreakpoint: mock(() => {}),
		organizeImports: mock(() => {}),
		openRunPanel: mock(() => {}),
		showDebugger: mock(() => {}),
		setGotoMode: mock((_mode: "class" | "symbol" | "recent") => {}),
		setGenerateOpen: mock((_open: boolean) => {}),
		setQuickOpenOpen,
		setRailCollapsed: mock((_updater: (current: boolean) => boolean) => {}),
		setTerminalOpen: mock((_updater: (current: boolean) => boolean) => {}),
		setSettingsOpen: mock((_open: boolean) => {}),
		setSettingsTab: mock((_tab: "user" | "project") => {}),
		gotoImplementation: mock(() => {}),
		gotoTypeDefinition: mock(() => {}),
		quickDoc: mock(() => {}),
	};
	renderHook(() => useClionKeymap(context));
	return { context, setQuickOpenOpen };
}

afterEach(() => {
	cleanup();
	document.body.replaceChildren();
});

describe("quick open keeps both chords", () => {
	test("Cmd+Shift+O is CLion's Go to File and opens the picker", () => {
		const keys = keymap();

		fireEvent.keyDown(window, { key: "O", metaKey: true, shiftKey: true });

		expect(keys.setQuickOpenOpen).toHaveBeenCalledWith(true);
	});

	test("Cmd+Shift+O is not the class list, which stays on Cmd+O", () => {
		const keys = keymap();

		fireEvent.keyDown(window, { key: "O", metaKey: true, shiftKey: true });

		expect(keys.context.setGotoMode).not.toHaveBeenCalled();
	});
});

describe("the sheet says the second chord is an alias", () => {
	const entries = SHORTCUT_GROUPS.flatMap((group) => group.entries);

	test("Cmd+Shift+O is listed beside Cmd+P and carries its reason", () => {
		const alias = entries.find((entry) => entry.keys.join("+") === "Cmd+Shift+O");
		expect(alias?.action).toBe("Quick open by file name");
		expect(alias?.note).toContain("alias");
		// The native menu does not own this chord, so it must not claim to.
		expect(alias?.menu).toBeUndefined();
	});

	test("Cmd+P keeps its menu marker and the picker's name", () => {
		const entry = entries.find((candidate) => candidate.keys.join("+") === "Cmd+P");
		expect(entry?.action).toBe("Quick open by file name");
		expect(entry?.menu).toBe(true);
	});
});
