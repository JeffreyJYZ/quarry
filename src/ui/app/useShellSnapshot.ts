import { currentWindowLabel } from "@/lib/project/api";
import { publishedTabs } from "@/ui/terminal/tabRegistry";
import { useSnapshotRef } from "@/ui/app/useSnapshotRef";
import type { useWorkspace } from "@/ui/app/useWorkspace";
import type { usePanels } from "@/ui/app/usePanels";
import type { useSettings } from "@/ui/app/useSettings";
import type { useRunControls } from "@/ui/app/useRunControls";
import type { useSplit } from "@/ui/app/useSplit";

type Workspace = ReturnType<typeof useWorkspace>;
type Panels = ReturnType<typeof usePanels>;
type Settings = ReturnType<typeof useSettings>;
type Runs = ReturnType<typeof useRunControls>;
type Split = ReturnType<typeof useSplit>;

export function useShellSnapshot(args: {
	workspace: Workspace;
	panels: Panels;
	activePath: string | null;
	runs: Runs;
	settings: Settings;
	split: Split;
}) {
	const { workspace, panels, activePath, runs, settings, split } = args;
	const label = currentWindowLabel();
	return useSnapshotRef(() => {
		// The terminal panel lives in a lazily-mounted dock region, so it publishes its shape instead
		// of handing it up: this reads whatever it last recorded, empty until the panel has opened.
		const terminals = publishedTabs(label);
		return {
			project: workspace.project,
			buffers: workspace.buffers,
			activePath,
			railCollapsed: panels.railCollapsed,
			gitOpen: panels.gitOpen,
			terminalOpen: panels.terminalOpen,
			disasmOpen: panels.disasmOpen,
			splitOpen: split.open,
			splitPath: split.path,
			terminals: terminals.tabs,
			activeTerminal: terminals.active,
			panelOpen: panels.panelOpen,
			dockTab: panels.dockTab,
			runConfigurations: runs.configurations,
			runForms: runs.runForms,
			preferences: settings.preferences,
			keybindings: settings.keybindings,
			recentFiles: workspace.recentFiles,
			newProjectParent: panels.newProjectParent,
		};
	});
}
