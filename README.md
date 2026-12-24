# ozer

Répertoire de skins osu! : gameplay en vidéo, captures, informations et téléchargement.
HTML, CSS et JavaScript simples : pas de framework, pas de build, aucune dépendance.

## Arborescence

```
├── index.html          Accueil : grille des skins, filtre par tag (?tag=…)
├── skin.html           Fiche d'un skin (?id=…)
├── 404.html            Page introuvable ; les anciennes adresses /outils/… mènent à l'accueil
├── osu-skins.html      Ancienne adresse des skins : redirige vers l'accueil
├── CNAME               Nom de domaine
└── assets/
    ├── css/style.css   Tout le style (thème = variables :root en haut)
    ├── js/skins.js     Liste des skins : le seul fichier à modifier pour en ajouter un
    ├── js/app.js       Menu, recherche Ctrl+K, grille, fiche
    └── skins/<id>/     Les fichiers d'un skin
```

## Ajouter un skin

1. Créer le dossier `assets/skins/mon-skin/` (lettres, chiffres et tirets) et y déposer :
   `gameplay.mp4` (court, idéalement < 5 Mo), `gameplay.webp`, `menu.webp`, `mods.webp` et `skin.osk`.
2. Ajouter une ligne dans `assets/js/skins.js` :
   ```js
   { id: "mon-skin", name: "Mon skin", author: "Son créateur", source: "https://…", mode: "osu!", tags: ["minimal"], size: "8,8 Mo", added: "2026-12-24" },
   ```

La grille, la fiche, le menu, les tags et la recherche se mettent à jour tout seuls.
Sur la fiche, un média absent affiche « à venir ».

**Skin d'un autre créateur :** ne pas héberger le `.osk` sans son accord. Dans ce cas, ne pas mettre `size`
(le bouton Télécharger disparaît) et renseigner `source` (lien vers la page d'origine).

## Voir le site en local

```
python -m http.server 8000
```

puis http://localhost:8000

## Mettre en ligne

GitHub Pages publie la branche `main`. Limite : environ 1 Go pour le site, soit à peu près 70 skins de 14 Mo.

## Ancienne boîte à outils

Les 46 outils ont été retirés du site. Ils restent dans l'historique git, au tag `avant-refonte`.

## Police

Hey Comic par Khurasan (`assets/fonts/hey-comic.ttf`), gratuite pour usage personnel seulement ;
pour un usage commercial, acheter la licence auprès de l'auteur.
