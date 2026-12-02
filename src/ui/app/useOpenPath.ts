import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef } from "react";
import { fileName } from "@/lib/project/paths";
import type { useOverlays } from "@/ui/app/useOverlays";
import type { useWorkspace } from "@/ui/app/useWorkspace";

/** What the backend queued for this window, with a one-based line. */
export type OpenPathRequest = {
	path: string;
	line: number | null;
	root: string;
};

export const OPEN_PATH_EVENT = "quarry-open-path";

type Options = {
	restoring: boolean;
	projectRoot: string | null;
	openRoot: (root: string) => Promise<void>;
	openPath: (path: string, name: string) => Promise<void>;
	setRevealTarget: (target: { line: number; character: number } | null) => void;
	setRevealToken: (update: (current: number) => number) => void;
};

/**
 * Drain the CLI requests addressed to this window, once its own session is back.
 *
 * The event only says "there is work"; the payload lives in a per-window backend queue, so a
 * request emitted before this listener existed is still picked up on the first drain.
 */
export function useOpenPath(options: Options): void {
	const latest = useRef(options);
	latest.current = options;
	const drain = useRef<() => void>(() => {});
	drain.current = () => {
		if (latest.current.restoring) return;
		void invoke<OpenPathRequest[]>("take_open_paths")
			.then((requests) => {
				void (async () => {
					for (const request of requests) await apply(request, latest.current);
				})();
			})
			.catch(() => {});
	};

	useEffect(() => {
		let cancelled = false;
		let unlisten: (() => void) | undefined;
		listen(OPEN_PATH_EVENT, () => {
			if (!cancelled) drain.current();
		}).then((fn) => {
			if (cancelled) fn();
			else unlisten = fn;
		});
		return () => {
			cancelled = true;
			unlisten?.();
		};
	}, []);

	// A cold-start request was queued before this listener existed, so the first restore completion
	// drains unconditionally. A warm event during restore is covered by the same drain afterwards.
	useEffect(() => {
		if (!options.restoring) drain.current();
	}, [options.restoring]);
}

/** Wire the shell's workspace and overlays into the CLI listener in one call. */
export function useShellOpenPath(
	workspace: ReturnType<typeof useWorkspace>,
	overlays: ReturnType<typeof useOverlays>,
	restoring: boolean,
): void {
	useOpenPath({
		restoring,
		projectRoot: workspace.project?.root ?? null,
		openRoot: workspace.openRoot,
		openPath: workspace.openPath,
		setRevealTarget: overlays.setRevealTarget,
		setRevealToken: overlays.setRevealToken,
	});
}

async function apply(request: OpenPathRequest, options: Options): Promise<void> {
	// Switching projects clears every buffer, so the file must be opened after the project lands.
	if (request.root !== options.projectRoot) await options.openRoot(request.root);
	await options.openPath(request.path, fileName(request.path));
	if (request.line !== null) {
		options.setRevealTarget({ line: Math.max(0, request.line - 1), character: 0 });
		options.setRevealToken((current) => current + 1);
	}
}
