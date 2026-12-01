import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, render } from "@/test/render";
import {
	DEFAULT_PREFERENCES,
	effectivePreferences,
	type ProjectSettings,
} from "@/lib/settings/model";
import { ProjectTab } from "@/ui/settings/ProjectTab";
import { filterSections } from "@/ui/settings/settingsSearch";

const PROJECT: ProjectSettings = {
	editorTabSize: null,
	formatOnSave: null,
	buildProfile: null,
	cmakePreset: "",
	cmakeBuildDir: "",
	cmakeToolchainFile: "",
};

function renderTab(searchEmpty = false) {
	return render(
		<div className="settings-body">
			<ProjectTab
				project={PROJECT}
				projectRoot="/demo/quarry-audit"
				effective={effectivePreferences(DEFAULT_PREFERENCES, PROJECT)}
				projectEmpty
				searchEmpty={searchEmpty}
				onChange={() => {}}
				onClear={() => {}}
			/>
		</div>,
	);
}

afterEach(() => {
	cleanup();
});

/**
 * The audit typed a query that matched nothing and got "No setting matches this search" printed
 * under the project tab's intro ("Overrides for /demo/quarry-audit…"), so one panel said both "here
 * is what this tab does" and "nothing here does".
 */
describe("settings search with no result", () => {
	test("a query that matches no row leaves no section standing", () => {
		const view = renderTab();
		const body = view.container.querySelector(".settings-body") as HTMLElement;
		expect(filterSections(body, "nothing-matches-this")).toBe(0);
	});

	test("the intro is dropped once the search reports nothing", () => {
		const withMatch = renderTab();
		expect(withMatch.queryByText(/Overrides for/)).not.toBeNull();
		cleanup();

		const withoutMatch = renderTab(true);
		expect(withoutMatch.queryByText(/Overrides for/)).toBeNull();
	});
});
