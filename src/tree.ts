import { type Agent, running } from "./activity.ts";
import type { liveCommands, Source } from "./command.ts";
import type { Call, Task, Work } from "./recent.ts";

type History = {
	running?: ReturnType<typeof liveCommands>;
	tasks: readonly Task[];
	current?: Task;
	work?: Work;
	hasMore: boolean;
};
type Label =
	| { kind: "root"; agents: number; running: number }
	| { kind: "workspace"; name: string }
	| { kind: "session"; name: string }
	| { kind: "agent"; agent: Agent }
	| { kind: "step"; step: "thinking" | "compacting" | "tools" | "busy"; tool?: string; source?: Source }
	| { kind: "request"; name: string; task?: Task; chosen: boolean; latest: boolean }
	| { kind: "older" }
	| { kind: "call"; call: Call };

export type Branch = Label & { id: string; live: boolean; children: Branch[] };

function agentBranch(agent: Agent, history: History | undefined): Branch {
	const { key, run } = agent;
	const children: Branch[] = [];
	if (run.kind === "busy") {
		const step = run.work?.step.kind;
		if (agent.tools.length) {
			const slots = history?.running;
			// Only join snapshots of the same running tool sequence.
			const matched = slots?.length === agent.tools.length && slots.every((s, i) => s.name === agent.tools[i]);
			for (const [i, tool] of agent.tools.entries()) {
				const slot = matched ? slots[i] : undefined;
				children.push({
					id: `${key}:live:${slot?.callId ?? i}`,
					kind: "step",
					step: "tools",
					tool,
					source: slot?.source,
					live: true,
					children: [],
				});
			}
		} else {
			children.push({
				id: `${key}:live:0`,
				kind: "step",
				step: step && step !== "working" ? step : "busy",
				live: true,
				children: [],
			});
		}
	}
	if (history) {
		// Only the inspected task fans out into tools. The other dated requests remain clickable.
		const { tasks, work, current, hasMore } = history;
		function request(task: Task | undefined, latest: boolean): Branch {
			const chosen = task === current;
			const id = `${key}:request:${task?.id ?? "partial"}`;
			const calls = chosen
				? (work?.calls.filter((call) => !latest || run.kind !== "busy" || call.outcome !== "noResult") ?? [])
				: [];
			return {
				id,
				kind: "request",
				name: task?.request ?? work?.request ?? "",
				task,
				chosen,
				latest,
				live: false,
				children: calls.map((call) => ({
					id: `${id}:call:${call.key}`,
					kind: "call",
					call,
					live: false,
					children: [],
				})),
			};
		}
		for (const [i, task] of tasks.entries()) children.push(request(task, i === 0));
		if (!tasks.length && work && (work.request || work.calls.length || work.reply))
			children.push(request(undefined, true));
		if (hasMore) children.push({ id: `${key}:older`, kind: "older", live: false, children: [] });
	}
	return { id: key, kind: "agent", agent, live: running(agent), children };
}

/** Group by identity, not translated names. A filtered-out main is a session label only, never a false match. */
export function treeOf(rows: readonly Agent[], selected?: string, history?: History): Branch {
	const root: Branch = { id: "root", kind: "root", agents: rows.length, running: 0, live: false, children: [] };
	const spaces = new Map<string, Branch>();
	const bySession = Map.groupBy(rows, (a) => a.session);
	for (const [id, members] of bySession) {
		const first = members[0];
		const key = `workspace:${first.workspaceId ?? "unknown"}`;
		let space = spaces.get(key);
		if (!space) {
			space = { kind: "workspace", id: key, name: first.workspace, live: false, children: [] };
			spaces.set(key, space);
			root.children.push(space);
		}
		const main = members.find((a) => !a.subagent);
		const branch = (a: Agent) => agentBranch(a, a.key === selected ? history : undefined);
		const parent: Branch = main
			? branch(main)
			: { kind: "session", id: `session:${id}`, name: first.name, live: false, children: [] };
		for (const a of members) {
			if (running(a)) root.running++;
			if (!a.subagent) continue;
			const child = branch(a);
			parent.children.push(child);
			parent.live ||= child.live;
		}
		space.children.push(parent);
		space.live ||= parent.live;
		root.live ||= space.live;
	}
	return root;
}

export type Positioned = { node: Branch; x: number; y: number; width: number };
export type Edge = { to: string; path: string; live: boolean };
export const HEIGHT = 76;
const PITCH = HEIGHT + 18;
const GAP = 48;
const PAD = 16;
const widths = { root: 144, workspace: 170, session: 220, agent: 220, step: 164, request: 226, older: 226, call: 164 };

function connect(parent: Positioned, child: Positioned, compact: boolean, rail: boolean) {
	const end = child.y + HEIGHT / 2;
	const { x, y, width } = parent;
	if (compact) return `M${x + 6} ${y + HEIGHT - 2} V${end - 10} Q${x + 6} ${end} ${x + 16} ${end} H${child.x}`;
	const center = y + HEIGHT / 2;
	const right = x + width;
	const start = `M${right} ${center}`;
	if (center === end) return `${start} H${child.x}`;
	// A shared vertical rail keeps dozens of siblings legible without a fan of overlapping curves.
	if (rail) {
		const mid = right + GAP / 2;
		const corner = Math.min(10, Math.abs(end - center));
		return `${start} H${mid} V${end - Math.sign(end - center) * corner} Q${mid} ${end} ${mid + corner} ${end} H${child.x}`;
	}
	return `${start} C${right + GAP * 0.6} ${center} ${child.x - GAP * 0.6} ${end} ${child.x} ${end}`;
}

/** A horizontal tree on a canvas, a vertical tree with left-hand rails in narrow panes.
 * Each visible subtree owns disjoint rows; cap the parent offset to keep long branches readable from the top. */
export function layout(root: Branch, folded: ReadonlySet<string>, viewport: number, compact = viewport < 720) {
	const nodes: Positioned[] = [];
	const edges: Edge[] = [];

	let width = 0;
	let cursor = PAD;
	function place(node: Branch, x: number): Positioned {
		const command = node.kind === "call" ? node.call.source : node.kind === "step" ? node.source : undefined;
		const nodeWidth = compact ? Math.max(140, Math.min(385, viewport - x - PAD)) : command ? 286 : widths[node.kind];
		const card = { node, x, y: cursor, width: nodeWidth };
		nodes.push(card);
		width = Math.max(width, x + nodeWidth + PAD);
		const children = folded.has(node.id) ? [] : node.children;
		if (compact || !children.length) cursor += PITCH;
		const next = compact ? x + 20 : x + nodeWidth + GAP;
		const placed = children.map((child) => place(child, next));
		if (!compact && placed.length) {
			const first = placed[0].y;
			const last = placed[placed.length - 1].y;
			card.y = first + Math.min(PITCH, (last - first) / 2);
		}
		const rail = placed.length > 3 || placed.some((child) => Math.abs(child.y - card.y) > PITCH * 2);
		for (const child of placed) {
			edges.push({ to: child.node.id, path: connect(card, child, compact, rail), live: child.node.live });
		}
		return card;
	}
	place(root, PAD);
	// The live dashes have to be on top where several edges share a rail.
	edges.sort((a, b) => Number(a.live) - Number(b.live));
	return { nodes, edges, width, height: cursor - PITCH + HEIGHT + PAD, compact };
}
