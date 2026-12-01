/**
 * Stages 1–4 of the project search palette, driven against a real temp directory.
 *
 * The backend is a stand-in rather than a mock of its answer, so a stage fails when the UI and the
 * file agree on something the real backend never does.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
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
let stage: StageFixture;

const searches = () => stage.calls.filter((call) => call.command === "search_project");

beforeEach(() => {
	cleanup();
	// The palette remembers its last query and toggles across mounts, so a suite that does not reset
	// them tests the previous test's flags.
	Object.assign(searchSession, {
		caseSensitive: false,
		regex: true,
		wholeWord: false,
		lastQuery: "",
	});
	project = makeProject("search-stages", "foo foo\n");
	// The backend records every call in one array for the whole process, so a count is only
	// meaningful once the previous test's calls are dropped.
	backend.calls.length = 0;
	stage = mountStages(project.path);
});

afterEach(() => {
	stage.dispose();
	project.dispose();
});

describe("search stages against a real temp directory", () => {
	test("stage 1: a query run with Enter lists every match on a line", async () => {
		await runSearch(stage.view, "foo");
		expect(stage.view.getByRole("status").textContent).toContain("2 results in 1 files");
		expect(searches().length).toBe(1);
	});

	test("stage 1b: running a second query searches again, once", async () => {
		await runSearch(stage.view, "foo");
		await runSearch(stage.view, "fo");
		expect(searches().length).toBe(2);
	});

	test("stage 2: a toggle re-runs the same query instead of opening a row", async () => {
		await runSearch(stage.view, "Foo");
		const before = searches().length;
		fireEvent.click(stage.view.getByRole("button", { name: "Aa" }));
		fireEvent.keyDown(stage.view.getByLabelText("Search query"), { key: "Enter" });
		await waitFor(() => expect(searches().length).toBe(before + 1));
		expect(stage.onOpen).not.toHaveBeenCalled();
	});

	test("stage 2b: the case toggle is sent to the backend, not only applied locally", async () => {
		await runSearch(stage.view, "foo");
		fireEvent.click(stage.view.getByRole("button", { name: "Aa" }));
		fireEvent.keyDown(stage.view.getByLabelText("Search query"), { key: "Enter" });
		await waitFor(() => expect(searches().at(-1)?.args.caseSensitive).toBe(true));
	});

	test("stage 3: clicking a row opens the file at the match", async () => {
		await runSearch(stage.view, "foo");
		fireEvent.click(stage.view.getByTitle(`${stage.path}:1:1`));
		expect(stage.onOpen).toHaveBeenCalledWith(stage.path, 1, 1, "foo foo");
	});

	test("stage 3b: the second occurrence is its own row", async () => {
		await runSearch(stage.view, "foo");
		fireEvent.click(stage.view.getByTitle(`${stage.path}:1:5`));
		expect(stage.onOpen).toHaveBeenCalledWith(stage.path, 1, 5, "foo foo");
	});

	test("stage 4: preview lists one entry per rewritten line", async () => {
		await runSearch(stage.view, "foo");
		await showReplace(stage.view, "bar");
		expect(stage.view.getByText("→ bar bar")).toBeTruthy();
	});

	test("stage 4b: preview agrees with the writer under smart case", async () => {
		writeFileSync(stage.path, "Needle needle\n");
		await runSearch(stage.view, "Needle");
		await showReplace(stage.view, "qux");
		// `Needle` carries a capital, so with the toggle off it still matches exactly.
		expect(stage.view.getByText("→ qux needle")).toBeTruthy();
		expect(stage.view.queryByText("→ qux qux")).toBeNull();
	});

	test("stage 4c: changing a toggle after preview asks for a fresh preview", async () => {
		await runSearch(stage.view, "foo");
		await showReplace(stage.view, "bar");
		expect(stage.view.queryByText(/Preview is stale/)).toBeNull();
		fireEvent.click(stage.view.getByRole("button", { name: "Aa" }));
		expect(stage.view.getByText(/Preview is stale/)).toBeTruthy();
	});

	test("stage 5: replace all writes the disk and leaves no stale tab", async () => {
		await runSearch(stage.view, "foo");
		await showReplace(stage.view, "bar");
		fireEvent.click(stage.view.getByRole("button", { name: "replace all" }));
		await waitFor(() => expect(stage.view.queryByText(/replacements made/)).toBeTruthy());
		expect(diskText(stage.path)).toBe("bar bar\n");
		expect(stage.onReplaced).toHaveBeenCalledWith([stage.path]);
		// The bug: the tab kept the pre-replace text and the next save rewrote it over the disk.
		expect(stage.view.getByTestId("editor-text").textContent).toBe("bar bar\n");
	});

	test("stage 2c: editing the query hides rows that answer the old one", async () => {
		await runSearch(stage.view, "foo");
		expect(stage.view.getByTitle(`${stage.path}:1:1`)).toBeTruthy();
		await type(stage.view.getByLabelText("Search query"), "nothing-here");
		// The old rows describe a query the input no longer holds, so they are not offered.
		expect(stage.view.queryByTitle(`${stage.path}:1:1`)).toBeNull();
		expect(stage.view.getByRole("status").textContent).toBe(
			"Press Enter to search this project.",
		);
	});

	test("stage 7: a query with no matches says so", async () => {
		await runSearch(stage.view, "nothing-here");
		expect(stage.view.getByRole("status").textContent).toBe("No matches.");
	});
});
