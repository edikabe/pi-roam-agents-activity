# Activité des agents

[English](README.md) · [Notes de version](CHANGELOG.md) · [Feuille de route](https://github.com/edikabe/pi-roam-agents-activity/blob/main/ROADMAP.md)

**Activité des agents** (`agents-activity`) est un plugin Pi Roam en lecture seule par Edikabe, inspiré d’[Agent Graph](https://github.com/Mayhopar/i-need-to-pi/tree/main/graph). Ni Graph ni Framelift ne sont nécessaires.

## Installation

Dans Pi Roam, choisis **Plugins → Ajouter un plugin** et colle :

```text
git:github.com/edikabe/pi-roam-agents-activity
```

## Utilisation

Dans Coding, clique sur l’icône de liste ramifiée **Afficher l’activité des agents** ou choisis **+ → Activité des agents**. Le panneau s’ouvre sur **Cette session**. L’envoi d’un prompt ne l’ouvre pas.

Choisis **Toutes les sessions** pour voir les autres activités. Les flèches diagonales ouvrent toutes les sessions en pleine page, également accessible depuis le sélecteur d’applications (`/?app=edikabe.agents-activity.app`). La flèche **Retour** en haut à gauche ramène à la page Pi précédente. Si le navigateur ne peut pas l’identifier, elle ouvre l’accueil de Pi.

### Arbre en temps réel

- **Graphe** s’ouvre par défaut. Suis les branches d’un espace jusqu’à l’agent principal de chaque session, puis à ses sous-agents non archivés. Pour un agent en cours d’exécution, une feuille indique l’étape actuelle ou chaque outil actif. Les liens animés mènent aux agents actifs. Si tu as réduit les animations, ils restent colorés sans bouger. L’agent principal peut être au repos pendant qu’un sous-agent travaille.
- Clique sur **En direct** pour passer à l’agent actif suivant. Replie ou déplie les branches avec **−** et **+** sur les nœuds. Fais glisser le fond ou défiler la vue pour te déplacer. La barre d’outils permet de zoomer, de revenir à **100 %**, d’ajuster l’arbre à la vue ou de changer son orientation. L’arbre est vertical par défaut dans les panneaux étroits et sur téléphone.
- Clique sur un agent pour voir l’**Historique des tâches**. La flèche de l’agent ouvre sa conversation dans Coding.

### Historique des tâches

Chaque demande adressée à l’agent ou au sous-agent sélectionné crée une branche datée. Les rapports des sous-agents ne comptent pas comme de nouvelles demandes. Les messages hérités d’une conversation parente sont exclus. L’arbre affiche d’abord jusqu’à quatre demandes, de la plus récente à la plus ancienne. **Tâches précédentes** en affiche davantage et charge les pages plus anciennes depuis Pi à la demande. Une longue tâche peut s’étendre sur plusieurs pages.

Sélectionne une demande pour voir ses huit derniers appels d’outils et leur état sur le graphe. Le panneau affiche des extraits de la demande et de sa dernière réponse. Utilise les flèches pour reculer, avancer ou revenir directement à la dernière tâche. Si tu consultes une ancienne demande, les nouvelles apparaissent sans changer la tâche que tu lis.

### Commandes et scripts

Pour l’agent sélectionné, les cartes **bash** et **codemode** affichent un aperçu de la commande ou du script dans l’arbre. Clique sur la carte ou sur le nom souligné de l’outil dans le détail pour lire et sélectionner le texte complet avec ses retours à la ligne. Ce clic ne lance jamais le code.

Pi applique la coloration syntaxique aux commandes Bash et aux scripts JavaScript de Code Mode, sur les cartes comme dans la vue complète. Les couleurs suivent ton thème clair ou sombre. Pendant l’exécution, le texte apparaît dès que Pi fournit l’appel correspondant. Sinon, la carte affiche le nom de l’outil.

### Dans les deux vues

**Liste** affiche les mêmes agents par ligne, d’abord ceux en cours, puis ceux à revoir. Déplie une ligne pour le détail de la dernière demande uniquement. Le navigateur mémorise le choix Graphe/Liste pour chaque personne. Les durées indiquent le temps écoulé depuis le début de l’exécution ou la dernière activité. **Au repos** ne signifie pas que la tâche est terminée. Dans les deux vues, **Non lues** affiche uniquement les réponses non lues. **À voir** regroupe les réponses non lues, les erreurs et les interruptions, pas les demandes d’approbation.

Recherche un espace, une session, un agent, un modèle ou un outil en cours. Les filtres et compteurs couvrent les sessions chargées, jusqu’à 20 au départ. Utilise **Charger plus de sessions** pour en voir davantage. Quand un filtre masque l’agent principal, le nom de la session relie ses sous-agents dans l’arbre sans compter le parent dans les résultats.

## Accès et données

Les deux vues utilisent les métadonnées diffusées en direct par Pi selon les droits de chacun. Consulter la vue d’ensemble ne démarre pas les processus des sessions et ne marque pas les réponses comme lues. Les invités sans accès à Global voient uniquement les sessions partagées avec eux, sans indicateur de lecture. Ouvrir le détail d’un agent peut démarrer le processus de cette seule session pour lire ses messages. Les pages chargées restent en mémoire uniquement le temps de la sélection. Le plugin affiche des extraits des demandes et réponses (360 caractères maximum chacun), les noms des outils et leur état. Seuls les arguments `bash.command` et `codemode.code` sont affichés, jamais le raisonnement ni les sorties d’outils. Les identifiants sensibles courants sont masqués quand ils sont détectés, mais le code et les extraits peuvent encore contenir des informations sensibles. Le plugin n’enregistre aucune conversation sur disque, ne contacte aucun service externe et n’ajoute aucun outil aux agents.

## Installation locale et vérifications

Utilise Pi Roam 1.12 et une version compatible de Node.js.

1. À la racine du dépôt, à côté de `plugin.json`, lance `npm ci --ignore-scripts`.
2. Dans Pi Roam, choisis **Plugins → Ajouter un plugin** et saisis le chemin absolu de ce dossier. L’identifiant du plugin est `edikabe.agents-activity`.
3. Ouvre **Activité des agents** depuis le sélecteur d’applications ou entre dans une session Coding.

Pour le développement, lance `npm run check`, `npm test` et `npm run test:page` (Chrome ou Chromium, `CHROMIUM_BIN` si nécessaire). Les tests navigateur utilisent des serveurs Pi isolés et un modèle simulé. Renseigne `AGENTS_SHOTS` avec un dossier pour capturer les vues de test.

[MIT](LICENSE)
