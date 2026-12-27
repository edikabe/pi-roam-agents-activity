import { SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { agents } from "./plugin.ts";

// Rank busy sessions ahead of recent ones *before* pagination. A lone running subagent counts too.
export const sessions = agents.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "below",
	sort: [
		{ by: "summary", field: SessionSummary.field("busy").field, dir: "desc" },
		{ by: "touchedAt", dir: "desc" },
	],
});
