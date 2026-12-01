import "@/test/dom";
import { afterEach, describe, expect, mock, test } from "bun:test";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileBackend } from "@/test/fileBackend";

mock.module("@tauri-apps/api/core", () => ({ invoke: fileBackend.invoke }));

import FileTree from "@/ui/components/FileTree";

afterEach(() => {
	cleanup();
	fileBackend.cleanup();
});

function menuRows(): (string | null)[] {
	return Array.from(document.querySelectorAll('[role="menuitem"]')).map(
		(node) => node.textContent,
	);
}

function rowFor(name: string): HTMLElement {
	const row = Array.from(document.querySelectorAll<HTMLElement>('[role="treeitem"]')).find(
		(node) => node.textContent?.trim() === name,
	);
	if (row === undefined) throw new Error(`no row for ${name}`);
	return row;
}

async function typeName(value: string, key = "Enter") {
	const input = await waitFor(() => {
		const node = document.querySelector<HTMLInputElement>("input.tree-input");
		if (node === null) throw new Error("no create field");
		return node;
	});
	fireEvent.input(input, { target: { value } });
	fireEvent.keyDown(input, { key });
	return input;
}

function openMenu(node: Element) {
	act(() => {
		fireEvent.contextMenu(node, { clientX: 5, clientY: 5 });
	});
}

describe("the explorer's right-click menu", () => {
	test("a directory row offers create, rename, delete and reveal", async () => {
		const root = fileBackend.reset();
		mkdirSync(join(root, "src"));
		render(<FileTree root={root} activePath={null} onOpenFile={() => undefined} />);
		await waitFor(() => expect(document.querySelector('[role="treeitem"]')).not.toBeNull());

		openMenu(rowFor("src"));

		expect(menuRows()).toEqual([
			"New file",
			"New folder",
			"Rename",
			"Delete",
			"Reveal in Finder",
		]);
	});

	test("the empty space below the tree creates at the root without rename or delete", async () => {
		const root = fileBackend.reset();
		render(<FileTree root={root} activePath={null} onOpenFile={() => undefined} />);
		await waitFor(() => expect(document.querySelector(".tree-note")).not.toBeNull());

		openMenu(document.querySelector('[role="tree"]') as HTMLElement);

		expect(menuRows()).toEqual(["New file", "New folder"]);
	});

	test("New file creates the file at the root and opens it", async () => {
		const root = fileBackend.reset();
		const opened: string[] = [];
		render(<FileTree root={root} activePath={null} onOpenFile={(e) => opened.push(e.path)} />);
		await waitFor(() => expect(document.querySelector(".tree-note")).not.toBeNull());

		openMenu(document.querySelector('[role="tree"]') as HTMLElement);
		act(() => {
			fireEvent.click(document.querySelector('[role="menuitem"]') as HTMLElement);
		});
		await typeName("notes.txt");

		await waitFor(() => expect(readdirSync(root)).toContain("notes.txt"));
		expect(opened).toEqual([join(root, "notes.txt")]);
	});

	test("New file on a directory row creates inside that folder and opens it", async () => {
		const root = fileBackend.reset();
		mkdirSync(join(root, "src"));
		const opened: string[] = [];
		render(<FileTree root={root} activePath={null} onOpenFile={(e) => opened.push(e.path)} />);
		await waitFor(() => expect(document.querySelector('[role="treeitem"]')).not.toBeNull());

		openMenu(rowFor("src"));
		act(() => {
			fireEvent.click(document.querySelector('[role="menuitem"]') as HTMLElement);
		});
		await typeName("main.ts");

		await waitFor(() => expect(readdirSync(join(root, "src"))).toContain("main.ts"));
		expect(opened).toEqual([join(root, "src", "main.ts")]);
	});

	test("New folder creates it and the new row appears, selected", async () => {
		const root = fileBackend.reset();
		// A directory that sorts before the new one, so the new row is not merely the tree's first row.
		mkdirSync(join(root, "aaa"));
		render(<FileTree root={root} activePath={null} onOpenFile={() => undefined} />);
		await waitFor(() => expect(document.querySelector('[role="treeitem"]')).not.toBeNull());

		openMenu(document.querySelector('[role="tree"]') as HTMLElement);
		act(() => {
			const items = document.querySelectorAll('[role="menuitem"]');
			fireEvent.click(items[1] as HTMLElement);
		});
		await typeName("docs");

		await waitFor(() => expect(existsSync(join(root, "docs"))).toBe(true));
		await waitFor(() => expect(rowFor("docs")).toBeDefined());
		// The row the user just made is the tree's selection, so Enter on it continues from there.
		await waitFor(() => expect(rowFor("docs").getAttribute("aria-selected")).toBe("true"));
	});

	test("an existing name is refused with the backend's message", async () => {
		const root = fileBackend.reset();
		mkdirSync(join(root, "taken"));
		const notices: string[] = [];
		render(
			<FileTree
				root={root}
				activePath={null}
				onOpenFile={() => undefined}
				onNotice={(m) => notices.push(m)}
			/>,
		);
		await waitFor(() => expect(document.querySelector('[role="treeitem"]')).not.toBeNull());

		openMenu(document.querySelector('[role="tree"]') as HTMLElement);
		act(() => {
			const items = document.querySelectorAll('[role="menuitem"]');
			fireEvent.click(items[1] as HTMLElement);
		});
		await typeName("taken");

		await waitFor(() => expect(notices.length).toBe(1));
		expect(notices[0]).toContain("already exists");
	});

	test("a name with a path separator is refused, not created in a subdirectory", async () => {
		const root = fileBackend.reset();
		const notices: string[] = [];
		render(
			<FileTree
				root={root}
				activePath={null}
				onOpenFile={() => undefined}
				onNotice={(m) => notices.push(m)}
			/>,
		);
		await waitFor(() => expect(document.querySelector(".tree-note")).not.toBeNull());

		openMenu(document.querySelector('[role="tree"]') as HTMLElement);
		act(() => {
			fireEvent.click(document.querySelector('[role="menuitem"]') as HTMLElement);
		});
		await typeName("nested/file.txt");

		await waitFor(() => expect(notices.length).toBe(1));
		expect(notices[0]).toContain("path separator");
		expect(readdirSync(root)).toEqual([]);
	});

	test("Escape cancels without creating anything", async () => {
		const root = fileBackend.reset();
		render(<FileTree root={root} activePath={null} onOpenFile={() => undefined} />);
		await waitFor(() => expect(document.querySelector(".tree-note")).not.toBeNull());

		openMenu(document.querySelector('[role="tree"]') as HTMLElement);
		act(() => {
			fireEvent.click(document.querySelector('[role="menuitem"]') as HTMLElement);
		});
		await typeName("scratch.txt", "Escape");

		await waitFor(() => expect(document.querySelector("input.tree-input")).toBeNull());
		expect(readdirSync(root)).toEqual([]);
	});
});
