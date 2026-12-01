import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, test } from "bun:test";
import { SHORTCUT_GROUPS } from "@/lib/consts/app";
import { isSplitChord } from "@/ui/app/useSplitKey";

const REPO_ROOT = join(import.meta.dir, "../../..");
const SRC_ROOT = join(REPO_ROOT, "src");

/**
 * A TS string literal holding one backtick.
 *
 * Written through a char code so this file does not itself contain the thing it forbids.
 */
const BACKTICK_LITERAL = `"${String.fromCharCode(96)}"`;

/** Source files under `src`, tests excluded: a test may name a chord it is proving is gone. */
function sourceFiles(dir: string): string[] {
	const found: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) found.push(...sourceFiles(path));
		else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) found.push(path);
	}
	return found;
}

/** Every file that installs a window keydown listener: those are the in-app key handlers. */
function keyHandlerFiles(): { path: string; source: string }[] {
	return sourceFiles(SRC_ROOT)
		.map((path) => ({ path: relative(REPO_ROOT, path), source: readFileSync(path, "utf8") }))
		.filter((file) => file.source.includes('addEventListener("keydown"'));
}

describe("the Cmd+` chord", () => {
	const chord = {
		key: String.fromCharCode(96),
		metaKey: true,
		ctrlKey: false,
		altKey: false,
		shiftKey: false,
	};

	test("no in-app key handler claims it, so macOS can cycle this app's windows", () => {
		const handlers = keyHandlerFiles();
		// Guard the scan: an empty list would let the check pass for free.
		expect(handlers.length).toBeGreaterThan(10);
		expect(handlers.filter((file) => file.source.includes(BACKTICK_LITERAL))).toEqual([]);
	});

	test("no shortcut sheet row advertises it", () => {
		const rows = SHORTCUT_GROUPS.flatMap((group) => group.entries).filter((entry) =>
			entry.keys.some((key) => key.length === 1 && key.charCodeAt(0) === 96),
		);
		expect(rows.map((row) => row.action)).toEqual([]);
	});

	test("no editor keymap binds it", () => {
		const claimed = sourceFiles(join(SRC_ROOT, "ui/editor")).filter((path) =>
			/key: "[^"]*`/.test(readFileSync(path, "utf8")),
		);
		expect(claimed).toEqual([]);
	});

	test("Split editor right is on Cmd+\\ instead, a chord nothing else owns", () => {
		expect(isSplitChord(chord)).toBe(false);
		expect(isSplitChord({ ...chord, key: "\\" })).toBe(true);
		expect(isSplitChord({ ...chord, key: "\\", altKey: true })).toBe(false);
		expect(isSplitChord({ ...chord, key: "\\", shiftKey: true })).toBe(false);
		const row = SHORTCUT_GROUPS.flatMap((group) => group.entries).find(
			(entry) => entry.action === "Split editor right",
		);
		expect(row?.keys).toEqual(["Cmd", "\\"]);
		expect(row?.menu).toBeUndefined();
	});
});
