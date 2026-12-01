import "@/test/dom";
import { describe, expect, mock, test } from "bun:test";
import { act, renderHook } from "@testing-library/react";
import type { ProjectInfo } from "@/lib/project/api";

const info: ProjectInfo = {
	root: "/project",
	openedRoot: "/project/src",
	name: "project",
	kind: "cargo",
	buildRoot: "/project",
	launchConfig: null,
};

const remembered: string[] = [];
mock.module("@/lib/project/api", () => ({
	openProject: async (_root: string) => info,
	rememberRoot: async (root: string) => {
		remembered.push(root);
		return [root, "/older"];
	},
}));

import { useProjectActivation } from "@/ui/app/useProjectActivation";

function model() {
	const recent: string[][] = [];
	const hook = renderHook(() =>
		useProjectActivation({
			onNotice: () => {},
			onProjectOpened: () => {},
			setProject: () => {},
			setBuffers: () => {},
			setActivePath: () => {},
			setConfirmClose: () => {},
			setRecentFiles: () => {},
			setRecentRoots: (value) => {
				recent.push(typeof value === "function" ? value([]) : value);
			},
			setOpening: () => {},
		}),
	);
	return { hook, recent };
}

describe("remembering an opened project", () => {
	test("records the inspected root, not the folder the dialog named", async () => {
		remembered.length = 0;
		const { hook, recent } = model();
		await act(async () => {
			await hook.result.current.openRoot("/project/src");
		});

		expect(remembered).toEqual(["/project"]);
		expect(recent).toEqual([["/project", "/older"]]);
	});

	test("an in-place init takes the same write path", async () => {
		remembered.length = 0;
		const { hook } = model();
		await act(async () => {
			await hook.result.current.activate(info);
		});

		expect(remembered).toEqual(["/project"]);
	});
});
