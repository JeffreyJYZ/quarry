import "@/test/dom";
import { afterEach, describe, expect, mock, test } from "bun:test";
import { cleanup, renderHook } from "@testing-library/react";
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
		const { reopen } = mount();
		press("t", { metaKey: true, shiftKey: true });
		expect(reopen).toHaveBeenCalledTimes(1);

		setChords({ "Reopen the last closed tab": "Cmd+Alt+X" });
		press("t", { metaKey: true, shiftKey: true });
		expect(reopen).toHaveBeenCalledTimes(1);
		press("x", { metaKey: true, altKey: true });
		expect(reopen).toHaveBeenCalledTimes(2);
	});

	test("an unbound command never fires, whichever chord is pressed", () => {
		setChords({ "Reopen the last closed tab": "" });
		const { reopen } = mount();
		press("t", { metaKey: true, shiftKey: true });
		press("x", { metaKey: true, altKey: true });
		expect(reopen).not.toHaveBeenCalled();
	});

	test("the tab chords keep their own rows", () => {
		const { cycle } = mount();
		press("Tab", { ctrlKey: true });
		expect(cycle).toHaveBeenCalledWith(1);
		press("Tab", { ctrlKey: true, shiftKey: true });
		expect(cycle).toHaveBeenLastCalledWith(-1);
	});

	test("close keeps its fixed chord, so a rebound strip chord cannot take it", () => {
		const { close } = mount();
		setChords({ "Next tab": "Cmd+W" });
		press("w", { metaKey: true });
		expect(close).toHaveBeenCalledTimes(1);
	});
});
