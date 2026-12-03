import { rememberRoot } from "@/lib/project/api";

export function removeRecentRoot(roots: readonly string[], target: string): string[] {
	return roots.filter((entry) => entry !== target);
}

/**
 * Record a project the shell just opened and hand the stored list back to it.
 *
 * The write lives here, not in one caller, because a folder picked now and a project restored on
 * launch are both opens: without the restore path the list never learns about the project the user
 * actually lands in every morning. A failed write never blocks the open it describes.
 */
export async function recordRecentRoot(
	root: string,
	onRecent: (roots: string[]) => void,
): Promise<void> {
	try {
		onRecent(await rememberRoot(root));
	} catch {
		/* recents are a convenience, not a dependency of opening a project */
	}
}
