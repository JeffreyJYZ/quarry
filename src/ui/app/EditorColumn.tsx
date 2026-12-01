import { useEffect, useMemo, type CSSProperties } from "react";
import { setDisassemblyOpener } from "@/lib/debug/disasm";
import { stopLocation } from "@/lib/debug/stopLocation";
import type { TestMarker } from "@/lib/tests/gutter";
import { todoLines } from "@/lib/todo/lines";
import type { EditorDebug } from "@/ui/editor/editorTypes";
import EditorStage from "@/ui/app/EditorStage";
import { Palettes } from "@/ui/app/BottomDock";
import CanvasPanels from "@/ui/app/CanvasPanels";
import { SHORTCUT_GROUPS } from "@/ui/app/shellShortcuts";
import { useDisasmSplit, useOpenPaths } from "@/ui/app/useStableProps";
import { useTestMarkers } from "@/ui/tests/useTestMarkers";
import type { ShellModel } from "@/ui/app/useShell";

/** The editor column: the tabs and surfaces, then the bottom slot and the palettes over it. */
export default function EditorColumn({ model }: { model: ShellModel }) {
	const { workspace, overlays, settings, diagnostics, editorActions, git, panels } = model;
	const { dockHeight, terminalHeight } = settings.panels;
	// The stop is read once, from the top frame, and handed to both panes: each one paints it only
	// when its own file is the stopped one.
	const stop = stopLocation(model.debug.status, model.debug.stopView);
	const debugStop: EditorDebug = {
		stopped: model.debug.status === "stopped",
		path: stop?.path ?? null,
		line: stop?.line ?? 0,
		runToCursor: model.debug.runToCursor,
	};

	// The dock's frame rows open the split through this registry; it is the shell's one owner of
	// "what is open", so the dock never needs a setter drilled through its columns.
	const openSplit = panels.setDisasmOpen;
	useEffect(() => {
		setDisassemblyOpener(() => openSplit(true));
		return () => setDisassemblyOpener(null);
	}, [openSplit]);

	// Both keep their identity until the data behind them changes, so a keystroke does not hand the
	// palettes a new path set or the split a new prop object.
	const openPaths = useOpenPaths(workspace.buffers);
	const testMarkers = useTestMarkers({
		path: model.activePath,
		text: model.active?.text ?? "",
		items: model.tests.items,
		results: model.tests.results,
		running: model.tests.running,
	});
	/** A click runs the test; a right-click, or the module's own marker, runs the whole group. */
	const runTestMarker = (marker: TestMarker, group: boolean) => {
		if (group || marker.kind === "group") model.tests.runAll(marker.group);
		else model.tests.runOne(marker.name);
		model.panels.showTests();
	};
	// The active buffer's own markers: the TODO window's pattern over the text the editor already
	// holds, so the gutter follows an edit without a project scan. The click opens that window.
	const todo = useMemo(() => {
		const markers = todoLines(model.active?.text ?? "");
		return { markers, onOpen: () => panels.showTodos() };
	}, [model.active?.text, panels.showTodos]);
	const disasm = useDisasmSplit({
		open: panels.disasmOpen,
		width: panels.disasmWidth,
		debug: model.debug,
		onWidthChange: panels.setDisasmWidth,
		setOpen: panels.setDisasmOpen,
	});
	// The right pane is resolved from the same buffer list as the tabs, so it always shows a file
	// that is really open; its markers follow its own text, never the active tab's.
	const splitPath = model.split.path;
	const splitBuffer =
		splitPath === null
			? null
			: (workspace.buffers.find((buffer) => buffer.path === splitPath) ?? null);
	const splitMarkers = useTestMarkers({
		path: splitBuffer?.path ?? null,
		text: splitBuffer?.text ?? "",
		items: model.tests.items,
		results: model.tests.results,
		running: model.tests.running,
	});
	const split = model.split.open
		? {
				buffer: splitBuffer,
				buffers: workspace.buffers,
				blockedPath: model.activePath,
				onPick: model.split.setPath,
				width: model.split.width,
				testMarkers: splitMarkers,
				onWidthChange: model.split.setWidth,
				onClose: model.split.close,
			}
		: null;

	return (
		<main
			className="canvas"
			style={
				{
					"--dock-height": `${dockHeight}px`,
					"--terminal-height": `${terminalHeight}px`,
				} as CSSProperties
			}
		>
			<EditorStage
				disasm={disasm}
				split={split}
				splitOpen={split !== null}
				project={workspace.project}
				root={model.root}
				active={model.active}
				activePath={model.activePath}
				buffers={workspace.buffers}
				recentRoots={workspace.recentRoots}
				onOpenRecent={(root) => void workspace.openRoot(root)}
				onOpenProject={() => void workspace.handleOpenProject()}
				onInitialized={(info) => void workspace.activate(info, info.openedRoot)}
				saving={workspace.saving}
				confirmClose={workspace.confirmClose}
				cursor={overlays.cursor}
				effective={settings.effective}
				editorRef={model.editorRef}
				diagnostics={diagnostics.diagnostics}
				breakpointLines={editorActions.breakpointLines}
				unverifiedLines={editorActions.unverifiedLines}
				testMarkers={testMarkers}
				onTestMarker={runTestMarker}
				todo={todo}
				blameOn={git.blameOn}
				blameByPath={git.blameByPath}
				debug={debugStop}
				revealTarget={overlays.revealTarget}
				revealToken={overlays.revealToken}
				onActivate={workspace.handleActivate}
				onClose={workspace.handleClose}
				onSaveClose={workspace.handleSaveClose}
				onDiscardClose={workspace.handleDiscardClose}
				onCancelClose={workspace.handleCancelClose}
				onChange={workspace.handleChange}
				onChangeFor={workspace.handleChangeFor}
				onToggleSplit={model.split.toggle}
				onNavigate={workspace.handleNavigate}
				onReferences={editorActions.handleReferences}
				onCursor={overlays.setCursor}
				onApplyEdits={workspace.handleApplyEdits}
				onToggleBreakpoint={editorActions.handleToggleBreakpoint}
				bookmarkLines={model.bookmarks.lines}
				onToggleBookmark={model.bookmarks.toggle}
				onNotice={model.setNotice}
			/>
			<CanvasPanels model={model} />
			<Palettes
				root={model.root}
				searchOpen={overlays.searchOpen}
				quickOpenOpen={overlays.quickOpenOpen}
				shortcutsOpen={overlays.shortcutsOpen}
				commandOpen={overlays.commandPaletteOpen}
				openPaths={openPaths}
				buffers={workspace.buffers}
				commands={model.commands}
				recentCommands={overlays.recentCommands}
				onRecentCommands={overlays.setRecentCommands}
				groups={SHORTCUT_GROUPS}
				bindings={settings.keybindings}
				onBindingsChange={settings.setKeybindings}
				onOpenMatch={workspace.handleOpenMatch}
				onOpenQuick={workspace.handleOpenQuick}
				// The backend rewrote these files on disk; take the new text now rather than waiting
				// for the watcher, so a save in that window cannot revert the replacement.
				onFilesReplaced={(paths) => void workspace.applyExternalChanges(paths)}
				onCloseSearch={() => overlays.setSearchOpen(false)}
				onCloseQuick={() => overlays.setQuickOpenOpen(false)}
				onCloseShortcuts={() => overlays.setShortcutsOpen(false)}
				onCloseCommands={() => overlays.setCommandPaletteOpen(false)}
			/>
		</main>
	);
}
