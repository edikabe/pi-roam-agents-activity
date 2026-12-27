import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { type Agent, running } from "./activity.ts";
import type { Source } from "./command.ts";
import { CommandCode, CommandView } from "./command-view.tsx";
import styles from "./graph.module.css";
import { useHistory } from "./history.ts";
import { messages } from "./messages.ts";
import { useAgentLabel, WorkDetails } from "./row.tsx";
import { type Branch, HEIGHT, layout, treeOf } from "./tree.ts";

const paths = {
	root: "M2 8h4v4H2zM14 2h4v4h-4zM14 14h4v4h-4zM6 10h4M14 4h-4v12h4",
	workspace: "M2 5q0-1 1-1h5l2 2h7q1 0 1 1v8q0 1-1 1H3q-1 0-1-1zM2 8h16",
	session: "M3 3h14v11H8l-5 3zM7 7h6M7 10h4",
	agent: "M10 3v3M4 6h12q1 0 1 1v8q0 1-1 1H4q-1 0-1-1V7q0-1 1-1M7 10v2m6-2v2M1 10v2m18-2v2",
	subagent: "M4 2v10q0 2 2 2h10m-4-4 4 4-4 4M4 5h8",
	step: "M1 10h4l3-7 4 14 3-7h4",
	request: "M3 3h14v11H8l-5 3zM6 7h8M6 10h5",
	call: "M4 5l5 5-5 5m6 0h6",
	fit: "M7 3H3v4M13 3h4v4M3 13v4h4m10-4v4h-4",
	fold: "M2 10h16M6 3l4 4 4-4M6 17l4-4 4 4",
	expand: "M2 10h16M6 7l4-4 4 4M6 13l4 4 4-4",
	close: "M5 5l10 10M5 15 15 5",
	link: "M4 16 16 4M6 4h10v10",
	history: "M2 5v4h4M2 9a8 8 0 1 1 2 6M10 6v4l3 2",
	previous: "M12 5l-5 5 5 5",
	next: "M8 5l5 5-5 5",
	newest: "M5 5l5 5-5 5M14 5v10",
};
function Glyph({ name }: { name: keyof typeof paths }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 20 20"
			width="16"
			height="16"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.6"
			strokeLinejoin="round"
			strokeLinecap="round"
		>
			<path d={paths[name]} />
		</svg>
	);
}

function Control({
	label,
	click,
	children,
	disabled = false,
}: {
	label: string;
	click: () => void;
	children: ReactNode;
	disabled?: boolean;
}) {
	return (
		<button type="button" title={label} aria-label={label} onClick={click} disabled={disabled}>
			{children}
		</button>
	);
}

function AgentCard({ agent, select, selected }: { agent: Agent; select: () => void; selected: boolean }) {
	const { t } = useMessages(messages);
	const { name, href, status, time } = useAgentLabel(agent);
	return (
		<>
			<button
				className={styles.pick}
				type="button"
				data-pick=""
				title={[name, agent.model, time].filter(Boolean).join(" · ")}
				aria-label={`${t("history")} · ${name} · ${status}`}
				aria-pressed={selected}
				onClick={select}
			>
				<span className={styles.kicker}>
					<Glyph name={agent.subagent ? "subagent" : "agent"} />
					{t(agent.subagent ? "subagent" : "main")}
				</span>
				<strong>{agent.title}</strong>
				<span className={styles.caption}>
					<span className={styles.state}>{status}</span>
					<TimeAgo at={agent.at} />
				</span>
			</button>
			<a className={styles.link} href={href} title={t("open", name)}>
				<Glyph name="link" />
				<span className={styles.sr}>{t("open", name)}</span>
			</a>
		</>
	);
}

function when(at: number, locale: string | undefined) {
	return new Date(at).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
}

function CommandCard({ name, status, source }: { name: string; status: string; source: Source }) {
	// Preserve line endings for the grammar (notably comments), but only color a short prefix here.
	const preview = source.text.trim().slice(0, 200);
	return (
		<CommandView name={name} source={source} className={styles.pick}>
			<span className={styles.kicker}>
				<Glyph name="call" />
				<b>{name}</b>
				<span className={styles.outcome}>{status}</span>
				<Glyph name="fit" />
			</span>
			<CommandCode name={name} text={preview} className={styles.excerpt} />
		</CommandView>
	);
}

type Other = Exclude<Branch, { kind: "agent" | "older" }>;
function NodeLabel({ node }: { node: Other }) {
	const { t, locale } = useMessages(messages);
	switch (node.kind) {
		case "root":
			return (
				<>
					<span className={styles.kicker}>
						<Glyph name="root" />
						{t("live")}
					</span>
					<strong>
						{t("graphRoot")} · {node.agents.toLocaleString(locale)}
					</strong>
					<span>{t("runningCount", node.running.toLocaleString(locale))}</span>
				</>
			);
		case "workspace":
			return (
				<>
					<span className={styles.kicker}>
						<Glyph name="workspace" />
						{t("project")}
					</span>
					<strong title={node.name}>{node.name}</strong>
					<span>{t("sessionCount", node.children.length.toLocaleString(locale))}</span>
				</>
			);
		case "session":
			return (
				<>
					<span className={styles.kicker}>
						<Glyph name="session" />
						{t("session")}
					</span>
					<strong title={node.name}>{node.name}</strong>
				</>
			);
		case "request": {
			const { task } = node;
			return (
				<>
					<span className={styles.kicker}>
						<Glyph name={node.latest ? "request" : "history"} />
						{task ? when(task.at, locale) : t("partialTask")}
						{task && task.calls.length > 0 && (
							<span className={styles.count} title={t("taskCalls")}>
								<Glyph name="call" />
								{task.calls.length.toLocaleString(locale)}
								{task.truncated ? "+" : ""}
							</span>
						)}
					</span>
					<span className={styles.excerpt}>{node.name || t(task ? "noText" : "calls")}</span>
				</>
			);
		}
		case "step":
			return (
				<>
					<span className={styles.kicker}>
						<Glyph name={node.tool ? "call" : "step"} />
						{t(node.tool ? "tool" : "live")}
					</span>
					<strong title={node.tool}>{node.tool ?? t(node.step)}</strong>
				</>
			);
		case "call":
			return (
				<>
					<span className={styles.kicker}>
						<Glyph name="call" />
						{t(node.call.outcome)}
					</span>
					<strong title={node.call.name}>{node.call.name}</strong>
				</>
			);
	}
}

function useViewport() {
	const ref = useRef<HTMLDivElement>(null);
	const [size, resize] = useState({ width: 0, height: 0 });
	const drag = useRef<{ x: number; y: number } | null>(null);
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el) return;
		// Measure before the first paint. Waiting for ResizeObserver moves the cards
		// under the pointer when the graph remounts after a search.
		const measure = () => {
			const width = el.clientWidth;
			const height = el.clientHeight;
			resize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);
	return { ref, ...size, drag };
}

export function AgentGraph({ rows, here }: { rows: Agent[]; here: boolean }) {
	const { t, locale } = useMessages(messages);
	const [selected, select] = useState<string>();
	const agent = rows.find((row) => row.key === selected);
	const recent = useHistory(agent);
	const [folded, setFolded] = useState(new Set<string>());
	const [compact, setCompact] = useState<boolean>();
	const [zoom, setZoom] = useState<number | "fit">();
	const { ref, width, height, drag } = useViewport();
	const root = treeOf(rows, selected, {
		tasks: recent.tasks,
		running: recent.running,
		current: recent.current,
		work: recent.work,
		hasMore: !!recent.older,
	});
	const tree = here ? root.children[0] : root;
	const scene = layout(tree, folded, width, compact);
	const scale =
		zoom === "fit"
			? Math.min(1, width / scene.width, height / scene.height)
			: (zoom ?? (scene.compact ? 1 : Math.max(0.8, Math.min(1, width / scene.width))));
	const active = rows.filter(running);
	const [target, setTarget] = useState<string>();
	const last = useRef<string>(undefined);
	function jump() {
		const next = active[(active.findIndex((a) => a.key === last.current) + 1) % active.length];
		if (!next) return;
		setFolded(new Set());
		setZoom(undefined);
		setTarget(next.key);
		last.current = next.key;
	}
	useLayoutEffect(() => {
		if (!target) return;
		const node = ref.current?.querySelector(`[data-graph-key="${CSS.escape(target)}"]`);
		node?.scrollIntoView({ block: "center", inline: "center" });
		node?.querySelector<HTMLButtonElement>("[data-pick]")?.focus({ preventScroll: true });
		setTarget(undefined);
	}, [ref, target]);
	// Do not track every live update: after opening a branch the user can still pan freely.
	const inspector = useRef<HTMLDivElement>(null);
	const inspected = recent.work ? selected : undefined;
	const inspectingTask = recent.current?.id;
	useLayoutEffect(() => {
		if (!inspected) return;
		inspector.current?.scrollTo(0, 0);
		const el = ref.current;
		const node = el?.querySelector(`[data-task="${inspectingTask}"]`) ?? el?.querySelector('[data-selected="true"]');
		node?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [inspected, ref, inspectingTask]);
	function fold(node: Branch) {
		const id = node.id;
		const next = new Set(folded);
		if (next.has(id)) next.delete(id);
		else {
			next.add(id);
			// Release the transcript only when folding its owner or an ancestor, not the request itself.
			const containsSelected = (branch: Branch): boolean =>
				branch.id === selected || branch.children.some(containsSelected);
			if (selected && containsSelected(node)) select(undefined);
		}
		setFolded(next);
	}
	function resize(factor: number) {
		const next = Math.max(0.1, Math.min(2, scale * factor));
		const el = ref.current;
		if (el && scale > 0) {
			const x = (el.scrollLeft + width / 2 - Math.max(0, (width - scene.width * scale) / 2)) / scale;
			const y = (el.scrollTop + height / 2 - Math.max(0, (height - scene.height * scale) / 2)) / scale;
			requestAnimationFrame(() => el.scrollTo(x * next - width / 2, y * next - height / 2));
		}
		setZoom(next);
	}
	const onlyRoot = folded.has(tree.id);
	return (
		<section className={styles.graph} aria-label={t("graphTitle")} data-agents-graph="">
			<div className={styles.controls}>
				<button
					type="button"
					className={styles.live}
					title={t("nextActive")}
					aria-label={t("nextActive")}
					onClick={jump}
					disabled={!active.length}
					data-graph-jump=""
				>
					<span />
					{t("live")}
				</button>
				<Control
					label={t(scene.compact ? "horizontal" : "vertical")}
					click={() => {
						setCompact(!scene.compact);
						setZoom(undefined);
						ref.current?.scrollTo(0, 0);
					}}
				>
					<Glyph name={scene.compact ? "root" : "subagent"} />
				</Control>
				<Control
					label={t(onlyRoot ? "expandAll" : "collapseAll")}
					click={() => {
						select(undefined);
						setFolded(onlyRoot ? new Set() : new Set([tree.id]));
					}}
				>
					<Glyph name={onlyRoot ? "expand" : "fold"} />
				</Control>
				<Control label={t("zoomOut")} click={() => resize(0.8)} disabled={scale <= 0.1}>
					−
				</Control>
				<Control label={t("actualSize")} click={() => setZoom(1)}>
					{scale.toLocaleString(locale, { style: "percent", maximumFractionDigits: 0 })}
				</Control>
				<Control label={t("zoomIn")} click={() => resize(1.25)} disabled={scale >= 2}>
					+
				</Control>
				<Control label={t("fit")} click={() => setZoom("fit")}>
					<Glyph name="fit" />
				</Control>
			</div>
			<div
				className={styles.viewport}
				ref={ref}
				data-graph-viewport=""
				data-compact={scene.compact}
				onPointerDown={(e) => {
					if (
						e.pointerType !== "mouse" ||
						e.button !== 0 ||
						!e.currentTarget.contains(e.target as Node) ||
						(e.target as Element).closest("button,a,[data-branch]")
					)
						return;
					const el = e.currentTarget;
					el.setPointerCapture(e.pointerId);
					drag.current = { x: e.clientX + el.scrollLeft, y: e.clientY + el.scrollTop };
				}}
				onPointerMove={(e) => {
					if (drag.current && e.currentTarget.hasPointerCapture(e.pointerId))
						e.currentTarget.scrollTo(drag.current.x - e.clientX, drag.current.y - e.clientY);
				}}
				onLostPointerCapture={() => {
					drag.current = null;
				}}
			>
				<div className={styles.bounds} style={{ width: scene.width * scale, height: scene.height * scale }}>
					<div
						className={styles.plane}
						style={{ width: scene.width, height: scene.height, transform: `scale(${scale})` }}
					>
						<svg aria-hidden="true" width={scene.width} height={scene.height} className={styles.links}>
							{scene.edges.map((edge) => (
								<path key={edge.to} d={edge.path} data-live={edge.live} />
							))}
						</svg>
						{scene.nodes.map(({ node, x, y, width }) => {
							const closed = folded.has(node.id);
							const title =
								node.kind === "agent" ? node.agent.title : "name" in node ? node.name : t("graphRoot");
							const state =
								node.kind === "agent"
									? node.agent.state
									: node.kind === "call"
										? node.call.outcome
										: node.live
											? "busy"
											: "idle";
							return (
								<div
									key={node.id}
									className={styles.card}
									data-branch={node.kind}
									data-graph-key={node.id}
									data-selected={node.id === selected || (node.kind === "request" && node.chosen)}
									data-state={state}
									data-agent={node.kind === "agent" ? (node.agent.subagent ? "subagent" : "main") : undefined}
									style={{ left: x, top: y, width, height: HEIGHT }}
								>
									{node.kind === "agent" ? (
										<AgentCard
											agent={node.agent}
											selected={selected === node.id}
											select={() => {
												if (closed) fold(node);
												select(selected === node.id ? undefined : node.id);
											}}
										/>
									) : node.kind === "call" && node.call.source ? (
										<CommandCard
											name={node.call.name}
											status={t(node.call.outcome)}
											source={node.call.source}
										/>
									) : node.kind === "step" && node.tool && node.source ? (
										<CommandCard name={node.tool} status={t("live")} source={node.source} />
									) : node.kind === "older" ? (
										<button
											className={styles.earlier}
											type="button"
											data-earlier=""
											disabled={recent.pending}
											onClick={recent.older}
										>
											<Glyph name="history" />
											{t(recent.pending ? "loading" : "previous")}
										</button>
									) : node.kind === "request" && node.task ? (
										<button
											type="button"
											className={styles.pick}
											data-task={node.task.id}
											title={node.name || t("noText")}
											aria-pressed={node.chosen}
											onClick={() => {
												if (closed) fold(node);
												recent.choose(node.task?.id);
											}}
										>
											<NodeLabel node={node} />
										</button>
									) : (
										<div className={styles.label}>
											<NodeLabel node={node} />
										</div>
									)}
									{node.children.length > 0 && (
										<button
											className={styles.fold}
											aria-expanded={!closed}
											data-fold=""
											type="button"
											aria-label={t(closed ? "expand" : "collapse", title)}
											onClick={() => fold(node)}
										>
											{closed ? "+" : "−"}
										</button>
									)}
								</div>
							);
						})}
					</div>
				</div>
			</div>
			{agent && (
				<div className={styles.inspector} ref={inspector}>
					<div className={styles.head}>
						<strong>{agent.title}</strong>
						<span>{agent.model}</span>
						<Control label={t("closeDetail")} click={() => select(undefined)}>
							<Glyph name="close" />
						</Control>
					</div>
					{(recent.current || recent.older) && <HistoryBar history={recent} />}
					{recent.error ? (
						<p role="alert">{t("historyError")}</p>
					) : (
						recent.continueReading && <output>{t("continueReading")}</output>
					)}
					<WorkDetails agent={agent} recent={recent} />
				</div>
			)}
		</section>
	);
}

function HistoryBar({ history }: { history: ReturnType<typeof useHistory> }) {
	const { t, locale } = useMessages(messages);
	const { tasks, index, choose, older, pending, current } = history;
	const previous = tasks[index + 1];
	const next = tasks[index - 1];
	return (
		<div className={styles.history} data-task-history="">
			<div>
				<strong>{t("history")}</strong>
				{current && <span>{when(current.at, locale)}</span>}
			</div>
			<Control
				label={t(pending ? "loading" : "olderTask")}
				disabled={pending || (!previous && !older)}
				click={() => (previous ? choose(previous.id) : older?.())}
			>
				<Glyph name="previous" />
			</Control>
			<Control label={t("newerTask")} disabled={pending || !next} click={() => choose(next.id)}>
				<Glyph name="next" />
			</Control>
			<Control label={t("newest")} disabled={pending || !next} click={() => choose()}>
				<Glyph name="newest" />
			</Control>
		</div>
	);
}
