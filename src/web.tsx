import { IconButton } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	ArrowBackIcon,
	appView,
	homePath,
	navigate,
	PluginTexts,
	plugin,
	useLinkHref,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem, TitleBarTitle } from "@earendil-works/pi-roam/v1/web/chrome";
import {
	SessionParts,
	type SideCommandsProps,
	type SidePartProps,
	sidePart,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useState } from "react";
import styles from "./agents.module.css";
import { Overview, ThisSession } from "./list.tsx";
import { messages } from "./messages.ts";
import { agents } from "./plugin.ts";
import { canReturn } from "./return.ts";
import { shortcutProps } from "./shortcut.ts";

const app = agents.app("app");
const pane = plugin(agents.name).sidePart<undefined>("pane");

function ActivityIcon() {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			fill="none"
			width="1em"
			height="1em"
			stroke="currentColor"
			strokeWidth="1.7"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<circle cx="5" cy="5" r="2.5" />
			<path d="M5 8v8a3 3 0 0 0 3 3h3M5 12h6M11 5h10M15 12h6M15 19h6" />
		</svg>
	);
}

// Mounted with the current Coding frame, even when the pane is closed. Pi handles title-bar overflow.
function Shortcut({ open }: SideCommandsProps<undefined>) {
	const { t } = useMessages(messages);
	return (
		<TitleBarItem id={agents.id("shortcut")}>
			<IconButton
				data-agents-shortcut=""
				{...shortcutProps(t("openPanel"), open)}
				hierarchy="tertiary"
				density="compact"
			>
				<ActivityIcon />
			</IconButton>
		</TitleBarItem>
	);
}

function Pane({ session }: SidePartProps<undefined>) {
	return <SessionPanel key={session} session={session} />;
}
function SessionPanel({ session }: Pick<SidePartProps<undefined>, "session">) {
	const { t } = useMessages(messages);
	const href = useLinkHref();
	const [here, setHere] = useState(true);
	return (
		<div className={styles.root} data-agents="pane">
			<fieldset className={styles.scope} aria-label={t("scope")}>
				<button type="button" data-agents-scope="all" aria-pressed={!here} onClick={() => setHere(false)}>
					{t("everywhere")}
				</button>
				<button type="button" data-agents-scope="here" aria-pressed={here} onClick={() => setHere(true)}>
					{t("here")}
				</button>
				<a className={styles.full} data-agents-full="" href={href(homePath([], app))} title={t("fullPage")}>
					<span className={styles.sr}>{t("fullPage")}</span>
					<svg
						aria-hidden="true"
						viewBox="0 0 20 20"
						width="17"
						height="17"
						stroke="currentColor"
						strokeWidth="1.5"
						strokeLinejoin="round"
						strokeLinecap="round"
						fill="none"
					>
						<path d="M11 3h6v6M17 3l-6 6M3 11v6h6M3 17l6-6" />
					</svg>
				</a>
			</fieldset>
			{here ? <ThisSession session={session} /> : <Overview />}
		</div>
	);
}

function App() {
	const { t } = useMessages(messages);
	return (
		<div className={styles.root} data-agents="app">
			<TitleBarTitle title={t("title")} />
			<h1 className={styles.heading}>
				<IconButton
					data-agents-back=""
					hierarchy="tertiary"
					title={t("back")}
					aria-label={t("back")}
					onClick={() => {
						if (canReturn(window.navigation, location.href)) window.history.back();
						else navigate(homePath([]));
					}}
				>
					<ArrowBackIcon />
				</IconButton>
				{t("title")}
			</h1>
			<Overview />
		</div>
	);
}

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(PluginTexts, [
		{
			locale: "fr",
			plugins: {
				[agents.name]: {
					title: "Activité des agents",
					description:
						"Suivre les agents et sous-agents en direct et explorer l’historique de leurs tâches dans un arbre.",
				},
			},
		},
	]);
	const entry = { title: messages.message("title"), icon: ActivityIcon };
	appView(self, { ...entry, id: app, component: App });
	self.contribute(SessionParts, [sidePart({ ...entry, token: pane, component: Pane, commands: Shortcut })]);
});
