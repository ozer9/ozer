# ozer

Site personnel statique : d'abord un répertoire de mes skins osu! (l'accueil), et à côté, dans sa propre section,
une boîte à outils (images, PDF, vidéo, audio, enregistrement, sons, QR code).
HTML, CSS et JavaScript simples : pas de framework, pas de build, rien à installer.
Tous les fichiers sont traités dans le navigateur : rien n'est envoyé à un serveur.

## Arborescence

```
boite-a-outils/
├── index.html              Accueil : mes skins osu! (liste SKINS en bas du fichier), puis un aperçu des outils
├── osu-skins.html          Ancienne adresse des skins : redirige vers l'accueil
├── outils/                 Une page HTML par outil (44 outils au total)
│   ├── index.html            Section Outils : tous les outils par catégorie, favoris
│   ├── depot.html            Dépôt universel : aperçu de 10 types de fichiers
│   ├── photo.html, image-*.html, gif-*.html          Images et GIF
│   ├── pdf-*.html                                     PDF (fusion, éditeur, compression, découpage, déverrouillage)
│   ├── rognage-video.html, video-*.html               Vidéo (une page par outil)
│   ├── video.html?op=…       recadrer, compresser, redimensionner, sans-audio
│   ├── audio-*.html                                   Audio (infos, onde, spectrogramme, rognage, assemblage)
│   ├── audio.html?op=…       extraire, volume, fondu, vitesse, tempo, hauteur, inverser, normaliser, silences, canaux, wav
│   ├── enregistreur.html?src=…  ecran, webcam, micro
│   ├── webcam-photo.html
│   ├── generateur.html?type=…   tonalite, bruit, balayage, binaural, dtmf
│   └── qr-code.html
└── assets/
    ├── css/style.css       Tout le style (thème = variables :root en haut)
    ├── skins/              Vidéos de gameplay des skins osu!
    └── js/
        ├── tools.js        Registre : catégories, outils, pages
        ├── app.js          Barre latérale, barre du haut, recherche Ctrl+K, zones de dépôt
        └── kit.js          Briques communes des outils (window.Kit)
```

## Ajouter un outil

1. Copier une page simple de `outils/` (par exemple `audio-onde.html`) vers `outils/mon-outil.html`.
2. Changer le `<title>`, le contenu de `<main>` et le script en bas de page.
3. Ajouter une ligne dans `assets/js/tools.js` :
   ```js
   tool("images", "mon-outil", "★", "Mon outil", "Ce qu'il fait.", "mon-outil.html"),
   ```

La barre latérale, la page Outils, l'aperçu des outils sur l'accueil, la recherche et le titre de la page se mettent à jour tout seuls.
Nouvelle catégorie : ajouter une ligne dans `CATEGORIES` (même fichier).
Les pages à plusieurs variantes (`video.html`, `audio.html`, `generateur.html`, `enregistreur.html`) ont un objet
`OPS` / `TYPES` / `SRC` dans leur script : une entrée par variante, plus une ligne dans `tools.js` avec le bon `?op=`.

## Zones de dépôt

Une section `<section class="dropzone" data-dropzone …></section>` est construite par `app.js` :

| Attribut        | Rôle                                                   |
|-----------------|--------------------------------------------------------|
| `data-title`    | Titre affiché (sans lui, le contenu HTML est gardé)    |
| `data-sub`      | Phrase sous le titre                                   |
| `data-icon`     | Icône dans le carré vert                               |
| `data-accept`   | Types acceptés (`image/*`, `.pdf`…)                    |
| `data-multiple` | Plusieurs fichiers                                     |
| `data-paste="off"` | La page gère elle-même Ctrl+V                       |

La page écoute l'évènement `file` (premier fichier) ou `files` (liste) sur la zone.
Le glisser-déposer n'importe où dans la page et Ctrl+V sont redirigés vers la zone.

## Le kit (`assets/js/kit.js`)

Fonctions partagées, toutes dans `Kit` : carte de résultat avec taille et bouton Télécharger (`Kit.result`),
messages (`Kit.status`, `Kit.run`), ZIP (`Kit.makeZip`), WAV (`Kit.encodeWav`), décodage et traitements audio,
forme d'onde, timeline à poignées (`Kit.timeline`), liste ordonnable (`Kit.fileList`), choix segmentés (`Kit.seg`),
plages de pages PDF (`Kit.ranges`), conversion vidéo (`Kit.convert`), fiche technique (`Kit.mediaInfo`)…

### Bibliothèques externes

Chargées depuis jsDelivr **uniquement quand un outil en a besoin** (versions figées en haut de `kit.js`) :

| Bibliothèque | Utilisée pour |
|---|---|
| mediabunny 1.66.5 | rognage, conversion et infos vidéo/audio (WebCodecs) |
| pdf-lib 1.17.1 | fusion, découpage, éditeur, compression PDF |
| pdfjs-dist 6.5.438 | affichage des pages PDF |
| @neslinesli93/qpdf-wasm 0.3.1 | déverrouillage PDF |
| gifenc 1.0.3 | création de GIF |
| qrcode-generator 2.0.4 | QR codes |
| soundtouchjs 0.3.0 | tempo et hauteur sans changer l'autre |

Il faut une connexion la première fois qu'un de ces outils sert (ensuite le navigateur les garde en cache).

## Ajouter un skin osu!

1. Déposer la vidéo (MP4 court, idéalement < 10 Mo) dans `assets/skins/`.
2. Ajouter une ligne dans la liste `SKINS` en bas de `index.html` :
   ```js
   { name: "Mon skin", video: "assets/skins/mon-skin.mp4" },
   ```
   Tant que la vidéo n'existe pas, la carte affiche « vidéo à venir ».

## Voir le site en local

Avec un petit serveur (recommandé : la webcam, le micro et certaines bibliothèques le demandent) :

```
python -m http.server 8000
```

puis http://localhost:8000

## Mettre en ligne

N'importe quel hébergement statique gratuit : GitHub Pages, Netlify, Cloudflare Pages
(on y dépose simplement le dossier). Le site doit être servi en HTTPS pour les enregistreurs.

## Compatibilité

Pensé pour un Chrome ou Edge récent. Firefox et Safari font tourner la plupart des outils ; ceux qui
s'appuient sur WebCodecs (vidéo) ou ImageDecoder (extraction de GIF) peuvent y manquer.

## Personnaliser

- Couleurs, rayons, polices : variables `:root` en haut de `assets/css/style.css`.
- Police : Hey Comic par Khurasan (`assets/fonts/hey-comic.ttf`, déclarée en haut du CSS). Licence : gratuite
  pour usage personnel seulement ; pour un usage commercial, acheter la licence auprès de l'auteur.
