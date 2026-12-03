/**
 * The measurement: does this clangd answer `textDocument/diagnostic` for a file it never opened,
 * and what does one pass over a real CMake project cost?
 *
 * Reuses the shared JSON-RPC client and the fixture the hand-off probe builds, so the exchange is
 * driven the same way as every other lsp probe in this repo. Nothing here changes the product.
 */

import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileUri, LspClient } from "../lsp-client";
import { buildProject } from "../lsp-cmake-probe/build";
import { productFlags } from "../lsp-cmake-probe/flags";
import { writeProject } from "../lsp-cmake-probe/fixture";

const TIMEOUT_MS = 20_000;
type Json = Record<string, unknown>;

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface Measurement {
	lines: string[];
	capabilities: string;
	unopened: string;
	opened: string;
	perFile: Array<{ file: string; ms: number; shape: string }>;
	totalMs: number;
	stderr: string;
}

/** Full capability key list plus the pull-related entries, so "absent" is proved, not inferred. */
function capabilityReport(caps: Json | undefined): string {
	if (caps === undefined) return "none";
	const keys = Object.keys(caps);
	const diagnostic = (caps.textDocument as Json | undefined)?.diagnostic;
	return `${keys.length} keys [${keys.join(",")}] diagnosticProvider=${JSON.stringify(caps.diagnosticProvider ?? null)} textDocument.diagnostic=${JSON.stringify(diagnostic ?? null)}`;
}

/** Ask once, time the round trip, and print the answer's shape without dumping whole messages. */
async function ask(
	client: LspClient,
	method: string,
	params: Json,
): Promise<{ ms: number; shape: string; raw: Json | null }> {
	const id = client.request(method, params);
	const started = Date.now();
	const response = await client.waitForResponse(id, TIMEOUT_MS);
	const ms = Date.now() - started;
	if (response === null) return { ms, shape: "NO RESPONSE", raw: null };
	const result = response.result as Json | undefined;
	const error = response.error as Json | undefined;
	if (error !== undefined) return { ms, shape: `error ${JSON.stringify(error)}`, raw: response };
	if (result === undefined) return { ms, shape: "null result", raw: response };
	const items = (result.items as Json[] | undefined) ?? [];
	const first = items[0] as Json | undefined;
	const shape = [
		`kind=${String(result.kind ?? "?")}`,
		`items=${items.length}`,
		first === undefined ? "empty" : `first=${JSON.stringify(first).slice(0, 220)}`,
	].join(" ");
	return { ms, shape, raw: response };
}

export async function measure(root: string, binary = "clangd"): Promise<Measurement> {
	const lines: string[] = [];
	const flags = productFlags(root);
	const project = writeProject();
	const built = buildProject(project);
	const files = ["src/main.cpp", "src/mathx.cpp", "include/mathx.hpp"] as const;
	const client = new LspClient({
		binary,
		cwd: project,
		args: [`${flags.dir}=${built.buildDir}`, `${flags.driver}=${built.compiler}`],
	});
	const perFile: Measurement["perFile"] = [];
	let capabilities = "unknown";
	let unopened = "unknown";
	let opened = "unknown";
	const startedAll = Date.now();
	try {
		const rootUri = fileUri(project);
		client.send({
			jsonrpc: "2.0",
			id: 1,
			method: "initialize",
			params: {
				processId: process.pid,
				rootUri,
				capabilities: { textDocument: { diagnostic: {} } },
				workspaceFolders: [{ uri: rootUri, name: "teacher_demo" }],
			},
		});
		const ready = Date.now() + TIMEOUT_MS;
		while (Date.now() < ready && !client.responses.some((r) => r.id === 1)) await sleep(50);
		const init = client.responses.find((r) => r.id === 1);
		if (init === undefined) throw new Error(`no initialize response: ${client.stderr}`);
		const caps = (init.result as Json | undefined)?.capabilities as Json | undefined;
		capabilities = capabilityReport(caps);
		lines.push(`  caps        ${capabilities}`);
		client.send({ jsonrpc: "2.0", method: "initialized", params: {} });

		const workspaceAsk = await ask(client, "workspace/diagnostic", {});
		lines.push(`  workspace   ${workspaceAsk.ms}ms  ${workspaceAsk.shape}`);

		// Pass one: never opened. No didOpen has been sent for any of these files.
		for (const file of files) {
			const answer = await ask(client, "textDocument/diagnostic", {
				textDocument: { uri: fileUri(join(project, file)) },
			});
			perFile.push({ file, ms: answer.ms, shape: answer.shape });
			lines.push(`  unopened ${file.padEnd(16)} ${answer.ms}ms  ${answer.shape}`);
		}
		unopened = perFile.map((entry) => `${entry.file}: ${entry.shape}`).join(" | ");

		// Pass two: the same file after didOpen, which the server has now parsed.
		const source = join(project, "src/main.cpp");
		client.send({
			jsonrpc: "2.0",
			method: "textDocument/didOpen",
			params: {
				textDocument: {
					uri: fileUri(source),
					languageId: "cpp",
					version: 1,
					text: readFileSync(source, "utf8"),
				},
			},
		});
		await sleep(1_500);
		const after = await ask(client, "textDocument/diagnostic", {
			textDocument: { uri: fileUri(source) },
		});
		opened = after.shape;
		lines.push(`  opened   src/main.cpp     ${after.ms}ms  ${after.shape}`);

		// Does a second identical ask come back as an unchanged chunk?
		const again = await ask(client, "textDocument/diagnostic", {
			textDocument: { uri: fileUri(source) },
		});
		lines.push(`  again    src/main.cpp     ${again.ms}ms  ${again.shape}`);
	} finally {
		client.kill();
		rmSync(project, { recursive: true, force: true });
	}
	return {
		lines,
		capabilities,
		unopened,
		opened,
		perFile,
		totalMs: Date.now() - startedAll,
		stderr: client.stderr,
	};
}
