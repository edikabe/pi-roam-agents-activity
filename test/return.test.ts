import assert from "node:assert/strict";
import { test } from "node:test";
import { canReturn } from "../src/return.ts";

test("only go back to a distinct page in the same Pi document", () => {
	const current = "https://pi/?app=activity";
	const nav = (url: string | null, sameDocument = true, index = 1) => ({
		currentEntry: { index },
		entries: () => [{ url, sameDocument }],
	});
	assert.ok(canReturn(nav("https://pi/session"), current));
	for (const missing of [
		undefined,
		nav(null),
		nav(current),
		nav("https://pi/", false),
		nav("https://pi/", true, 0),
		nav("https://pi/", true, 3),
	])
		assert.equal(canReturn(missing, current), false);
});
