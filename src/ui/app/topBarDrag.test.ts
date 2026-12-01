import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const REPO_ROOT = join(import.meta.dir, "../../..");
const CAPABILITIES = "src-tauri/capabilities/default.json";
const CONF = "src-tauri/tauri.conf.json";
const TOP_BAR = "src/ui/app/TopBar.tsx";

function readSource(relativePath: string): string {
	try {
		return readFileSync(join(REPO_ROOT, relativePath), "utf8");
	} catch (error) {
		throw new Error(`drag test cannot read ${relativePath}: ${String(error)}`);
	}
}

/**
 * The title bar is webview content over an overlay window, so the only thing that can move the
 * window is Tauri's drag-region script, which invokes `plugin:window|start_dragging`. Tauri
 * refuses an unlisted command at runtime with `not allowed by ACL`, so a missing permission is a
 * title bar that does nothing and a rejection on every drag.
 *
 * `core:default` covers the double-click half (`allow-internal-toggle-maximize`) but not this one,
 * the same shape as the updater's separate download and install grants.
 */
describe("title bar drag capability", () => {
	test("the overlay title bar is a drag region", () => {
		expect(readSource(TOP_BAR)).toContain("data-tauri-drag-region");
	});

	test("the overlay title bar is why the drag region exists", () => {
		const window = JSON.parse(readSource(CONF)).app.windows[0];
		expect(window.titleBarStyle).toBe("Overlay");
	});

	test("start_dragging is allowed for the windows that carry the bar", () => {
		const capability = JSON.parse(readSource(CAPABILITIES));
		expect(capability.windows).toContain("main");
		expect(capability.permissions).toContain("core:window:allow-start-dragging");
	});
});
