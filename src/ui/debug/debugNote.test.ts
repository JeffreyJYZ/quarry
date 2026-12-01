import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../../..");
const SECTION = readFileSync(join(ROOT, "src/ui/styles/9-debug-section.css"), "utf8");

/** The body of the rule that contains a selector. */
function ruleBody(source: string, selector: string): string {
	const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const at = source.search(new RegExp(escaped));
	const open = at === -1 ? -1 : source.indexOf("{", at);
	const close = open === -1 ? -1 : source.indexOf("}", open);
	return open === -1 || close === -1 ? "" : source.slice(open + 1, close);
}

/**
 * The audit found the longest empty-state sentences ending in an ellipsis with no title behind it,
 * so the rest of the sentence was unreachable: the pane neither wrapped nor offered a hover text.
 */
describe("debugger hint sentences", () => {
	const note = ruleBody(SECTION, ".debug-note");

	test("a hint wraps instead of ending in an ellipsis", () => {
		expect(note).not.toMatch(/nowrap|text-overflow|ellipsis/);
		expect(note).toContain("white-space: normal");
	});

	test("a long unbroken token still breaks rather than overflow", () => {
		expect(note).toContain("overflow-wrap: anywhere");
	});
});
