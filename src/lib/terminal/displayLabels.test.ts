import { describe, expect, test } from "bun:test";
import { displayLabels, emptySession, tabLabel } from "@/lib/terminal/sessions";

/**
 * Two shells in the same directory used to render as the same string, with only a one-pixel
 * underline marking the active one. The ordinal is a presentation detail, so it is pinned here
 * rather than by a screenshot.
 */
describe("terminal tab labels", () => {
	test("a lone tab keeps its name", () => {
		const one = emptySession(1, "/p/one");
		expect(displayLabels([one])).toEqual([tabLabel(one)]);
	});

	test("tabs that share a name get a stable position", () => {
		const one = emptySession(1, "/p/one");
		const two = emptySession(2, "/p/one");
		const three = emptySession(3, "/p/two");
		expect(displayLabels([one, two, three])).toEqual([
			`${tabLabel(one)} 1`,
			`${tabLabel(two)} 2`,
			tabLabel(three),
		]);
	});

	test("a rename keeps the name the user chose when it does not collide", () => {
		const one = emptySession(1, "/p/one");
		const renamed = { ...emptySession(2, "/p/one"), title: "build" };
		expect(displayLabels([one, renamed])).toEqual([tabLabel(one), "build"]);
	});

	test("two tabs renamed to the same title still differ", () => {
		const first = { ...emptySession(1, "/p/one"), title: "build" };
		const second = { ...emptySession(2, "/p/two"), title: "build" };
		expect(displayLabels([first, second])).toEqual(["build 1", "build 2"]);
	});
});
