import type { FileBuffer } from "@/lib/project/buffer";
import type { KeybindingMap } from "@/lib/keybindings/model";
import { overridesOnly } from "@/lib/keybindings/bindings";
import type { ProjectInfo, RunConfiguration, RunFormEntry, Settings } from "@/lib/project/api";
import type { TerminalTabShape } from "@/lib/terminal/tabShape";
import type { DockTab } from "@/ui/tests/TestsDock";

/** Everything the shell restores on launch, and writes back while it runs. */
export type SessionSnapshot = {
	project: ProjectInfo | null;
	buffers: FileBuffer[];
	activePath: string | null;
	railCollapsed: boolean;
	gitOpen: boolean;
	terminalOpen: boolean;
	disasmOpen: boolean;
	/** Whether the editor split was open beside the active file. */
	splitOpen: boolean;
	/** The file that split showed, when it was one of the open ones. */
	splitPath: string | null;
	/** The terminal tabs as a shape: titles and start directories, never the processes behind them. */
	terminals: TerminalTabShape[];
	/** Index into `terminals` that had the keyboard. */
	activeTerminal: number;
	panelOpen: boolean | null;
	dockTab: DockTab;
	runConfigurations: RunConfiguration[];
	runForms: RunFormEntry[];
	preferences: Settings["preferences"];
	/** The user's rebindings; only the chords that differ from the documented ones are stored. */
	keybindings: KeybindingMap;
	recentFiles: string[];
	newProjectParent: string;
};

/**
 * The *user-wide* half of the snapshot, for the file every window shares.
 *
 * The window's own project, tabs and panels are deliberately absent: they belong to one window and
 * go through that window's entry instead. Writing them here as well would leave the last window to
 * save in charge of what every window restores, which is exactly the bug this split removes.
 */
export function settingsFromSnapshot(snapshot: SessionSnapshot): Partial<Settings> {
	return {
		recentFiles: snapshot.recentFiles,
		newProjectParent: snapshot.newProjectParent,
		runConfigurations: snapshot.runConfigurations,
		runForms: snapshot.runForms,
		preferences: snapshot.preferences,
		keybindings: overridesOnly(snapshot.keybindings),
	};
}
