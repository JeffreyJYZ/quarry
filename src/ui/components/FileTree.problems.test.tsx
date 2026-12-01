import "@/test/dom";
import { afterEach, describe, expect, mock, test } from "bun:test";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";

const FILES = [
	{ path: "/p/src/a.cpp", name: "a.cpp", isDir: false },
	{ path: "/p/src/b.cpp", name: "b.cpp", isDir: false },
	{ path: "/p/src/clean.cpp", name: "clean.cpp", isDir: false },
];

mock.module("@/lib/project/api", () => ({
	listDir: async (path: string) => {
		if (path === "/p") return [{ path: "/p/src", name: "src", isDir: true }];
		if (path === "/p/src") return FILES;
		return [];
	},
}));

import { treeProblems } from "@/lib/problems/tree";
import FileTree from "@/ui/components/FileTree";

function diagnostic(path: string, severity: 1 | 2, line: number) {
	return {
		path,
		severity,
		message: `line ${line}`,
		source: "clangd",
		range: { start: { line, character: 0 }, end: { line, character: 1 } },
	};
}

const problems = treeProblems(
	new Map([
		[
			"/p/src/a.cpp",
			[
				diagnostic("/p/src/a.cpp", 1, 1),
				diagnostic("/p/src/a.cpp", 1, 2),
				diagnostic("/p/src/a.cpp", 2, 3),
			],
		],
		["/p/src/b.cpp", [diagnostic("/p/src/b.cpp", 1, 1)]],
	]),
);

afterEach(() => {
	cleanup();
});

/** Open the folder once, so its files are listed. */
async function expand(view: ReturnType<typeof render>) {
	await waitFor(() => expect(view.getByText("src")).toBeTruthy());
	fireEvent.click(view.getByText("src"));
	await waitFor(() => expect(view.getByText("a.cpp")).toBeTruthy());
}

describe("the explorer's problem counts", () => {
	test("a file row shows its two errors and one warning, and a clean file shows nothing", async () => {
		const view = render(
			<FileTree root="/p" activePath={null} onOpenFile={() => {}} problems={problems} />,
		);
		await expand(view);

		const row = view.getByText("a.cpp").closest(".tree-row");
		expect(row?.querySelector(".tree-problem.error")?.textContent).toBe("2");
		expect(row?.querySelector(".tree-problem.warning")?.textContent).toBe("1");

		const clean = view.getByText("clean.cpp").closest(".tree-row");
		expect(clean?.querySelector(".tree-problems")).toBeNull();
		expect(clean?.textContent).not.toContain("0");
	});

	test("a collapsed folder still shows the total of the files under it", async () => {
		const view = render(
			<FileTree root="/p" activePath={null} onOpenFile={() => {}} problems={problems} />,
		);

		await waitFor(() => expect(view.getByText("src")).toBeTruthy());
		const folder = view.getByText("src").closest(".tree-row");
		// The folder was never expanded, so the files inside it were never listed.
		expect(view.queryByText("a.cpp")).toBeNull();
		expect(folder?.querySelector(".tree-problem.error")?.textContent).toBe("3");
		expect(folder?.querySelector(".tree-problem.warning")?.textContent).toBe("1");
	});

	test("clicking a row that carries a badge still opens the file", async () => {
		const opened: string[] = [];
		const view = render(
			<FileTree
				root="/p"
				activePath={null}
				onOpenFile={(entry) => opened.push(entry.path)}
				problems={problems}
			/>,
		);
		await expand(view);

		const row = view.getByText("a.cpp").closest(".tree-row") as HTMLElement;
		const badge = row.querySelector(".tree-problems");
		// The badge sits inside the row's own button, so a click on it is a click on the row.
		expect(badge?.closest("button")).toBe(row as unknown as HTMLButtonElement);
		fireEvent.click(badge as Element);
		expect(opened).toEqual(["/p/src/a.cpp"]);
	});
});
