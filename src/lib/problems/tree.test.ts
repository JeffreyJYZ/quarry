import type { DiagnosticMap } from "@/lib/lsp/diagnostics";
import type { Diagnostic } from "@/lib/project/api";
import { describe, expect, test } from "bun:test";
import { fileProblems, hasProblems, problemsTitle, treeProblems, dirProblems } from "./tree";

function diagnostic(path: string, severity: 1 | 2 | 3 | 4, line = 0): Diagnostic {
	return {
		path,
		severity,
		message: `problem at ${line}`,
		source: "clangd",
		range: {
			start: { line, character: 0 },
			end: { line, character: 1 },
		},
	};
}

function map(entries: [string, Diagnostic[]][]): DiagnosticMap {
	return new Map(entries);
}

describe("per-file problem counts", () => {
	test("a file with two errors and one warning counts them apart", () => {
		const problems = treeProblems(
			map([
				[
					"/p/src/a.cpp",
					[
						diagnostic("/p/src/a.cpp", 1, 1),
						diagnostic("/p/src/a.cpp", 1, 2),
						diagnostic("/p/src/a.cpp", 2, 3),
					],
				],
			]),
		);

		expect(fileProblems(problems, "/p/src/a.cpp")).toEqual({ errors: 2, warnings: 1 });
		expect(hasProblems(fileProblems(problems, "/p/src/a.cpp"))).toBe(true);
		expect(problemsTitle(fileProblems(problems, "/p/src/a.cpp"))).toBe("2 errors, 1 warning");
	});

	test("info and hint findings are not counted: the tree counts only what the panel colours", () => {
		const problems = treeProblems(
			map([["/p/src/a.cpp", [diagnostic("/p/src/a.cpp", 3), diagnostic("/p/src/a.cpp", 4)]]]),
		);

		expect(fileProblems(problems, "/p/src/a.cpp")).toEqual({ errors: 0, warnings: 0 });
		expect(hasProblems(fileProblems(problems, "/p/src/a.cpp"))).toBe(false);
	});

	test("the same finding reported twice is one problem", () => {
		const one = diagnostic("/p/src/a.cpp", 1, 1);
		const problems = treeProblems(map([["/p/src/a.cpp", [one, { ...one }]]]));

		expect(fileProblems(problems, "/p/src/a.cpp")).toEqual({ errors: 1, warnings: 0 });
	});

	test("a file with nothing known reads as zero, which draws nothing rather than a 0", () => {
		const problems = treeProblems(map([["/p/src/b.cpp", [diagnostic("/p/src/b.cpp", 1)]]]));

		expect(fileProblems(problems, "/p/src/clean.cpp")).toEqual({ errors: 0, warnings: 0 });
		expect(hasProblems(fileProblems(problems, "/p/src/clean.cpp"))).toBe(false);
	});
});

describe("folder totals", () => {
	test("a folder sums its descendants, two levels down included", () => {
		const problems = treeProblems(
			map([
				["/p/src/a.cpp", [diagnostic("/p/src/a.cpp", 1)]],
				["/p/src/inner/b.cpp", [diagnostic("/p/src/inner/b.cpp", 1)]],
				["/p/src/inner/c.cpp", [diagnostic("/p/src/inner/c.cpp", 2)]],
			]),
		);

		expect(dirProblems(problems, "/p/src/inner")).toEqual({ errors: 1, warnings: 1 });
		expect(dirProblems(problems, "/p/src")).toEqual({ errors: 2, warnings: 1 });
		expect(dirProblems(problems, "/p")).toEqual({ errors: 2, warnings: 1 });
	});

	test("a folder with no diagnosed descendant reads as zero", () => {
		const problems = treeProblems(map([["/p/src/a.cpp", [diagnostic("/p/src/a.cpp", 1)]]]));

		expect(dirProblems(problems, "/p/docs")).toEqual({ errors: 0, warnings: 0 });
		expect(hasProblems(dirProblems(problems, "/p/docs"))).toBe(false);
	});

	test("a single error and a single warning are phrased in the singular", () => {
		expect(problemsTitle({ errors: 1, warnings: 0 })).toBe("1 error");
		expect(problemsTitle({ errors: 0, warnings: 1 })).toBe("1 warning");
		expect(problemsTitle({ errors: 0, warnings: 0 })).toBe("");
	});
});
