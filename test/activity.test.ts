import assert from "node:assert/strict";
import { test } from "node:test";
import { createLanguage } from "@earendil-works/pi-roam/v1";
import { conversationId, INPUT_ENTRY } from "@earendil-works/pi-roam/v1/harness";
import type { ConversationInfo, RunState } from "@earendil-works/pi-roam/v1/sessions";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { fauxAssistantMessage, fauxText, fauxThinking, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { agentsOf, filterAgents } from "../src/activity.ts";
import { commandOf, liveCommands } from "../src/command.ts";
import { messages } from "../src/messages.ts";
import { recentWork, taskHistory } from "../src/recent.ts";
import { HEIGHT, layout, treeOf } from "../src/tree.ts";

const session = {
	name: "Version mobile",
	session: ids.session("test"),
	workspace: "Météo",
	workspaceId: ids.workspace("weather"),
	unread: false,
	touchedAt: ids.epochMs(20),
};
function conversation(key: string, run: RunState, at = 10): ConversationInfo {
	return {
		conversation: ids.conversation(key),
		name: `Agent ${key}`,
		run,
		lastActivityAt: ids.epochMs(at),
		model: null,
		location: null,
	};
}
const main = conversation("2", { kind: "idle" });
const snapshot = {
	main: main.conversation,
	conversations: [conversation("1", { kind: "busy" }), main],
	subagents: [],
	model: "faux-1",
};

test("only the selected main and registered subagents are shown, busy before unread before idle", () => {
	const busy = conversation("3", {
		kind: "busy",
		work: { step: { kind: "tools", names: ["read", "edit"] }, rounds: 2, startedAt: ids.epochMs(4) },
	});
	const resting = conversation("4", { kind: "idle" }, 30);
	const agents = agentsOf(
		{ ...session, unread: true },
		{ ...snapshot, conversations: [...snapshot.conversations, busy, resting], subagents: [busy, resting] },
	);
	const { rows, groups } = filterAgents(agents, "", "all");
	assert.deepEqual(
		rows.map((a) => [a.conversation, a.state, a.at]),
		[
			["3", "busy", 4],
			["2", "unread", 10],
			["4", "idle", 30],
		],
	);
	assert.equal(groups.active.length, 1);
	assert.equal(groups.subagents.length, 2);
	assert.equal(groups.attention.length, 1);
	assert.deepEqual(filterAgents(agents, "METEO edIt mobile", "subagents").rows, [rows[0]]);
	assert.deepEqual(filterAgents(agents, "faux-1", "all").rows, [rows[1]]);
});

test("new and starting are distinct; a stopped or failed agent is not marked done", () => {
	const agents = agentsOf(session, {
		...snapshot,
		conversations: [],
		subagents: [
			conversation("2a", { kind: "idle" }, 0),
			conversation("4", { kind: "stopped" }),
			conversation("5", { kind: "failed", reason: "model_error" }),
		],
	});
	assert.deepEqual(
		agents.map((a) => a.state),
		["fresh", "starting", "stopped", "failed"],
	);
	assert.deepEqual(
		filterAgents(agents, "", "attention").rows.map((a) => a.state),
		["stopped", "failed"],
	);
});

const id = conversationId(ids.conversation("2"));
function input(n: number, text: string, kind = "person"): EntryRecord {
	return {
		conversationId: id,
		id: ids.entry(n),
		kind: INPUT_ENTRY,
		data: { author: { kind }, mentions: [{ blocks: 1 }], chat: { messages: 1 } },
		model: [{ role: "user", timestamp: n, content: ["sender", "digest", text, "expansion"].map(fauxText) }],
	};
}

test("details isolate the latest assignment and never include a fork's parent, thoughts, arguments or output", () => {
	const entries: EntryRecord[] = [
		input(1, "earlier"),
		input(2, "Check layout"),
		{ ...input(3, "inherited"), conversationId: conversationId(ids.conversation("1")) },
		{
			id: ids.entry(4),
			conversationId: id,
			kind: "pi.assistant",
			model: [
				fauxAssistantMessage([fauxThinking("not public"), fauxToolCall("read", { path: "secret" }, { id: "a" })]),
			],
		},
		{
			id: ids.entry(5),
			conversationId: id,
			kind: "pi.tool",
			model: [
				{
					role: "toolResult",
					toolCallId: "a",
					toolName: "read",
					timestamp: 5,
					isError: true,
					content: [fauxText("secret")],
				},
			],
		},
		input(6, "a report", "subagent"),
		{ id: ids.entry(7), conversationId: id, kind: "pi.assistant", model: [fauxAssistantMessage("No access.")] },
	];
	assert.deepEqual(recentWork({ entries, conversation: { id }, docs: {} }), {
		request: "Check layout",
		reply: "No access.",
		calls: [{ key: "4:0", name: "read", outcome: "failed" }],
		truncated: false,
	});
});

test("a partial conversation without a request shows only eight recent calls and bounded text", () => {
	const entries: EntryRecord[] = [
		{
			id: ids.entry(4),
			conversationId: id,
			kind: "pi.assistant",
			model: [
				fauxAssistantMessage([
					fauxText("x".repeat(500)),
					...Array.from({ length: 10 }, (_, i) => fauxToolCall(`tool${i}`, {})),
				]),
			],
		},
	];
	const result = recentWork({ entries, conversation: { id }, docs: {}, before: ids.entry(3) });
	assert.equal(result.request, "");
	assert.equal(result.reply.length, 361);
	assert.equal(result.calls.length, 8);
	assert.equal(result.calls[0].name, "tool2");
	assert.equal(result.truncated, true);
});

test("English first; French has the same keys and signatures; readers change language live", () => {
	const catalogs = messages.translations;
	assert.deepEqual(
		catalogs.map((c) => c.locale),
		["en", "fr"],
	);
	const signatures = (texts: Record<string, unknown>) =>
		Object.entries(texts)
			.map(([key, v]) => [key, typeof v, typeof v === "function" ? v.length : 0])
			.sort();
	assert.deepEqual(signatures(catalogs[0].messages), signatures(catalogs[1].messages));
	const language = (locale: string) =>
		createLanguage(locale, { catalogs: new Map(), own: new Map(), locales: [] }, () => {});
	let current = language("en");
	const t = messages.reading(() => current);
	assert.equal(t("open", "Audit"), "Open Audit in Coding");
	current = language("fr-CA");
	assert.equal(t("open", "Audit"), "Ouvrir Audit dans Coding");
	current = language("de");
	assert.equal(t("open", "Audit"), "Open Audit in Coding");
});

test("a running child lights its path but never changes the main's status; filtering preserves the session", () => {
	const busy = conversation("a", {
		kind: "busy",
		work: { step: { kind: "tools", names: ["read", "edit"] }, rounds: 1, startedAt: ids.epochMs(42) },
	});
	const rows = agentsOf(session, { ...snapshot, subagents: [busy] });
	const all = treeOf(filterAgents(rows, "", "all").rows);
	assert.equal(all.kind === "root" && all.running, 1);
	const parent = all.children[0].children[0];
	assert.equal(parent.kind === "agent" && parent.agent.state, "idle");
	assert.equal(parent.live, true);
	assert.deepEqual(
		parent.children[0].children.map((c) => c.kind === "step" && c.tool),
		["read", "edit"],
	);
	assert.equal(layout(all, new Set(), 1024).edges.filter((e) => e.live).length, 5);
	const filtered = treeOf(filterAgents(rows, "", "active").rows);
	const group = filtered.children[0].children[0];
	assert.equal(group.kind === "session" && group.name, session.name);
	assert.deepEqual(
		group.children.map((c) => c.id),
		[rows[1].key],
	);
	const done = treeOf(agentsOf(session, { ...snapshot, subagents: [conversation("a", { kind: "idle" })] }));
	assert.equal(done.live, false);
	assert.equal(done.children[0].children[0].children[0].id, rows[1].key);
	assert.equal(done.children[0].children[0].children[0].children.length, 0);
});

test("only the selected agent grows a recent request branch; running calls are not duplicated", () => {
	const rows = agentsOf(session, {
		...snapshot,
		subagents: [
			conversation("a", {
				kind: "busy",
				work: { step: { kind: "tools", names: ["read"] }, rounds: 1, startedAt: ids.epochMs(42) },
			}),
		],
	});
	const tree = treeOf(rows, rows[1].key, {
		tasks: [],
		hasMore: false,
		work: {
			request: "Inspect layout",
			reply: "",
			truncated: false,
			calls: [
				{ key: "a", name: "edit", outcome: "failed" },
				{ key: "b", name: "read", outcome: "noResult" },
			],
		},
	});
	const parent = tree.children[0].children[0];
	assert.deepEqual(
		parent.children.map((n) => n.kind),
		["agent"],
	);
	const child = parent.children[0];
	assert.deepEqual(
		child.children.map((n) => n.kind),
		["step", "request"],
	);
	assert.deepEqual(
		child.children[1].children.map((n) => n.kind === "call" && n.call.name),
		["edit"],
	);
	assert.deepEqual(
		layout(tree, new Set([child.id]), 360).nodes.map((n) => n.node.kind),
		["root", "workspace", "agent", "agent"],
	);
});

test("distinct workspaces with the same name stay separate, with one edge per child and no overlaps", () => {
	const rows = Array.from({ length: 20 }, (_, i) =>
		agentsOf(
			{ ...session, session: ids.session(`s${i}`), workspaceId: ids.workspace(`space${i % 3}`) },
			{
				...snapshot,
				subagents: Array.from({ length: i % 5 }, (_, j) => conversation(`agent${j}`, { kind: "busy" })),
			},
		),
	).flat();
	const root = treeOf(rows);
	assert.equal(root.children.length, 3);
	for (const width of [320, 1200]) {
		const scene = layout(root, new Set(), width);
		assert.equal(scene.compact, width === 320);
		assert.equal(scene.nodes.length, 4 + rows.length + rows.filter((r) => r.subagent).length);
		assert.equal(new Set(scene.nodes.map((n) => n.node.id)).size, scene.nodes.length);
		assert.deepEqual(
			scene.edges.map((e) => e.to).sort(),
			scene.nodes
				.slice(1)
				.map((n) => n.node.id)
				.sort(),
		);
		for (const [i, n] of scene.nodes.entries()) {
			assert.ok(n.x >= 0 && n.x + n.width <= scene.width && n.y >= 0 && n.y + HEIGHT <= scene.height);
			for (const other of scene.nodes.slice(0, i))
				assert.ok(n.x + n.width <= other.x || other.x + other.width <= n.x || Math.abs(n.y - other.y) >= HEIGHT);
		}
		assert.equal(layout(root, new Set([root.id]), width).nodes.length, 1);
	}
});

function item(entry: EntryRecord) {
	return { kind: "entry" as const, entry };
}
function reply(n: number, text: string): EntryRecord {
	return { id: ids.entry(n), conversationId: id, kind: "pi.assistant", model: [fauxAssistantMessage(text)] };
}

test("history keeps each request's time, reply and tools together, ignoring reports and private content", () => {
	const entries: EntryRecord[] = [
		input(1, "Initial assignment", "conversation"),
		{
			...reply(2, ""),
			model: [
				fauxAssistantMessage([fauxThinking("secret"), fauxToolCall("read", { path: "secret" }, { id: "shared" })]),
			],
		},
		{
			id: ids.entry(3),
			conversationId: id,
			kind: "pi.tool",
			model: [
				{
					role: "toolResult",
					toolCallId: "shared",
					toolName: "read",
					timestamp: 3,
					isError: false,
					content: [fauxText("secret")],
				},
			],
		},
		input(4, "secret", "subagent"),
		reply(5, "First reply"),
		input(6, "Another task"),
		{ ...reply(7, ""), model: [fauxAssistantMessage([fauxToolCall("edit", {}, { id: "shared" })])] },
		reply(8, "Second reply"),
		input(9, "In progress"),
	];
	const { tasks, more } = taskHistory(entries.map(item), id);
	assert.equal(more, undefined);
	assert.deepEqual(
		tasks.map((t) => [t.id, t.at, t.request, t.reply, t.calls.map((c) => [c.name, c.outcome])]),
		[
			[9, 9, "In progress", "", []],
			[6, 6, "Another task", "Second reply", [["edit", "noResult"]]],
			[1, 1, "Initial assignment", "First reply", [["read", "success"]]],
		],
	);
	assert.doesNotMatch(JSON.stringify(tasks), /secret|digest|expansion|sender/);
	const rows = agentsOf(session, { ...snapshot, conversations: [conversation("2", { kind: "busy" })] });
	const root = treeOf(rows, rows[0].key, { tasks, work: tasks[1], current: tasks[1], hasMore: true });
	const branches = root.children[0].children[0].children;
	assert.deepEqual(
		branches.map((n) => [n.kind, n.children.length]),
		[
			["step", 0],
			["request", 0],
			["request", 1],
			["request", 0],
			["older", 0],
		],
	);
	assert.equal(branches[2].children[0].live, false);
});

test("a page cut in the middle of a task never joins unrelated turns or includes a fork's parent", () => {
	const old = item(input(1, "First"));
	const result = item(reply(3, "Done"));
	const latest = item(input(4, "New"));
	const gap = { kind: "gap" as const, after: ids.entry(1), upTo: ids.entry(3) };
	const split = taskHistory([old, gap, result, latest], id);
	assert.equal(split.more, gap);
	assert.deepEqual(
		split.tasks.map((t) => [t.request, t.reply]),
		[["New", ""]],
	);
	const partial = taskHistory([{ kind: "earlier" }, result], id);
	assert.deepEqual(partial.tasks, []);
	assert.equal(partial.tail.truncated, true);
	assert.equal(partial.tail.reply, "Done");
	const merged = taskHistory([old, result, latest], id);
	assert.equal(merged.tasks[1].reply, "Done");
	const fork = taskHistory(
		[
			{ kind: "earlier" },
			item({ ...input(2, "inherited"), conversationId: conversationId(ids.conversation("parent")) }),
			latest,
		],
		id,
	);
	assert.equal(fork.more, undefined);
	assert.deepEqual(
		fork.tasks.map((t) => t.request),
		["New"],
	);
});

test("bash and Code Mode expose only source text, with common inline credentials masked", () => {
	const code = 'const report = await tools.read({path: "notes"});\nreturn report;';
	assert.deepEqual(commandOf("codemode", { code, env: "not displayed" }), { text: code, masked: false });
	assert.deepEqual(commandOf("bash", { command: "git status --short" }), {
		text: "git status --short",
		masked: false,
	});
	for (const source of [
		"TOKEN='private value' npm test",
		'curl -H "Authorization: Bearer private" https://example.com',
		"curl https://user:private@example.com",
		'await use({"api_key":"private"})',
		"example --password private --token=private",
	]) {
		const shown = commandOf("bash", { command: source });
		assert.ok(shown?.masked);
		assert.doesNotMatch(shown.text, /private/);
	}
	assert.equal(commandOf("read", { command: "not a command" }), undefined);
	for (const args of [null, { command: 42 }, { command: "   " }, { code: "wrong field" }])
		assert.equal(commandOf("bash", args), undefined);
});

test("parallel live commands are matched by call id, not guessed from the tool name or previous assignment", () => {
	const entry = {
		...reply(7, ""),
		model: [
			fauxAssistantMessage([
				fauxToolCall("bash", { command: "pwd" }, { id: "first" }),
				fauxToolCall("bash", { command: "git status" }, { id: "second" }),
				fauxToolCall("codemode", { code: "return 42" }, { id: "third" }),
			]),
		],
	};
	const inherited = {
		...reply(3, ""),
		conversationId: conversationId(ids.conversation("other")),
		model: [fauxAssistantMessage([fauxToolCall("bash", { command: "secret" }, { id: "missing" })])],
	};
	const view = {
		conversation: { id },
		entries: [inherited, input(4, "Run checks"), entry],
		docs: {
			"pi.live": {
				tools: [
					{ name: "bash", callId: "second", status: "running" },
					{ name: "codemode", callId: "third", status: "done" },
					{ name: "bash", callId: "first", status: "running" },
					{ name: "bash", callId: "missing", status: "running" },
				],
			},
		},
	};
	const running = liveCommands(view);
	assert.deepEqual(
		running.map((s) => s.source?.text),
		["git status", "pwd", undefined],
	);
	const work = recentWork(view);
	assert.deepEqual(
		work.calls.map((c) => c.source?.text),
		["pwd", "git status", "return 42"],
	);
	const rows = agentsOf(session, {
		...snapshot,
		conversations: [
			conversation("2", {
				kind: "busy",
				work: { step: { kind: "tools", names: ["bash", "bash", "bash"] }, rounds: 1, startedAt: ids.epochMs(42) },
			}),
		],
	});
	const tree = treeOf(rows, rows[0].key, { tasks: [], work, hasMore: false, running });
	const branches = tree.children[0].children[0].children;
	assert.deepEqual(
		branches.filter((n) => n.kind === "step").map((n) => n.source?.text),
		["git status", "pwd", undefined],
	);
	assert.doesNotMatch(JSON.stringify(treeOf(rows)), /git status/);
});

test("Unread uses reply state, not the inherited session flag, and keeps review and search counts independent", () => {
	const agents = agentsOf(
		{ ...session, unread: true },
		{
			...snapshot,
			subagents: [
				conversation("3", { kind: "idle" }),
				conversation("4", { kind: "stopped" }),
				conversation("5", { kind: "failed", reason: "model_error" }),
			],
		},
	);
	const { groups, rows } = filterAgents(agents, "meteo", "unread");
	assert.deepEqual(rows, [agents[0]]);
	assert.equal(groups.all.length, 4);
	assert.equal(groups.subagents.length, 3);
	assert.deepEqual(
		groups.attention.map((a) => a.state),
		["unread", "stopped", "failed"],
	);
	assert.deepEqual(filterAgents(agents, "Agent 4", "unread").rows, []);
	assert.deepEqual(filterAgents(agents, "Agent 4", "attention").rows, [agents[2]]);
	for (const kind of ["stopped", "busy", "failed"] as const) {
		const nonReply = agentsOf(
			{ ...session, unread: true },
			{
				...snapshot,
				conversations: [conversation("2", kind === "failed" ? { kind, reason: "model_error" } : { kind })],
			},
		);
		assert.deepEqual(filterAgents(nonReply, "", "unread").rows, []);
	}
});
