import { describe, expect, test } from "bun:test";
import { DEFAULT_PREFERENCES, type Preferences } from "@/lib/settings/model";
import { panelSizeLine, panelSizesAtDefaults } from "@/ui/settings/ShellSections";

/**
 * The audit found the row printing "240 · 260 · 180 · 380" with no legend while the hint below it
 * restated the same four numbers with their labels, so the values had to be guessed from the line
 * that duplicated them.
 */
describe("panel sizes hint", () => {
	test("every number carries the pane it sizes", () => {
		const line = panelSizeLine(DEFAULT_PREFERENCES.panelSizes);
		expect(line).toContain("Explorer width 240");
		expect(line).toContain("dock height 260");
		expect(line).toContain("terminal height 180");
		expect(line).toContain("terminal width 380");
	});

	test("the default sizes are recognised, so the line need not repeat them", () => {
		expect(panelSizesAtDefaults(DEFAULT_PREFERENCES.panelSizes)).toBe(true);
	});

	test("a changed size is not the default", () => {
		const user: Preferences = {
			...DEFAULT_PREFERENCES,
			panelSizes: { ...DEFAULT_PREFERENCES.panelSizes, dockHeight: 320 },
		};
		expect(panelSizesAtDefaults(user.panelSizes)).toBe(false);
	});
});
