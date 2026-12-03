/**
 * A file backend over a real temporary directory, for tests that create, rename and delete.
 *
 * It sits at the Tauri `invoke` seam, not at `@/lib/project/fileOps`, so the code under test is the
 * shipped path: the same command names, the same parameter names and the same refusals as
 * `src-tauri/src/files/max_files.rs` (`already exists: …`, `name must not contain a path
 * separator`). A test that mocked `createFile` would prove the mock works.
 */
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isUnder } from "@/lib/project/paths";

export type Entry = { name: string; path: string; isDir: boolean };

function validateName(name: string): void {
	if (name === "") throw new Error("name must not be empty");
	if (name.includes("/") || name.includes("\\")) {
		throw new Error("name must not contain a path separator");
	}
	if (name === "." || name === "..") throw new Error("name must not be '.' or '..'");
}

function exists(path: string): boolean {
	try {
		statSync(path);
		return true;
	} catch {
		return false;
	}
}

export const fileBackend = {
	/** The project root of the current test, made fresh by `reset()`. */
	root: "",

	reset(): string {
		if (fileBackend.root !== "") rmSync(fileBackend.root, { recursive: true, force: true });
		fileBackend.root = mkdtempSync(join(tmpdir(), "quarry-tree-"));
		return fileBackend.root;
	},

	cleanup(): void {
		if (fileBackend.root !== "") rmSync(fileBackend.root, { recursive: true, force: true });
		fileBackend.root = "";
	},

	/** What the tree would see in `path`: directories first, then names, both sorted. */
	list(path: string): Entry[] {
		return readdirSync(path, { withFileTypes: true })
			.map((item) => ({
				name: item.name,
				path: join(path, item.name),
				isDir: item.isDirectory(),
			}))
			.sort((a, b) =>
				a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1,
			);
	},

	async invoke(command: string, args?: Record<string, unknown>): Promise<unknown> {
		const name = String(args?.name ?? "");
		if (command === "list_dir") return fileBackend.list(String(args?.path));
		if (command === "create_file" || command === "create_dir") {
			validateName(name);
			const parent = String(args?.parent);
			const target = join(parent, name);
			if (exists(target)) throw `already exists: ${target}`;
			if (command === "create_file") writeFileSync(target, "");
			else mkdirSync(target);
			return target;
		}
		if (command === "rename_path") {
			validateName(name);
			const oldPath = String(args?.oldPath);
			const target = join(oldPath.slice(0, oldPath.lastIndexOf("/")), name);
			if (exists(target)) throw `already exists: ${target}`;
			renameSync(oldPath, target);
			return target;
		}
		if (command === "move_path") {
			const source = String(args?.source);
			const targetDir = String(args?.targetDir);
			if (isUnder(source, targetDir)) {
				throw new Error("cannot move a folder into itself or its descendant");
			}
			const target = join(targetDir, source.slice(source.lastIndexOf("/") + 1));
			if (exists(target)) throw `already exists: ${target}`;
			renameSync(source, target);
			return target;
		}
		if (command === "delete_path") {
			rmSync(String(args?.path), { recursive: true, force: true });
			return undefined;
		}
		return undefined;
	},
};
