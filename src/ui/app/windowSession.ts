import type { WindowGeometry, WindowSession } from "@/lib/project/api";
import type { SessionSnapshot } from "@/ui/app/sessionSettings";

/**
 * This window's entry in the persisted set.
 *
 * Only what belongs to *this* window goes in: its project, tabs, panels and place on screen — the
 * user-wide half (preferences, recents, run configurations) stays in the shared file, so two windows
 * cannot fight over the editor font or a recently opened file.
 *
 * `root` is passed rather than read from `snapshot.project` because a project that would not open
 * still has a root worth keeping: its window must come back with that root when the folder does,
 * instead of being recorded as a window with no project.
 */
export function windowSessionFrom(
	snapshot: SessionSnapshot,
	label: string,
	root: string | null,
	geometry: WindowGeometry | null,
): WindowSession {
	return {
		label,
		root,
		openFiles: snapshot.buffers.map((buffer) => buffer.path),
		activeFile: snapshot.activePath,
		railCollapsed: snapshot.railCollapsed,
		gitOpen: snapshot.gitOpen,
		terminalOpen: snapshot.terminalOpen,
		disasmOpen: snapshot.disasmOpen,
		splitOpen: snapshot.splitOpen,
		splitPath: snapshot.splitPath,
		terminals: snapshot.terminals,
		activeTerminal: snapshot.activeTerminal,
		dockExpanded: snapshot.panelOpen,
		dockTab: snapshot.dockTab,
		geometry,
	};
}

/** The parts of a window's entry the restore applies to the shell it is opening. */
export type RestoredWindow = {
	root: string | null;
	openFiles: string[];
	activeFile: string | null;
};

/**
 * What to restore into a window that has no entry of its own.
 *
 * A file written before the list existed holds one window's state in the legacy fields, and the
 * backend already answers those as the `main` entry. A window that is still `null` has genuinely
 * never recorded itself — a second window opened for the first time — so it opens empty rather than
 * adopting the first window's project, which would show work the user did not open here.
 */
export function emptyRestore(): RestoredWindow {
	return { root: null, openFiles: [], activeFile: null };
}
