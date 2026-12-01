/**
 * The palette mounted the way the app mounts it, against a real temp directory.
 *
 * The backend stand-in is installed here rather than in each test file, because a module mock has to
 * be registered before `SearchPalette` is imported; a second copy in another file would either
 * re-register it or lose it. Both stage suites import this one.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, mock } from "bun:test";
import { act, fireEvent, render, waitFor } from "@/test/render";
import { useState } from "react";
import type { FileBuffer } from "@/lib/project/buffer";
import { searchBackend, type Invocation } from "@/test/searchBackend";

export type OpenMatch = (path: string, line: number, column: number, text: string) => void;

const actual = await import("@tauri-apps/api/core");
export const backend = searchBackend();
mock.module("@tauri-apps/api/core", () => ({ ...actual, invoke: backend.invoke }));
export const SearchPalette = (await import("@/ui/search/SearchPalette")).default;

/** The editor tab the replace has to keep current, plus the palette over it. */
function Harness({
	path,
	onOpen,
	onReplaced,
}: {
	path: string;
	onOpen: OpenMatch;
	onReplaced: (paths: string[]) => void;
}) {
	const [buffers, setBuffers] = useState<FileBuffer[]>(() => {
		const text = readFileSync(path, "utf8");
		return [{ path, name: "sample.txt", text, loaded: text }];
	});
	const root = path.slice(0, path.lastIndexOf("/"));
	return (
		<>
			<SearchPalette
				root={root}
				buffers={buffers}
				onOpen={onOpen}
				onClose={() => {}}
				onFilesReplaced={(paths) => {
					onReplaced(paths);
					// What the app does after a replace: the disk text replaces the tab's text.
					setBuffers((current) =>
						current.map((buffer) =>
							paths.includes(buffer.path)
								? {
										...buffer,
										text: readFileSync(buffer.path, "utf8"),
										loaded: readFileSync(buffer.path, "utf8"),
										loadId: (buffer.loadId ?? 0) + 1,
									}
								: buffer,
						),
					);
				}}
			/>
			<span data-testid="editor-text">{buffers[0]?.text ?? ""}</span>
		</>
	);
}

export type StageFixture = {
	root: string;
	path: string;
	calls: Invocation[];
	view: ReturnType<typeof render>;
	onOpen: ReturnType<typeof mock>;
	onReplaced: ReturnType<typeof mock>;
	dispose: () => void;
};

/** Create a project holding `body` at `sample.txt`; `dispose` removes it. */
export function makeProject(
	tag: string,
	body: string,
): {
	root: string;
	path: string;
	dispose: () => void;
} {
	const root = mkdtempSync(join(tmpdir(), `quarry-${tag}-`));
	const path = join(root, "sample.txt");
	writeFileSync(path, body);
	return { root, path, dispose: () => rmSync(root, { recursive: true, force: true }) };
}

/** Mount the palette over `path` with a tab already open on it, as the app would. */
export function mountStages(path: string): StageFixture {
	const onOpen = mock(() => {});
	const onReplaced = mock(() => {});
	const view = render(<Harness path={path} onOpen={onOpen} onReplaced={onReplaced} />);
	return {
		root: path.slice(0, path.lastIndexOf("/")),
		path,
		calls: backend.calls,
		view,
		onOpen,
		onReplaced,
		dispose: () => {},
	};
}

/** React in this harness listens to the native `input` event; a `.value` assignment is inert. */
export async function type(element: HTMLElement, value: string) {
	fireEvent.input(element, { target: { value } });
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0));
	});
}

/** Type a query and run it with Enter, then wait until the state line stops saying "searching". */
export async function runSearch(view: ReturnType<typeof render>, query: string) {
	await type(view.getByLabelText("Search query"), query);
	fireEvent.keyDown(view.getByLabelText("Search query"), { key: "Enter" });
	await waitFor(() => {
		const state = view.getByRole("status").textContent;
		expect(state).not.toBe("searching…");
		expect(state).not.toBe("Press Enter to search this project.");
	});
}

/** Open the replace row, type a replacement and press preview. */
export async function showReplace(view: ReturnType<typeof render>, replacement: string) {
	fireEvent.click(view.getByRole("button", { name: "↔" }));
	await type(view.getByLabelText("Replacement"), replacement);
	fireEvent.click(view.getByRole("button", { name: "preview" }));
}

/** The file's text as it is on disk now. */
export function diskText(path: string): string {
	return readFileSync(path, "utf8");
}

export { writeFileSync };
