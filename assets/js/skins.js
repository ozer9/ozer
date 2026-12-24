/* =========================================================
   Liste des skins : LE fichier à modifier pour ajouter un skin.
   L'accueil, les fiches, le menu, les tags et la recherche (Ctrl+K)
   se construisent tout seuls à partir d'ici, dans cet ordre.

   Fichiers à déposer dans assets/skins/<id>/ :
   gameplay.mp4 (court), gameplay.webp, menu.webp, mods.webp, skin.osk

   - id     : nom du dossier et adresse de la fiche (lettres, chiffres, tirets)
   - author : créateur du skin (ligne Author du skin.ini)
   - source : page d'origine du skin (facultatif)
   - size   : taille du .osk. Sans size, pas de bouton Télécharger :
              à utiliser quand le créateur n'a pas donné son accord.
   - added  : date d'ajout, AAAA-MM-JJ
   ========================================================= */
window.SKINS = [
  { id: "z1", name: "--- #z1", author: "osu! skin mixer (rednir)", mode: "osu!", tags: ["minimal", "bleu"], size: "8,8 Mo", added: "2026-12-07" },
  { id: "z1-dt", name: "- z1 dt", author: "osu! skin mixer (rednir)", mode: "osu!", tags: ["minimal", "blanc", "DT"], size: "6,9 Mo", added: "2026-12-07" },
  { id: "sekibae-varv", name: "sekibae's Varv", author: "sekibae", mode: "osu!", tags: ["anime", "bleu"], size: "12,4 Mo", added: "2026-12-07" },
];
