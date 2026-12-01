import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";
import { SHORTCUT_GROUPS } from "@/lib/consts/app";
import { buildCommands, type CommandContext } from "@/ui/app/commands";

const REPO_ROOT = join(import.meta.dir, "../../..");
const KEYMAP = "src/ui/app/useClionKeymap.ts";
const WIDGET = "src/ui/app/RunDebugWidget.tsx";

const noop = () => {};

/** The shell's no-op context: nothing open, nothing running, every action a stub. */
const IDLE_CONTEXT: CommandContext = {
	root: null,
	activePath: null,
	cursor: null,
	building: false,
	formatting: false,
	running: null,
	debugging: false,
	panelExpanded: false,
	openProject: noop,
	build: noop,
	run: noop,
	debug: noop,
	stop: noop,
	save: noop,
	saveAll: noop,
	format: noop,
	nextBookmark: noop,
	previousBookmark: noop,
	bookmarkCount: 0,
	runToCursor: noop,
	showDebugger: noop,
	showTodos: noop,
	showDisassembly: noop,
	toggleGit: noop,
	openSearch: noop,
	toggleRail: noop,
	toggleDock: noop,
	toggleTerminal: noop,
	toggleSplit: noop,
	revealFile: noop,
	openQuick: noop,
	openStructure: noop,
	openShortcuts: noop,
	workspaceSymbol: noop,
	gotoImplementation: noop,
	gotoTypeDefinition: noop,
	quickDoc: noop,
	refreshGit: noop,
	restartLsp: noop,
	openNotes: noop,
	toggleBlame: noop,
	newProject: noop,
	newWindow: noop,
	checkUpdates: noop,
};

/** Read a repo file, failing the test with its name instead of an opaque fs error. */
function readSource(relativePath: string): string {
	try {
		return readFileSync(join(REPO_ROOT, relativePath), "utf8");
	} catch (error) {
		throw new Error(`stop shortcut test cannot read ${relativePath}: ${String(error)}`);
	}
}

/** The chord the keymap really answers: the one condition that guards the Stop action. */
function boundStopChord(): string {
	const source = readSource(KEYMAP);
	const guard = source.match(/if \((\w+) && event\.key === "F2"\)/);
	if (guard === null) throw new Error(`no F2 guard in ${KEYMAP}`);
	const modifiers = guard[1] === "ctrlOnly" ? "Ctrl+F2" : "unknown";
	if (modifiers === "unknown") throw new Error(`unexpected F2 modifier variable ${guard[1]}`);
	return modifiers;
}

describe("the Stop chord is advertised once, and correctly", () => {
	test("every surface names the chord the keymap binds", () => {
		const bound = boundStopChord();
		const command = buildCommands(IDLE_CONTEXT).find((entry) => entry.id === "stop-run");
		const sheet = SHORTCUT_GROUPS.flatMap((group) => group.entries).find(
			(entry) => entry.action === "Stop",
		);
		expect(command?.hint).toBe(bound);
		expect(sheet?.keys.join("+")).toBe(bound);
	});

	test("the title bar's Stop button names the same chord", () => {
		const widget = readSource(WIDGET);
		const title = widget.match(/title="Stop \(([^)]+)\)"/);
		expect(title?.[1]).toBe(boundStopChord());
	});
});
