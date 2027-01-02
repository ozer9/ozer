# ozer

Répertoire de skins osu! : gameplay en vidéo, captures et téléchargement.
HTML, CSS et JavaScript simples : pas de framework, pas de build, aucune dépendance.

## Arborescence

```
├── index.html          Accueil : grille des skins (?tag=… : filtrée, depuis les tags des fiches)
├── skin.html           Fiche d'un skin (?id=…)
├── matchs.html         Mes matchs osu! : prochains matchs de tournois, lus dans les main sheets
├── historique.html     Historique de tournois du visiteur (?exemple : celui d'ozer)
├── 404.html            Page introuvable ; les anciennes adresses /outils/… mènent à l'accueil
├── osu-skins.html      Ancienne adresse des skins : redirige vers l'accueil
├── CNAME               Nom de domaine
└── assets/
    ├── css/style.css   Tout le style (thème = variables :root en haut)
    ├── js/skins.js     Liste des skins : le seul fichier à modifier pour en ajouter un
    ├── js/app.js       Menu, recherche Ctrl+K, grille, fiche
    ├── js/sheets.js    Lecture des main sheets (Google Sheets publiques)
    ├── js/matchs.js    Page Mes matchs osu!
    ├── js/historique.js  Page Historique de tournois
    └── skins/<id>/     Les fichiers d'un skin
```

## Ajouter un skin

1. Créer le dossier `assets/skins/mon-skin/` (lettres, chiffres et tirets) et y déposer :
   `gameplay.mp4` (court, idéalement < 5 Mo), `poster.webp` (image tirée de la vidéo), `gameplay.webp`, `menu.webp`, `mods.webp` et `skin.osk`.
2. Ajouter une ligne dans `assets/js/skins.js` :
   ```js
   { id: "mon-skin", name: "Mon skin", author: "Son créateur", source: "https://…", tags: ["minimal"] },
   ```

La grille, la fiche, le menu, les tags et la recherche se mettent à jour tout seuls.
Sur la fiche, un média absent affiche « à venir ».

**Skin d'un autre créateur :** ne pas héberger le `.osk` sans son accord. Dans ce cas, mettre `osk: false`
(le bouton Télécharger disparaît) et renseigner `source` (lien vers la page d'origine).

## Mes matchs osu!

Le navigateur du visiteur lit les sheets directement chez Google : pas de serveur, pas de compte. Les réglages restent
dans son navigateur (`localStorage`). `sheets.js` reconnaît les colonnes par leurs titres ; si un tournoi est mal lu,
c'est là qu'il faut ajouter le titre manquant (`ROLES`, `SIDE`).
La liste des onglets vient d'une page Google non documentée (`/htmlview`) : si plus aucune sheet ne se lit, regarder `parseTabs`.

## Historique de tournois

Chaque visiteur a le sien, gardé dans son navigateur (`localStorage`) : tournois saisis à la main, et/ou lus dans sa copie
du modèle de Squink (onglets `tourneys` et `players`, colonnes reconnues par leurs titres). `historique.html?exemple` montre
la sheet d'ozer (`EXAMPLE` dans `historique.js`) : elle doit rester lisible par « Tous les utilisateurs disposant du lien ».
Un coéquipier saisi par lien de profil a son rang grâce à osu!track, et son drapeau grâce à osuworld (`fetchProfile`).

## Voir le site en local

```
python -m http.server 8000
```

puis http://localhost:8000

## Mettre en ligne

**À chaque modification d'un fichier CSS ou JavaScript**, augmenter le numéro `?v=2` dans `index.html`,
`skin.html`, `matchs.html`, `historique.html` et `404.html` (le même partout). Sinon, pendant 10 minutes, un navigateur peut mélanger la nouvelle page
et l'ancien script, et afficher un accueil vide.

GitHub Pages publie la branche `main`. Limite : environ 1 Go pour le site, soit à peu près 70 skins de 14 Mo.

## Ancienne boîte à outils

Les 46 outils ont été retirés du site. Ils restent dans l'historique git, au tag `avant-refonte`.

## Police

MADE Tommy Soft par MadeType (`assets/fonts/made-tommy-soft-*.otf`), gratuite pour usage personnel seulement ;
pour un usage commercial, acheter la licence auprès de l'auteur.
