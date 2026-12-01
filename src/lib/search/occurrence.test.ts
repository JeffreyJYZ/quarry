import { describe, expect, test } from "bun:test";
import { replaceEveryInText, replaceOneInText } from "@/lib/search/occurrence";
import type { SearchOptions } from "@/lib/search/replace";

const LITERAL: SearchOptions = { caseSensitive: false, regex: false, wholeWord: false };
const SMART: SearchOptions = {
	caseSensitive: false,
	regex: false,
	wholeWord: false,
	smartCase: true,
};

describe("replaceOneInText", () => {
	test("replaces exactly one occurrence, the one at the reported column", () => {
		const next = replaceOneInText("foo foo\n", "foo", "bar", LITERAL, 1, 5);
		expect(next.text).toBe("foo bar\n");
		expect(next.changed).toBe(true);
	});

	test("replaces the first occurrence when it is the one named", () => {
		expect(replaceOneInText("foo foo\n", "foo", "bar", LITERAL, 1, 1).text).toBe("bar foo\n");
	});

	test("a column that names no hit changes nothing", () => {
		const next = replaceOneInText("foo\n", "foo", "bar", LITERAL, 1, 2);
		expect(next.text).toBe("foo\n");
		expect(next.changed).toBe(false);
	});

	test("works on the second line without touching the first", () => {
		expect(replaceOneInText("foo\nfoo\n", "foo", "bar", LITERAL, 2, 1).text).toBe("foo\nbar\n");
	});

	test("honours smart case, the rule the writer uses", () => {
		// `Needle` carries a capital, so with the toggle off it matches exactly.
		expect(replaceOneInText("Needle needle\n", "Needle", "qux", SMART, 1, 1).text).toBe(
			"qux needle\n",
		);
		expect(replaceOneInText("Needle needle\n", "Needle", "qux", SMART, 1, 8).changed).toBe(
			false,
		);
	});

	test("keeps CRLF endings intact", () => {
		expect(replaceOneInText("foo\r\nbar\r\n", "foo", "baz", LITERAL, 1, 1).text).toBe(
			"baz\r\nbar\r\n",
		);
	});
});

describe("replaceEveryInText", () => {
	test("replaces every occurrence on every line", () => {
		const next = replaceEveryInText("foo foo\nfoo\n", "foo", "bar", LITERAL);
		expect(next.text).toBe("bar bar\nbar\n");
		expect(next.count).toBe(3);
	});

	test("regex mode expands captures", () => {
		const options: SearchOptions = { caseSensitive: true, regex: true, wholeWord: false };
		expect(replaceEveryInText("a1 b2", "(\\w)(\\d)", "$2$1", options).text).toBe("1a 2b");
	});
});
