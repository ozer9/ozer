/* =========================================================
   Liste des skins : LE fichier à modifier pour ajouter un skin.
   L'accueil, les fiches, le menu, les tags et la recherche (Ctrl+K)
   se construisent tout seuls à partir d'ici, dans cet ordre.

   Fichiers à déposer dans assets/skins/<id>/ :
   gameplay.mp4 (court), poster.webp (image de la vidéo), gameplay.webp, menu.webp, mods.webp, skin.osk

   - id     : nom du dossier et adresse de la fiche (lettres, chiffres, tirets)
   - author : créateur du skin (ligne Author du skin.ini), affiché dans la recherche
   - source : page d'origine du skin (facultatif)
   - osk    : false pour retirer le bouton Télécharger (facultatif),
              quand le créateur n'a pas donné son accord
   ========================================================= */
window.SKINS = [
  { id: "z1", name: "--- #z1", author: "osu! skin mixer (rednir)", tags: ["minimal", "bleu"] },
  { id: "z1-dt", name: "- z1 dt", author: "osu! skin mixer (rednir)", tags: ["minimal", "blanc", "DT"] },
  { id: "sekibae-varv", name: "sekibae's Varv", author: "sekibae", tags: ["anime", "bleu"] },
  { id: "solace", name: "_• solace", author: "sofram, irohari", tags: ["minimal", "pastel"] },
  { id: "hannya-v2", name: "般若 Hannya v2 (numbered)", author: "SpicyKiwi33 x Fry_", tags: ["japonais", "rouge"] },
];
