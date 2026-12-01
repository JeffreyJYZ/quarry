import { afterEach, describe, expect, test } from "bun:test";
import {
	SYSTEM_CHORDS,
	UNBOUND,
	chordFromEvent,
	defaultKeybindings,
	normalizeChord,
} from "@/lib/keybindings/model";
import { overridesOnly, normalizeKeybindings } from "@/lib/keybindings/bindings";
import { commitBinding } from "@/lib/keybindings/commit";
import { matchesAction, resetChords, setChords } from "@/lib/keybindings/store";

/** A keystroke, with every modifier defaulted to false. */
function key(
	value: string,
	modifiers: Partial<Record<"metaKey" | "ctrlKey" | "altKey" | "shiftKey", boolean>> = {},
): KeyboardEvent {
	return {
		key: value,
		metaKey: false,
		ctrlKey: false,
		altKey: false,
		shiftKey: false,
		...modifiers,
	} as KeyboardEvent;
}

describe("chord spelling", () => {
	test("one chord has one spelling whatever order it arrives in", () => {
		expect(normalizeChord(["Shift", "Cmd", "l"])).toBe("Cmd+Shift+L");
		expect(normalizeChord("cmd+shift+L")).toBe("Cmd+Shift+L");
		expect(normalizeChord("Cmd+L")).toBe("Cmd+L");
	});

	test("a keystroke's shifted character still names its base key", () => {
		expect(chordFromEvent(key("|", { metaKey: true, shiftKey: true }))).toBe("Cmd+Shift+\\");
		expect(chordFromEvent(key("L", { metaKey: true }))).toBe("Cmd+L");
		expect(chordFromEvent(key("Meta", { metaKey: true }))).toBeNull();
	});

	test("the documented table yields one default per command", () => {
		const defaults = defaultKeybindings();
		expect(defaults["Toggle the split editor"]).toBe("Cmd+\\");
		expect(defaults["Reopen the last closed tab"]).toBe("Cmd+Shift+T");
	});
});

describe("a proposed binding", () => {
	test("is refused when another command already answers to it, naming that command", () => {
		const outcome = commitBinding(defaultKeybindings(), "Go to line", "Cmd+S");
		expect("refusal" in outcome && outcome.refusal).toContain("Save active file");
	});

	test("is refused for a macOS chord", () => {
		for (const chord of SYSTEM_CHORDS) {
			const outcome = commitBinding(defaultKeybindings(), "Go to line", chord);
			expect("refusal" in outcome).toBe(true);
		}
	});

	test("is refused without a modifier or a function key", () => {
		expect("refusal" in commitBinding(defaultKeybindings(), "Go to line", "L")).toBe(true);
		expect("next" in commitBinding(defaultKeybindings(), "Go to line", "F4")).toBe(true);
	});

	test("applies when it is free, and clearing is always allowed", () => {
		const applied = commitBinding(defaultKeybindings(), "Go to line", "Cmd+Alt+J");
		expect("next" in applied && applied.next["Go to line"]).toBe("Cmd+Alt+J");
		const cleared = commitBinding(defaultKeybindings(), "Go to line", UNBOUND);
		expect("next" in cleared && cleared.next["Go to line"]).toBe(UNBOUND);
	});
});

describe("the live chord store", () => {
	afterEach(() => {
		resetChords();
	});

	test("a rebound command answers its new chord and not the old one", () => {
		expect(matchesAction(key("l", { metaKey: true }), "Go to line")).toBe(true);
		const outcome = commitBinding(defaultKeybindings(), "Go to line", "Cmd+Alt+J");
		if (!("next" in outcome)) throw new Error("expected the binding to apply");
		setChords(outcome.next);
		expect(matchesAction(key("l", { metaKey: true }), "Go to line")).toBe(false);
		expect(matchesAction(key("j", { metaKey: true, altKey: true }), "Go to line")).toBe(true);
	});

	test("a cleared command answers nothing", () => {
		setChords({ ...defaultKeybindings(), "Go to line": UNBOUND });
		expect(matchesAction(key("l", { metaKey: true }), "Go to line")).toBe(false);
	});
});

describe("reading the file's keybindings", () => {
	test("a file with no block loads as the documented chords", () => {
		expect(normalizeKeybindings(undefined)).toEqual({});
	});

	test("a malformed block degrades to defaults rather than throwing", () => {
		expect(normalizeKeybindings({ "Go to line": 7 })).toEqual({});
		expect(normalizeKeybindings("nonsense")).toEqual({});
	});

	test("a known command with a real chord overrides only itself", () => {
		const map = normalizeKeybindings({ "Go to line": "Cmd+Alt+J" });
		expect(map["Go to line"]).toBe("Cmd+Alt+J");
		expect(map["Next tab"]).toBeUndefined();
	});

	test("a name the sheet does not carry is dropped", () => {
		expect(normalizeKeybindings({ "Close the active tab": "Cmd+Alt+X" })).toEqual({});
	});

	test("only the overrides are written back", () => {
		const map = { ...defaultKeybindings(), "Go to line": "Cmd+Alt+J" };
		expect(overridesOnly(map)).toEqual({ "Go to line": "Cmd+Alt+J" });
	});
});
