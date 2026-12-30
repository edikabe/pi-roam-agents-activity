import assert from "node:assert/strict";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { after, before, test } from "node:test";
import {
	BACKGROUND_CONTEXT as ctx,
	MyMarks,
	type SessionId,
	sessionOf,
	until,
	uuidv7,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ReadAt, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	person,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	within,
} from "@earendil-works/pi-roam/v1/testing";

import type { ConversationView } from "@earendil-works/pi-roam/v1/web";

// Keep the Pi Roam host outside the tested source tree, as in a local folder install.
// Chord refuses published contracts from a node_modules inside the plugin under test.
let staged: string;
const plugins = [TEST_MODEL_PROVIDER];
before(async () => {
	staged = await mkdtemp(join(tmpdir(), "agents-activity-page-"));
	const dest = join(staged, "agents-activity");
	await cp(join(import.meta.dirname, ".."), dest, {
		recursive: true,
		filter: (path) => !["node_modules", ".git", "test"].includes(basename(path)),
	});
	plugins.push(dest);
});
after(async () => {
	if (staged) await rm(staged, { recursive: true, force: true });
});
const APP = "/?app=edikabe.agents-activity.app";
const ROW = "[data-agents] [data-agent]";
const GRAPH = "[data-agents-graph]";
const VIEWPORT = "[data-graph-viewport]";
const LIST = '[data-agents-view="list"]';
const TREE = '[data-agents-view="graph"]';
const DETAIL = "[data-agents-detail]";
const ICON = "[data-agents-shortcut]";
const visible = (selector: string) => `document.querySelector('${selector}')?.getClientRects().length > 0`;

async function seed(page: Pick<OpenedPage, "server" | "as">, extra = 0, script?: string[]) {
	const pi = await page.server.host.root(async (root) => (await root.get(Things, {})).pi({}, root), ctx);
	const provider = await testModelProvider(
		page.server,
		{
			workspace: pi,
			by: page.as,
			script: script ?? [
				callAnswer("codemode", {
					code: 'return await tools.pi__subagents__tools__spawn({name:"Audit",task:"Check keyboard navigation",tools:[]})',
				}),
				// Leave a tool in progress long enough to inspect its branch in Chromium.
				callAnswer("bash", { command: "sleep 2" }),
				"Checklist complete.",
			],
		},
		ctx,
	);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	const make = (name: string) =>
		page.server.host.root(async (root) => {
			const { workspace } = await makeWorkspace(
				await root.get(Things, {}),
				SessionWorkspace,
				{ workspace: pi, name, input: { model }, by: { kind: "person", person: page.as.person } },
				root,
			);
			return sessionOf(workspace);
		}, ctx);
	for (let i = 0; i < extra; i++) await make(`Task ${i}`);
	await make("Documentation");
	return make("Révision de l’interface");
}

async function submit(page: OpenedPage, session: SessionId) {
	const client = await page.server.client(page.as, ctx);
	await client.root(async (root) => {
		const feed = await root.get(AgentConversation, { session, conversation: ROOT_MAIN });
		await withTicks(feed, "send")!.submit(
			{ parts: ["Inspect the toolbar."], whenBusy: "steer", requestId: uuidv7() },
			root,
		);
	}, ctx);
}

async function preference(page: OpenedPage, key: "language" | "theme", value: string) {
	const client = await page.server.client(page.as, ctx);
	await client.root(
		async (root) => (await root.get(MyPreferences, { key: `pi.chrome.${key}` })).set({ version: 1, value }, root),
		ctx,
	);
}

// Check actual token colors, not just markup or the presence of a language tag.
const palette = (selector: string, language: "bash" | "javascript") =>
	`Array.from(new Set(Array.from(document.querySelectorAll('${selector} code[data-language="${language}"] span[style]'), token => getComputedStyle(token).color)))`;

async function commandPreview(page: OpenedPage, tool: string) {
	await page.browser.wait(`(()=>{const popup=document.querySelector('[data-command-view="${tool}"]');if(!popup || getComputedStyle(popup).opacity!=="1" || popup.hasAttribute('data-starting-style'))return false;
 const box=popup.getBoundingClientRect();return box.width>100 && box.height>40 && box.x>=0 && box.right<=innerWidth+1 && box.y>=0 && box.bottom<=innerHeight+1;})()`);
}

async function shot(page: OpenedPage, label: string) {
	if (process.env.AGENTS_SHOTS) await page.browser.screenshot(`${process.env.AGENTS_SHOTS}/${label}.png`);
}

test(
	"live tree, details, links, header action and language switch on the open pane",
	{ skip: BROWSER_SKIP },
	async () => {
		const page = await openPage({ plugins, as: owner, viewport: DESKTOP }, ctx);
		const b = page.browser;
		try {
			const session = await seed(page);
			await preference(page, "theme", "dark");
			await preference(page, "language", "en");
			await page.open(APP);
			await b.wait(`document.querySelectorAll('${ROW}').length===2`);
			assert.match(await b.text("[data-agents]"), /Agent activity/);
			assert.ok(await b.evaluate(visible(GRAPH)));
			assert.ok(await b.evaluate(visible(`${TREE}[aria-pressed="true"]`)));
			assert.equal(await b.evaluate(`document.querySelectorAll('${GRAPH} path[data-live]').length`), 3);
			await b.type("[data-agents] input", "revision");
			await b.wait(`document.querySelectorAll('${ROW}').length===1`);
			assert.match(await b.text(ROW), /Révision/);
			await submit(page, session);
			await b.wait(visible('[data-agent="subagent"]'));
			await b.wait(`document.querySelector('[data-branch="step"]')?.textContent.includes('bash')`);
			assert.ok(await b.evaluate(visible('[data-agent="main"][data-state="busy"]')));
			assert.ok(await b.evaluate(`document.querySelectorAll('${GRAPH} path[data-live="true"]').length>=3`));
			await b.click("[data-graph-jump]");
			await b.wait(`document.activeElement?.hasAttribute('data-pick')`);
			await shot(page, "active");
			assert.ok(!(await b.evaluate(visible(DETAIL))));
			assert.ok(!(await b.evaluate(visible("[data-command]"))));
			await b.click('[data-agent="main"] [data-pick]');
			await b.wait(
				`document.querySelector('[data-branch="step"] [data-command="bash"]')?.textContent.includes('sleep 2')`,
			);
			await b.wait(`${palette('[data-branch="step"]', "bash")}.length > 1`);
			await shot(page, "commands-live");
			await b.wait(visible('[data-agent="main"][data-state="idle"]'));
			await b.wait(visible('[data-agent="subagent"][data-state="idle"]'));
			assert.equal(
				await b.evaluate(
					`document.querySelectorAll('${GRAPH} path[data-live="true"], [data-branch="step"]').length`,
				),
				0,
			);
			await b.wait(`document.querySelector('${DETAIL}')?.textContent.includes('Checklist complete.')`);
			const details = await b.text(DETAIL);
			assert.match(details, /Inspect the toolbar/);
			assert.match(details, /codemode/);
			assert.doesNotMatch(details, /tools\.pi__|<sender/);
			assert.match(await b.text('[data-branch="request"]'), /Inspect the toolbar/);
			assert.match(await b.text('[data-branch="call"]'), /codemode/);
			const command = '[data-branch="call"] [data-command="bash"]';
			const script = '[data-branch="call"] [data-command="codemode"]';
			assert.match(await b.text(command), /sleep 2/);
			assert.match(await b.text(script), /tools.pi__subagents/);
			await b.wait(`${palette(script, "javascript")}.length > 1 && ${palette(command, "bash")}.length > 1`);
			await shot(page, "app");
			await b.click(script);
			await commandPreview(page, "codemode");
			assert.match(await b.text("[data-command-view] pre"), /Check keyboard navigation/);
			const colors = palette("[data-command-view]", "javascript");
			await b.wait(`${colors}.length > 1`);
			const dark = await b.evaluate<string[]>(colors);
			await shot(page, "commands-script");
			await preference(page, "theme", "light");
			await b.wait(`document.documentElement.dataset.colorScheme === "light" && ${colors}.length > 1`);
			assert.notDeepEqual(await b.evaluate(colors), dark);
			await shot(page, "commands-light");
			await preference(page, "theme", "dark");
			await b.wait(`document.documentElement.dataset.colorScheme === "dark"`);
			await b.click("[data-command-view] button");
			await b.wait(`!document.querySelector('[data-command-view]')`);
			await b.click(command);
			await commandPreview(page, "bash");
			await b.wait(`${palette("[data-command-view]", "bash")}.length > 1`);
			assert.equal(await b.text("[data-command-view] pre"), "sleep 2");
			await b.click("[data-command-view] button");
			await b.wait(`!document.querySelector('[data-command-view]')`);
			await b.click('[data-branch="request"] [data-fold]');
			await b.wait(`!document.querySelector('[data-branch="call"]')`);
			assert.ok(await b.evaluate(visible(DETAIL)));
			await b.click('[data-agent="main"] [data-fold]');
			await b.wait(`!document.querySelector('${DETAIL}') && !document.querySelector('[data-agent="subagent"]')`);
			await b.click('[data-agent="main"] [data-fold]');
			await b.wait(visible('[data-agent="subagent"]'));
			await b.click('[data-agent="main"] a');
			await b.wait(visible(`[data-coding-session="${session}"]`));
			await b.wait(visible(ICON));
			await b.click(ICON);
			await b.wait(visible('[data-agents-scope="here"][aria-pressed="true"]'));
			await b.wait(visible('[data-agents="pane"] [data-agent="subagent"]'));
			await b.wait(`location.href.includes("edikabe.agents-activity.pane")`);
			assert.doesNotMatch(await b.text('[data-agents="pane"]'), /Documentation/);
			await b.click('[data-agents-scope="all"]');
			await b.wait(`document.querySelector('[data-agents="pane"]')?.textContent.includes('Documentation')`);
			await b.click('[data-agents-scope="here"]');
			await b.wait(visible('[data-agents="pane"] [data-agent="subagent"]'));
			assert.doesNotMatch(await b.text('[data-agents="pane"]'), /Documentation/);
			await b.click('[data-pane-close="side:edikabe.agents-activity.pane"]');
			await b.wait(`!document.querySelector('[data-agents="pane"]')`);
			await b.click(ICON);
			await b.wait(`location.href.includes('edikabe.agents-activity.pane')`);
			await b.wait(visible('[data-agents-scope="here"][aria-pressed="true"]'));
			await preference(page, "language", "fr");
			await b.wait(`document.querySelector('[data-agents-scope="here"]')?.textContent==='Cette session'`);
			await b.wait(
				`document.querySelector('${ICON}')?.getAttribute('aria-label')==='Afficher l’activité des agents'`,
			);
			await b.wait(visible('[data-agents-graph][aria-label="Arbre des agents en temps réel"]'));
			assert.ok(await b.evaluate(visible('[data-agents-full][href$="?app=edikabe.agents-activity.app"]')));
			assert.ok(await b.evaluate(visible(`${GRAPH} button[aria-label="Agrandir"]`)));
			assert.match(await b.text(TREE), /Graphe/);
			await shot(page, "pane");
			await b.click('[data-agent="main"] [data-pick]');
			await b.wait(visible(command));
			await b.click(command);
			await commandPreview(page, "bash");
			assert.match(await b.text("[data-command-view]"), /Commande Bash/);
			await shot(page, "commands-pane");
			await b.click("[data-command-view] button");
			await b.wait(`!document.querySelector('[data-command-view]')`);
			await b.click('[data-filter="subagents"]');
			await b.wait(visible('[data-agent="subagent"]'));
			assert.match(await b.text(ROW), /Audit/);
			assert.equal(await b.evaluate(`document.querySelectorAll('${ROW}').length`), 1);
			assert.match(await b.text('[data-branch="session"]'), /Révision/);
			await b.click(`${ROW} button`);
			await b.wait(`document.querySelector('${DETAIL}')?.textContent.includes('Check keyboard navigation')`);
			assert.match(await b.text("[data-task-history]"), /Historique des tâches/);
			assert.doesNotMatch(await b.text(GRAPH), /Inspect the toolbar/);
			await preference(page, "language", "en");
			await b.wait(`document.querySelector('[data-task-history]')?.textContent.includes('Task history')`);
			await b.wait(`document.querySelector('${DETAIL}')?.textContent.includes('Latest request')`);
			await b.wait(visible(`${GRAPH} button[aria-label="Zoom in"]`));
			await b.click(LIST);
			await b.wait(visible('li[data-agent="subagent"]'));
			assert.ok(!(await b.evaluate(visible(GRAPH))));
			assert.equal(await b.evaluate(`document.querySelectorAll('${ROW}').length`), 1);
			await b.click(`${ROW} button`);
			await b.wait(`document.querySelector('${DETAIL}')?.textContent.includes('Check keyboard navigation')`);
			await b.click(`${ROW} a`);
			await b.wait(`location.href.includes('pi.subagents.pane')`);
			await page.open(APP);
			await b.wait(visible(`${LIST}[aria-pressed="true"]`));
			await b.click(TREE);
			await b.size(PHONE);
			await b.wait(visible(`${VIEWPORT}[data-compact="true"]`));
			await b.wait(visible('[data-agent="subagent"]'));
			assert.ok(
				await b.evaluate(
					`Array.from(document.querySelectorAll('[data-agents], ${ROW}')).every(el=>el.clientWidth>=el.scrollWidth)`,
				),
			);
			await shot(page, "phone");
			await b.click('[data-agent="main"] [data-pick]');
			await b.wait(visible(script));
			await b.click(script);
			await commandPreview(page, "codemode");
			assert.ok(
				await b.evaluate(`document.querySelector('[data-command-view] pre').scrollWidth<=window.innerWidth`),
			);
			await shot(page, "commands-phone");
			await b.leave();
			assert.deepEqual(b.errors, []);
			assert.deepEqual(page.server.errors, []);
		} finally {
			await page.close(ctx);
		}
	},
);

test("graph controls and the saved list preference do not open conversations", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage({ plugins, as: owner, viewport: DESKTOP }, ctx);
	const b = page.browser;
	const button = (label: string) => `${GRAPH} button[aria-label="${label}"]`;
	try {
		await seed(page, 10);
		await preference(page, "language", "en");
		await page.open(APP);
		await b.wait(`document.querySelectorAll('${ROW}').length===12`);
		await b.wait(visible(`${VIEWPORT}[data-compact="false"]`));
		await b.click(button("Zoom in"));
		await b.wait(`document.querySelector('${button("Actual size")}')?.textContent==='125%'`);
		await b.click(button("Fit tree to view"));
		await b.wait(
			`document.querySelector('${VIEWPORT}').scrollHeight<=document.querySelector('${VIEWPORT}').clientHeight+1`,
		);
		await b.click(button("Actual size"));
		await b.click(button("Collapse all branches"));
		await b.wait(`document.querySelectorAll('[data-branch]').length===1`);
		await b.click(button("Expand all branches"));
		await b.wait(`document.querySelectorAll('${ROW}').length===12`);
		await b.click(button("Vertical tree"));
		await b.wait(visible(`${VIEWPORT}[data-compact="true"]`));
		await b.click(button("Horizontal tree"));
		await b.wait(visible(`${VIEWPORT}[data-compact="false"]`));
		await b.click(LIST);
		await b.wait(visible("li[data-agent]"));
		await page.open(APP);
		await b.wait(visible(`${LIST}[aria-pressed="true"]`));
		assert.deepEqual(Object.keys(await page.server.workers(ctx)), []);
		assert.deepEqual(b.errors, []);
		assert.deepEqual(page.server.errors, []);
	} finally {
		await page.close(ctx);
	}
});

test(
	"the preview's List choice carries over once without overriding a later Graph choice",
	{ skip: BROWSER_SKIP },
	async () => {
		const page = await openPage({ plugins, as: owner, viewport: DESKTOP }, ctx);
		const b = page.browser;
		try {
			await seed(page);
			await page.open(APP);
			await b.wait(visible(`${TREE}[aria-pressed="true"]`));
			const key = `pi.page-slot:${page.as.person}:edikabe.agents.list-mode:`;
			const current = `pi.page-slot:${page.as.person}:edikabe.agents-activity.list-mode:`;
			await b.evaluate(`localStorage.setItem('${key}', JSON.stringify({version:1,lastUse:Date.now(),value:true}))`);
			await page.open(APP);
			await b.wait(visible(`${LIST}[aria-pressed="true"]`));
			assert.equal(await b.evaluate(`JSON.parse(localStorage.getItem('${current}')).value`), true);
			await b.click(TREE);
			await page.open(APP);
			await b.wait(visible(`${TREE}[aria-pressed="true"]`));
			assert.equal(await b.evaluate(`JSON.parse(localStorage.getItem('${current}')).value`), false);
			assert.equal(await b.evaluate(`JSON.parse(localStorage.getItem('${key}')).value`), true);
			assert.deepEqual(Object.keys(await page.server.workers(ctx)), []);
			assert.deepEqual(b.errors, []);
			assert.deepEqual(page.server.errors, []);
		} finally {
			await page.close(ctx);
		}
	},
);

test("pagination loads additional rows without starting any session worker", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage({ plugins, as: owner, viewport: DESKTOP }, ctx);
	const b = page.browser;
	try {
		await seed(page, 51);
		await page.open(APP);
		await b.wait(`document.querySelectorAll('${ROW}').length===20`);
		await shot(page, "many");
		for (const count of [40, 50, 53]) {
			await b.click("[data-agents-more]");
			await b.wait(`document.querySelectorAll('${ROW}').length===${count}`);
		}
		assert.ok(!(await b.evaluate(visible("[data-agents-more]"))));
		assert.deepEqual(Object.keys(await page.server.workers(ctx)), []);
		assert.deepEqual(b.errors, []);
		assert.deepEqual(page.server.errors, []);
	} finally {
		await page.close(ctx);
	}
});

test("a viewer invited to one session cannot see sibling work", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{
			plugins,
			viewport: DESKTOP,
			as: async (server, c) => {
				const as = await owner(server, c);
				const session = await seed({ server, as });
				return person(server, { name: "Reader", in: [session], role: "viewer" }, c);
			},
		},
		ctx,
	);
	try {
		const b = page.browser;
		await page.open(APP);
		await b.wait(visible(ROW));
		assert.match(await b.text(ROW), /Révision/);
		assert.doesNotMatch(await b.text("[data-agents]"), /Documentation/);
		assert.deepEqual(b.errors, []);
		assert.deepEqual(page.server.errors, []);
	} finally {
		await page.close(ctx);
	}
});

// Give the worker more than a full live window before selecting an agent, so
// reaching its first request requires a real read of AgentConversation.entries.
test(
	"dated requests, older pages and live additions stay scoped to the inspected agent",
	{ skip: BROWSER_SKIP },
	async () => {
		const page = await openPage({ plugins, as: owner, viewport: DESKTOP }, ctx);
		const b = page.browser;
		try {
			const count = 51;
			const replies = Array.from({ length: count + 1 }, (_, i) => `Résultat ${i + 1}.`);
			const code = [
				"const checks = [];",
				...Array.from({ length: 96 }, (_, i) => `checks.push(${i});`),
				"return checks.length;",
			].join("\n");
			const session = await seed(page, 0, [callAnswer("codemode", { code }), ...replies]);
			const client = await page.server.client(page.as, ctx);
			const ask = async (n: number) =>
				client.root(async (root) => {
					const feed = await root.get(AgentConversation, { session, conversation: ROOT_MAIN });
					await withTicks(feed, "send")!.submit(
						{ parts: [`Vérification ${n}.`], whenBusy: "followUp", requestId: uuidv7() },
						root,
					);
					const view = await until(
						withTicks(feed, "read")!.view,
						(value) =>
							(value as ConversationView | null)?.entries.some((e) =>
								e.model?.some(
									(m) =>
										m.role === "assistant" &&
										m.content.some((p) => p.type === "text" && p.text === replies[n - 1]),
								),
							) ?? false,
						within("reply", root),
					);
					return (view as ConversationView).before;
				}, ctx);
			for (let n = 1; n < count; n++) await ask(n);
			assert.ok(await ask(count));
			await preference(page, "language", "fr");
			await page.open(APP);
			await b.wait(`document.querySelectorAll('${ROW}').length===2`);
			await b.type("[data-agents] input", "revision");
			await b.wait(`document.querySelectorAll('${ROW}').length===1`);
			assert.ok(await b.evaluate(visible(`${VIEWPORT}[data-compact="false"]`)));
			assert.ok(!(await b.evaluate(visible("[data-task]"))));
			await b.click("[data-pick]");
			const tasks = `document.querySelectorAll('[data-task]')`;
			const shows = (n: number) =>
				`document.querySelector('${DETAIL}')?.textContent.includes('Résultat ${n}.') && document.querySelector('[data-task][aria-pressed="true"]')?.textContent.includes('Vérification ${n}.')`;
			await b.wait(`${tasks}.length===4 && ${shows(count)}`);
			await b.click('[data-task-history] button[aria-label="Tâche précédente"]');
			await b.wait(shows(count - 1));
			await shot(page, "history");
			await ask(count + 1);
			await b.wait(`document.querySelector('[data-task]')?.textContent.includes('Vérification ${count + 1}.')`);
			assert.ok(await b.evaluate(shows(count - 1)));
			await b.click('[data-task-history] button[aria-label="Revenir à la dernière tâche"]');
			await b.wait(shows(count + 1));
			let loaded = 4;
			while (loaded < count + 1) {
				await b.click("[data-earlier]");
				await b.wait(`${tasks}.length>${loaded}`);
				loaded = await b.evaluate<number>(`${tasks}.length`);
			}
			assert.equal(loaded, count + 1);
			assert.equal(await b.evaluate(`new Set(Array.from(${tasks},t=>t.dataset.task)).size`), count + 1);
			assert.ok(!(await b.evaluate(visible("[data-earlier]"))));
			const oldest = await b.evaluate<string>(`Array.from(${tasks}).at(-1).dataset.task`);
			await b.click(`[data-task="${oldest}"]`);
			await b.wait(shows(1));
			await b.size(PHONE);
			await b.wait(visible(`${VIEWPORT}[data-compact="true"]`));
			const script = '[data-branch="call"] [data-command="codemode"]';
			await b.wait(visible(script));
			assert.doesNotMatch(await b.text(script), /return checks.length/);
			await b.evaluate(`document.querySelector('${script}').focus()`);
			await b.enter();
			await commandPreview(page, "codemode");
			assert.equal(await b.evaluate(`document.querySelector('[data-command-view] pre').textContent`), code);
			assert.ok(
				await b.evaluate(
					`(()=>{const pre=document.querySelector('[data-command-view] pre');pre.scrollTop=pre.scrollHeight;return pre.clientHeight>0 && pre.scrollTop>0 && pre.scrollTop+pre.clientHeight>=pre.scrollHeight-1;})()`,
				),
			);
			// Scroll past the first block of highlighted lines. Copying should still yield the entire script.
			await b.wait(
				`Array.from(document.querySelectorAll('[data-command-view] code span[style]')).some(t=>t.textContent==="return")`,
			);
			assert.equal(await b.evaluate(`document.querySelector('[data-command-view] pre').textContent`), code);
			await shot(page, "commands-long");
			await b.escape();
			await b.wait(`!document.querySelector('[data-command-view]')`);
			await b.click('[data-task-history] button[aria-label="Tâche suivante"]');
			await b.wait(shows(2));
			assert.ok(!(await b.evaluate(visible("[data-command]"))));
			await shot(page, "history-phone");
			await b.click(`${GRAPH} button[aria-label="Fermer le détail"]`);
			await b.wait(`!document.querySelector('[data-task]')`);
			await b.click("[data-pick]");
			await b.wait(`${tasks}.length===4 && ${shows(count + 1)}`);
			assert.deepEqual(b.errors, []);
			assert.deepEqual(page.server.errors, []);
		} finally {
			await page.close(ctx);
		}
	},
);

test("prompt does not open the activity pane", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage({ plugins, as: owner, viewport: DESKTOP }, ctx);
	const b = page.browser;
	try {
		const session = await seed(page, 0, ["Toolbar inspected."]);
		await page.open(APP);
		await b.wait(visible('[data-agent="main"] a'));
		await b.type("[data-agents] input", "revision");
		await b.wait(`document.querySelectorAll('${ROW}').length===1`);
		await b.click('[data-agent="main"] a');
		await b.wait(visible(ICON));
		await preference(page, "language", "fr");
		await b.wait(`document.querySelector('${ICON}')?.title==='Afficher l’activité des agents'`);
		const paneOpen = `!!document.querySelector('[data-agents="pane"]')`;
		assert.equal(await b.evaluate(paneOpen), false);
		await submit(page, session);
		await b.wait(`document.body.innerText.includes('Toolbar inspected.')`);
		assert.equal(await b.evaluate(paneOpen), false);
	} finally {
		await page.close(ctx);
	}
});
for (const viewport of [DESKTOP, PHONE])
	test(`full page return at ${viewport.width}`, { skip: BROWSER_SKIP }, async () => {
		const page = await openPage({ plugins, as: owner, viewport }, ctx);
		const b = page.browser;
		const back = "[data-agents-back]";
		try {
			await seed(page);
			await preference(page, "language", "en");
			await page.open(APP);
			await b.wait(visible(`${back}[aria-label="Back"]`));
			await preference(page, "language", "fr");
			await b.wait(visible(`${back}[aria-label="Retour"]`));
			await b.click(back);
			await b.wait(`location.search === "?app=pi.home.app"`);
			await page.open(APP);
			await b.wait(visible(LIST));
			await b.click(LIST);
			await b.wait(`document.querySelectorAll('li[data-agent="main"] a').length===2`);
			await b.click('li[data-agent="main"] a');
			await b.wait(visible(ICON));
			const discussion = await b.evaluate("location.href");
			// Reproduce Switchboard's plain link in the originating discussion without requiring that plugin.
			await b.evaluate(
				`(()=>{const a=document.createElement('a');a.href='${APP}';a.dataset.sbActivity='';document.body.append(a);a.click()})()`,
			);
			await b.wait(visible(back));
			await b.click(back);
			await b.wait(visible(ICON));
			assert.equal(await b.evaluate("location.href"), discussion);
			await b.click(ICON);
			await b.wait(visible("[data-agents-full]"));
			const origin = await b.evaluate("location.href");
			await b.click("[data-agents-full]");
			await b.wait(visible(back));
			await b.click(back);
			await b.wait(visible("[data-agents-full]"));
			assert.equal(await b.evaluate("location.href"), origin);
			assert.deepEqual(b.errors, []);
		} finally {
			await page.close(ctx);
		}
	});

test(
	"Unread tracks replies in Graph and List across a language change and search",
	{ skip: BROWSER_SKIP },
	async () => {
		const page = await openPage({ plugins, as: owner, viewport: PHONE }, ctx);
		const b = page.browser;
		const filter = '[data-filter="unread"]';
		try {
			const session = await seed(page, 0, ["Ready."]);
			await preference(page, "language", "en");
			await page.open(APP);
			// Open the panel in another discussion so the incoming reply remains unread.
			await b.wait(visible(LIST));
			await b.click(LIST);
			await b.type("[data-agents] input", "documentation");
			await b.wait(`document.querySelectorAll('li[data-agent="main"] a').length===1`);
			await b.click('li[data-agent="main"] a');
			await b.wait(visible(ICON));
			await b.click(ICON);
			await b.wait(visible("[data-agents-full]"));
			const origin = await b.evaluate("location.href");
			await b.click("[data-agents-full]");
			await b.wait(visible("[data-agents-back]"));
			await b.click(TREE);
			await b.wait(visible(filter));
			assert.match(await b.text(filter), /Unread\s*0/);
			await b.click(filter);
			// Pi only flags new replies for a reader with an existing read mark.
			const client = await page.server.client(page.as, ctx);
			await client.root(
				async (root) =>
					(await root.get(MyMarks, {})).set(
						{ workspace: session, row: session, mark: ReadAt.name, value: ids.epochMs(1) },
						root,
					),
				ctx,
			);
			await submit(page, session);
			await b.wait(visible(`${GRAPH} [data-state="unread"]`));
			assert.equal(await b.evaluate(`document.querySelectorAll('${ROW}').length`), 1);
			await b.click(LIST);
			await b.wait(visible('li[data-state="unread"]'));
			await preference(page, "language", "fr");
			await b.wait(`document.querySelector('${filter}').textContent.includes('Non lues')`);
			assert.match(await b.text(filter), /Non lues\s*1/);
			assert.match(await b.text('[data-filter="attention"]'), /À voir\s*1/);
			await b.type("[data-agents] input", "documentation");
			await b.wait(`!document.querySelector('${ROW}')`);
			assert.match(await b.text(filter), /Non lues\s*0/);
			await b.click("[data-agents-back]");
			await b.wait(visible("[data-agents-full]"));
			assert.equal(await b.evaluate("location.href"), origin);
			assert.deepEqual(b.errors, []);
		} finally {
			await page.close(ctx);
		}
	},
);
