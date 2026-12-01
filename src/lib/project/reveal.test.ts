import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

const REPO_ROOT = join(import.meta.dir, "../../..");
const CAPABILITIES = "src-tauri/capabilities/default.json";
const REVEAL = "src/lib/project/reveal.ts";

/**
 * Tauri refuses a plugin command the capability does not list, and only at runtime: the menu item
 * would look right and do nothing when clicked.
 */
describe("opener capabilities", () => {
	test("revealing a path in the file manager is allowed", () => {
		const source = readFileSync(join(REPO_ROOT, REVEAL), "utf8");
		// A renamed API would otherwise silence this test instead of failing it.
		expect(source).toContain("revealItemInDir");

		const permissions: string[] = JSON.parse(
			readFileSync(join(REPO_ROOT, CAPABILITIES), "utf8"),
		).permissions;
		expect(permissions).toContain("opener:allow-reveal-item-in-dir");
	});
});
