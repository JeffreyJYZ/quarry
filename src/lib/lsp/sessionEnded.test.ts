import { describe, expect, test } from "bun:test";
import { serverStoppedNotice } from "@/lib/lsp/sessionEnded";

describe("serverStoppedNotice", () => {
	test("names the server that stopped", () => {
		const notice = serverStoppedNotice("clangd");
		expect(notice).toContain("clangd");
		expect(notice).not.toContain("undefined");
	});

	test("every server kind gets its own wording", () => {
		expect(serverStoppedNotice("rust-analyzer")).not.toBe(serverStoppedNotice("clangd"));
	});

	test("says how to bring it back rather than only that it is gone", () => {
		expect(serverStoppedNotice("clangd")).toMatch(/reload/i);
	});
});
