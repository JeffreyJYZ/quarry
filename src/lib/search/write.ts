/**
 * Writing one occurrence, or one file's occurrences, from the project palette.
 *
 * The project-wide replace is a backend command because it walks the tree. These two are narrower
 * and go through `readTextFile`/`writeTextFile`, which keep the file's own encoding: a `replace
 * one` on a GB18030 source must not rewrite it as UTF-8. Every path returns the files it wrote, so
 * the palette can run the same reload a project-wide replace does.
 */

import { invoke } from "@tauri-apps/api/core";
import type { FileBuffer, FileEncoding } from "@/lib/project/buffer";
import { dirtyReplaceMessage, dirtyReplaceTargets } from "@/lib/search/dirty";
import { replaceEveryInText, replaceOneInText } from "@/lib/search/occurrence";
import type { SearchOptions } from "@/lib/search/replace";

/** A file as read: its text plus the encoding it must be written back as. */
type TextFile = { text: string; encoding: FileEncoding };

/**
 * The two commands, called on the IPC layer the palette's tests already stand in for.
 *
 * Deliberately not `@/lib/project/api`'s wrappers: several suites mock that module wholesale, and a
 * mock of the barrel would decide what a replace here reads and writes.
 */
function readFile(path: string): Promise<TextFile> {
	return invoke<TextFile>("read_text_file", { path });
}

function writeFile(path: string, text: string, encoding: FileEncoding): Promise<void> {
	return invoke<void>("write_text_file", { path, text, encoding });
}

export type WriteOutcome = {
	/** Every file rewritten on disk, so the caller can drop its in-memory copy. */
	paths: string[];
	/** Replacements actually made; `0` means the hit was already gone and nothing was written. */
	count: number;
};

const NONE: WriteOutcome = { paths: [], count: 0 };

/** A dirty tab would be clobbered by a disk write, so the write is refused before it starts. */
export function blockedByDirty(buffers: readonly FileBuffer[], path: string): string | null {
	const blocked = dirtyReplaceTargets(buffers, [path]);
	return blocked.length === 0 ? null : dirtyReplaceMessage(blocked);
}

/** Replace the single occurrence at `line`/`column` inside `path`. */
export async function replaceOneAt(
	path: string,
	line: number,
	column: number,
	query: string,
	replacement: string,
	options: SearchOptions,
): Promise<WriteOutcome> {
	const file = await readFile(path);
	const next = replaceOneInText(file.text, query, replacement, options, line, column);
	if (!next.changed) return NONE;
	await writeFile(path, next.text, file.encoding);
	return { paths: [path], count: 1 };
}

/** Replace every occurrence inside `path`, leaving every other file alone. */
export async function replaceEveryInFile(
	path: string,
	query: string,
	replacement: string,
	options: SearchOptions,
): Promise<WriteOutcome> {
	const file = await readFile(path);
	const next = replaceEveryInText(file.text, query, replacement, options);
	if (next.count === 0) return NONE;
	await writeFile(path, next.text, file.encoding);
	return { paths: [path], count: next.count };
}
