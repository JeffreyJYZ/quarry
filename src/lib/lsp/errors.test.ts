import { describe, expect, test } from "bun:test";
import {
	classifySymbolFailure,
	isMissingSessionError,
	symbolFailureNotice,
} from "@/lib/lsp/errors";

describe("isMissingSessionError", () => {
	test("the error a restart produces is not worth reporting", () => {
		expect(
			isMissingSessionError(
				new Error(
					"no language server session for clangd::/Users/jyz/dev/robotics/class/2026-11-5",
				),
			),
		).toBe(true);
	});

	test("a real failure is still reported", () => {
		expect(isMissingSessionError(new Error("clangd exited with status 1"))).toBe(false);
	});

	test("a non-error value does not throw and is not swallowed", () => {
		expect(isMissingSessionError("something else")).toBe(false);
	});
});

describe("classifySymbolFailure", () => {
	test("-32801 ContentModified is retryable, never wording", () => {
		const failure =
			'clangd rejected textDocument/documentSymbol: {"code":-32801,"message":"Request cancelled because the document was modified"}';
		expect(classifySymbolFailure(failure)).toBe("retryable");
		expect(symbolFailureNotice(failure, "symbols unavailable: ")).toBeNull();
	});

	test("the ContentModified name alone is retryable", () => {
		expect(classifySymbolFailure("ContentModified")).toBe("retryable");
	});

	test("a cancelled request is silent, not a message", () => {
		expect(classifySymbolFailure('{"code":-32800,"message":"Request cancelled"}')).toBe(
			"silent",
		);
		expect(symbolFailureNotice(new Error("request cancelled"))).toBeNull();
	});

	test("a torn-down session is silent", () => {
		expect(classifySymbolFailure(new Error("no language server session for clangd::/p"))).toBe(
			"silent",
		);
	});

	test("a real failure is shown with its own wording", () => {
		expect(classifySymbolFailure(new Error("clangd exited with status 1"))).toBe("show");
		expect(
			symbolFailureNotice(new Error("clangd exited with status 1"), "symbols unavailable: "),
		).toBe("symbols unavailable: clangd exited with status 1");
	});

	// The backend replaces a code it kept receiving with this line, because the code is classified
	// "ask again, say nothing" and once no newer ask exists that silence is the whole failure. If
	// this text ever started matching the retryable or silent rule, the popup would go blank again
	// with nothing to read — the exact defect, restored silently.
	test("the line a settled-on failure carries is shown, not swallowed", () => {
		const line = "clangd is still preparing /p/src/main.cpp: no symbols yet";
		expect(classifySymbolFailure(line)).toBe("show");
		expect(symbolFailureNotice(line)).toBe(line);
	});
});
