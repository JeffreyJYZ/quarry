import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { Settings } from "@/lib/project/api";
import { DEFAULT_PREFERENCES } from "@/lib/consts/settings";
import type { SessionSnapshot } from "@/ui/app/sessionSettings";
import { defaultKeybindings } from "@/lib/keybindings/model";

const written: Settings[] = [];
const preserved: Record<string, unknown> = {
	recentRoots: ["/p/from-launch"],
	windows: [{ label: "window-2", root: "/p/two" }],
	preferences: DEFAULT_PREFERENCES,
};

mock.module("@/lib/project/api", () => ({
	readSettings: async () => ({ ...preserved }),
	writeSettings: async (settings: Settings) => {
		written.push(settings);
	},
	userWideFor: (base: Record<string, unknown>, known: Partial<Settings>) => ({
		...base,
		...known,
	}),
}));

import { writeUserWide } from "@/ui/app/sessionUserWide";

function snapshot(): SessionSnapshot {
	return {
		project: null,
		buffers: [],
		activePath: null,
		railCollapsed: false,
		gitOpen: false,
		terminalOpen: false,
		disasmOpen: false,
		splitOpen: false,
		splitPath: null,
		terminals: [],
		activeTerminal: 0,
		panelOpen: null,
		dockTab: "problems",
		runConfigurations: [],
		runForms: [],
		preferences: DEFAULT_PREFERENCES,
		keybindings: defaultKeybindings(),
		recentFiles: [],
		newProjectParent: "",
	};
}

describe("the user-wide save", () => {
	beforeEach(() => {
		written.length = 0;
	});

	test("does not re-send a recent-roots list another path owns", async () => {
		await writeUserWide(preserved, snapshot());

		expect(written).toHaveLength(1);
		expect(written[0]).not.toHaveProperty("recentRoots");
	});

	test("does not re-send the window list", async () => {
		await writeUserWide(preserved, snapshot());

		expect(written[0]).not.toHaveProperty("windows");
	});

	test("still saves the fields it does own", async () => {
		await writeUserWide(preserved, { ...snapshot(), newProjectParent: "/Users/jyz/dev" });

		expect(written[0]?.newProjectParent).toBe("/Users/jyz/dev");
		expect(written[0]?.preferences).toEqual(DEFAULT_PREFERENCES);
	});
});
