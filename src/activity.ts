import { type EpochMs, NO_TIME, type SessionId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { ConversationInfo, RunState } from "@earendil-works/pi-roam/v1/sessions";

export type Session = {
	session: SessionId;
	name: string;
	workspace: string;
	workspaceId: WorkspaceId | null;
	unread: boolean;
	touchedAt: EpochMs;
};

export type Snapshot = {
	main: ConversationKey;
	conversations: readonly ConversationInfo[];
	subagents: readonly ConversationInfo[];
	model: string | undefined;
};

export type Agent = Session & {
	key: string;
	conversation: ConversationKey;
	subagent: boolean;
	title: string;
	model: string | undefined;
	run: RunState;
	state: RunState["kind"] | "unread" | "starting" | "fresh";
	at: EpochMs;
	tools: readonly string[];
};

// Never infer a main agent's state from the session's aggregate busy count. The two can disagree.
export function agentsOf(session: Session, data: Snapshot): Agent[] {
	const main = data.conversations.find((row) => row.conversation === data.main);
	function row(info: ConversationInfo | undefined, subagent: boolean): Agent {
		const conversation = info?.conversation ?? data.main;
		const run = info?.run ?? { kind: "idle" };
		const work = run.kind === "busy" ? run.work : undefined;
		const last = info?.lastActivityAt ?? NO_TIME;
		const state =
			run.kind !== "idle"
				? run.kind
				: !subagent && session.unread
					? "unread"
					: last !== NO_TIME
						? "idle"
						: subagent
							? "starting"
							: "fresh";
		return {
			...session,
			conversation,
			subagent,
			run,
			state,
			key: `${session.session}:${conversation}`,
			title: subagent && info?.name ? info.name : session.name,
			model: info?.model?.model ?? (subagent ? undefined : data.model),
			at: work?.startedAt || last || session.touchedAt,
			tools: work?.step.kind === "tools" ? work.step.names : [],
		};
	}
	return [row(main, false), ...data.subagents.map((info) => row(info, true))];
}

export const filters = ["all", "active", "attention", "unread", "subagents"] as const;
export type Filter = (typeof filters)[number];

export function running(agent: Agent) {
	return agent.state === "busy" || agent.state === "starting";
}

function priority(agent: Agent) {
	if (running(agent)) return 0;
	switch (agent.state) {
		case "stopped":
		case "failed":
		case "unread":
			return 1;
		default:
			return 2;
	}
}

export function filterAgents(agents: readonly Agent[], query: string, filter: Filter) {
	const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
	const terms = fold(query).trim().split(/\s+/);
	const found = agents.filter((agent) => {
		const haystack = fold([agent.workspace, agent.name, agent.title, agent.model, ...agent.tools].join(" "));
		return terms.every((term) => haystack.includes(term));
	});
	const groups = {
		all: found,
		active: found.filter(running),
		attention: found.filter((agent) => priority(agent) === 1),
		unread: found.filter((agent) => agent.state === "unread"),
		subagents: found.filter((agent) => agent.subagent),
	};
	return { groups, rows: groups[filter].sort((a, b) => priority(a) - priority(b) || b.at - a.at) };
}
