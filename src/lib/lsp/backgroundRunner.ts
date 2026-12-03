/** A bounded, cancellable pass over a list. Shared by the background open and its tests. */

export type BoundedOptions = {
	concurrency: number;
	yieldMs: number;
	/** Checked before every batch, so a stale pass stops without waiting for the rest. */
	alive: () => boolean;
};

export type BoundedResult = { done: number; failed: number; cancelled: boolean };

/**
 * Run `task` on `items` in small batches, yielding to the event loop between them.
 *
 * `allSettled` keeps one bad file from ending the pass: a file that cannot be read or is too large
 * for the server is skipped, and the count comes back so the caller can say how many were opened.
 */
export async function runBounded<T>(
	items: readonly T[],
	task: (item: T) => Promise<void>,
	options: BoundedOptions,
): Promise<BoundedResult> {
	let done = 0;
	let failed = 0;
	for (let index = 0; index < items.length; index += options.concurrency) {
		if (!options.alive()) return { done, failed, cancelled: true };
		const batch = items.slice(index, index + options.concurrency);
		const results = await Promise.allSettled(batch.map(task));
		for (const result of results) {
			if (result.status === "fulfilled") done += 1;
			else failed += 1;
		}
		if (!options.alive()) return { done, failed, cancelled: true };
		if (index + options.concurrency < items.length && options.yieldMs > 0) {
			await new Promise((resolve) => setTimeout(resolve, options.yieldMs));
		}
	}
	return { done, failed, cancelled: false };
}
