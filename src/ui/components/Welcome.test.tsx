import { describe, expect, test } from "bun:test";
import { cleanup, render } from "@/test/render";
import Welcome from "@/ui/components/Welcome";
import type { ProjectInfo } from "@/lib/project/api";

const project: ProjectInfo = {
	root: "/p",
	openedRoot: "/p",
	name: "p",
	kind: "cargo",
	buildRoot: "/p",
	launchConfig: null,
};

describe("the welcome screen's recent projects", () => {
	test("stays visible while a project is open and no file is chosen", () => {
		const view = render(
			<Welcome
				project={project}
				recent={["/p", "/older"]}
				onOpenRecent={() => {}}
				onOpenProject={() => {}}
			/>,
		);

		expect(view.getByText("recent projects")).toBeTruthy();
		expect(view.getByTitle("/older")).toBeTruthy();
		cleanup();
	});

	test("stays hidden on a first run", () => {
		const view = render(<Welcome project={null} recent={[]} />);

		expect(view.queryByText("recent projects")).toBeNull();
		cleanup();
	});
});
