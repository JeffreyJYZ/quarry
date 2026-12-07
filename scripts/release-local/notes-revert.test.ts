import { describe, expect, test } from "bun:test";
import { composeNotes, type NotesSources } from "./notes";
import { parseRevert, withoutReverted } from "./notes-revert";

function sources(subjects: string[]): NotesSources {
	return {
		previousTag: () => "quarry-alpha104",
		subjects: () => subjects,
		pullRequest: () => null,
	};
}

describe("reverts in a range", () => {
	test("a reverted subject leaves the first section, the revert stays behind", () => {
		const notes = composeNotes(
			"HEAD",
			"1.0.0",
			sources(["fix(ui): y (#3)", 'Revert "feat(editor): x" (#2)', "feat(editor): x (#1)"]),
		);
		const [visible, behind] = notes.split("## Behind the scenes");
		expect(visible).toBe("## What you'll notice\n\n- Y. (#3)\n\n");
		expect(notes).not.toContain("(#1)");
		expect(behind).toContain('- Revert "feat(editor): x" (#2)');
	});

	test("a re-apply after the revert keeps the subject", () => {
		const notes = composeNotes(
			"HEAD",
			"1.0.0",
			sources([
				"feat(editor): x (#4)",
				'Revert "feat(editor): x (#1)" (#2)',
				"feat(editor): x (#1)",
			]),
		);
		const [visible] = notes.split("## Behind the scenes");
		expect(visible).toContain("- X. (#4)");
		expect(visible).toContain("(#1)");
	});
});

describe("reading a revert", () => {
	test("matches the quoted subject through whitespace and by PR number", () => {
		expect(withoutReverted(['Revert "feat(editor):  x" (#2)', "feat(editor): x (#1)"])).toEqual(
			['Revert "feat(editor):  x" (#2)'],
		);
		expect(
			withoutReverted(['Revert "an older title (#1)" (#2)', "feat(editor): x (#1)"]),
		).toEqual(['Revert "an older title (#1)" (#2)']);
	});

	test("an unreadable Revert line reverts nothing and is kept", () => {
		expect(withoutReverted(["Revert feat(editor): x (#2)", "feat(editor): x (#1)"])).toEqual([
			"Revert feat(editor): x (#2)",
			"feat(editor): x (#1)",
		]);
		expect(parseRevert('Revert "feat(editor): x" (#2)')).toEqual({
			quoted: "feat(editor): x",
			number: null,
		});
		expect(parseRevert("Revert something")).toBeNull();
	});
});
