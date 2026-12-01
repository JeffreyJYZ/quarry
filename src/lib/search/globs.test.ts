import { describe, expect, test } from "bun:test";
import {
	answersGlobs,
	filterMatches,
	globPattern,
	globSummary,
	readPatterns,
} from "@/lib/search/globs";

const match = (path: string) => ({ path, line: 1, column: 1, text: "x" });

describe("readPatterns", () => {
	test("one pattern per line, blanks and comments dropped", () => {
		expect(readPatterns("*.rs\n\n# note\nsrc/**\n")).toEqual(["*.rs", "src/**"]);
	});
});

describe("globPattern", () => {
	test("a star does not cross a directory", () => {
		expect(globPattern("*.rs").test("main.rs")).toBe(true);
		expect(globPattern("*.rs").test("src/main.rs")).toBe(false);
	});

	test("a double star crosses directories, and matches none too", () => {
		expect(globPattern("**/*.rs").test("src/deep/main.rs")).toBe(true);
		expect(globPattern("**/*.rs").test("main.rs")).toBe(true);
		expect(globPattern("src/**").test("src/a/b.rs")).toBe(true);
	});

	test("a dot is literal, not any character", () => {
		expect(globPattern("a.b").test("axb")).toBe(false);
		expect(globPattern("a.b").test("a.b")).toBe(true);
	});

	test("a question mark is one non-separator character", () => {
		expect(globPattern("a?c").test("abc")).toBe(true);
		expect(globPattern("a?c").test("a/c")).toBe(false);
	});
});

describe("answersGlobs", () => {
	test("an empty list answers nothing, which is why the filter checks length first", () => {
		expect(answersGlobs("any/path.rs", [])).toBe(false);
	});
});

describe("filterMatches", () => {
	const root = "/p";
	test("include narrows and exclude removes", () => {
		const matches = [match("/p/a.rs"), match("/p/a.md"), match("/p/src/b.rs")];
		const filtered = filterMatches(matches, root, {
			include: ["**/*.rs"],
			exclude: ["src/**"],
		});
		expect(filtered.map((m) => m.path)).toEqual(["/p/a.rs"]);
	});

	test("no lists keeps every match", () => {
		const matches = [match("/p/a.rs"), match("/p/a.md")];
		expect(filterMatches(matches, root, { include: [], exclude: [] }).length).toBe(2);
	});
});

describe("globSummary", () => {
	test("names each list in force, and is null when neither is", () => {
		expect(globSummary([], [])).toBeNull();
		expect(globSummary(["*.rs"], [])).toBe("include *.rs");
		expect(globSummary(["*.rs"], ["src/**"])).toBe("include *.rs · exclude src/**");
	});
});
