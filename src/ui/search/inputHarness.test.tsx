/**
 * What a controlled text field in this harness actually responds to.
 *
 * `fireEvent.input` reaches React's `onInput` and nothing else: `fireEvent.change`, a native value
 * setter, and a `window`-dispatched event all leave the component's state untouched. That is why
 * every search field listens with `onInput`, and why a test that types with `fireEvent.change`
 * silently asserts against an empty string.
 */
import { describe, expect, test } from "bun:test";
import { fireEvent, render } from "@/test/render";
import { useState } from "react";

function Field() {
	const [value, setValue] = useState("");
	return (
		<>
			<input
				aria-label="field"
				value={value}
				onInput={(e) => setValue(e.currentTarget.value)}
			/>
			<span data-testid="value">{value}</span>
		</>
	);
}

describe("controlled input in this harness", () => {
	test("fireEvent.input reaches onInput", () => {
		const view = render(<Field />);
		fireEvent.input(view.getByLabelText("field"), { target: { value: "abc" } });
		expect(view.getByTestId("value").textContent).toBe("abc");
	});
});
