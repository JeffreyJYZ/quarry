import { describe, expect, test } from "bun:test";
import { runBounded } from "@/lib/lsp/backgroundRunner";

describe("runBounded", () => {
	test("never exceeds the concurrency and yields between batches", async () => {
		let active = 0;
		let peak = 0;
		const original = globalThis.setTimeout;
		let yields = 0;
		globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
			yields += 1;
			return original(...args);
		}) as typeof setTimeout;
		try {
			await runBounded(
				Array.from({ length: 10 }, (_, index) => index),
				async () => {
					active += 1;
					peak = Math.max(peak, active);
					await Promise.resolve();
					active -= 1;
				},
				{ concurrency: 3, yieldMs: 1, alive: () => true },
			);
		} finally {
			globalThis.setTimeout = original;
		}
		expect(peak).toBeLessThanOrEqual(3);
		// Four batches, three gaps between them; the pass is not one long synchronous loop.
		expect(yields).toBe(3);
	});

	test("one failing file does not end the pass", async () => {
		const result = await runBounded(
			[1, 2, 3, 4],
			async (item) => {
				if (item === 2) throw new Error("unreadable");
			},
			{ concurrency: 2, yieldMs: 0, alive: () => true },
		);
		expect(result).toEqual({ done: 3, failed: 1, cancelled: false });
	});

	test("a stale pass stops before the next batch", async () => {
		let live = true;
		const seen: number[] = [];
		const result = await runBounded(
			[1, 2, 3, 4],
			async (item) => {
				seen.push(item);
				live = false;
			},
			{ concurrency: 2, yieldMs: 0, alive: () => live },
		);
		expect(seen).toEqual([1, 2]);
		expect(result.cancelled).toBe(true);
	});
});
