import { inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import type { ConversationView, EntryRecord, TranscriptItem } from "@earendil-works/pi-roam/v1/web";

import { commandOf, type Source } from "./command.ts";

export type Call = {
	source?: Source;
	key: string;
	name: string;
	outcome: "success" | "failed" | "noResult";
};
export type Work = { request: string; reply: string; calls: Call[]; truncated: boolean };
export type Task = Work & { id: EntryRecord["id"]; at: number };

// A report belongs to the current assignment. A message *to* a subagent from the
// main conversation is a new assignment, just like a request sent by a person.
function requestOf(entry: EntryRecord) {
	const author = inputAuthor(entry);
	if (!author || author.kind === "subagent") return;
	const message = entry.model?.[0];
	if (message?.role !== "user") return;
	const content = message.content;
	return {
		id: entry.id,
		at: message.timestamp,
		request: typeof content === "string" ? clip(content) : words(saidParts(content, entry)),
	};
}

// Entries are oldest first. Bound tool history per request, and only match a
// result to a call made in that request. Only the command or script is eligible for display.
function collect(entries: readonly EntryRecord[], partial: boolean) {
	const tasks: Task[] = [];
	const tail: Work = { request: "", reply: "", calls: [], truncated: partial };
	let current: Work = tail;
	const pending = new Map<string, Call>();
	for (const entry of entries) {
		const request = requestOf(entry);
		if (request) {
			const task = { ...request, reply: "", calls: [], truncated: false };
			tasks.push(task);
			current = task;
			pending.clear();
			continue;
		}
		for (const message of entry.model ?? []) {
			if (message.role === "assistant") {
				current.reply = words(message.content) || current.reply;
				for (const part of message.content) {
					if (part.type !== "toolCall") continue;
					const call: Call = { key: `${entry.id}:${current.calls.length}`, name: part.name, outcome: "noResult" };
					const source = commandOf(part.name, part.arguments);
					if (source) call.source = source;
					current.calls.push(call);
					pending.set(part.id, call);
				}
			} else if (message.role === "toolResult") {
				const call = pending.get(message.toolCallId);
				if (call) call.outcome = message.isError ? "failed" : "success";
			}
		}
	}
	for (const work of [tail, ...tasks]) {
		if (work.calls.length > 8) {
			work.calls = work.calls.slice(-8);
			work.truncated = true;
		}
	}
	// An incomplete oldest turn is not a task. Keep its tail only as a fallback
	// when *no* prompt has loaded yet (e.g. a very long tool run).
	return { tasks: tasks.reverse(), tail };
}

export function recentWork(view: ConversationView): Work {
	const entries = view.entries.filter((e) => e.conversationId === view.conversation.id);
	const start = entries.findLastIndex((e) => requestOf(e) !== undefined);
	const { tasks, tail } = collect(entries.slice(Math.max(start, 0)), start < 0 && view.before !== undefined);
	if (!tasks.length) return tail;
	const { request, reply, calls, truncated } = tasks[0];
	return { request, reply, calls, truncated };
}

/** Do not join an answer across a missing page, or follow a fork into its parent's tasks. */
export function taskHistory(items: readonly TranscriptItem[], conversation: EntryRecord["conversationId"]) {
	const entries: EntryRecord[] = [];
	let more: Exclude<TranscriptItem, { kind: "entry" }> | undefined;
	for (let i = items.length - 1; i >= 0; i--) {
		const item = items[i];
		if (item.kind !== "entry") {
			more = item;
			break;
		}
		if (item.entry.conversationId !== conversation) break;
		entries.push(item.entry);
	}
	return { ...collect(entries.reverse(), !!more), more };
}

const LIMIT = 360;
function clip(value: string) {
	const text = value.trim();
	return text.length > LIMIT ? `${text.slice(0, LIMIT).trimEnd()}…` : text;
}

function words(parts: readonly { type: string; text?: string }[]) {
	let result = "";
	for (const part of parts) {
		if (part.type !== "text" || !part.text) continue;
		result += ` ${part.text.slice(0, LIMIT + 1)}`;
		if (result.length > LIMIT + 1) break;
	}
	return clip(result);
}
