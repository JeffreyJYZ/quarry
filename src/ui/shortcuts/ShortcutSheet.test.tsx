import "@/test/dom";
import { afterEach, describe, expect, mock, test } from "bun:test";
import { cleanup, fireEvent, render } from "@testing-library/react";
import ShortcutSheet from "@/ui/shortcuts/ShortcutSheet";

describe("shortcut sheet dialog focus", () => {
	afterEach(() => {
		cleanup();
	});

	test("opens with focus inside the sheet and closes on Escape", () => {
		const onClose = mock(() => {});
		const view = render(<ShortcutSheet groups={[]} onClose={onClose} />);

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
				onClose={mock(() => {})}
			/>,
		);

		// The sheet used to append its own copy of "Editor", so the same six chords printed twice.
		expect(view.getAllByRole("listitem")).toHaveLength(1);
		expect(view.getAllByRole("heading", { level: 2 })).toHaveLength(1);
	});

	test("a click on the backdrop closes, a click inside it does not", () => {
		const onClose = mock(() => {});
		const view = render(<ShortcutSheet groups={[]} onClose={onClose} />);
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
				onClose={mock(() => {})}
			/>,
		);

		expect(view.getByText("menu")).toBeDefined();
		expect(view.getByText("Menu owns it.")).toBeDefined();
	});
});
