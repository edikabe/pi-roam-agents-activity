import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo, useFailureWords } from "@earendil-works/pi-roam/v1/web/sessions";
import { SubagentPane } from "@earendil-works/pi-roam/v1/web/subagents";
import type { Agent } from "./activity.ts";
import styles from "./agents.module.css";
import { CommandView } from "./command-view.tsx";
import { useConversation } from "./history.ts";
import { messages } from "./messages.ts";
import { recentWork, type Work } from "./recent.ts";

export function WorkDetails({
	agent,
	recent,
}: {
	agent: Agent;
	recent: { loading: boolean; work?: Work; past?: boolean };
}) {
	const { t } = useMessages(messages);
	const failure = useFailureWords(
		!recent.past && agent.run.kind === "failed" ? { reason: agent.run.reason } : undefined,
	);
	if (!recent.work) return <output>{t(recent.loading ? "loading" : "unavailable")}</output>;
	const { request, reply, calls, truncated } = recent.work;
	return (
		<div className={styles.detail} data-agents-detail="">
			{failure && <p className={styles.failure}>{failure}</p>}
			{request && (
				<div>
					<h3>{t(recent.past ? "taskRequest" : "request")}</h3>
					<p>{request}</p>
				</div>
			)}
			{calls.length > 0 && (
				<div>
					<h3>{t(recent.past ? "taskCalls" : "calls")}</h3>
					<ol className={styles.calls}>
						{calls.map((call) => (
							<li key={call.key} data-outcome={call.outcome} title={t(call.outcome)}>
								<span aria-label={t(call.outcome)} role="img">
									{call.outcome === "success" ? "✓" : call.outcome === "failed" ? "!" : "…"}
								</span>
								{call.source ? (
									<CommandView name={call.name} source={call.source} className={styles.showCommand}>
										{call.name}
									</CommandView>
								) : (
									call.name
								)}
							</li>
						))}
					</ol>
				</div>
			)}
			{reply && (
				<div>
					<h3>{t(recent.past ? "taskReply" : "reply")}</h3>
					<p>{reply}</p>
				</div>
			)}
			{!request && !reply && calls.length === 0 && <p>{t("noWork")}</p>}
			{truncated && <small>{t(request ? "callLimit" : "truncated")}</small>}
		</div>
	);
}

function Details({ agent }: { agent: Agent }) {
	const { loading, view } = useConversation(agent);
	return <WorkDetails agent={agent} recent={{ loading, work: view ? recentWork(view) : undefined }} />;
}

export function useAgentLabel(agent: Agent) {
	const { t, locale } = useMessages(messages);
	const links = useLinks();
	const { session, subagent, conversation, run, state, at } = agent;
	const href = links.href(
		{ kind: "workspace", workspace: session },
		{ kind: "app", app: CodingApp, piece: subagent ? ["~side", SubagentPane.part, conversation] : [] },
	);
	const name = subagent ? `${agent.name} · ${agent.title}` : agent.name;
	const step = run.kind === "busy" ? run.work?.step.kind : undefined;
	const status =
		step === "tools" && agent.tools.length
			? agent.tools.join(" · ")
			: t(step === undefined || step === "working" ? state : step);
	const time = t(run.kind === "busy" && run.work?.startedAt ? "started" : "last", new Date(at).toLocaleString(locale));
	return { name, href, status, time };
}

export function AgentRow({ agent, expanded, toggle }: { agent: Agent; expanded: boolean; toggle: () => void }) {
	const { t } = useMessages(messages);
	const { name, href, status, time } = useAgentLabel(agent);
	const { state, subagent, at } = agent;
	return (
		<li className={styles.agent} data-state={state} data-agent={subagent ? "subagent" : "main"}>
			<div className={styles.summary}>
				<button
					type="button"
					className={styles.toggle}
					onClick={toggle}
					aria-expanded={expanded}
					aria-label={`${t("details", name)} · ${status} · ${time}`}
				>
					<svg
						aria-hidden="true"
						viewBox="0 0 16 16"
						fill="none"
						width="15"
						height="15"
						stroke="currentColor"
						strokeWidth="1.5"
					>
						<path d="m6 3 5 5-5 5" />
					</svg>
					<span className={styles.identity}>
						<strong title={name}>{agent.title}</strong>
						<span title={agent.workspace}>
							{agent.workspace} · {subagent ? `${t("subagent")} · ${agent.name}` : t("main")}
						</span>
					</span>
					<span className={styles.model}>{agent.model}</span>
					<span className={styles.status} title={status}>
						<span>{status}</span>
					</span>
					<span className={styles.time} title={time}>
						<TimeAgo at={at} />
					</span>
				</button>
				<a className={styles.open} href={href} title={t("open", name)}>
					<span className={styles.sr}>{t("open", name)}</span>
					<svg
						aria-hidden="true"
						viewBox="0 0 20 20"
						fill="none"
						width="17"
						height="17"
						stroke="currentColor"
						strokeLinecap="round"
						strokeWidth="1.5"
					>
						<path d="M5 15 15 5M6 5h9v9" />
					</svg>
				</a>
			</div>
			{expanded && <Details agent={agent} />}
		</li>
	);
}
