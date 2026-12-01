import { currentWindowLabel, type WindowSession } from "@/lib/project/api";
import type { Settings } from "@/lib/project/api";
import type { ProjectInfo, RunConfiguration, RunFormEntry } from "@/lib/project/api";
import type { FileBuffer } from "@/lib/project/buffer";
import type { KeybindingMap } from "@/lib/keybindings/model";
import type { DockTab } from "@/ui/tests/TestsDock";
import { isDockTab } from "@/ui/tests/parts";
import { restoreWindow } from "@/ui/app/sessionRestore";
import { parkRestoredTabs } from "@/ui/terminal/restoredTabs";
import { recordRecentRoot } from "@/lib/projects/recent";

export type SessionSetters = {
	onPreferences: (value: Settings["preferences"]) => void;
	/** Rebindings restored from the file, or the documented chords when it held none. */
	onKeybindings: (value: KeybindingMap) => void;
	onRailCollapsed: (value: boolean) => void;
	onGitOpen: (value: boolean) => void;
	onTerminalOpen: (value: boolean) => void;
	onDisasmOpen: (value: boolean) => void;
	onPanelOpen: (value: boolean | null) => void;
	onRecentRoots: (value: string[]) => void;
	onRecentFiles: (value: string[]) => void;
	onNewProjectParent: (value: string) => void;
	onDockTab: (value: DockTab) => void;
	/** Put back the editor split the entry recorded: whether it was open, and what it showed. */
	onSplit: (open: boolean, path: string | null) => void;
	onRunConfigurations: (value: RunConfiguration[]) => void;
	onRunForms: (value: RunFormEntry[]) => void;
	onProject: (value: ProjectInfo) => void;
	onBuffers: (updater: (current: FileBuffer[]) => FileBuffer[]) => void;
	onActivePath: (value: string | null) => void;
	onNotice: (message: string) => void;
};

/**
 * Apply one window's entry to the shell that is opening.
 *
 * A window with no entry has never recorded itself — a second window opened for the first time — so
 * it opens empty rather than adopting the first window's project, which would show work the user did
 * not open in this window.
 */
export async function restoreThisWindow(
	session: WindowSession | null,
	setters: SessionSetters,
	isCancelled: () => boolean,
): Promise<string | null> {
	if (session === null) return null;
	setters.onRailCollapsed(session.railCollapsed);
	setters.onGitOpen(session.gitOpen);
	setters.onTerminalOpen(session.terminalOpen);
	setters.onDisasmOpen(session.disasmOpen);
	setters.onSplit(session.splitOpen, session.splitPath);
	setters.onPanelOpen(session.dockExpanded);
	setters.onDockTab(isDockTab(session.dockTab) ? session.dockTab : "problems");
	// The terminal panel mounts lazily, after this has finished, so its shape waits for it here. The
	// tabs come back as fresh shells in their own directories: a process is never restored.
	parkRestoredTabs(currentWindowLabel(), {
		tabs: session.terminals,
		active: session.activeTerminal,
	});
	const result = await restoreWindow(
		session,
		{
			onProject: setters.onProject,
			onBuffers: setters.onBuffers,
			onActivePath: setters.onActivePath,
		},
		isCancelled,
	);
	// A restored project was opened too. Recording it here is what keeps Recents from only ever
	// knowing the folders the user picked with the dialog.
	if (result.failedRoot === null && session.root !== null) {
		await recordRecentRoot(session.root, setters.onRecentRoots);
	}
	for (const notice of result.notices) setters.onNotice(notice);
	return result.failedRoot;
}
