import { useCallback, useState } from "react";

/** The widths the dock opens with; a pinned column's stored width is never narrower than these. */
export const FRAMES_DEFAULT_WIDTH = 260;
export const BREAKPOINTS_DEFAULT_WIDTH = 240;

/** The icon rail is a fixed strip beside the three columns. */
export const DOCK_RAIL_WIDTH = 34;

/**
 * A pinned column holds its pixel width only while the dock can afford it: past its share of the
 * dock it gives way to the primary column. Both columns are stored pixel widths, so without a share
 * they kept 260 and 240 at the minimum window size and squeezed Variables and watches to 142px, so
 * the column holding the actual debugging content was the narrowest of the three.
 */
export const FRAMES_MAX_SHARE = 0.3;
export const BREAKPOINTS_MAX_SHARE = 0.25;

// Module-scoped so a tab switch (DebugDockBody unmount/remount) keeps the user's widths.
let framesWidth = FRAMES_DEFAULT_WIDTH;
let breakpointsWidth = BREAKPOINTS_DEFAULT_WIDTH;

/** Widths for the debug dock's resizable columns, shared across remounts. */
export function useDebugDockWidths(): {
	framesWidth: number;
	setFramesWidth: (next: number) => void;
	breakpointsWidth: number;
	setBreakpointsWidth: (next: number) => void;
} {
	const [frames, setFrames] = useState(framesWidth);
	const [breakpoints, setBreakpoints] = useState(breakpointsWidth);

	const setFramesWidth = useCallback((next: number) => {
		framesWidth = next;
		setFrames(next);
	}, []);

	const setBreakpointsWidth = useCallback((next: number) => {
		breakpointsWidth = next;
		setBreakpoints(next);
	}, []);

	return {
		framesWidth: frames,
		setFramesWidth,
		breakpointsWidth: breakpoints,
		setBreakpointsWidth,
	};
}
