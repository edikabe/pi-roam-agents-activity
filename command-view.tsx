import { CodeText, Popover, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import styles from "./command.module.css";
import type { Source } from "./command.ts";
import { messages } from "./messages.ts";

/** Pi colors the visible lines of the already masked text, using the transcript's theme. */
export function CommandCode({ name, text, className }: { name: string; text: string; className?: string }) {
	const language = name === "bash" ? "bash" : "javascript";
	return (
		<code dir="ltr" className={className} data-language={language}>
			<CodeText code={text} language={language} />
		</code>
	);
}

/** A portal keeps the full text readable even when the tree is zoomed out. */
export function CommandView({
	name,
	source,
	className,
	children,
}: {
	name: string;
	source: Source;
	className: string;
	children: ReactNode;
}) {
	const { t } = useMessages(messages);
	const title = t(name === "bash" ? "command" : "script");
	return (
		<Popover.Root>
			<Popover.Trigger data-command={name} className={className} title={title}>
				{children}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner side="top" align="end" sideOffset={6}>
					<Popover.Popup className={styles.popup} data-command-view={name}>
						<div className={styles.top}>
							<Popover.Title>{title}</Popover.Title>
							<Popover.Close
								className={styles.close}
								aria-label={t("dismissCommand")}
								title={t("dismissCommand")}
							>
								×
							</Popover.Close>
						</div>
						{source.masked && <span className={styles.note}>{t("masked")}</span>}
						<pre className={styles.code} dir="ltr">
							<CommandCode name={name} text={source.text} />
						</pre>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
