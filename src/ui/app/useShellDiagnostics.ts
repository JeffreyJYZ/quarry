import type { ServerKind } from "@/lib/lsp/served";
import { type MutableRefObject, useEffect } from "react";

import type { LspStatusMap } from "@/lib/lsp/session";
import { useBackgroundDocuments } from "@/lib/lsp/useBackgroundDocuments";
import { useDiagnosticsState } from "@/ui/app/useDiagnosticsState";
import { useLspWiring } from "@/ui/app/useLspWiring";

export type ShellDiagnosticsOptions = {
	root: string | null;
	activePath: string | null;
	activeText: string;
	report: (message: string) => void;
	overrides: Partial<Record<ServerKind, { path?: string; args?: string[] }>>;
	/** The build profile in effect: the CMake hand-off analyses the tree it configures for. */
	profile: string;
	runningRef: MutableRefObject<ReadonlySet<ServerKind>>;
	restartToken: number;
	onRestarted: (token: number) => void;
	onError: (message: string) => void;
	/** Project build trees, which background opens must not announce. */
	buildRoot?: string | null;
	cmakeBuildDir?: string | null;
	/** Every editor buffer, so a real open keeps its document to itself. */
	editorBuffers?: readonly { path: string }[];
	/** User switch for the background pass; defaults on. */
	backgroundDocuments?: boolean;
};

/**
 * The language servers and the diagnostics they publish, as one unit.
 *
 * They are built together because the store has to hear about a server that stops: `running` is
 * what tells it which published findings just lost the program that produced them, and the same
 * end-of-session event takes the status chip down.
 */
export function useShellDiagnostics(options: ShellDiagnosticsOptions): {
	lspStatuses: LspStatusMap;
	diagnostics: ReturnType<typeof useDiagnosticsState>;
} {
	const lsp = useLspWiring({
		root: options.root,
		activePath: options.activePath,
		activeText: options.activeText,
		report: options.report,
		overrides: options.overrides,
		profile: options.profile,
		onRestarted: options.onRestarted,
		runningRef: options.runningRef,
		restartToken: options.restartToken,
	});
	const diagnostics = useDiagnosticsState({
		root: options.root,
		activePath: options.activePath,
		running: lsp.running,
		onServerEnd: lsp.markEnded,
		onServerStopped: lsp.reportStopped,
		onError: options.onError,
	});
	useBackgroundDocuments({
		root: options.root,
		buildRoot: options.buildRoot ?? null,
		cmakeBuildDir: options.cmakeBuildDir ?? null,
		editorBuffers: options.editorBuffers ?? [],
		enabled: options.backgroundDocuments ?? true,
		running: lsp.running,
		report: options.report,
	});
	// A restart reuses the same session identity, so nothing in the old map can be mistaken for the
	// new server's answer. Clear before the replacement publishes, or rows the user already fixed
	// linger until that server happens to republish the file.
	const { clearServer } = diagnostics;
	const { restartToken } = options;
	useEffect(() => {
		if (restartToken === 0) return;
		clearServer();
	}, [restartToken, clearServer]);
	return { lspStatuses: lsp.statuses, diagnostics };
}
