/**
 * A tiny Tauri stand-in for search tests. It speaks the two IPC commands the palette uses and
 * performs them against a real temp directory, so the UI is exercised through the same seam the
 * backend occupies without stubbing the result of a replace.
 *
 * It mirrors the backend's own rules: one row per match (not per line), smart case while the case
 * toggle is off, and a replacement counted per match. A stub that collapsed a line or ignored smart
 * case would make the UI agree with itself and disagree with what really ships.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type Invocation = { command: string; args: Record<string, unknown> };

function filesUnder(root: string): string[] {
	const out: string[] = [];
	for (const entry of readdirSync(root, { withFileTypes: true })) {
		if (entry.name.startsWith(".")) continue;
		const path = join(root, entry.name);
		if (entry.isDirectory()) out.push(...filesUnder(path));
		else if (entry.isFile()) out.push(path);
	}
	return out;
}

/** `rg --smart-case`: an uppercase literal in the pattern keeps it exact. */
function eitherCase(query: string, caseSensitive: boolean): boolean {
	if (caseSensitive) return false;
	return ![...query].some((character) => character !== character.toLowerCase());
}

function compile(query: string, fixed: boolean, caseSensitive: boolean): RegExp {
	const source = fixed ? query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : query;
	return new RegExp(source, eitherCase(query, caseSensitive) ? "gi" : "g");
}

/** An invoke that actually reads and rewrites `root`, recording every call for assertions. */
export function searchBackend() {
	const calls: Invocation[] = [];
	const invoke = async (command: string, args?: Record<string, unknown>) => {
		const input = args ?? {};
		calls.push({ command, args: input });
		// The narrow replaces read and write one file through the app's own commands, so they are
		// served here as well: a stand-in that only knew the project-wide command would make every
		// single-hit replace look like a bug in the palette.
		if (command === "read_text_file") {
			return { text: readFileSync(String(input.path), "utf8"), encoding: "utf8" };
		}
		if (command === "write_text_file") {
			writeFileSync(String(input.path), String(input.text));
			return null;
		}
		const fixed = input.fixedStrings === true;
		const sensitive = input.caseSensitive === true;
		if (command === "search_project" || command === "replace_project") {
			const query = String(input.query ?? "");
			if (query === "") throw new Error("query cannot be empty");
			const matcher = compile(query, fixed, sensitive);
			const paths = filesUnder(String(input.root));
			const matches: { path: string; line: number; column: number; text: string }[] = [];
			let replacements = 0;
			for (const path of paths) {
				const text = readFileSync(path, "utf8");
				const lines = text.split(/\r?\n/);
				let changed = false;
				for (let index = 0; index < lines.length; index += 1) {
					const line = lines[index] as string;
					matcher.lastIndex = 0;
					const found = [...line.matchAll(matcher)];
					for (const hit of found) {
						matches.push({
							path,
							line: index + 1,
							column: (hit.index ?? 0) + 1,
							text: line,
						});
						replacements += 1;
					}
					if (command === "replace_project" && found.length > 0) {
						lines[index] = line.replace(
							compile(query, fixed, sensitive),
							String(input.replacement ?? ""),
						);
						changed = true;
					}
				}
				if (changed) writeFileSync(path, lines.join("\n"));
			}
			if (command === "search_project") {
				return { matches, truncated: false, durationMs: 1 };
			}
			return {
				files_changed: new Set(matches.map((match) => match.path)).size,
				replacements,
				errors: [],
			};
		}
		throw new Error(`unexpected command: ${command}`);
	};
	return { calls, invoke };
}
