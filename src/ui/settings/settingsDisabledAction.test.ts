import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../../..");
const CHROME = readFileSync(join(ROOT, "src/ui/settings/settings/3-panel-chrome.css"), "utf8");

/** The body of the rule that contains a selector. */
function ruleBody(source: string, selector: string): string {
	const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const at = source.search(new RegExp(escaped));
	const open = at === -1 ? -1 : source.indexOf("{", at);
	const close = open === -1 ? -1 : source.indexOf("}", open);
	return open === -1 || close === -1 ? "" : source.slice(open + 1, close);
}

/**
 * The audit found IMPORT and CLEAR PROJECT SETTINGS disabled yet keeping the enabled border and a
 * background lighter than a field's, so with only the label dimmed a disabled action looked like the
 * more prominent button on the page.
 */
describe("a disabled settings action", () => {
	const disabled = ruleBody(CHROME, ".settings-body .button:disabled");

	test("recedes to the field surface instead of the enabled rail", () => {
		expect(disabled).toContain("background: var(--bg)");
		expect(disabled).not.toContain("var(--rail)");
	});

	test("says it cannot be pressed", () => {
		expect(disabled).toContain("cursor: default");
		expect(disabled).toContain("color: var(--muted)");
	});
});
