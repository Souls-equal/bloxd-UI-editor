# Bloxd UI Editor

Un éditeur visuel pour créer des **menus / UIs custom illimités** sur Bloxd, sans écrire la structure à la main.

Tu places des panneaux, boutons, textes et barres décoratives sur un aperçu (glisser-déposer, redimensionnement,
propriétés de style et de position), tu organises autant d'**écrans** que tu veux, tu définis les actions des boutons —
puis l'éditeur génère le code JavaScript Bloxd complet, basé sur les mêmes APIs que le menu manuel classique
(`attemptCreateMeshEntity`, `nameTagInfo`/`multilineTextBox`, caméra fixe `gameCamera`, raycast du curseur…), prêt à coller dans ton bloc `//s`.

## Démarrage rapide

Aucun build, aucun serveur nécessaire : ouvre simplement `index.html` dans un navigateur.

Pour un aperçu local classique :

```bash
python3 -m http.server 5173 --bind 0.0.0.0
# puis http://localhost:5173
```

## Utiliser l'éditeur

### Langue / Language

Le site est en **anglais par défaut**. Le bouton **EN • FR** en haut à droite est un interrupteur :
position EN = anglais, position FR = français (le choix est conservé dans le navigateur).
La langue choisie s'applique à toute l'interface (panneaux, menus contextuels, aperçu joueur,
modale de code), aux projets/templates créés depuis l'éditeur, et aux commentaires/avertissements
du code généré. Les noms et libellés que tu as toi-même créés dans ton projet ne sont jamais traduits.
Petite nuance : les commentaires internes des bibliothèques copiées dans le code généré
(bibliothèque carriers, moteur boîtes texte) restent en français dans les deux langues.


### Éléments

- **Panneau** — fond de fenêtre/carte (bordure + remplissage, comme dans l'exemple).
- **Bouton** — panneau cliquable avec libellé intégré et action au clic.
- **Texte** — libellé nametag (titre, description…).
- **Barre décor** — accent coloré fin (les traits sous les titres de l'exemple).

Glisse les éléments dans l'aperçu, redimensionne-les par les coins haut-gauche ou bas-droit, ou règle les valeurs
(précises au centième) dans le panneau de droite. Raccourcis clavier classiques : flèches pour nudger,
`Suppr` pour supprimer, `Ctrl+D` pour dupliquer, `Ctrl+S` pour enregistrer le projet (ou télécharger le
code `.js` si la modale de code est ouverte), `Ctrl+Z` / `Ctrl+Y` pour annuler/rétablir.

Un **clic droit** sur un élément (ou dans la liste des calques) ouvre un petit menu avec les actions
contextuelles et leurs raccourcis affichés ; un clic droit sur le canevas vide propose d'ajouter un
élément à cet endroit. Et un **double-clic sur un bouton ou un texte édite son libellé directement
sur l'élément** (Entrée pour valider, Échap pour annuler), sans passer par le panneau de propriétés.

La liste de gauche (« Éléments de l'écran ») gère l'ordre des plans (premier plan en haut),
la duplication et le masquage temporaire dans l'aperçu.

### Écrans illimités

Chaque onglet en haut est un écran du menu. Ajoute, duplique, renomme et supprime des écrans librement.
L'écran marqué **★** est l'écran d'accueil, affiché à la connexion du joueur.

### Actions des boutons

Quatre possibilités, choisies dans les propriétés du bouton :

| Action | Effet |
| --- | --- |
| **Aucune** | Le bouton est décoratif (mais reste détecté comme cliquable). |
| **Aller vers un écran…** | Affiche l'écran choisi (navigation menu → crédits, boutique…). |
| **Démarrer la partie** | Ferme le menu, restaure physique/inventaire/HUD et téléporte le joueur au point de spawn défini. |
| **Code personnalisé…** | Ton snippet est injecté dans `activateAction` du code généré. Variable `p` = le joueur qui a cliqué (ex. `api.log("Achat")`, `api.setPosition(p, …)`, tes propres variables…). |

Bonus repris de ton menu d'origine : la **zone de clic élargie** (marge réglable autour du visuel)
rend le clic tolérant grâce au raycast du curseur.

### Aperçu joueur

Le bouton **▶ Aperçu joueur** (en haut) lance une simulation de ce que verra un joueur dans Bloxd :

- tu arrives sur l'écran d'accueil, puis tu **cliques les boutons** (zone élargie incluse) pour tester la navigation entre écrans, avec la transition de la caméra ;
- **caméra dynamique** : l'aperçu est projeté depuis les réglages Bloxd du projet (position, point visé, FOV) et **suit ta souris** avec un léger parallax entre les plans — comme le `playerFacing: "cursor"` en jeu. Les éléments ont une petite animation d'entrée à chaque changement d'écran, et un bouton s'enfonce visiblement quand on appuie dessus ;
- **▶ Démo auto** : l'aperçu clique les boutons tout seul (il privilégie les navigations entre écrans) pour dérouler ton parcours complet sans rien faire — un clic manuel l'arrête ;
- les actions **Démarrer la partie** affichent une fausse vue de jeu (spawn, HUD restauré) avec un retour au menu pour continuer le test ;
- les actions **Code personnalisé** sont réellement exécutées dans le navigateur avec un faux `api` : les `api.log()` et les autres appels (`setPosition`, `setClientOption`…) apparaissent dans la **console joueur** affichée sous l'aperçu ;
- `↺ Recommencer` (ou touche `R`) relance la simulation, `Échap` ou « Quitter l'aperçu » revient à l'édition.

C'est le moyen le plus rapide de valider un parcours menu complet avant d'ouvrir Bloxd.

### Onglet Projet

Caméra (position et point visé), position du joueur pendant le menu, position de spawn,
FOV, transitions, HUD masqué ou non, plan de l'UI (centre Y, profondeur Z) et
**correction verticale des textes** : les nametags Bloxd flottent environ 0,5 unité au-dessus
de la position de leur mesh (mesuré en jeu : ligne de base ~0,5 unité au-dessus du centre visé),
le code généré place donc les meshes en dessous de la position voulue (réglage négatif,
−0,55 unité à 38 px par défaut, presque fixe quelle que soit la police) pour un rendu centré
verticalement comme dans l'aperçu. Les anciennes valeurs par défaut (+0,13 puis +0,05, qui
mettaient les textes trop haut) sont migrées automatiquement à l'import/connexion.
Les valeurs par défaut reproduisent celles de l'exemple (`camera [0,9,0]`, `lookAt [0,9,8]`, etc.).

### Templates

- **Menu exemple** — recrée PLAY / CREDITS de l'exemple fourni.
- **Boutique**, **Paramètres**, **Pause** — écrans prêts à l'emploi, ajoutés à ton projet courant.
- **Knight Fall** — menu complet façon « KNIGHT FALL » (blason, colonne de boutons, fenêtres Locations/Settings/How to play/Credits) ; active automatiquement le style de rendu **Boîtes texte**.

### Sauvegarde

- Le projet est **sauvegardé automatiquement** dans le navigateur (localStorage).
- `Projet JSON` télécharge le projet ; `Importer` le recharge. Idéal pour partager un menu ou le versionner.
- `Voir le code` ouvre le code Bloxd généré : copie-le ou télécharge-le en `.js`.
  Un contrôle de cohérence signale les problèmes éventuels (bouton vers un écran supprimé, élément hors cadre caméra…).

## Utiliser le code généré dans Bloxd

1. Copie le code depuis l'éditeur (bouton **Voir le code** → **Copier le code**).
2. Colle-le dans un bloc de script Bloxd (`//s` si ton bloc l'attend).
3. Pour les actions personnalisées, cherche `Code personnalise` dans le fichier et complète les snippets.

Le fichier [`examples/menu-exemple.js`](examples/menu-exemple.js) est le code généré à partir du preset par défaut :
tu peux le comparer ligne à ligne avec un menu écrit à la main pour voir la correspondance
(`makeMesh`, `addLabel`, `showScreen` généralisé, `raycastMenu` sur les zones des boutons…).

## Structure du dépôt

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure de la page de l'éditeur |
| `styles.css` | Thème sombre de l'éditeur et rendu de l'aperçu |
| `app.js` | Logique de l'éditeur (aperçu drag/resize, écrans, propriétés, historique, import/export) |
| `presets.js` | Fabrique de projets/écrans/éléments et templates (utilisable hors navigateur) |
| `codegen.js` | Génération du code Bloxd + validation du projet (utilisable hors navigateur) |
| `examples/menu-exemple.js` | Exemple de code généré, prêt à coller |
| `tests/codegen.test.js` | Tests du générateur et des presets |

## Tests

```bash
node tests/codegen.test.js
```

Vérifie que le preset d'exemple et les templates génèrent un code syntaxiquement valide,
que les snippets custom sont injectés, que les clés générées sont uniques même avec des noms dupliqués,
et que la validation détecte les cibles supprimées.

## Notes techniques

- **Limite de meshes** : toutes les boîtes (panneaux, boutons, décors) sont portées par des **carriers Person** via la bibliothèque `meshCreate` incluse dans le code généré (6 meshes attachés par carrier, une clé par écran, anciens carriers nettoyés au démarrage) — jusqu'à ~6× plus de boîtes sous la limite d'entités Bloxd. Si la création d'un carrier échoue, repli automatique en mesh simple.
- **Style « Boîtes texte »** (onglet Projet → « Style de rendu du code généré », ou template Knight Fall) : chaque panneau/bouton/décor/texte devient un `multilineTextBox` sur ancre Person invisible (`size: 0.000001`, `sleeping`) — **aucun mesh Box** n'est créé, une ancre minuscule par boîte (ids nettoyés au démarrage via la lobby DB). Le contenu (espaces + caractères de hauteur) est dimensionné pour remplir la boîte, fond coloré compris ; le survol se colore au tick et les clics sont résolus par la direction de visée (`playerFacing: "cursor"`). C'est la technique du script KNIGHT FALL fourni — visuellement identique, sans les boîtes 3D.
- **Origine des meshes Box** : dans Bloxd, la position d'un mesh simple correspond au **bas** de la boîte (vérifié en jeu : un panneau placé à y = 9 a son bord inférieur à y = 9 et monte sur toute sa hauteur). Les boîtes portées par un carrier sont attachées par leur centre : le générateur passe donc le centre, et le repli en mesh simple recalcule le bas (`centre − hauteur/2`) dans `makeMesh`.
- **Clics** : la détection utilise en priorité les coordonnées précises du clic fournies par Bloxd (`x, y, z` des événements), directement ou projetées sur le plan du bouton — car la direction de visée (`getPlayerFacingInfo`) ne suit pas toujours le curseur en caméra fixe, ce qui ratait les boutons excentrés. Le mesh touché (`targetEId`) et la visée servent de replis — indispensable avec les carriers, dont l'entité est partagée entre plusieurs boîtes : ce sont les coordonnées du clic qui identifient le bouton exact.
- **Échelle réelle** : avec FOV 65 (vertical), la caméra fixe à ~8 unités du plan voit environ **10,2 unités de haut × 18 de large** (16:9), pas le cadre 11 × 6,2 de l'éditeur. L'aperçu joueur projette avec ce vrai FOV, et la validation signale les éléments qui sortent de la zone réellement visible.
- Les textes sont des meshes quasi ponctuels simples portant un `nameTagInfo` transparent, comme dans l'exemple (un par texte : `nameTagInfo` se règle par entité, ils ne sont donc pas portés par un carrier). En style Boîtes texte, ils sont intégrés au `multilineTextBox` de leur boîte (ou de leur propre ancre, fond transparent).
- La superposition est gérée par la profondeur Z : les éléments récents (premier plan) sont placés plus près de la caméra.
- Aucune dépendance externe : HTML/CSS/JS vanilla.
