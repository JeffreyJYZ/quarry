import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../../..");
const SEARCH = readFileSync(join(ROOT, "src/ui/settings/settings/search.css"), "utf8");

/** The body of the rule that contains a selector; a comma-separated list shares one body. */
function ruleBody(source: string, selector: string): string {
	const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const at = source.search(new RegExp(escaped));
	const open = at === -1 ? -1 : source.indexOf("{", at);
	const close = open === -1 ? -1 : source.indexOf("}", open);
	return open === -1 || close === -1 ? "" : source.slice(open + 1, close);
}

/**
 * The audit measured Chrome's default placeholder grey at 3.62:1 on the field and 3.25:1 on the
 * panel, while the search box on the same page painted the muted token — one page, two hint colours,
 * and the darker off-token one carrying the longest instructions.
 */
describe("settings field placeholders", () => {
	const hint = ruleBody(SEARCH, ".settings-text::placeholder");

	test("a text field's hint paints the muted token", () => {
		expect(hint).toContain("var(--muted)");
		expect(hint).toContain("0.7");
	});

	test("the textarea and the search box take the same hint colour", () => {
		expect(ruleBody(SEARCH, ".settings-textarea::placeholder")).toBe(hint);
		expect(ruleBody(SEARCH, ".settings-search::placeholder")).toBe(hint);
	});
});
