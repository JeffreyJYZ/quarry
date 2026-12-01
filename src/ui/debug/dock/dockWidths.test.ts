import { describe, expect, test } from "bun:test";
import {
	BREAKPOINTS_DEFAULT_WIDTH,
	BREAKPOINTS_MAX_SHARE,
	DOCK_RAIL_WIDTH,
	FRAMES_DEFAULT_WIDTH,
	FRAMES_MAX_SHARE,
} from "@/ui/debug/dock/dockWidths";

/** Measured at the minimum window size (960×600) by the audit on 2026-12-01. */
const MINIMUM_DOCK_WIDTH = 676;
/** The dock beside a 1360-wide window, where both columns still fit at their stored widths. */
const WIDE_DOCK_WIDTH = 1076;

/** The three widths the columns render at: a pinned column is its stored width, capped by its share. */
function columnWidths(dock: number): { frames: number; variables: number; breakpoints: number } {
	const frames = Math.min(FRAMES_DEFAULT_WIDTH, Math.round(dock * FRAMES_MAX_SHARE));
	const breakpoints = Math.min(
		BREAKPOINTS_DEFAULT_WIDTH,
		Math.round(dock * BREAKPOINTS_MAX_SHARE),
	);
	return { frames, variables: dock - DOCK_RAIL_WIDTH - frames - breakpoints, breakpoints };
}

/**
 * Both pinned columns are stored pixel widths, so at the minimum window size they kept 260 and 240
 * and left the primary column 142px of a 676px dock: the one column holding the debugging content
 * was the narrowest of the three.
 */
describe("debug dock columns", () => {
	test("at the minimum window the variables column is the widest", () => {
		const { frames, variables, breakpoints } = columnWidths(MINIMUM_DOCK_WIDTH);
		expect(variables).toBeGreaterThan(frames);
		expect(variables).toBeGreaterThan(breakpoints);
	});

	test("at the minimum window no column falls below its splitter's floor", () => {
		const { frames, breakpoints } = columnWidths(MINIMUM_DOCK_WIDTH);
		expect(frames).toBeGreaterThanOrEqual(120);
		expect(breakpoints).toBeGreaterThanOrEqual(160);
	});

	test("a wide dock still honours the widths the user set", () => {
		expect(columnWidths(WIDE_DOCK_WIDTH)).toEqual({
			frames: FRAMES_DEFAULT_WIDTH,
			variables:
				WIDE_DOCK_WIDTH -
				DOCK_RAIL_WIDTH -
				FRAMES_DEFAULT_WIDTH -
				BREAKPOINTS_DEFAULT_WIDTH,
			breakpoints: BREAKPOINTS_DEFAULT_WIDTH,
		});
	});
});
