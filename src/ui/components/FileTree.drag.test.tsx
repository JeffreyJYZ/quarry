import "@/test/dom";
import { afterEach, describe, expect, mock, test } from "bun:test";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileBackend } from "@/test/fileBackend";

mock.module("@tauri-apps/api/core", () => ({ invoke: fileBackend.invoke }));

import { remapBuffers } from "@/lib/project/rename";
import FileTree from "@/ui/components/FileTree";

/** A DataTransfer with the private MIME type, so an outside drag cannot supply it by accident. */
function transfer(withTreeType = true): DataTransfer {
	const store = new Map<string, string>();
	if (!withTreeType) store.set("text/uri-list", "file:///outside.txt");
	return {
		get types() {
			return [...store.keys()];
		},
		effectAllowed: "all",
		dropEffect: "none",
		setData(type: string, value: string) {
			store.set(type, value);
		},
		getData(type: string) {
			return store.get(type) ?? "";
		},
	} as unknown as DataTransfer;
}

function rowFor(name: string): HTMLElement {
	const row = Array.from(document.querySelectorAll<HTMLElement>('[role="treeitem"]')).find(
		(node) => node.textContent?.trim() === name,
	);
	if (row === undefined) throw new Error(`no row for ${name}`);
	return row;
}

function drag(source: string, target: string, data: DataTransfer) {
	act(() => {
		fireEvent.dragStart(rowFor(source), { dataTransfer: data });
		fireEvent.dragOver(rowFor(target), { dataTransfer: data });
		fireEvent.drop(rowFor(target), { dataTransfer: data });
	});
}

afterEach(() => {
	cleanup();
	fileBackend.cleanup();
});

describe("dragging an Explorer row onto a folder", () => {
	test("moves the file and tells the tab owner where it went", async () => {
		const root = fileBackend.reset();
		mkdirSync(join(root, "dest"));
		writeFileSync(join(root, "a.txt"), "hello\n");
		const moved: string[][] = [];
		const notices: string[] = [];
		render(
			<FileTree
				root={root}
				activePath={null}
				onOpenFile={() => undefined}
				onFileRenamed={(from, to) => moved.push([from, to])}
				onNotice={(message) => notices.push(message)}
			/>,
		);
		await waitFor(() => expect(rowFor("a.txt")).toBeDefined());
		await waitFor(() => expect(rowFor("dest")).toBeDefined());

		drag("a.txt", "dest", transfer());

		const oldPath = join(root, "a.txt");
		const newPath = join(root, "dest", "a.txt");
		await waitFor(() => expect(existsSync(newPath)).toBe(true));
		expect(existsSync(oldPath)).toBe(false);
		expect(notices).toEqual([]);
		// The tab-owner callback is the one AppBody uses to remap open buffers.
		expect(moved).toEqual([[oldPath, newPath]]);
		const buffer = { path: oldPath, name: "a.txt", text: "hello\n", loaded: "hello\n" };
		expect(remapBuffers([buffer], moved[0][0], moved[0][1])[0].path).toBe(newPath);
	});

	test("refuses a folder dropped into itself or its descendant", async () => {
		const root = fileBackend.reset();
		mkdirSync(join(root, "outer/inner"), { recursive: true });
		const notices: string[] = [];
		render(
			<FileTree
				root={root}
				activePath={null}
				onOpenFile={() => undefined}
				onNotice={(message) => notices.push(message)}
			/>,
		);
		await waitFor(() => expect(rowFor("outer")).toBeDefined());
		act(() => {
			fireEvent.click(rowFor("outer"));
		});
		await waitFor(() => expect(rowFor("inner")).toBeDefined());

		drag("outer", "inner", transfer());
		await waitFor(() => expect(notices.length).toBe(1));
		expect(notices[0]).toContain("itself or its descendant");
		expect(existsSync(join(root, "outer/inner"))).toBe(true);
		expect(existsSync(join(root, "inner"))).toBe(false);

		drag("outer", "outer", transfer());
		await waitFor(() => expect(notices.length).toBe(2));
	});

	test("refuses a drop that would overwrite an existing entry", async () => {
		const root = fileBackend.reset();
		mkdirSync(join(root, "dest"));
		writeFileSync(join(root, "a.txt"), "source\n");
		writeFileSync(join(root, "dest", "a.txt"), "keep\n");
		const notices: string[] = [];
		render(
			<FileTree
				root={root}
				activePath={null}
				onOpenFile={() => undefined}
				onNotice={(message) => notices.push(message)}
			/>,
		);
		await waitFor(() => expect(rowFor("a.txt")).toBeDefined());
		await waitFor(() => expect(rowFor("dest")).toBeDefined());

		drag("a.txt", "dest", transfer());

		await waitFor(() => expect(notices.length).toBe(1));
		expect(notices[0]).toContain("already exists");
		expect(existsSync(join(root, "a.txt"))).toBe(true);
		expect(readFileSync(join(root, "dest", "a.txt"), "utf8")).toBe("keep\n");
	});

	test("a drag from outside the app does not move anything", async () => {
		const root = fileBackend.reset();
		mkdirSync(join(root, "dest"));
		writeFileSync(join(root, "a.txt"), "x");
		render(<FileTree root={root} activePath={null} onOpenFile={() => undefined} />);
		const data = transfer();
		await waitFor(() => expect(rowFor("a.txt")).toBeDefined());
		act(() => {
			fireEvent.dragStart(rowFor("a.txt"), { dataTransfer: data });
		});
		// A file dragged in from the OS carries its own types, not the Explorer's private one.
		const outside = transfer(false);
		act(() => {
			fireEvent.dragOver(rowFor("dest"), { dataTransfer: outside });
			fireEvent.drop(rowFor("dest"), { dataTransfer: outside });
		});
		await waitFor(() => expect(rowFor("a.txt")).toBeDefined());
		expect(existsSync(join(root, "a.txt"))).toBe(true);
		expect(existsSync(join(root, "dest", "a.txt"))).toBe(false);
	});
});
