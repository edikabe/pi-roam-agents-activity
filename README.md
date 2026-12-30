# Agent activity

[Français](README.fr.md) · [Release notes](CHANGELOG.md) · [Roadmap](https://github.com/edikabe/pi-roam-agents-activity/blob/main/ROADMAP.md)

**Agent activity** (`agents-activity`) is a read-only Pi Roam plugin by Edikabe, inspired by [Agent Graph](https://github.com/Mayhopar/i-need-to-pi/tree/main/graph). It has no dependency on Graph or Framelift.

## Installation

In Pi Roam, choose **Plugins → Add plugin** and paste:

```text
git:github.com/edikabe/pi-roam-agents-activity
```

## Use

In Coding, click the branching list icon **Show agent activity** or choose **+ → Agent activity**. The pane opens on **This session**. Sending a prompt does not open it.

Choose **All sessions** to see other work. The diagonal arrows open all sessions in a full page, also available from the app switcher (`/?app=edikabe.agents-activity.app`). Use **Back** at the top left to return to the previous Pi page. If the browser cannot identify it, the arrow opens Pi home.

### Live tree

- **Graph** opens by default. Follow a workspace to a session's main agent, then to its unarchived subagents. A running agent has a leaf for its current step or each active tool. Animated paths lead to active agents; with reduced motion, they stay highlighted without moving. A main agent can be idle while a subagent runs.
- Click **Live** to jump to the next running agent. Fold or expand branches with **−** and **+** on the nodes. Drag the background or scroll to pan. Use the toolbar to zoom, reset to **100%**, fit the tree or change orientation. Narrow panes and phones start with a vertical tree.
- Click an agent to see **Task history**. The arrow on the agent opens its conversation in Coding.

### Task history

Each request to the selected agent or subagent starts a dated branch. A subagent’s report is not another request. Inherited messages from a fork are excluded. The tree shows up to four requests initially, newest first. **Earlier tasks** reveals more and reads older pages from Pi on demand. A long task may span several pages.

Select a request to see its last eight tool calls and their outcomes on the graph. The panel shows excerpts of the request and its last response. Use the arrows to go back, forward or straight to the latest task. If you select a past request, new work appears without changing the task you are reading.

### Commands and scripts

For the selected agent, **bash** and **codemode** cards preview the command or script in the tree. Click a card or the underlined tool name in the details panel to read and select the full text, including line breaks. This never runs the code.

Pi highlights Bash commands and Code Mode JavaScript on the cards and in the full view. The colors follow your light or dark theme. While a call is running, its source appears only when Pi supplies the matching call. Otherwise the card shows the tool name.

### Both views

**List** shows the same agents in rows, with running agents first, followed by those needing review. Expand a row for its latest request only. The Graph/List preference is saved per person in this browser. Times show elapsed time since the run began or the last activity. **Idle** does not imply completion. In both views, **Unread** shows only unread replies. **Review** covers unread replies, failures and interruptions, not approval requests.

Search by workspace, session, agent, model or current tool. Filters and counts cover the loaded sessions, initially up to 20. Use **Load more sessions** for more. When a filter hides the main agent, a session label keeps its matching subagents connected without counting the parent as a match.

## Access and data

Both views use Pi's live, permission-filtered metadata. Browsing the overview neither starts session workers nor marks replies read. Guests without access to Global see only their shared sessions, without unread indicators. Opening an agent's details can start that one session's worker to read its transcript. Loaded pages stay in memory only for the current selection. The plugin shows request and response excerpts (up to 360 characters each), tool names and outcomes. Only `bash.command` and `codemode.code` are displayed from arguments, never reasoning or tool output. Common inline credentials are masked where detected, but code and excerpts may still contain sensitive information. The plugin saves no transcript to disk, makes no external requests and adds no agent tools.

## Local installation and checks

Use Pi Roam 1.12 with a compatible Node.js.

1. In the repository root, next to `plugin.json`, run `npm ci --ignore-scripts`.
2. In Pi Roam, choose **Plugins → Add plugin** and enter the absolute path to this folder. The plugin ID is `edikabe.agents-activity`.
3. Open **Agent activity** from the app switcher or enter a Coding session.

For development, run `npm run check`, `npm test` and `npm run test:page` (Chrome or Chromium, `CHROMIUM_BIN` if needed). The browser tests use isolated Pi servers with a scripted model. Set `AGENTS_SHOTS` to a directory to capture the test views.

[MIT](LICENSE)
