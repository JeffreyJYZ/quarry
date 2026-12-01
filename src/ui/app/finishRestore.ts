import { describeError } from "@/lib/project/errors";

/**
 * Finish a window's restore: report a failure, then show the window either way.
 *
 * A window is built hidden so its first frame is the restored shell, not the empty one a restore
 * then fills in. That makes the reveal the last step of every restore — the successful one and the
 * one that threw — because a window nobody shows is worse than one that comes back empty.
 */
export async function finishRestore(options: {
	run: () => Promise<void>;
	reveal: () => Promise<void>;
	onFailure: (message: string) => void;
}): Promise<void> {
	try {
		await options.run();
	} catch (error) {
		options.onFailure(describeError(error));
	} finally {
		await options.reveal().catch(() => undefined);
	}
}
