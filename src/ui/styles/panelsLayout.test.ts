import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../../..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

const MEMORY_CSS = read("src/ui/debug/memory/memory/1-part-1.css");
const MEMORY_FIELDS = read("src/ui/debug/memory/AddressFields.tsx");
const DOCKS = read("src/ui/styles/16-cm-rename-bar/1-cm-rename-bar.css");
const SEARCH = read("src/ui/search/search.css");
const SEARCH_HEAD = read("src/ui/styles/7-problems-body.css");
const TERMINAL = read("src/ui/terminal/terminal.css");
const RUN_INPUT = read("src/ui/styles/run-log/3-run-input.css");
const RUN_LOG = read("src/ui/styles/run-log/1-part-1.css");

/** The rule that contains a selector; a comma-separated selector list shares one body. */
function ruleBody(source: string, selector: string): string {
	const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const at = source.search(new RegExp(escaped));
	const open = at === -1 ? -1 : source.indexOf("{", at);
	const close = open === -1 ? -1 : source.indexOf("}", open);
	return open === -1 || close === -1 ? "" : source.slice(open + 1, close);
}

function pixels(body: string, property: string): number {
	const match = body.match(new RegExp(`${property}:\\s*(\\d+(?:\\.\\d+)?)px`));
	return match === null ? 0 : Number(match[1]);
}

/**
 * Layout facts the headless audit saw but pixels cannot pin in a unit test: the widths, insets and
 * wrap rules that make each panel legible. Each assertion names the measurement it stands for.
 */
describe("panel layout contracts", () => {
	test("the memory address field fits its own placeholder", () => {
		const placeholder = MEMORY_FIELDS.match(/placeholder="([^"]+)"/)?.[1] ?? "";
		expect(placeholder).toBe("0x1f00, &var or an expression");
		const shared = ruleBody(MEMORY_CSS, ".memory-input");
		const width = pixels(ruleBody(MEMORY_CSS, ".memory-input {"), "width");
		const padding = Number(shared.match(/padding:\s*0\s+(\d+(?:\.\d+)?)px/)?.[1] ?? 0);
		const fontSize = pixels(shared, "font-size");
		// ui-monospace advances about 0.6em; the border box also carries two 1px borders.
		const needed = placeholder.length * fontSize * 0.6 + padding * 2 + 2;
		expect(width).toBeGreaterThanOrEqual(needed);
	});

	test("the result filter chips never wrap", () => {
		const chip = ruleBody(DOCKS, ".dock-seg {");
		expect(chip).toContain("flex: 0 0 auto");
		expect(chip).toContain("white-space: nowrap");
	});

	test("the replace row starts at the same inset as the query row", () => {
		const replace = ruleBody(SEARCH, ".search-replace-row");
		const query = ruleBody(SEARCH_HEAD, ".search-head");
		const inset = (body: string) => body.match(/padding:\s*0\s+(\d+)px/)?.[1];
		expect(inset(replace)).toBe(inset(query));
		expect(inset(replace)).toBe("12");
	});

	test("icon-only terminal actions use the text token", () => {
		const button = ruleBody(TERMINAL, ".terminal-icon-btn {");
		expect(button).toContain("var(--text)");
		expect(button).not.toContain("color: var(--muted)");
	});

	test("an idle run input reads as a status line, not a bordered field", () => {
		const row = ruleBody(RUN_INPUT, ".run-log-input.idle {");
		const field = ruleBody(RUN_INPUT, ".run-log-input.idle .run-log-input-field {");
		expect(row).toContain("border-top: 0");
		expect(field).toContain("border: 0");
		expect(field).toContain("background: none");
	});

	test("Configure can sit in the log action row", () => {
		expect(ruleBody(RUN_LOG, ".run-log-actions .run-configure.active")).toContain(
			"var(--text)",
		);
	});
});
