# Changelog

## [0.6.0] — 2026-12-30

### English

- Return from the full page to the previous Pi screen, or to Home if the browser cannot identify it.
- Filter **Unread** replies in Graph and List without changing **Review**.

### Français

- Reviens de la pleine page à l’écran Pi précédent, ou à l’accueil si le navigateur ne peut pas l’identifier.
- Isole les réponses **Non lues** dans le graphe et la liste sans modifier **À voir**.

## [0.5.1] — 2026-12-27

### English

- The Coding pane no longer opens automatically when you enter a session or send a prompt. Open it with **Show agent activity** in the title bar or **+ → Agent activity**.
- Plugin sources now live under `src/`. No settings or data migration is needed.

### Français

- Le panneau ne s’ouvre plus automatiquement à l’arrivée dans une session Coding ni à l’envoi d’un prompt. Ouvre-le avec **Afficher l’activité des agents** dans la barre de titre ou **+ → Activité des agents**.
- Les sources du plugin sont désormais regroupées dans `src/`. Aucune migration des réglages ou des données n’est nécessaire.

## [0.5.0] — 2026-12-27

### English

First release of **Agent activity** (`agents-activity`), a read-only plugin for Pi Roam. Versions 0.1–0.4 were local previews.

- Follow agents and subagents in a live tree or searchable list. Open the full app for all accessible sessions, or follow the current session in the Coding side pane.
- Select an agent to browse dated tasks, read request and reply excerpts, and see the last eight tool calls for each task. Earlier tasks load on demand.
- Inspect Bash commands and Code Mode scripts during or after execution. Click a card for the full text with syntax highlighting in light and dark themes. Opening a card never runs the code.
- Use the plugin in English or French on desktop and mobile. The overview respects Pi permissions and starts no session workers. The plugin saves no transcripts to disk.

Upgrading from a local preview? Open **Agent activity** from the app switcher to update old bookmarks. The new plugin ID is `edikabe.agents-activity`. Your Graph/List choice carries over in the same browser.

Tested with Pi Roam 1.12.0. Common credentials are masked where detected, but code and excerpts can still contain sensitive information.

### Français

Première version d’**Activité des agents** (`agents-activity`), un plugin en lecture seule pour Pi Roam. Les versions 0.1 à 0.4 étaient des préversions locales.

- Suis les agents et sous-agents dans un arbre en direct ou une liste avec recherche. Ouvre l’application pour voir toutes les sessions accessibles, ou suis la session courante dans le panneau latéral de Coding.
- Sélectionne un agent pour parcourir ses tâches datées, lire des extraits des demandes et réponses et consulter les huit derniers appels d’outils de chaque tâche. Les tâches précédentes se chargent à la demande.
- Consulte les commandes Bash et les scripts Code Mode pendant ou après leur exécution. Clique sur une carte pour lire le texte complet avec coloration syntaxique en thème clair ou sombre. Ce clic ne lance jamais le code.
- Utilise le plugin en français ou en anglais, sur ordinateur ou mobile. La vue d’ensemble respecte les permissions de Pi et ne démarre aucun processus de session. Le plugin n’enregistre aucune conversation sur disque.

Tu utilisais une préversion locale ? Ouvre **Activité des agents** depuis le sélecteur d’applications pour mettre à jour tes anciens favoris. Le nouvel identifiant est `edikabe.agents-activity`. Ton choix Graphe/Liste est repris dans le même navigateur.

Testé avec Pi Roam 1.12.0. Les identifiants courants sont masqués quand ils sont détectés, mais le code et les extraits peuvent encore contenir des informations sensibles.

## [0.4.0] — Local preview

- Show Bash command and Code Mode script previews on historical and live tool cards for the selected agent. Match parallel live calls by ID.
- Click a card or a tool in the details panel for a selectable, read-only view with original line breaks. Mask common inline credentials on a best-effort basis. English and French throughout.

## [0.3.0] — Local preview

- Open the activity pane on **This session** when visiting a Coding session, without taking focus or undoing a manual close during the visit. The full page still covers all sessions.
- Explore dated requests directly on the selected agent’s tree, including older pages from Pi. Navigate between tasks, inspect their replies and tool calls and stay on a past task as live work arrives. English and French throughout.
- Measure the tree before first paint so a search cannot move an agent card under the pointer during a click.

## [0.2.0] — Local preview

- Default live tree of workspaces, main agents, subagents and current steps. Active paths animate unless reduced motion is enabled.
- Fold branches, jump between active agents, pan, zoom, fit the tree and switch between horizontal and vertical layouts. Narrow views start vertical.
- Select an agent to inspect its latest request and tool calls on the tree and its response in a detail panel. Only a selected agent loads transcript data.
- Keep the list available in one click, remember the view in this browser and open the full page directly from the session pane. English and French throughout.

## [0.1.0] — Local preview

- Live, read-only agent list in the app switcher and session pane, with a title-bar shortcut, search, filters, recent work and conversation links.
- English and French interfaces, including live language changes.
