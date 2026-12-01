import "@/test/dom";
import { afterEach, describe, expect, mock, test } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import type { FileBuffer } from "@/lib/project/buffer";
import TabStrip from "@/ui/components/TabStrip";

const files: FileBuffer[] = [
	{ path: "/p/a.rs", name: "a.rs", text: "a", loaded: "a" },
	{ path: "/p/b.rs", name: "b.rs", text: "b", loaded: "b" },
	{ path: "/p/c.rs", name: "c.rs", text: "c", loaded: "c" },
];

function buffer(path: string): FileBuffer {
	const name = path.slice(path.lastIndexOf("/") + 1);
	return { path, name, text: "", loaded: "" };
}

/** The strip scrolls horizontally, so the reveal is a `scrollIntoView` on the tab's own row. */
function spyReveal() {
	const revealed: Element[] = [];
	const original = Element.prototype.scrollIntoView;
	Element.prototype.scrollIntoView = function (this: Element): void {
		revealed.push(this);
	};
	return {
		revealed,
		names: () => revealed.map((element) => element.textContent ?? ""),
		restore: () => {
			Element.prototype.scrollIntoView = original;
		},
	};
}

function renderStrip(buffers: FileBuffer[], activePath: string | null) {
	return render(
		<TabStrip
			buffers={buffers}
			activePath={activePath}
			saving={new Set()}
			confirmClose={null}
			onActivate={mock((_path: string) => {})}
			onClose={() => {}}
			onSaveClose={() => {}}
			onDiscardClose={() => {}}
			onCancelClose={() => {}}
		/>,
	);
}

describe("the tab strip brings the active tab into view", () => {
	let restore = () => {};

	afterEach(() => {
		restore();
		cleanup();
	});

	test("shows an active tab that would otherwise sit past the right edge", () => {
		const reveal = spyReveal();
		restore = reveal.restore;
		const view = renderStrip(files, "/p/c.rs");
		const active = view.getByRole("tab", { name: "c.rs" });
		expect(reveal.names().some((name) => name.includes("c.rs"))).toBe(true);
		expect(active.getAttribute("aria-selected")).toBe("true");
	});

	test("reveals the tab a click activates, and not the one it leaves", () => {
		const reveal = spyReveal();
		restore = reveal.restore;
		const view = renderStrip(files, "/p/a.rs");
		reveal.revealed.length = 0;

		view.rerender(
			<TabStrip
				buffers={files}
				activePath="/p/b.rs"
				saving={new Set()}
				confirmClose={null}
				onActivate={() => {}}
				onClose={() => {}}
				onSaveClose={() => {}}
				onDiscardClose={() => {}}
				onCancelClose={() => {}}
			/>,
		);

		expect(reveal.names().some((name) => name.includes("b.rs"))).toBe(true);
		expect(reveal.names().some((name) => name.includes("a.rs"))).toBe(false);
	});

	test("reveals the surviving active tab when a close shifts the strip", () => {
		const reveal = spyReveal();
		restore = reveal.restore;
		const view = renderStrip(files, "/p/c.rs");
		reveal.revealed.length = 0;

		view.rerender(
			<TabStrip
				buffers={[buffer("/p/b.rs"), buffer("/p/c.rs")]}
				activePath="/p/c.rs"
				saving={new Set()}
				confirmClose={null}
				onActivate={() => {}}
				onClose={() => {}}
				onSaveClose={() => {}}
				onDiscardClose={() => {}}
				onCancelClose={() => {}}
			/>,
		);

		expect(reveal.names().some((name) => name.includes("c.rs"))).toBe(true);
	});
});
