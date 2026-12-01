import { useCallback, useRef } from "react";
import type { SessionSnapshot } from "@/ui/app/useSessionPersistence";
import type { BuildModel } from "@/ui/app/useBuild";
import type { EditorActions } from "@/ui/app/useEditorActions";
import type { useDebugSession } from "@/lib/debug/session";
import type { useDiagnosticsState } from "@/ui/app/useDiagnosticsState";
import type { useGitState } from "@/ui/app/useGitState";
import type { useOverlays } from "@/ui/app/useOverlays";
import type { usePanels } from "@/ui/app/usePanels";
import type { useRunControls } from "@/ui/app/useRunControls";
import type { useSaveBuffers } from "@/ui/app/useSaveBuffers";
import type { SplitEditor } from "@/ui/app/useSplit";
import { useBookmarkStep } from "@/ui/app/useBookmarkStep";
import type { BookmarksController } from "@/ui/app/useBookmarks";
import type { useSettings } from "@/ui/app/useSettings";
import type { useWorkspace } from "@/ui/app/useWorkspace";
import { shellCommands } from "@/ui/app/shellCommands";
import { useShellKeymaps } from "@/ui/app/useShellKeymaps";
import { makeLspCommandHandlers } from "@/ui/app/lspCommandHandlers";
import { useShellOpenPath } from "@/ui/app/useOpenPath";
import { useRunDebug } from "@/ui/app/useRunDebug";
import { useShellEffects } from "@/ui/app/useShellEffects";
import { useTestRefresh } from "@/ui/app/useTestRefresh";
import { useSessionPersistence } from "@/ui/app/useSessionPersistence";
import { launchFailureLines } from "@/lib/run/failureLines";

export type GlueOptions = {
	workspace: ReturnType<typeof useWorkspace>;
	overlays: ReturnType<typeof useOverlays>;
	panels: ReturnType<typeof usePanels>;
	settings: ReturnType<typeof useSettings>;
	git: ReturnType<typeof useGitState>;
	runs: ReturnType<typeof useRunControls>;
	save: ReturnType<typeof useSaveBuffers>;
	build: BuildModel;
	editorActions: EditorActions;
	diagnostics: ReturnType<typeof useDiagnosticsState>;
	debug: ReturnType<typeof useDebugSession>;
	tests: ReturnType<typeof import("@/lib/tests/useTests").useTests>;
	bookmarks: BookmarksController;
	split: SplitEditor;
	root: string | null;
	activePath: string | null;
	cursor: { line: number; character: number } | null;
	onNotice?: (message: string | null) => void;
	panelExpanded: boolean;
	restartLsp: () => void;
	snapshotRef: { current: SessionSnapshot };
};

/**
 * The cross-cutting wiring: accelerators, the command palette's list, and session persistence.
 *
 * Every hook above owns its own state; this one only reads across them, which is why it takes the
 * whole shell rather than growing its own.
 */
export function useShellGlue(options: GlueOptions) {
	const {
		workspace,
		overlays,
		panels,
		settings,
		git,
		runs,
		save,
		build,
		editorActions,
		diagnostics,
		split,
	} = options;
	const { debug, root, activePath, cursor, panelExpanded, snapshotRef, onNotice, restartLsp } =
		options;
	const { tests } = options;
	const { bookmarks } = options;
	const stepBookmark = useBookmarkStep({
		groups: bookmarks.groups,
		activePath,
		cursor,
		navigate: workspace.handleNavigate,
	});

	// Discovery follows the editor: asked for where a test can exist, refreshed when the file moves.
	useTestRefresh(tests, {
		projectKind: workspace.project?.kind ?? null,
		activePath,
		buffers: workspace.buffers,
	});

	const lspCommands = makeLspCommandHandlers({
		workspace,
		overlays: { setGotoMode: overlays.setGotoMode },
		activePath,
		cursor,
		onNotice,
	});

	const runDebug = useRunDebug({
		root,
		profile: settings.buildProfile,
		runs,
		debug,
		onReveal: workspace.handleNavigate,
		onOpenDebug: panels.showDebugger,
		onOpenRun: panels.showRun,
		// A failed build reported findings, so they join the list the Problems tab and the editor
		// markers already read. Where the message goes depends on the button: a run prints it where
		// its output would have been, a debug launch has no console and keeps the notice.
		onLaunchFailure: (failure, source) => {
			if (failure.stage === "build") diagnostics.setBuildReport(failure.diagnostics);
			if (source === "run") {
				runs.appendLog(launchFailureLines(failure, root));
				return;
			}
			onNotice?.(
				`${failure.stage === "build" ? "Build" : "Launch"} failed: ${failure.message}`,
			);
		},
	});

	useShellKeymaps({
		workspace,
		overlays,
		panels,
		settings,
		save,
		runs,
		debug,
		editorActions,
		lsp: lspCommands,
		runDebug: { run: runDebug.run, debugNow: runDebug.debugNow, stop: runDebug.stop },
		toggleSplit: split.toggle,
		stepBookmark,
		root,
		activePath,
		cursor,
		panelExpanded,
		restartLsp,
	});

	const commands = shellCommands({
		root,
		activePath,
		cursor,
		panelExpanded,
		workspace,
		overlays,
		panels,
		git,
		save,
		build,
		runs,
		debug,
		lsp: lspCommands,
		run: runDebug.run,
		debugNow: runDebug.debugNow,
		restartLsp,
		split,
		bookmarks,
		stepBookmark,
		onNotice,
	});

	const session = useSessionPersistence({
		snapshotRef,
		setters: {
			onPreferences: settings.restorePreferences,
			onKeybindings: settings.restoreKeybindings,
			onRailCollapsed: panels.setRailCollapsed,
			onGitOpen: panels.setGitOpen,
			onTerminalOpen: panels.setTerminalOpen,
			onDisasmOpen: panels.setDisasmOpen,
			onSplit: split.restore,
			onPanelOpen: panels.setPanelOpen,
			onRecentRoots: workspace.setRecentRoots,
			onRecentFiles: workspace.setRecentFiles,
			onNewProjectParent: panels.setNewProjectParent,
			onDockTab: panels.setDockTab,
			onRunConfigurations: (next) => runs.replaceConfigurations(next),
			onRunForms: (next) => runs.replaceRunForms(next),
			onProject: workspace.setProject,
			onBuffers: workspace.setBuffers,
			onActivePath: workspace.setActivePath,
			onNotice: settings.onNotice,
		},
	});
	useShellOpenPath(workspace, overlays, session.restoring);
	const dispatchRef = useRef<(id: string) => void>(() => {});
	dispatchRef.current = (id: string) => {
		if (id === "open-settings") {
			panels.setSettingsTab(root === null ? "user" : "project");
			panels.setSettingsOpen(true);
			return;
		}
		const command = commands.find((entry) => entry.id === id);
		if (command !== undefined && command.disabled !== true) command.run();
	};
	const runCommand = useCallback((id: string) => dispatchRef.current(id), []);
	useShellEffects(runCommand);
	return { commands, runCommand, runDebug, restoring: session.restoring };
}
