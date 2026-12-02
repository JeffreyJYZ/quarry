import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../../..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

const PALETTE = read("src/ui/structure/StructurePalette.tsx");
const LIST = read("src/ui/structure/StructureList.tsx");
const GOTO_CSS = read("src/ui/goto/goto.css");

/**
 * File Structure borrows the goto palette's geometry. Both dialogs are lazy chunks, so a stylesheet
 * imported only by Goto arrives too late for a first open of this one: the panel renders as a plain
 * block at the bottom of the window. Pin the dependency, not the pixels.
 */
describe("File Structure stylesheet", () => {
	test("imports the geometry it renders with", () => {
		expect(PALETTE).toMatch(/import\s+"@\/ui\/goto\/goto\.css"/);
	});

	test("every goto class the dialog renders is defined by a sheet it imports", () => {
		const used = new Set<string>();
		for (const source of [PALETTE, LIST]) {
			for (const match of source.matchAll(/className="([^"]+)"/g)) {
				for (const name of match[1]?.split(/\s+/) ?? []) {
					if (name.startsWith("goto-")) used.add(name);
				}
			}
		}
		expect(used.size).toBeGreaterThan(4);
		for (const name of used) {
			expect(GOTO_CSS).toContain(`.${name}`);
		}
	});
});
