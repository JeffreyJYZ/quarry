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

/** Tabs a read did not give back, named with the reason: a silent skip loses work. */
function plural(count: number): string {
	return count === 1 ? "tab" : "tabs";
}

/** Open one window's project and its tabs, answering what to tell the user. */
export async function restoreWindow(
	session: WindowSession,
	handlers: RestoreHandlers,
	isCancelled: () => boolean,
): Promise<string[]> {
	if (session.root === null) return [];

	try {
		const project = await openProject(session.root);
		if (isCancelled()) return [];
		handlers.onProject(project);
		handlers.onBuffers(() => []);
		handlers.onActivePath(null);
	} catch (error) {
		if (isCancelled()) return [];
		// The project is gone or unreadable: this window opens without it and says why, because
		// showing a different project here would be work the user did not open in this window.
		return [`could not reopen ${session.root}: ${describeError(error)}`];
	}

	const unreadable: string[] = [];
	const legacy: string[] = [];
	for (const path of session.openFiles) {
		if (isCancelled()) return [];
		const name = fileName(path);
		try {
			const file = await readTextFile(path);
			if (isCancelled()) return [];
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
		} catch (error) {
			unreadable.push(`${name}: ${describeError(error)}`);
		}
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
	return notices;
}
