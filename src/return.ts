// A previous entry in this document belongs to the same Pi tab. Never guess from history.length or referrer.
export function canReturn(
	nav:
		| { currentEntry: { index: number } | null; entries(): readonly { sameDocument: boolean; url: string | null }[] }
		| undefined,
	current: string,
) {
	const index = nav?.currentEntry?.index ?? -1;
	if (!nav || index < 1) return false;
	const previous = nav.entries()[index - 1];
	return !!previous?.sameDocument && !!previous.url && previous.url !== current;
}
