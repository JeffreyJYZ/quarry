import { describe, expect, test } from "bun:test";
import { composeNotes } from "./notes";
import { createProcessSources } from "./notes-sources";
import type { Runner } from "./notes-anchor";

const VERSION = "0.1.0-alpha.115";

/** A fake git and gh: the anchor is fixed, the log is the range we want to inspect. */
function fakeRun(anchor: string, subjects: string[], calls: string[][]): Runner {
	return (command: string, args: string[]): string => {
		calls.push([command, ...args]);
		if (command === "git" && args[0] === "tag") return "";
		if (command === "git" && args[0] === "describe") return `${anchor}\n`;
		if (command === "git" && args[0] === "log") return subjects.join("\n");
		if (command === "gh") return '{"title":"","body":""}';
		throw new Error(`unexpected ${command} ${args.join(" ")}`);
	};
}

describe("release notes anchor", () => {
	test("an anchor four releases old refuses to compose, naming both tags", () => {
		const calls: string[][] = [];
		const sources = createProcessSources(
			fakeRun("quarry-alpha111", ["feat(editor): keep anchors honest (#291)"], calls),
		);
		expect(() => composeNotes("HEAD", VERSION, sources)).toThrow(
			/quarry-alpha111[^\n]*quarry-alpha115/,
		);
		// The range was never read, so no notes can be written from the wrong anchor.
		expect(calls.some((call) => call[1] === "log")).toBe(false);
	});

	test("a gap left by a deleted release composes when the anchor is the newest published release", () => {
		const calls: string[][] = [];
		const run: Runner = (command: string, args: string[]): string => {
			calls.push([command, ...args]);
			if (command === "git" && args[0] === "tag") return "";
			if (command === "git" && args[0] === "describe") return "quarry-alpha115\n";
			if (command === "git" && args[0] === "log") return "fix(editor): keep the tint (#296)";
			if (command === "gh" && args[0] === "release") return '[{"tagName":"quarry-alpha115"}]';
			if (command === "gh") return '{"title":"","body":""}';
			throw new Error(`unexpected ${command} ${args.join(" ")}`);
		};
		const notes = composeNotes("HEAD", "0.1.0-alpha.117", createProcessSources(run));
		expect(notes).toContain("Keep the tint. (#296)");
	});

	test("the immediate predecessor covers exactly the commits after it", () => {
		const calls: string[][] = [];
		const subjects = [
			"feat(explorer): drag a file onto a folder to move it (#288)",
			"fix(editor): centre lint gutter markers on the line (#279)",
			"chore: bump to 0.1.0-alpha.115 (#290)",
		];
		const notes = composeNotes(
			"HEAD",
			VERSION,
			createProcessSources(fakeRun("quarry-alpha114", subjects, calls)),
		);
		expect(calls.find((call) => call[1] === "log")).toEqual([
			"git",
			"log",
			"--no-merges",
			"--pretty=format:%s",
			"quarry-alpha114..HEAD",
		]);
		const describe = calls.find((call) => call[1] === "describe") ?? [];
		expect(describe).toContain("quarry-alpha*");
		expect(describe).toContain("v*");
		expect(notes).toContain("- Drag a file onto a folder to move it. (#288)");
		expect(notes).toContain("- Centre lint gutter markers on the line. (#279)");
		expect(notes).not.toContain("quarry-alpha111");
		expect(notes).not.toContain("bump to 0.1.0-alpha.115");
	});
});
