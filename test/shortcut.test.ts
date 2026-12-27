import assert from "node:assert/strict";
import { test } from "node:test";
import { shortcutProps } from "../src/shortcut.ts";

test("binding and refreshing the shortcut opens nothing until a click", () => {
	const calls: unknown[][] = [];
	shortcutProps("Show agent activity", () => assert.fail("opened on mount"));
	const button = shortcutProps("Afficher l’activité des agents", (...args: unknown[]) => calls.push(args));
	assert.equal(button.title, "Afficher l’activité des agents");
	assert.equal(button["aria-label"], button.title);
	assert.equal(calls.length, 0);
	Reflect.apply(button.onClick, undefined, [{ type: "click" }]);
	assert.deepEqual(calls, [[]]);
});
