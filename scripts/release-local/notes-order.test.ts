import { describe, expect, test } from "bun:test";
import { composeNotes, type NotesSources } from "./notes";
import { byScope, isUserVisible, scopeFor, SCOPE_ORDER } from "./notes-order";

function sources(
	subjects: string[],
	pullRequest: NotesSources["pullRequest"] = () => null,
): NotesSources {
	return {
		previousTag: () => "quarry-alpha111",
		subjects: () => subjects,
		pullRequest,
	};
}

describe("release meta", () => {
	test("a scope decides it, not the wording", () => {
		for (const subject of [
			"feat(release): lead notes with what users notice (#287)",
			"fix(release): refuse a stale release note anchor (#291)",
			"fix(cli): move quarry-cli into its own crate (#286)",
			"docs: changelog for alpha (#1)",
			"build: release tooling cleanup (#5)",
			"chore: version bump to alpha (#3)",
			"test(outline): assert the empty message through its constant (#266)",
		]) {
			expect(isUserVisible(subject)).toBe(false);
		}
		for (const subject of [
			"fix(editor): centre lint gutter markers on the line (#279)",
			"feat(explorer): drag a file onto a folder to move it (#288)",
			"feat: a quarry command that opens a file or a folder (#282)",
		]) {
			expect(isUserVisible(subject)).toBe(true);
		}
	});

	test("an excluded change stays unedited behind the scenes", () => {
		const notes = composeNotes(
			"HEAD",
			"1.0.0",
			sources(
				[
					"feat(explorer): drag a file onto a folder to move it (#288)",
					"feat(release): lead notes with what users notice (#287)",
					"fix(cli): move quarry-cli into its own crate (#286)",
				],
				(number) =>
					number === 286
						? {
								title: "fix(cli): move quarry-cli out of the app crate so the app bundles again",
								body: "",
							}
						: null,
			),
		);
		const visible = notes.split("## Behind the scenes")[0] ?? "";
		expect(visible).toContain("- Drag a file onto a folder to move it. (#288)");
		expect(visible).not.toContain("notes");
		expect(visible).not.toContain("quarry-cli");
		expect(notes).toContain("- feat(release): lead notes with what users notice (#287)");
		expect(notes).toContain("- fix(cli): move quarry-cli into its own crate (#286)");
	});
});

describe("scope order", () => {
	test("the table is the order, editor first and unnamed last", () => {
		expect(SCOPE_ORDER[0]?.scope).toBe("editor");
		expect(SCOPE_ORDER[SCOPE_ORDER.length - 1]?.scope).toBe("ui");
		expect(scopeFor("feat(explorer): create a file or folder from a row (#255)")).toBe(
			"explorer",
		);
		expect(scopeFor("feat(lsp): open project sources for whole-tree diagnostics (#280)")).toBe(
			"diagnostics",
		);
		expect(scopeFor("fix(lsp): clangd can answer symbols (#262)")).toBe("symbols");
		expect(scopeFor("fix(shortcuts): correct the Stop hint (#265)")).toBe("settings");
		expect(scopeFor("fix: allow case-only renames (#277)")).toBeNull();
	});

	test("groups lead with the most-felt scope and ties keep subject order", () => {
		const notes = composeNotes(
			"HEAD",
			"1.0.0",
			sources([
				"feat(windows): reopen every window on any launch, not just one (#253)",
				"feat: add a quarry command that opens paths (#282)",
				"feat(search): replace one, replace in this file (#264)",
				"feat(explorer): drag a file onto a folder to move it (#288)",
				"fix(ui): fit the panels, read their labels (#275)",
				"fix(explorer): a changed file takes its old symbols with it (#258)",
				"fix(editor): reveal the active tab in the strip (#270)",
				"fix(editor): centre lint gutter markers on the line (#279)",
			]),
		);
		const visible = notes.split("## How to update")[0] ?? "";
		expect(visible).toContain(
			"- Drag a file onto a folder to move it. (#288)\n" +
				"- Replace one, replace in this file. (#264)\n" +
				"- Reopen every window on any launch, not just one. (#253)\n" +
				"- Add a quarry command that opens paths. (#282)\n" +
				"- Reveal the active tab in the strip. (#270)\n" +
				"- Centre lint gutter markers on the line. (#279)\n" +
				"- A changed file takes its old symbols with it. (#258)\n" +
				"- Fit the panels, read their labels. (#275)",
		);
	});

	test("byScope is stable and leaves internal subjects alone", () => {
		const entries = [
			{ subject: "fix(editor): one (#1)" },
			{ subject: "fix(ui): two (#2)" },
			{ subject: "fix(editor): three (#3)" },
		];
		expect(byScope(entries).map((entry) => entry.subject)).toEqual([
			"fix(editor): one (#1)",
			"fix(editor): three (#3)",
			"fix(ui): two (#2)",
		]);
		const notes = composeNotes(
			"HEAD",
			"1.0.0",
			sources(["chore: tidy the lockfile (#229)", "feat(explorer): drag a file (#288)"]),
		);
		expect(notes).toContain("## Behind the scenes\n\n- chore: tidy the lockfile (#229)");
	});
});
