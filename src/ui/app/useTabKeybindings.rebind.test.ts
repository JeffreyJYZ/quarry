import "@/test/dom";
import { afterEach, describe, expect, mock, test } from "bun:test";
import { cleanup, renderHook } from "@testing-library/react";
import { defaultKeybindings } from "@/lib/keybindings/model";
import { resetChords, setChords } from "@/lib/keybindings/store";
import { useTabKeybindings } from "@/ui/app/useTabKeybindings";

/** A keystroke, with every modifier defaulted to false. */
function press(value: string, modifiers: Record<string, boolean> = {}): KeyboardEvent {
	const event = new KeyboardEvent("keydown", {
		key: value,
		bubbles: true,
		cancelable: true,
		...modifiers,
	});
	window.dispatchEvent(event);
	return event;
}

function mount() {
	const close = mock(() => {});
	const cycle = mock((_step: number) => {});
	const reopen = mock(() => {});
	renderHook(() =>
		useTabKeybindings({ closeActiveTab: close, cycleTab: cycle, reopenClosedTab: reopen }),
	);
	return { close, cycle, reopen };
}

describe("a rebound command's real handler", () => {
	afterEach(() => {
		cleanup();
		resetChords();
	});

	test("answers the new chord and ignores the old one", () => {
		const { close } = mount();
		press("w", { metaKey: true });
		expect(close).toHaveBeenCalledTimes(1);

		setChords({ ...defaultKeybindings(), "Close the active tab": "Cmd+Alt+X" });
		press("w", { metaKey: true });
		expect(close).toHaveBeenCalledTimes(1);
		press("x", { metaKey: true, altKey: true });
		expect(close).toHaveBeenCalledTimes(2);
	});

	test("an unbound command never fires, whichever chord is pressed", () => {
		setChords({ ...defaultKeybindings(), "Close the active tab": "" });
		const { close } = mount();
		press("w", { metaKey: true });
		press("x", { metaKey: true, altKey: true });
		expect(close).not.toHaveBeenCalled();
	});

	test("the tab chords keep their own rows", () => {
		const { cycle, reopen } = mount();
		press("Tab", { ctrlKey: true });
		expect(cycle).toHaveBeenCalledWith(1);
		press("t", { metaKey: true, shiftKey: true });
		expect(reopen).toHaveBeenCalledTimes(1);
	});
});
