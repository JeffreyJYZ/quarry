import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

/** The label `tauri.conf.json`'s window carries, and the one a legacy file restores into. */
export const MAIN_WINDOW_LABEL = "main";

/** Where a window was, in logical pixels, so a second display keeps its meaning. */
export type WindowGeometry = {
	x: number;
	y: number;
	width: number;
	height: number;
	maximized: boolean;
};

/** One terminal tab's shape: its title, if the user set one, and the directory it started in. */
export type TerminalTab = {
	title: string | null;
	cwd: string;
};

/** One window's own state: its project, tabs, panels and place on screen. */
export type WindowSession = {
	label: string;
	root: string | null;
	openFiles: string[];
	activeFile: string | null;
	railCollapsed: boolean;
	gitOpen: boolean;
	/** The terminal panel's shells do not survive a quit; only the panel itself comes back. */
	terminalOpen: boolean;
	/** The disassembly split beside the editor. */
	disasmOpen: boolean;
	/** The editor split beside the active file. */
	splitOpen: boolean;
	/** The file it showed, when that file was still open beside it. */
	splitPath: string | null;
	/**
	 * The terminal tabs as they were — count, titles and start directories, never processes.
	 *
	 * A shell's output cannot be replayed, so a restore gives each stored tab a fresh shell in its
	 * own directory. Nothing here claims a process survives a quit.
	 */
	terminals: TerminalTab[];
	/** Index into `terminals` that had the keyboard. */
	activeTerminal: number;
	dockExpanded: boolean | null;
	dockTab: string;
	geometry: WindowGeometry | null;
};

/**
 * This webview's own label.
 *
 * Outside Tauri (a plain browser, a unit test) there is no window to ask, so the conf's label is the
 * answer: one window is exactly what exists there.
 */
export function currentWindowLabel(): string {
	try {
		return getCurrentWindow().label;
	} catch {
		return MAIN_WINDOW_LABEL;
	}
}

/**
 * Opens another window of the same frontend.
 *
 * One process, one set of managed states: the new window loads the same app and shares the
 * language servers, debugger, terminals and run jobs the first one started. The backend answers the
 * label it gave the window, which is how that window finds its own stored state.
 */
export function newWindow(): Promise<string> {
	return invoke<string>("new_window");
}

/** Every window the file recorded, in the order they were last alive. */
export function readWindowSessions(): Promise<WindowSession[]> {
	return invoke<WindowSession[]>("read_window_sessions");
}

/** This window's entry, or `null` when the file has nothing for it yet. */
export function readWindowSession(label: string): Promise<WindowSession | null> {
	return invoke<WindowSession | null>("read_window_session", { label });
}

/** Record this window's state, adding it to the set when it is a new window. */
export function writeWindowSession(session: WindowSession): Promise<void> {
	return invoke<void>("write_window_session", { session });
}

/** Forget a closed window, so it stays closed on the next launch. */
export function forgetWindowSession(label: string): Promise<void> {
	return invoke<void>("forget_window_session", { label });
}

/**
 * Show this window once its restored state is applied.
 *
 * Windows are built hidden so the first frame is the restored shell rather than the empty one behind
 * it. A restore that threw still calls this: a window nobody shows is worse than an empty one.
 */
export function revealWindow(label: string): Promise<void> {
	return invoke<void>("reveal_window", { label });
}
