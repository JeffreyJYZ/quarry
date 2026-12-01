import type { ServerKind } from "@/lib/lsp/served";
import { useCallback, useRef, useState } from "react";
import { useDebugSession } from "@/lib/debug/session";
import { lspOverridesFrom } from "@/ui/app/lspOverrides";
import type { DiagnosticsLifecycleEvent } from "@/lib/lsp/lifecycle";
import { useLspRestart } from "@/ui/app/useLspRestart";
import { useShellDiagnostics } from "@/ui/app/useShellDiagnostics";
import type { RunConfiguration } from "@/lib/project/api";
import { useTests } from "@/lib/tests/useTests";
import { useTodos } from "@/lib/todo/useTodos";
import { useBuild } from "@/ui/app/useBuild";
import { useBookmarks } from "@/ui/app/useBookmarks";
import type { EditorHandle } from "@/ui/editor/Editor";
import { useEditorActions } from "@/ui/app/useEditorActions";
import { useGitState } from "@/ui/app/useGitState";
import { useOverlays } from "@/ui/app/useOverlays";
import { usePanels } from "@/ui/app/usePanels";
import { useShellRunControls } from "@/ui/app/useShellRunControls";
import { useSaveBuffers } from "@/ui/app/useSaveBuffers";
import { useSettings } from "@/ui/app/useSettings";
import { useShellSnapshot } from "@/ui/app/useShellSnapshot";
import { useSplit } from "@/ui/app/useSplit";
import { shellStatus } from "@/ui/app/status";

import { resetProjectState } from "@/ui/app/projectReset";
import { useShellGlue } from "@/ui/app/useShellGlue";
import { useWorkspace } from "@/ui/app/useWorkspace";
export type ShellModel = ReturnType<typeof useShell>;
/**
 * The whole shell, composed: each hook owns one slice of state, and the view gets it as one prop.
 */
export function useShell() {
	const overlays = useOverlays();
	const panels = usePanels();
	const [notice, setNotice] = useState<string | null>(null);
	const savePathsRef = useRef<(paths: string[]) => Promise<boolean>>(async () => false);
	const projectOpenedRef = useRef<() => void>(() => {});
	const editorRef = useRef<EditorHandle | null>(null);
	const runConfigurationsRef = useRef<RunConfiguration[]>([]);
	const lspRunningRef = useRef<ReadonlySet<ServerKind>>(new Set());
	// The workspace is built first, so the store it must reach with a close travels through a ref.
	const diagnosticsEventRef = useRef<(event: DiagnosticsLifecycleEvent) => void>(() => {});
	const workspace = useWorkspace({
		onNotice: setNotice,
		onProjectOpened: () => projectOpenedRef.current(),
		savePaths: (paths) => savePathsRef.current(paths),
		onDiagnosticsEvent: (event) => diagnosticsEventRef.current(event),
		setRevealTarget: overlays.setRevealTarget,
		setRevealToken: overlays.setRevealToken,
		setReferences: overlays.setReferences,
		setRefsOpen: overlays.setRefsOpen,
		setSearchOpen: overlays.setSearchOpen,
		setQuickOpenOpen: overlays.setQuickOpenOpen,
	});
	const root = workspace.project?.root ?? null;
	const activePath = workspace.activePath;
	const split = useSplit({ buffers: workspace.buffers, activePath });
	const todos = useTodos(root);
	const git = useGitState({ root, activePath, onNotice: setNotice });
	const runs = useShellRunControls(root, runConfigurationsRef, setNotice);
	const settings = useSettings({
		root,
		onNotice: setNotice,
		onOpenSettings: () => panels.setSettingsOpen(true),
	});

	const effective = settings.effective;
	const formatOnSaveRef = useRef(effective.formatOnSave);
	formatOnSaveRef.current = effective.formatOnSave;
	const save = useSaveBuffers({
		root,
		activePath,
		formatting: panels.formatting,
		buffersRef: workspace.buffersRef,
		activePathRef: workspace.activePathRef,
		editorRef,
		formatOnSaveRef,
		runningRef: lspRunningRef,
		setBuffers: workspace.setBuffers,
		setSaving: workspace.setSaving,
		setSaveStatus: panels.setSaveStatus,
		setFormatting: panels.setFormatting,
		onSaved: (path) => [git.forgetBlame(path), todos.noteSaved(path)],
		onBatchSaved: () => git.markSaved(),
	});
	savePathsRef.current = save.savePaths;

	const reportNotice = useCallback((message: string) => setNotice(message), []);
	const active = workspace.buffers.find((buffer) => buffer.path === activePath) ?? null;
	const lspOverrides = lspOverridesFrom(effective);
	const lspRestart = useLspRestart(setNotice);
	const { lspStatuses, diagnostics } = useShellDiagnostics({
		root,
		activePath: active?.path ?? null,
		activeText: active?.text ?? "",
		report: reportNotice,
		overrides: lspOverrides,
		profile: effective.buildProfile,
		onRestarted: lspRestart.settled,
		runningRef: lspRunningRef,
		restartToken: lspRestart.token,
		onError: reportNotice,
		editorBuffers: workspace.buffers,
		buildRoot: workspace.project?.buildRoot ?? null,
		cmakeBuildDir: settings.projectSettings?.cmakeBuildDir ?? null,
		backgroundDocuments: effective.backgroundDocuments,
	});
	diagnosticsEventRef.current = diagnostics.applyEvent;
	const debug = useDebugSession(root, settings.buildProfile);
	const build = useBuild({
		root,
		profile: settings.buildProfile,
		onDiagnostics: diagnostics.setBuildReport,
		onNotice: setNotice,
	});
	const editorActions = useEditorActions({
		root,
		activePath,
		cursor: overlays.cursor,
		debug,
		applyEdits: (edits) => void workspace.handleApplyEdits(edits),
		setBuffers: workspace.setBuffers,
		setFormatting: panels.setFormatting,
		onNotice: setNotice,
		onReferences: (locations) => {
			overlays.setReferences(locations);
			overlays.setRefsOpen(true);
		},
	});
	const tests = useTests(root);
	const bookmarks = useBookmarks({ root, activePath, onNotice: setNotice });
	// The dock stays where the user put it; only Run and the debugger open it.
	const panelExpanded = panels.panelOpen ?? false;
	const { missingTools, saveError } = shellStatus(settings.report, panels.saveStatus);
	// Everything that belonged to the previous project, cleared when a new one opens.
	projectOpenedRef.current = () =>
		resetProjectState({ git, panels, overlays, diagnostics, runs, split });

	const snapshotRef = useShellSnapshot({ workspace, panels, activePath, runs, settings, split });
	const { commands, runCommand, runDebug, restoring } = useShellGlue({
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
		debug,
		tests,
		bookmarks,
		split,
		root,
		activePath,
		cursor: overlays.cursor,
		panelExpanded,
		snapshotRef,
		onNotice: setNotice,
		restartLsp: lspRestart.restart,
	});

	return {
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
		debug,
		tests,
		todos,
		bookmarks,
		split,
		lspStatuses,
		restartLsp: lspRestart.restart,
		notice,
		setNotice,
		commands,
		runCommand,
		runDebug,
		editorRef,
		root,
		activePath,
		active,
		panelExpanded,
		missingTools,
		saveError,
		effective,
		restoring,
	};
}
