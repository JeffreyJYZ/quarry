/**
 * What one background pass costs on the repo's own C++ fixture.
 *
 * No product code: the same JSON-RPC client and the same CMake fixture the other lsp probes use.
 * It opens each served file from disk and counts what clangd publishes, which is the stream the
 * product's push path consumes.
 */

import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileUri, LspClient } from "../lsp-client";
import { buildProject } from "../lsp-cmake-probe/build";
import { productFlags } from "../lsp-cmake-probe/flags";
import { writeProject } from "../lsp-cmake-probe/fixture";

const TIMEOUT_MS = 20_000;
const FILES = ["src/main.cpp", "src/mathx.cpp", "include/mathx.hpp"] as const;

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface BackgroundReport {
	lines: string[];
	totalMs: number;
	published: number;
}

export async function runBackgroundProbe(root: string): Promise<BackgroundReport> {
	const flags = productFlags(root);
	const project = writeProject();
	const built = buildProject(project);
	const client = new LspClient({
		binary: "clangd",
		cwd: project,
		args: [`${flags.dir}=${built.buildDir}`, `${flags.driver}=${built.compiler}`],
	});
	const lines: string[] = [];
	const perFile: Array<{ file: string; ms: number }> = [];
	let published = 0;
	const started = Date.now();
	try {
		const rootUri = fileUri(project);
		client.send({
			jsonrpc: "2.0",
			id: 1,
			method: "initialize",
			params: {
				processId: process.pid,
				rootUri,
				capabilities: {},
				workspaceFolders: [{ uri: rootUri, name: "teacher_demo" }],
			},
		});
		const ready = Date.now() + TIMEOUT_MS;
		while (Date.now() < ready && !client.responses.some((response) => response.id === 1)) {
			await sleep(50);
		}
		if (!client.responses.some((response) => response.id === 1)) {
			throw new Error(`no initialize response: ${client.stderr}`);
		}
		client.send({ jsonrpc: "2.0", method: "initialized", params: {} });
		await sleep(300);
		lines.push(
			`  before     ${client.notificationsOf("textDocument/publishDiagnostics").length} publish(es) with no file opened`,
		);

		for (const file of FILES) {
			const path = join(project, file);
			const began = Date.now();
			client.send({
				jsonrpc: "2.0",
				method: "textDocument/didOpen",
				params: {
					textDocument: {
						uri: fileUri(path),
						languageId: "cpp",
						version: 1,
						text: readFileSync(path, "utf8"),
					},
				},
			});
			perFile.push({ file, ms: Date.now() - began });
		}
		const deadline = Date.now() + TIMEOUT_MS;
		while (Date.now() < deadline && published < FILES.length) {
			published = client.notificationsOf("textDocument/publishDiagnostics").length;
			if (published < FILES.length) await sleep(50);
		}
		published = client.notificationsOf("textDocument/publishDiagnostics").length;
	} finally {
		client.kill();
		rmSync(project, { recursive: true, force: true });
	}
	for (const entry of perFile) {
		lines.push(`  open       ${entry.file.padEnd(16)} ${entry.ms}ms (send only)`);
	}
	lines.push(`  published  ${published} publish(es) for ${FILES.length} opened files`);
	return { lines, totalMs: Date.now() - started, published };
}
