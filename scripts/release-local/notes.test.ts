import { describe, expect, test } from "bun:test";
import { stripPrefix } from "./notes-sentence";
import {
	composeNotes,
	firstProseParagraph,
	groupFor,
	isVersionBump,
	type NotesSources,
	updateLine,
} from "./notes";

const BODY =
	"Now an Initialize panel offers four kinds.\n\n" +
	"The panel reuses the existing pickers, so there is no second list to drift.\n\nGate green.";

function sources(
	subjects: string[],
	pullRequest: NotesSources["pullRequest"] = () => null,
): NotesSources {
	return {
		previousTag: () => "quarry-alpha104",
		subjects: () => subjects,
		pullRequest,
	};
}

describe("section order", () => {
	test("capabilities come before rough edges, internals after both", () => {
		const notes = composeNotes(
			"HEAD",
			"0.1.0-alpha.105",
			sources([
				"fix(ui): centre the lint gutter markers (#279)",
				"chore: tidy the lockfile (#229)",
				"feat(ui): initialize panel (#231)",
				"chore: bump to 0.1.0-alpha.105 (#232)",
			]),
		);
		const lines = notes.split("\n");
		expect(lines[0]).toBe("## What you'll notice");
		expect(notes).toContain(
			"- Initialize panel. (#231)\n- Centre the lint gutter markers. (#279)",
		);
		expect(notes.indexOf("- Initialize panel. (#231)")).toBeLessThan(
			notes.indexOf("- Centre the lint gutter markers. (#279)"),
		);
		expect(notes.indexOf("- Centre the lint gutter markers. (#279)")).toBeLessThan(
			notes.indexOf("## Behind the scenes"),
		);
		expect(notes).toContain("## Behind the scenes\n\n- chore: tidy the lockfile (#229)");
		expect(notes.indexOf("## Behind the scenes")).toBeLessThan(
			notes.indexOf("## How to update"),
		);
		expect(notes).not.toContain("## Fixes");
		expect(notes).not.toContain("## Features");
		expect(notes).not.toContain("## Under the hood");
		expect(notes).not.toContain("bump to 0.1.0-alpha.105");
		expect(isVersionBump("chore(release): bump to 1.2.3 (#3)")).toBe(true);
		expect(groupFor("docs: explain settings")).toBe("under");
		expect(groupFor("fix(term): flat pane (#7)")).toBe("fixes");
	});

	test("an empty range says so", () => {
		expect(composeNotes("HEAD", "1.0.0", sources(["chore: bump to 1.0.0 (#1)"]))).toBe(
			"No user-visible changes since quarry-alpha104.",
		);
	});
});

describe("plain sentences", () => {
	test("a readable PR paragraph wins over the title", () => {
		const notes = composeNotes(
			"HEAD",
			"1.0.0",
			sources(["fix(term): ring around pane (#7)"], () => ({
				title: "fix(term): one flat surface",
				body: "Now the pane is one flat surface.",
			})),
		);
		expect(notes).toContain("- Now the pane is one flat surface. (#7)");
		expect(notes).not.toContain("fix(term):");
		expect(notes).not.toContain("  Now an Initialize panel");
		expect(firstProseParagraph("## Summary\n- a list\n\nNow the panel opens.\n")).toBe(
			"Now the panel opens.",
		);
	});

	test("a diagnostic lead-in falls back to a capitalized title", () => {
		const notes = composeNotes(
			"HEAD",
			"1.0.0",
			sources(["fix(build): app bundles again (#286)"], () => ({
				title: "fix(build): move quarry-cli out of the app crate so the app bundles again",
				body: "`alpha.114` could not be bundled:\n\nDetails follow.",
			})),
		);
		expect(notes).toContain(
			"- Move quarry-cli out of the app crate so the app bundles again. (#286)",
		);
		expect(notes).not.toContain("could not be bundled");
	});

	test("a paragraph about the old bug is not a release sentence", () => {
		const notes = composeNotes(
			"HEAD",
			"1.0.0",
			sources(["feat(tree): create a file or folder from a row (#255)"], () => ({
				title: "feat(tree): create a file or folder from a row and from the project root",
				body: "Right-clicking the explorer offered no way to create anything, and it offered the same four rows everywhere.",
			})),
		);
		expect(notes).toContain(
			"- Create a file or folder from a row and from the project root. (#255)",
		);
		expect(notes).not.toContain("offered no way");
	});

	test("prefix stripping covers scopes, bare types and bare prose", () => {
		expect(stripPrefix("feat(ui): initialize panel")).toBe("initialize panel");
		expect(stripPrefix("fix: flat pane")).toBe("flat pane");
		expect(stripPrefix("chore(release): cut alpha")).toBe("cut alpha");
		expect(stripPrefix("plain sentence with a colon: still whole")).toBe(
			"plain sentence with a colon: still whole",
		);
		expect(stripPrefix("fix: (#9)")).toBe("fix:");
	});

	test("every first-section line starts with an uppercase letter", () => {
		const notes = composeNotes(
			"HEAD",
			"1.0.0",
			sources(["feat(ui): initialize panel (#231)", "fix: flat pane (#7)"]),
		);
		const visible = notes.split("## How to update")[0] ?? "";
		for (const line of visible.split("\n")) {
			if (!line.startsWith("- ")) continue;
			expect(line[2]).toBe(line[2]?.toUpperCase());
		}
	});
});

describe("degradation", () => {
	test("gh failure still yields plain sentences and raw internals", () => {
		const thrown = sources(
			["feat(ui): initialize panel (#231)", "chore: tidy the lockfile (#229)"],
			() => {
				throw new Error("gh: could not resolve host");
			},
		);
		const notes = composeNotes("HEAD", "1.0.0", thrown);
		expect(notes.split("\n")[0]).toBe("## What you'll notice");
		expect(notes).toContain("- Initialize panel. (#231)");
		expect(notes).toContain("## Behind the scenes\n\n- chore: tidy the lockfile (#229)");
		expect(notes).not.toContain("Summary unavailable");
		expect(notes).not.toContain("## Fixes");
	});

	test("a missing PR uses its stripped subject beside the enriched ones", () => {
		const notes = composeNotes(
			"HEAD",
			"1.0.0",
			sources(["feat(a): one (#1)", "feat(b): two (#2)"], (number) =>
				number === 1 ? { title: "feat(a): one", body: BODY } : null,
			),
		);
		expect(notes).toContain("- Two. (#2)");
		expect(notes).not.toContain("feat(b):");
		expect(notes).not.toContain("Summary unavailable");
	});
});

describe("the update line", () => {
	test("names the version it was given, not a constant", () => {
		expect(updateLine("9.8.7-alpha.42")).toContain("quarry_9.8.7-alpha.42_universal.dmg");
		expect(
			composeNotes("HEAD", "9.8.7-alpha.42", sources(["feat(ui): panel (#231)"])),
		).toContain("quarry_9.8.7-alpha.42_universal.dmg");
	});
});
