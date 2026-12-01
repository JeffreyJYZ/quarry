import type { Settings } from "@/lib/project/api";
import { readSettings, userWideFor, writeSettings } from "@/lib/project/api";
import type { RunConfiguration, RunFormEntry } from "@/lib/project/api";
import type { SessionSnapshot } from "@/ui/app/sessionSettings";
import { settingsFromSnapshot } from "@/ui/app/sessionSettings";
import type { DockTab } from "@/ui/tests/TestsDock";
import { isDockTab } from "@/ui/tests/parts";
import { normalizePreferences } from "@/lib/settings/model";
import { normalizeKeybindings } from "@/lib/keybindings/bindings";
import type { KeybindingMap } from "@/lib/keybindings/model";

export type UserWideSetters = {
	onPreferences: (value: Settings["preferences"]) => void;
	/** Rebindings restored from the file, or the documented chords when it held none. */
	onKeybindings: (value: KeybindingMap) => void;
	onRailCollapsed: (value: boolean) => void;
	onGitOpen: (value: boolean) => void;
	onPanelOpen: (value: boolean | null) => void;
	onRecentRoots: (value: string[]) => void;
	onRecentFiles: (value: string[]) => void;
	onNewProjectParent: (value: string) => void;
	onDockTab: (value: DockTab) => void;
	onRunConfigurations: (value: RunConfiguration[]) => void;
	onRunForms: (value: RunFormEntry[]) => void;
	onNotice: (message: string) => void;
};

/**
 * The user-wide half of the session: preferences, recents, run configurations, and the legacy
 * single-window fields a file written before the window list carries.
 *
 * None of this is per window. Two windows share one copy, which is what opening the same app twice
 * means, and it is the only half a plain whole-file save may write.
 */
export async function readUserWide(setters: UserWideSetters): Promise<Record<string, unknown>> {
	// A repaired file reports through the one notice channel; the snapshot stays a Settings.
	const settings = await readSettings((message) => setters.onNotice(message));
	setters.onPreferences(normalizePreferences(settings.preferences));
	setters.onKeybindings(normalizeKeybindings(settings.keybindings));
	setters.onRecentRoots(settings.recentRoots ?? []);
	setters.onRecentFiles(settings.recentFiles ?? []);
	setters.onNewProjectParent(settings.newProjectParent ?? "");
	setters.onRunConfigurations(settings.runConfigurations ?? []);
	setters.onRunForms(settings.runForms ?? []);
	const storedTab = settings.dockTab;
	setters.onDockTab(isDockTab(storedTab) ? storedTab : "problems");
	return settings;
}

/** Save the user-wide half; the window list is written by its own command and is never touched. */
export async function writeUserWide(
	preserved: Record<string, unknown>,
	snapshot: SessionSnapshot,
): Promise<void> {
	// `recentRoots` is written by its own command on every project open, so re-sending the value this
	// window read at launch would delete another window's just-opened project from Recents. The window
	// list is owned by its own command for the same reason.
	const { recentRoots: _recentRoots, windows: _windows, ...rest } = preserved;
	await writeSettings(userWideFor(rest, settingsFromSnapshot(snapshot)));
}
