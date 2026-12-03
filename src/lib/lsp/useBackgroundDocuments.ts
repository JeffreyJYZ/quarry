import { useEffect, useMemo, useRef } from "react";
import {
	backgroundCandidates,
	BACKGROUND_BATCH_YIELD_MS,
	BACKGROUND_CONCURRENCY,
} from "@/lib/lsp/backgroundDocuments";
import { runBounded } from "@/lib/lsp/backgroundRunner";
import { sessionId, type ServerKind } from "@/lib/lsp/served";
import {
	lspChangeDocument,
	lspCloseDocument,
	lspOpenDocument,
	listFiles,
	onFsChanged,
	readTextFile,
} from "@/lib/project/api";
import { describeError } from "@/lib/project/errors";

export type BackgroundDocumentsOptions = {
	root: string | null;
	/** Build trees the project names itself, beyond the shared ignore list. */
	buildRoot: string | null;
	cmakeBuildDir: string | null;
	/** Every buffer the editor holds, not just the active one. */
	editorBuffers: readonly { path: string }[];
	enabled: boolean;
	running: ReadonlySet<ServerKind>;
	report: (message: string) => void;
};

type Opened = { kind: ServerKind; text: string };

/**
 * Open project source files so a push-only server publishes for files the user never visited.
 *
 * This is an addition: the editor's own document sync and the diagnostics feed are untouched. A
 * background document is read from disk, announced once, and re-sent when the watcher sees it change.
 * A real editor open takes the same document over through the backend's existing `open_document`,
 * which reuses a path it already holds rather than sending a second `didOpen`.
 */
export function useBackgroundDocuments(options: BackgroundDocumentsOptions): void {
	const { root, buildRoot, cmakeBuildDir, enabled, running, editorBuffers } = options;
	const editorPaths = useMemo(() => editorBuffers.map((buffer) => buffer.path), [editorBuffers]);
	const buildRoots = useMemo(() => [buildRoot, cmakeBuildDir], [buildRoot, cmakeBuildDir]);
	const opened = useRef(new Map<string, Opened>());
	const editor = useRef(editorPaths);
	editor.current = editorPaths;
	const report = useRef(options.report);
	report.current = options.report;
	const pass = useRef(0);

	// A project close, a switch, or the off switch retires every document this pass announced.
	useEffect(() => {
		if (root === null || !enabled) return;
		return () => {
			pass.current += 1;
			const tracked = opened.current;
			for (const [path, entry] of tracked) {
				void lspCloseDocument(sessionId(entry.kind, root), path).catch((error) => {
					report.current(`Close document: ${describeError(error)}`);
				});
			}
			tracked.clear();
		};
	}, [root, enabled]);

	// A restarted server holds none of these documents; let the next pass announce them again.
	useEffect(() => {
		const tracked = opened.current;
		for (const [path, entry] of tracked) {
			if (!running.has(entry.kind)) tracked.delete(path);
		}
	}, [running]);

	useEffect(() => {
		if (root === null || !enabled || running.size === 0) return;
		const token = ++pass.current;
		const alive = () => token === pass.current;
		const owned = editorPaths;
		const tracked = opened.current;
		for (const path of owned) tracked.delete(path);

		void (async () => {
			try {
				const files = await listFiles(root);
				if (!alive()) return;
				const candidates = backgroundCandidates(files, {
					buildRoots,
					editorPaths: owned,
					running,
				}).filter((candidate) => !tracked.has(candidate.path));
				const result = await runBounded(
					candidates,
					async ({ kind, path }) => {
						if (!alive() || editor.current.includes(path) || tracked.has(path)) return;
						const file = await readTextFile(path);
						if (!alive() || file.text === "") return;
						await lspOpenDocument(sessionId(kind, root), path, file.text);
						if (alive()) tracked.set(path, { kind, text: file.text });
					},
					{
						concurrency: BACKGROUND_CONCURRENCY,
						yieldMs: BACKGROUND_BATCH_YIELD_MS,
						alive,
					},
				);
				if (result.failed > 0 && alive()) {
					report.current(`Background analysis skipped ${result.failed} file(s)`);
				}
			} catch (error) {
				if (alive()) report.current(`Background analysis: ${describeError(error)}`);
			}
		})();
	}, [root, buildRoots, enabled, running, editorPaths]);

	// Re-send a background document whose file changed on disk, and forget one that disappeared.
	useEffect(() => {
		if (root === null) return;
		let live = true;
		let stop: (() => void) | undefined;
		void onFsChanged(async (event) => {
			if (event.root !== root) return;
			const tracked = opened.current;
			for (const path of event.paths) {
				const entry = tracked.get(path);
				if (entry === undefined) continue;
				if (editor.current.includes(path)) {
					tracked.delete(path);
					continue;
				}
				try {
					const file = await readTextFile(path);
					if (file.text === entry.text) continue;
					await lspChangeDocument(sessionId(entry.kind, root), path, file.text);
					if (tracked.get(path) === entry) {
						tracked.set(path, { kind: entry.kind, text: file.text });
					}
				} catch {
					tracked.delete(path);
					await lspCloseDocument(sessionId(entry.kind, root), path).catch(
						() => undefined,
					);
				}
			}
		}).then(
			(unlisten) => {
				if (live) stop = unlisten;
				else unlisten();
			},
			(error) => report.current(`Background analysis: ${describeError(error)}`),
		);
		return () => {
			live = false;
			stop?.();
		};
	}, [root]);
}
