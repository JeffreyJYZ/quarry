import { describe, expect, test } from "bun:test";
import {
	backgroundCandidates,
	isWithin,
	MAX_BACKGROUND_DOCUMENTS,
} from "@/lib/lsp/backgroundDocuments";
import type { ServerKind } from "@/lib/lsp/served";

const CLANGD = new Set<ServerKind>(["clangd"]);

const FILES = [
	"/p/src/a.cpp",
	"/p/src/b.hpp",
	"/p/src/readme.md",
	"/p/lib/c.h",
	"/p/src/main.rs",
	"/p/build/generated.cpp",
	"/p/src/owned.cpp",
];

describe("backgroundCandidates", () => {
	test("only served files of running servers, never editor buffers or build output", () => {
		expect(
			backgroundCandidates(FILES, {
				buildRoots: ["/p/build"],
				editorPaths: ["/p/src/owned.cpp"],
				running: CLANGD,
			}).map((entry) => entry.path),
		).toEqual(["/p/lib/c.h", "/p/src/a.cpp", "/p/src/b.hpp"]);
	});

	test("a rust file is skipped until rust-analyzer is answering", () => {
		const both = backgroundCandidates(FILES, {
			buildRoots: [],
			editorPaths: [],
			running: new Set<ServerKind>(["clangd", "rust-analyzer"]),
		});
		expect(both.map((entry) => entry.path)).toContain("/p/src/main.rs");
		expect(both.find((entry) => entry.path === "/p/src/main.rs")?.kind).toBe("rust-analyzer");
	});

	test("the total is capped and the order is stable whatever the walker returned", () => {
		const many = Array.from(
			{ length: MAX_BACKGROUND_DOCUMENTS + 30 },
			(_, index) => `/p/src/f${String(index).padStart(3, "0")}.cpp`,
		);
		const chosen = backgroundCandidates([...many].reverse(), {
			buildRoots: [],
			editorPaths: [],
			running: CLANGD,
		});
		expect(chosen).toHaveLength(MAX_BACKGROUND_DOCUMENTS);
		expect(chosen[0]?.path).toBe("/p/src/f000.cpp");
		expect(chosen.at(-1)?.path).toBe(`/p/src/f${MAX_BACKGROUND_DOCUMENTS - 1}.cpp`);
	});
});

describe("isWithin", () => {
	test("whole components only, so build-old is not inside build", () => {
		expect(isWithin("/p/build/a.cpp", "/p/build")).toBe(true);
		expect(isWithin("/p/build", "/p/build")).toBe(true);
		expect(isWithin("/p/build-old/a.cpp", "/p/build")).toBe(false);
		expect(isWithin("/p/src/a.cpp", null)).toBe(false);
	});
});
