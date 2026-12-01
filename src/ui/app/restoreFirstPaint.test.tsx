import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, render } from "@/test/render";
import { RestoreSwitch } from "@/ui/app/RestoreGate";
import { finishRestore } from "@/ui/app/finishRestore";

afterEach(() => {
	cleanup();
});

/** The empty shell, in the shape the real one would paint: its chrome with nothing restored in it. */
function Shell() {
	return <div className="shell" data-testid="shell" />;
}

describe("a restored window's first paint", () => {
	test("while the restore is still running, the empty shell is not rendered at all", () => {
		const view = render(
			<RestoreSwitch restoring={true}>
				<Shell />
			</RestoreSwitch>,
		);
		expect(view.container.querySelector(".shell")).toBeNull();
		expect(view.getByRole("status")).toBeDefined();
	});

	test("once the state is in, the shell is what renders — the placeholder is gone", () => {
		const view = render(
			<RestoreSwitch restoring={false}>
				<Shell />
			</RestoreSwitch>,
		);
		expect(view.container.querySelector(".shell")).not.toBeNull();
		expect(view.queryByRole("status")).toBeNull();
	});
});

describe("a restore that throws", () => {
	test("reports the failure and still shows the window rather than leaving it hidden", async () => {
		const failures: string[] = [];
		let revealed = false;

		await finishRestore({
			run: async () => {
				throw new Error("the session file is unreadable");
			},
			reveal: async () => {
				revealed = true;
			},
			onFailure: (message) => failures.push(message),
		});

		expect(failures).toEqual(["the session file is unreadable"]);
		// The window was built hidden, so this is the only thing putting it on screen.
		expect(revealed).toBe(true);
	});

	test("reveals the window after a restore that succeeded, saying nothing", async () => {
		let revealed = false;
		const failures: string[] = [];

		await finishRestore({
			run: async () => {},
			reveal: async () => {
				revealed = true;
			},
			onFailure: (message) => failures.push(message),
		});

		expect(failures).toEqual([]);
		expect(revealed).toBe(true);
	});

	test("a reveal that fails does not undo the restore that already happened", async () => {
		let ran = false;
		await finishRestore({
			run: async () => {
				ran = true;
			},
			reveal: async () => {
				throw new Error("no window labelled `main`");
			},
			onFailure: () => {
				throw new Error("must not be called for a reveal failure");
			},
		});
		expect(ran).toBe(true);
	});
});
