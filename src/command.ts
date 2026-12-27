import type { ConversationView, LiveState } from "@earendil-works/pi-roam/v1/web";

// Only the two source fields. Never stringify arbitrary arguments or fall back to
// the output, environment, tool progress, thought signatures or failed JSON.
export type Source = { text: string; masked: boolean };
export function commandOf(name: string, args: unknown): Source | undefined {
	if (!args || typeof args !== "object") return;
	const raw =
		name === "bash" && "command" in args
			? args.command
			: name === "codemode" && "code" in args
				? args.code
				: undefined;
	if (typeof raw !== "string" || !raw.trim()) return;
	// Best effort for common inline credentials, before producing any DOM text.
	// As in the original conversation, arbitrary code can still contain sensitive data.
	const text = raw
		.replace(/(\b(?:Bearer|Basic)[ \t]+)[A-Za-z0-9+/_.~=-]+/gi, "$1•••")
		.replace(/(\b[a-z][a-z0-9+.-]{0,20}:\/\/)[^\s/@]+@/gi, "$1•••@")
		.replace(
			/((?:\b|_)(?:password|passwd|secret|token|api[_-]?key|access[_-]?key|authorization|x-api-key)["']?(?:[ \t]*[:=][ \t]*|[ \t]+))(?:"(?:\\.|[^"\\])*"|'[^']*'|`[^`]*`|[^\s,;&|}'"]+)/gi,
			"$1•••",
		);
	return { text, masked: text !== raw };
}

// Pi reports the names in slot order in the overview, but only the selected
// agent's read grant gives us call IDs. Never guess which of two bash calls ran.
export function liveCommands(view: ConversationView) {
	const live = view.docs["pi.live"] as LiveState | undefined;
	const running = live?.tools?.filter((slot) => slot.status === "running") ?? [];
	if (!running.length) return [];
	const sources = new Map<string, Source | undefined>();
	const byId = new Map(running.map((slot) => [slot.callId, slot.name]));
	for (const entry of view.entries) {
		if (entry.conversationId !== view.conversation.id) continue;
		for (const message of entry.model ?? []) {
			if (message.role !== "assistant") continue;
			for (const part of message.content) {
				if (part.type !== "toolCall" || byId.get(part.id) !== part.name) continue;
				sources.set(part.id, commandOf(part.name, part.arguments));
			}
		}
	}
	return running.map(({ callId, name }) => ({ callId, name, source: sources.get(callId) }));
}
