#!/usr/bin/env bun
/**
 * Timing for the background-open path: bun run scripts/lsp-background-probe.ts
 */

import { join } from "node:path";
import { runBackgroundProbe } from "./lsp-background-probe/probe";

runBackgroundProbe(join(import.meta.dir, ".."))
	.then((report) => {
		console.log("clangd background open — quarry");
		console.log(report.lines.join("\n"));
		console.log(`  total       ${report.totalMs}ms including configure, build and startup`);
	})
	.catch((error) => {
		console.error(
			`lsp-background-probe: ${error instanceof Error ? error.message : String(error)}`,
		);
		process.exit(1);
	});
