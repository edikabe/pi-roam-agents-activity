import {
	bool,
	NO_TIME,
	nullable,
	PI_WORKSPACE,
	RolePlaces,
	type SessionId,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	plugin,
	slotOf,
	useAction,
	useHeld,
	useHost,
	useMessages,
	usePageSlot,
	useSelection,
	useTargetNames,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { markOf, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { useCallback, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { agentsOf, type Filter, filterAgents, filters, type Session, type Snapshot } from "./activity.ts";
import styles from "./agents.module.css";
import { AgentGraph } from "./graph.tsx";
import { messages } from "./messages.ts";
import { agents as agentsPlugin } from "./plugin.ts";
import { AgentRow } from "./row.tsx";
import { sessions } from "./sessions.ts";

// The overview never holds AgentConversation. These native, access-checked subscriptions are server-only.
const FIELDS = ["conversations", "subagents", "main", "model"] as const;
type Report = (session: SessionId, value: Snapshot | null | undefined) => void;
function Follow({ session, report }: { session: SessionId; report: Report }) {
	const hold = useSessionAgent(session, FIELDS);
	const data = hold.kind === "ready" ? hold.held.data : undefined;
	const main = data?.main;
	const conversations = data?.conversations.rows;
	const subagents = data?.subagents.rows;
	const model = data?.model?.model;
	const loading = hold.kind === "loading";
	useLayoutEffect(() => {
		report(
			session,
			conversations && subagents
				? { main: main ?? ROOT_MAIN, conversations, subagents, model }
				: loading
					? undefined
					: null,
		);
		return () => report(session, undefined);
	}, [session, report, main, conversations, subagents, model, loading]);
	return null;
}

function useParents(ids: WorkspaceId[]) {
	const { t } = useMessages(messages);
	const root = useWorkspace(PI_WORKSPACE, ["info"]);
	const rootId = root.kind === "ready" ? root.held.data.info.workspace : undefined;
	const parents = useTargetNames({ workspaces: [...new Set(ids)] });
	return (id: WorkspaceId | null) => {
		if (id === null || id === rootId) return t("global");
		return parents.workspaces.get(id)?.name ?? (parents.loading ? t("loading") : t("hidden"));
	};
}

export function ThisSession({ session }: { session: SessionId }) {
	const { t } = useMessages(messages);
	const hold = useWorkspace(session, ["info", "activity"]);
	const data = hold.kind === "ready" ? hold.held.data : undefined;
	const parent = data?.info.parent;
	const workspace = useParents(parent ? [parent] : []);
	if (!data) return <output>{hold.kind === "loading" ? t("loading") : t("unavailable")}</output>;
	return (
		<Roster
			here
			sources={[
				{
					session,
					name: data.info.name,
					workspace: workspace(data.info.parent),
					workspaceId: data.info.parent,
					unread: false,
					touchedAt: data.activity.touchedAt,
				},
			]}
		/>
	);
}

const BATCH = 20;
// A guest with access only below Global cannot open a Global Selection. RolePlaces is Pi's
// own list of explicit grants and their descendants, including for this case. It has no read marks.
function SharedSessions() {
	const { t } = useMessages(messages);
	const hold = useHeld(
		RolePlaces,
		{ under: PI_WORKSPACE, kind: SessionWorkspace.name, containers: false, makes: "", activity: true },
		["list"],
	);
	const [limit, setLimit] = useState(BATCH);
	if (hold.kind !== "ready") return <output>{t(hold.kind === "loading" ? "loading" : "unavailable")}</output>;
	const rows = hold.held.data.list.rows
		.map((row) => ({
			session: sessionOf(row.workspace),
			name: row.name,
			workspace: row.path.at(-2)?.name || t("hidden"),
			workspaceId: row.path.at(-2)?.workspace ?? null,
			working: row.activity?.attention === "working",
			touchedAt: row.activity?.touchedAt ?? NO_TIME,
			unread: false,
		}))
		.sort((a, b) => Number(b.working) - Number(a.working) || b.touchedAt - a.touchedAt);
	return (
		<Roster sources={rows.slice(0, limit)}>
			{rows.length > limit && (
				<button className={styles.more} type="button" onClick={() => setLimit((n) => n + BATCH)}>
					{t("more")}
				</button>
			)}
		</Roster>
	);
}

export function Overview() {
	const { t } = useMessages(messages);
	const list = useSelection(sessions, { workspace: PI_WORKSPACE });
	const [limit, setLimit] = useState(BATCH);
	const action = useAction();
	const rows = list.kind === "ready" ? list.rows.slice(0, limit) : [];
	const workspace = useParents(rows.map((row) => row.parent));
	if (list.kind === "unavailable") return <SharedSessions />;
	if (list.kind !== "ready") return <output>{list.kind === "loading" ? t("loading") : t("unavailable")}</output>;
	const more = list.moreAfter || list.rows.length > rows.length;
	const next = async () => {
		if (rows.length === list.rows.length && (await action.run(list.more)).kind !== "done") return;
		setLimit((n) => n + BATCH);
	};
	return (
		<Roster
			sources={rows.map((row) => ({
				session: sessionOf(row.row),
				name: row.name,
				workspace: workspace(row.parent),
				workspaceId: row.parent,
				unread: markOf(row) === "unread",
				touchedAt: row.touchedAt,
			}))}
		>
			{more && (
				<button data-agents-more="" className={styles.more} type="button" onClick={next} disabled={action.pending}>
					{action.pending ? t("loading") : t("more")}
				</button>
			)}
			{action.error && <p role="alert">{action.error}</p>}
		</Roster>
	);
}

const listMode = plugin(agentsPlugin.name).pageSlot<boolean | null>("list-mode", {
	initial: null,
	stored: { version: 1, schema: nullable(bool()) },
});
// Before the first release the plugin had a shorter ID. Read just that person's
// boolean preference, and only if they haven't picked a view under the new ID.
const previewListMode = plugin("edikabe.agents").pageSlot("list-mode", {
	initial: false,
	stored: { version: 1, schema: bool() },
});
function useListMode() {
	const host = useHost();
	const current = slotOf(host, listMode);
	const ready = useSyncExternalStore(current.subscribe, current.ready);
	const [choice, setList] = usePageSlot(listMode);
	useLayoutEffect(() => {
		if (ready && current.read() === null && slotOf(host, previewListMode).read()) current.set(true);
	}, [host, current, ready]);
	return [choice ?? false, setList] as const;
}

function Roster({
	sources,
	children,
	here = false,
}: {
	sources: Session[];
	children?: React.ReactNode;
	here?: boolean;
}) {
	const [list, setList] = useListMode();
	const { t, locale } = useMessages(messages);
	const [snapshots, setSnapshots] = useState(() => new Map<SessionId, Snapshot | null>());
	const [filter, setFilter] = useState<Filter>("all");
	const [query, setQuery] = useState("");
	const [expanded, setExpanded] = useState<string>();
	const report = useCallback<Report>((session, value) => {
		setSnapshots((prev) => {
			if (prev.get(session) === value) return prev;
			const next = new Map(prev);
			if (value === undefined) next.delete(session);
			else next.set(session, value);
			return next;
		});
	}, []);
	const loading = sources.some((source) => !snapshots.has(source.session));
	const partial = sources.some((source) => snapshots.get(source.session) === null);
	const agents = sources.flatMap((source) => {
		const data = snapshots.get(source.session);
		return data ? agentsOf(source, data) : [];
	});
	const { groups, rows } = filterAgents(agents, query, filter);
	return (
		<>
			{sources.map(({ session }) => (
				<Follow key={session} session={session} report={report} />
			))}
			<div className={styles.toolbar}>
				<fieldset className={styles.modes} aria-label={t("view")}>
					{(["graph", "list"] as const).map((mode) => (
						<button
							type="button"
							data-agents-view={mode}
							key={mode}
							aria-pressed={list === (mode === "list")}
							onClick={() => {
								setList(mode === "list");
								setExpanded(undefined);
							}}
						>
							<svg
								aria-hidden="true"
								viewBox="0 0 20 20"
								width="16"
								height="16"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.5"
								strokeLinejoin="round"
								strokeLinecap="round"
							>
								<path
									d={
										mode === "graph"
											? "M2 8h4v4H2zM14 2h4v4h-4zM14 14h4v4h-4zM6 10h4M14 4h-4v12h4"
											: "M2 4h1M7 4h11M2 10h1M7 10h11M2 16h1M7 16h11"
									}
								/>
							</svg>
							{t(mode)}
						</button>
					))}
				</fieldset>
				<fieldset className={styles.filters} aria-label={t("filters")}>
					{filters.map((key) => (
						<button
							type="button"
							key={key}
							aria-pressed={filter === key}
							data-filter={key}
							title={key === "attention" ? t("attentionHint") : undefined}
							onClick={() => {
								setFilter(key);
								setExpanded(undefined);
							}}
						>
							{t(key === "unread" ? "unreadFilter" : key)}{" "}
							<span>{groups[key].length.toLocaleString(locale)}</span>
						</button>
					))}
				</fieldset>
				<input
					type="search"
					value={query}
					onChange={(event) => {
						setQuery(event.target.value);
						setExpanded(undefined);
					}}
					placeholder={t("placeholder")}
					title={t("search")}
					aria-label={t("search")}
				/>
			</div>
			{!list && rows.length > 0 && <AgentGraph key={`${filter}:${query}`} rows={rows} here={here} />}
			<div className={list ? styles.scroll : styles.notes}>
				{partial && <output>{t("partial")}</output>}
				{list && rows.length > 0 && (
					<ul className={styles.list} aria-label={t("title")}>
						{rows.map((agent) => (
							<AgentRow
								key={agent.key}
								agent={agent}
								expanded={agent.key === expanded}
								toggle={() => setExpanded(expanded === agent.key ? undefined : agent.key)}
							/>
						))}
					</ul>
				)}
				{loading && <output>{t("loading")}</output>}
				{!loading && !rows.length && !(partial && !agents.length) && (
					<output>{t(agents.length ? "noMatch" : "empty")}</output>
				)}
				{children}
			</div>
		</>
	);
}
