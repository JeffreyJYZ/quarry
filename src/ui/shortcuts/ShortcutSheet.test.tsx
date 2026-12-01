import "@/test/dom";
import { afterEach, describe, expect, mock, test } from "bun:test";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { defaultKeybindings } from "@/lib/keybindings/model";
import { resetChords } from "@/lib/keybindings/store";
import ShortcutSheet from "@/ui/shortcuts/ShortcutSheet";

/** One editable row, so a test never depends on the whole sheet's table. */
const GROUPS = [
	{
		title: "Editing",
		entries: [{ keys: ["Cmd", "L"], action: "Go to line" }],
	},
];

function renderSheet(bindings = defaultKeybindings()) {
	const onChange = mock((_next: unknown) => {});
	const view = render(
		<ShortcutSheet
			groups={GROUPS}
			bindings={bindings}
			onChange={onChange}
			onClose={() => {}}
		/>,
	);
	return { view, onChange };
}

/** The chord button for an action. */
function chordButton(view: ReturnType<typeof render>, action: string): HTMLElement {
	return view.getByRole("button", { name: `Change the shortcut for ${action}` });
}

describe("shortcut sheet dialog focus", () => {
	afterEach(() => {
		cleanup();
	});

	test("opens with focus inside the sheet and closes on Escape", () => {
		const onClose = mock(() => {});
		const view = render(
			<ShortcutSheet
				groups={[]}
				bindings={defaultKeybindings()}
				onChange={() => {}}
				onClose={onClose}
			/>,
		);

		const panel = view.getByRole("dialog", { name: "Keyboard shortcuts" });
		expect(panel.getAttribute("aria-modal")).toBe("true");
		expect(panel.contains(document.activeElement)).toBe(true);

		fireEvent.keyDown(panel, { key: "Escape" });
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	test("renders only the groups it is handed, one row per entry", () => {
		const view = render(
			<ShortcutSheet
				groups={[{ title: "Editor", entries: [{ keys: ["Cmd", "D"], action: "Select" }] }]}
				bindings={defaultKeybindings()}
				onChange={() => {}}
				onClose={mock(() => {})}
			/>,
		);

		// The sheet used to append its own copy of "Editor", so the same six chords printed twice.
		expect(view.getAllByRole("listitem")).toHaveLength(1);
		expect(view.getAllByRole("heading", { level: 2 })).toHaveLength(1);
	});

	test("a click on the backdrop closes, a click inside it does not", () => {
		const onClose = mock(() => {});
		const view = render(
			<ShortcutSheet
				groups={[]}
				bindings={defaultKeybindings()}
				onChange={() => {}}
				onClose={onClose}
			/>,
		);
		const backdrop = view.getByRole("presentation", { hidden: true });

		const panel = view.getByRole("dialog", { name: "Keyboard shortcuts" });
		fireEvent.mouseDown(panel);
		expect(onClose).toHaveBeenCalledTimes(0);

		fireEvent.mouseDown(backdrop);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	test("marks a menu-owned row and shows its note", () => {
		const view = render(
			<ShortcutSheet
				groups={[
					{
						title: "Project",
						entries: [
							{
								keys: ["Cmd", "S"],
								action: "Save",
								menu: true,
								note: "Menu owns it.",
							},
						],
					},
				]}
				bindings={defaultKeybindings()}
				onChange={() => {}}
				onClose={mock(() => {})}
			/>,
		);

		expect(view.getByText("menu")).toBeDefined();
		expect(view.getByText("Menu owns it.")).toBeDefined();
	});
});

describe("the shortcut sheet editor", () => {
	afterEach(() => {
		cleanup();
		resetChords();
	});

	test("records the chord typed after the row is clicked", () => {
		const { view, onChange } = renderSheet();
		fireEvent.click(chordButton(view, "Go to line"));
		fireEvent.keyDown(window, { key: "j", metaKey: true, altKey: true });
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(onChange.mock.calls[0]?.[0]).toMatchObject({ "Go to line": "Cmd+Alt+J" });
	});

	test("Escape cancels without writing", () => {
		const { view, onChange } = renderSheet();
		fireEvent.click(chordButton(view, "Go to line"));
		fireEvent.keyDown(window, { key: "Escape" });
		expect(onChange).not.toHaveBeenCalled();
	});

	test("Backspace leaves the row Unbound", () => {
		const { view, onChange } = renderSheet();
		fireEvent.click(chordButton(view, "Go to line"));
		fireEvent.keyDown(window, { key: "Backspace" });
		expect(onChange.mock.calls[0]?.[0]).toMatchObject({ "Go to line": "" });
	});

	test("a chord another command owns is refused by name", () => {
		const { view, onChange } = renderSheet();
		fireEvent.click(chordButton(view, "Go to line"));
		fireEvent.keyDown(window, { key: "s", metaKey: true });
		expect(onChange).not.toHaveBeenCalled();
		expect(view.getByRole("status").textContent).toContain("Save active file");
	});

	test("a macOS chord is refused", () => {
		const { view, onChange } = renderSheet();
		fireEvent.click(chordButton(view, "Go to line"));
		fireEvent.keyDown(window, { key: "q", metaKey: true });
		expect(onChange).not.toHaveBeenCalled();
		expect(view.getByRole("status").textContent).toContain("macOS");
	});

	test("a cleared row prints Unbound", () => {
		const bindings = { ...defaultKeybindings(), "Go to line": "" };
		const { view } = renderSheet(bindings);
		expect(view.getByText("Unbound")).toBeDefined();
	});

	test("a menu row offers no editor", () => {
		const bindings = defaultKeybindings();
		const view = render(
			<ShortcutSheet
				groups={[
					{
						title: "Editing",
						entries: [{ keys: ["Cmd", "S"], action: "Save active file", menu: true }],
					},
				]}
				bindings={bindings}
				onChange={() => {}}
				onClose={() => {}}
			/>,
		);
		expect(
			view.queryByRole("button", { name: "Change the shortcut for Save active file" }),
		).toBeNull();
		expect(view.getByText("Owned by the menu bar, so it is changed there.")).toBeDefined();
	});
});
