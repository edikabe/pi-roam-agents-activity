import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ConversationTranscript,
	type ConversationView,
	type EntryRecord,
	type TranscriptItem,
	useAction,
	useHeld,
} from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useMemo, useState } from "react";
import type { Agent } from "./activity.ts";
import { liveCommands } from "./command.ts";
import { type Task, taskHistory } from "./recent.ts";

export function useConversation(agent?: Agent) {
	const hold = useHeld(
		AgentConversation,
		agent ? { session: agent.session, conversation: agent.conversation } : undefined,
		["view"],
	);
	const held = hold.kind === "ready" ? hold.held : undefined;
	// AgentConversation's wire type is unknown. Pi supplies a Durable window or null.
	return {
		loading: hold.kind === "loading",
		reader: held?.can.read,
		view: held?.data.view as ConversationView | null | undefined,
	};
}

const BATCH = 4;
type Page = {
	book: ConversationTranscript;
	items: readonly TranscriptItem[];
	limit: number;
	pinned?: Task["id"];
	noNewTask?: boolean;
};

/** One temporary transcript for this selection and read grant only. Durable joins
 * overlapping live windows and tracks missing ranges after a reconnect. */
export function useHistory(agent?: Agent) {
	const { loading, reader, view } = useConversation(agent);
	const action = useAction(reader);
	const conversation = view?.conversation.id;
	const book = useMemo(() => {
		if (!reader || conversation === undefined) return;
		return new ConversationTranscript(
			async (query, limit, ctx) => {
				const { minEntryId: minEntry, maxEntryId: maxEntry, order = "descending" } = query;
				const page = await reader.entries(
					{
						...(minEntry !== undefined ? { minEntry } : {}),
						...(maxEntry !== undefined ? { maxEntry } : {}),
						order,
						limit,
					},
					ctx,
				);
				// Pi always returns Durable entries oldest first. Durable's loader expects the requested order.
				const items = page.items as EntryRecord[];
				return { items: order === "descending" ? items.toReversed() : items, ...(page.more ? { next: {} } : {}) };
			},
			{ pageSize: 100 },
		);
	}, [reader, conversation]);
	const [page, setPage] = useState<Page>();
	useLayoutEffect(() => {
		if (!book || !view) {
			setPage(undefined);
			return;
		}
		const { items } = book.merge(view);
		setPage((prev) =>
			prev?.book !== book ? { book, items, limit: BATCH } : prev.items === items ? prev : { ...prev, items },
		);
	}, [book, view]);
	const current = page?.book === book ? page : undefined;
	const items = current?.items;
	const history = useMemo(
		() => (items && conversation !== undefined ? taskHistory(items, conversation) : undefined),
		[items, conversation],
	);
	const tasks = history?.tasks ?? [];
	const index =
		current?.pinned === undefined
			? 0
			: Math.max(
					0,
					tasks.findIndex((task) => task.id === current.pinned),
				);
	// A new task may arrive while reading the oldest visible one. Keep that card on screen.
	const visible = tasks.slice(0, Math.max(current?.limit ?? 0, index + 1));
	const more = history?.more;
	const local = visible.length < tasks.length;
	function choose(id?: Task["id"]) {
		setPage((prev) =>
			prev && prev.book === book
				? { ...prev, noNewTask: false, pinned: id === tasks[0]?.id ? undefined : id }
				: prev,
		);
	}
	async function older() {
		if (!book || !current || !view || conversation === undefined || action.pending) return;
		let latest = current.items;
		let all = tasks;
		if (!local && more) {
			const result = await action.run((ctx) =>
				more.kind === "gap" ? book.fillGap(more, ctx) : book.loadEarlier(ctx),
			);
			if (result.kind !== "done") return;
			// Durable keeps all entries merged while the read was in flight.
			latest = book.merge(view).items;
			all = taskHistory(latest, conversation).tasks;
		}
		const last = visible.at(-1);
		const firstNew = last ? all.findIndex((task) => task.id === last.id) + 1 : 0;
		setPage((prev) =>
			prev?.book === book
				? {
						...prev,
						items: latest,
						limit: firstNew + BATCH,
						noNewTask: !all[firstNew],
						pinned:
							prev.pinned !== current.pinned || !all[firstNew]
								? prev.pinned
								: firstNew === 0
									? undefined
									: all[firstNew].id,
					}
				: prev,
		);
	}
	return {
		loading,
		work: tasks[index] ?? history?.tail,
		running: useMemo(() => (view ? liveCommands(view) : []), [view]),
		tasks: visible,
		index,
		current: tasks[index],
		past: index > 0,
		choose,
		older: local || more ? older : undefined,
		pending: action.pending,
		error: action.error,
		continueReading: current?.noNewTask && more && !local && !action.pending,
	};
}
