import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, render, within } from "@/test/render";
import type { BreakpointRow, DebugController } from "@/lib/debug/session";
import DebugDockBody from "@/ui/debug/dock/DebugDockBody";

function breakpoint(key: string, line: number): BreakpointRow {
	return {
		key,
		path: "/demo/quarry-audit/src/main.rs",
		line,
		verified: true,
		enabled: true,
		temporary: false,
		condition: null,
		logMessage: null,
		hitCondition: null,
		message: null,
	};
}

function controller(breakpoints: BreakpointRow[]): DebugController {
	return {
		status: "idle",
		sessionId: null,
		stopView: null,
		error: null,
		profileMismatch: null,
		buildNeeded: null,
		building: false,
		buildNow: () => {},
		sessionKind: null,
		sessionBuildProfile: null,
		restarted: false,
		restarting: false,
		pins: [],
		watchPoints: [],
		pinResults: new Map(),
		breakpoints,
		breakpointsByPath: new Map(
			breakpoints.length === 0 ? [] : [["/demo/quarry-audit/src/main.rs", breakpoints]],
		),
		addBreakpoint: () => {},
		continueRun: () => {},
		step: () => {},
		runToCursor: () => {},
		restart: () => {},
		stop: () => {},
	} as unknown as DebugController;
}

function renderDock(debug: DebugController) {
	return render(
		<DebugDockBody debug={debug} activePath={null} cursor={null} onNavigate={() => {}} />,
	);
}

afterEach(() => {
	cleanup();
});

/**
 * Frames, Variables and Watch each end their header with a count, and the audit found Breakpoints —
 * the one column a user fills by hand — showing the label and the Add button with no count at all.
 */
describe("breakpoints column header", () => {
	test("counts the rows it holds", () => {
		const view = renderDock(controller([breakpoint("a", 12), breakpoint("b", 40)]));
		const region = view.getByRole("region", { name: "Breakpoints" });
		expect(within(region).getByText("2")).toBeTruthy();
	});

	test("shows zero when it holds none, like the other columns", () => {
		const view = renderDock(controller([]));
		const region = view.getByRole("region", { name: "Breakpoints" });
		expect(within(region).getByText("0")).toBeTruthy();
	});
});
