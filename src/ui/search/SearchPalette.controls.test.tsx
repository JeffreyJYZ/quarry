/**
 * Stages 5b–5d: the two narrow replaces and the glob filter, against a real temp directory.
 *
 * Every stage drives the mounted palette and the real file, so a stage fails when the UI and the
 * disk disagree — which is the seam the stale-buffer bug came from.
 */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { cleanup, fireEvent, waitFor } from "@/test/render";
import { searchSession } from "@/ui/search/parts";
import {
	type StageFixture,
	backend,
	diskText,
	makeProject,
	mountStages,
	runSearch,
	showReplace,
	type,
	writeFileSync,
} from "./stageHarness";

let project: ReturnType<typeof makeProject>;
let other: string;
let stage: StageFixture;

/** A second file in the same project, so "in file" can prove it left a sibling alone. */
const sibling = () => `${project.root}/sibling.txt`;

beforeEach(() => {
	cleanup();
	Object.assign(searchSession, {
		caseSensitive: false,
		regex: true,
		wholeWord: false,
		lastQuery: "",
		includeText: "",
		excludeText: "",
	});
	project = makeProject("replace-controls", "foo foo\n");
	other = sibling();
	writeFileSync(other, "foo\n");
	backend.calls.length = 0;
	stage = mountStages(project.path);
});

afterEach(() => {
	stage.dispose();
	project.dispose();
});

test("replace one: exactly one occurrence, and the row it named disappears", async () => {
	// Literal mode, so the pattern's own text is what matches.
	await runSearch(stage.view, "foo");
	await showReplace(stage.view, "bar");
	fireEvent.click(stage.view.getByLabelText("replace 1:1 in sample.txt"));
	await waitFor(() => expect(diskText(stage.path)).toBe("bar foo\n"));
	// The refresh re-ran the query, so the replaced hit is no longer a row.
	await waitFor(() => expect(stage.view.queryByTitle(`${stage.path}:1:1`)).toBeNull());
	expect(stage.view.getByTitle(`${stage.path}:1:5`)).toBeTruthy();
	expect(stage.onReplaced).toHaveBeenCalledWith([stage.path]);
	// The tab reloaded, so a save cannot write the pre-replace text back.
	expect(stage.view.getByTestId("editor-text").textContent).toBe("bar foo\n");
	// Only the one file was written.
	expect(diskText(other)).toBe("foo\n");
});

test("replace in file: every hit in that file, and nothing in a sibling", async () => {
	writeFileSync(stage.path, "foo\nfoo\n");
	await runSearch(stage.view, "foo");
	await showReplace(stage.view, "bar");
	fireEvent.click(stage.view.getByLabelText("replace every hit in sample.txt"));
	await waitFor(() => expect(diskText(stage.path)).toBe("bar\nbar\n"));
	expect(diskText(other)).toBe("foo\n");
	expect(stage.onReplaced).toHaveBeenCalledWith([stage.path]);
	expect(stage.view.getByTestId("editor-text").textContent).toBe("bar\nbar\n");
	await waitFor(() => expect(stage.view.queryByTitle(`${stage.path}:1:1`)).toBeNull());
});

test("globs narrow the rows, and clearing restores them", async () => {
	await runSearch(stage.view, "foo");
	// Two files, three hits.
	expect(stage.view.getByRole("status").textContent).toContain("3 results in 2 files");
	await type(stage.view.getByLabelText("Include globs"), "sibling.txt");
	await waitFor(() => expect(stage.view.getByRole("status").textContent).toContain("1 results"));
	expect(stage.view.queryByTitle(`${stage.path}:1:1`)).toBeNull();
	expect(stage.view.getByText(/^include |^exclude /).textContent).toBe("include sibling.txt");
	fireEvent.click(stage.view.getByRole("button", { name: "clear globs" }));
	await waitFor(() => expect(stage.view.getByRole("status").textContent).toContain("3 results"));
	expect(stage.view.getByTitle(`${stage.path}:1:1`)).toBeTruthy();
});

test("a glob that removes every row says so, instead of claiming no match", async () => {
	await runSearch(stage.view, "foo");
	await type(stage.view.getByLabelText("Include globs"), "nothing.txt");
	await waitFor(() =>
		expect(stage.view.getByRole("status").textContent).toContain(
			"No matches under the glob filter",
		),
	);
});

test("an exclude glob removes the file it names", async () => {
	await runSearch(stage.view, "foo");
	await type(stage.view.getByLabelText("Exclude globs"), "sibling.txt");
	await waitFor(() => expect(stage.view.queryByTitle(`${other}:1:1`)).toBeNull());
	expect(stage.view.getByTitle(`${stage.path}:1:1`)).toBeTruthy();
	expect(stage.view.getByText(/^include |^exclude /).textContent).toBe("exclude sibling.txt");
});
