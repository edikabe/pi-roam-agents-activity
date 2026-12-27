// Pi supplies a new open callback when the layout changes. Bind it without invoking it
// and keep the click event out of the pane's input.
export function shortcutProps(label: string, open: () => void) {
	return { "aria-label": label, title: label, onClick: () => open() };
}
