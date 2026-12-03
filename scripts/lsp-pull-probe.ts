#!/usr/bin/env bun
/**
 * Pull-diagnostics feasibility probe: what does this clangd answer for unopened files?
 *
 * Usage: bun run scripts/lsp-pull-probe.ts
 */

import { join } from "node:path";
import { measure } from "./lsp-pull-probe/measure";

const binary = Bun.argv[2] ?? "clangd";
console.log(`binary      ${binary}`);
measure(join(import.meta.dir, ".."), binary)
	.then((report) => {
		console.log("clangd pull diagnostics — quarry");
		console.log(report.lines.join("\n"));
		console.log(
			`  total       ${report.totalMs}ms for ${report.perFile.length} unopened files`,
		);
		if (report.stderr.trim() !== "") {
			console.log("--- stderr ---");
			console.log(report.stderr.trim().split("\n").slice(-8).join("\n"));
		}
	})
	.catch((error) => {
		console.error(`lsp-pull-probe: ${error instanceof Error ? error.message : String(error)}`);
		process.exit(1);
	});
