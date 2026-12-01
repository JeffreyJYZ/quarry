import { describe, expect, test } from "bun:test";
import { activeTabIndex, tabShapeOf, tabStarts } from "@/lib/terminal/tabShape";

const session = (cwd: string, title: string | null, error: string | null = null) => ({
	cwd,
	title,
	error,
});

describe("terminal tab shape", () => {
	test("three tabs keep their titles and start directories, in strip order", () => {
		const shape = tabShapeOf([
			session("/p/a", "build"),
			session("/p/b", null),
			session("/p/c", "logs"),
		]);

		expect(shape).toEqual([
			{ title: "build", cwd: "/p/a" },
			{ title: null, cwd: "/p/b" },
			{ title: "logs", cwd: "/p/c" },
		]);
	});

	test("a tab whose shell never opened is not restored as a dead tab", () => {
		const shape = tabShapeOf([
			session("/p/a", null),
			session("/p/b", null, "Terminal unavailable: no pty"),
		]);

		expect(shape).toEqual([{ title: null, cwd: "/p/a" }]);
	});

	test("the active index survives, and one past the end falls back to the first", () => {
		expect(activeTabIndex(2, 3)).toBe(2);
		expect(activeTabIndex(0, 3)).toBe(0);
		// A hand-edited file, or a tab closed just before the save.
		expect(activeTabIndex(3, 3)).toBe(0);
		expect(activeTabIndex(-1, 3)).toBe(0);
		expect(activeTabIndex(1.5, 3)).toBe(0);
		expect(activeTabIndex(7, 0)).toBe(0);
	});

	test("three stored tabs open in their own directories with only the recorded one active", () => {
		const starts = tabStarts({
			tabs: [
				{ title: "build", cwd: "/p/a" },
				{ title: null, cwd: "/p/b" },
				{ title: "logs", cwd: "/p/c" },
			],
			active: 2,
		});

		expect(starts).toEqual([
			{ cwd: "/p/a", title: "build", activate: false },
			{ cwd: "/p/b", title: null, activate: false },
			{ cwd: "/p/c", title: "logs", activate: true },
		]);
	});

	test("a window with nothing stored opens one shell in the project root", () => {
		expect(tabStarts(null)).toEqual([{ title: null, activate: true }]);
		expect(tabStarts({ tabs: [], active: 0 })).toEqual([]);
	});
});
