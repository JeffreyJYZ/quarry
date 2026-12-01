import { type FileBuffer, encodingLabel, isLegacyEncoding } from "@/lib/project/buffer";
import { fileName } from "@/lib/project/paths";
import { describeError } from "@/lib/project/errors";
import { openProject, readTextFile } from "@/lib/project/api";
import type { ProjectInfo, WindowSession } from "@/lib/project/api";

/** What a restore reports back, so the notice channel stays owned by the hook. */
export type RestoreHandlers = {
	onProject: (project: ProjectInfo) => void;
	onBuffers: (updater: (current: FileBuffer[]) => FileBuffer[]) => void;
	onActivePath: (path: string | null) => void;
};

/** What a restore did, and what the caller must say about it. */
export type RestoreResult = {
	/** Lines to show in this window; empty when everything came back. */
	notices: string[];
	/**
	 * The root that would not open, when there was one.
	 *
	 * Its record is kept rather than overwritten: a folder that is missing now — an unplugged drive,
	 * a moved project — is not an empty project, and rewriting the entry as "no project" would delete
	 * the very thing the next launch needs to reopen it.
	 */
	failedRoot: string | null;
};

function plural(count: number): string {
	return count === 1 ? "tab" : "tabs";
}

/** Open one window's project and its tabs, answering what happened. */
export async function restoreWindow(
	session: WindowSession,
	handlers: RestoreHandlers,
	isCancelled: () => boolean,
): Promise<RestoreResult> {
	if (session.root === null) return { notices: [], failedRoot: null };

	try {
		const project = await openProject(session.root);
		if (isCancelled()) return { notices: [], failedRoot: null };
		handlers.onProject(project);
		handlers.onBuffers(() => []);
		handlers.onActivePath(null);
	} catch (error) {
		if (isCancelled()) return { notices: [], failedRoot: null };
		// This window opens without the project and says why: showing a different project here would
		// be work the user did not open in this window.
		return {
			notices: [`could not reopen ${session.root}: ${describeError(error)}`],
			failedRoot: session.root,
		};
	}

	// Reads run concurrently: a 14-tab session is 14 round trips before the window looks restored if
	// they are awaited one at a time, and no tab depends on another having landed first.
	const reads = await Promise.all(
		session.openFiles.map(async (path) => {
			try {
				const file = await readTextFile(path);
				return { path, file, error: null };
			} catch (error) {
				return { path, file: null, error: describeError(error) };
			}
		}),
	);
	if (isCancelled()) return { notices: [], failedRoot: null };

	const unreadable: string[] = [];
	const legacy: string[] = [];
	for (const { path, file, error } of reads) {
		const name = fileName(path);
		if (file === null) {
			unreadable.push(`${name}: ${error ?? "could not be read"}`);
			continue;
		}
		handlers.onBuffers((current) =>
			current.some((buffer) => buffer.path === path)
				? current
				: [
						...current,
						{
							path,
							name,
							text: file.text,
							loaded: file.text,
							encoding: file.encoding,
						},
					],
		);
		if (isLegacyEncoding(file.encoding))
			legacy.push(`${name} (${encodingLabel(file.encoding)})`);
	}

	const notices: string[] = [];
	if (unreadable.length > 0) {
		notices.push(
			`could not reopen ${unreadable.length} ${plural(unreadable.length)}: ${unreadable.join("; ")}`,
		);
	} else if (legacy.length > 0) {
		notices.push(`reopened not as UTF-8: ${legacy.join(", ")}`);
	}
	if (session.activeFile !== null && session.openFiles.includes(session.activeFile)) {
		handlers.onActivePath(session.activeFile);
	}
	return { notices, failedRoot: null };
}
