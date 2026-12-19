/* =========================================================
   Registre des outils : LA liste à modifier pour ajouter un outil.
   La barre latérale, l'accueil, la recherche (Ctrl+K) et le titre
   des pages d'outils se construisent tout seuls à partir d'ici.
   - href est relatif à la racine du site (paramètres ?op= compris).
   - icon est facultatif (sinon celui de la catégorie).
   - une catégorie sans outil n'est pas affichée.
   ========================================================= */

window.CATEGORIES = [
  { id: "fichiers", label: "Fichiers", icon: "⇪" },
  { id: "images", label: "Images", icon: "▣" },
  { id: "pdf", label: "PDF", icon: "▤" },
  { id: "video", label: "Vidéo", icon: "▶" },
  { id: "audio", label: "Audio", icon: "♪" },
  { id: "enregistrement", label: "Enregistrement", icon: "●" },
  { id: "sons", label: "Générateurs de sons", icon: "∿" },
  { id: "utilitaires", label: "Utilitaires", icon: "⌘" },
];

const tool = (cat, id, icon, name, desc, href) => ({ cat, id, icon, name, desc, href: `outils/${href}` });

window.TOOLS = [
  tool("fichiers", "depot", "⇪", "Dépôt universel", "Dépose n'importe quel fichier : image, PDF, CSV, JSON, ZIP, police… et vois son contenu.", "depot.html"),

  tool("images", "photo", "✎", "Éditeur photo", "Recadrer, pivoter, retourner, régler lumière et couleurs, filtres.", "photo.html"),
  tool("images", "image-compression", "⇲", "Compresseur d'image", "Rendre une image plus légère avec un aperçu de qualité en direct.", "image-compression.html"),
  tool("images", "image-conversion", "⇄", "Convertisseur d'image", "Convertir entre PNG, JPEG, WebP et AVIF, plusieurs images à la fois.", "image-conversion.html"),
  tool("images", "gif-images", "◫", "Créateur de GIF", "Un GIF animé à partir d'une suite d'images.", "gif-images.html"),
  tool("images", "gif-frames", "▦", "Extracteur d'images de GIF", "Découper un GIF animé en images séparées.", "gif-frames.html"),

  tool("pdf", "pdf-fusion", "⧉", "Fusionner des PDF", "Assembler plusieurs PDF dans l'ordre voulu, avec des plages de pages.", "pdf-fusion.html"),
  tool("pdf", "pdf-editeur", "✎", "Éditeur PDF", "Ajouter texte, images, signature, masquer des zones, organiser les pages.", "pdf-editeur.html"),
  tool("pdf", "pdf-compression", "⇲", "Compresser un PDF", "Réduire la taille d'un PDF (les PDF scannés gagnent le plus).", "pdf-compression.html"),
  tool("pdf", "pdf-decoupage", "✂", "Découper un PDF", "Extraire des pages, découper par plages, page par page ou toutes les N pages.", "pdf-decoupage.html"),
  tool("pdf", "pdf-deverrouillage", "⚿", "Déverrouiller un PDF", "Enregistrer une copie sans mot de passe d'un PDF protégé.", "pdf-deverrouillage.html"),

  tool("video", "rognage-video", "✂", "Rognage vidéo", "Choisis un début et une fin, télécharge le passage en MP4.", "rognage-video.html"),
  tool("video", "video-infos", "ⓘ", "Infos vidéo", "Durée, résolution, codecs, débit et aperçu d'image.", "video-infos.html"),
  tool("video", "video-images", "▦", "Extracteur d'images vidéo", "Enregistrer des images à un instant précis ou à intervalle régulier.", "video-images.html"),
  tool("video", "video-miniatures", "▤", "Planche de miniatures", "Une grille de miniatures régulièrement espacées d'une vidéo.", "video-miniatures.html"),
  tool("video", "video-gif", "◫", "Vidéo vers GIF", "Transformer un court passage (20 s max) en GIF animé.", "video-gif.html"),
  tool("video", "video-recadrage", "⌗", "Recadrer une vidéo", "Recadrer en 1:1, 9:16, 4:5 ou 16:9.", "video.html?op=recadrer"),
  tool("video", "video-compression", "⇲", "Compresser une vidéo", "Vidéo plus légère en baissant la résolution et le débit.", "video.html?op=compresser"),
  tool("video", "video-redimension", "⤢", "Redimensionner une vidéo", "Réduire une vidéo à la taille voulue.", "video.html?op=redimensionner"),
  tool("video", "video-sans-audio", "⊘", "Retirer l'audio d'une vidéo", "Une copie muette de ta vidéo.", "video.html?op=sans-audio"),

  tool("audio", "audio-infos", "ⓘ", "Inspecteur audio", "Format, durée, fréquence, canaux, tags et forme d'onde.", "audio-infos.html"),
  tool("audio", "audio-onde", "∿", "Forme d'onde", "Générer une image de la forme d'onde d'un son.", "audio-onde.html"),
  tool("audio", "audio-spectro", "▥", "Spectrogramme", "Voir les fréquences dans le temps et la note dominante.", "audio-spectro.html"),
  tool("audio", "audio-rognage", "✂", "Rognage audio", "Couper un passage d'un son et l'enregistrer en WAV.", "audio-rognage.html"),
  tool("audio", "audio-extraction", "♫", "Extraire l'audio d'une vidéo", "Enregistrer la bande son d'une vidéo en WAV (rognage et fondus en option).", "audio.html?op=extraire"),
  tool("audio", "audio-volume", "◐", "Changer le volume", "Rendre un son plus fort ou plus faible, avec fondus.", "audio.html?op=volume"),
  tool("audio", "audio-fondu", "◢", "Fondu d'entrée / de sortie", "Ajouter des fondus doux au début et à la fin.", "audio.html?op=fondu"),
  tool("audio", "audio-vitesse", "»", "Changer la vitesse", "Accélérer ou ralentir (la hauteur suit, comme une cassette).", "audio.html?op=vitesse"),
  tool("audio", "audio-tempo", "⧗", "Changer le tempo", "Plus rapide ou plus lent sans effet « voix de chipmunk ».", "audio.html?op=tempo"),
  tool("audio", "audio-hauteur", "♯", "Changer la hauteur", "Monter ou descendre de quelques demi-tons sans changer la durée.", "audio.html?op=hauteur"),
  tool("audio", "audio-inversion", "⇆", "Inverser un son", "Lire un enregistrement à l'envers.", "audio.html?op=inverser"),
  tool("audio", "audio-normalisation", "▲", "Normaliser", "Monter le niveau pour que le pic atteigne une valeur cible.", "audio.html?op=normaliser"),
  tool("audio", "audio-silences", "⋯", "Retirer les silences", "Couper les longues pauses et les silences au début et à la fin.", "audio.html?op=silences"),
  tool("audio", "audio-canaux", "⇋", "Stéréo ↔ mono", "Passer en mono, dupliquer en stéréo, inverser ou extraire un canal.", "audio.html?op=canaux"),
  tool("audio", "audio-wav", "⇄", "Convertir en WAV", "MP3, M4A, Ogg, FLAC ou audio de vidéo vers WAV (16, 24 ou 32 bits).", "audio.html?op=wav"),
  tool("audio", "audio-assemblage", "⊕", "Assembler des sons", "Mettre plusieurs sons bout à bout, avec blancs ou fondus enchaînés.", "audio-assemblage.html"),

  tool("enregistrement", "enr-ecran", "▭", "Enregistreur d'écran", "Filmer l'écran, une fenêtre ou un onglet, avec micro et son du système.", "enregistreur.html?src=ecran"),
  tool("enregistrement", "enr-webcam", "◉", "Enregistreur webcam", "Filmer avec la caméra et le micro.", "enregistreur.html?src=webcam"),
  tool("enregistrement", "enr-micro", "●", "Enregistreur vocal", "Enregistrer le micro, en WebM ou en WAV.", "enregistreur.html?src=micro"),
  tool("enregistrement", "webcam-photo", "◎", "Photo webcam", "Prendre des photos avec la caméra, avec compte à rebours.", "webcam-photo.html"),

  tool("sons", "son-tonalite", "∿", "Générateur de tonalité", "Sinus, carré, dent de scie ou triangle à n'importe quelle fréquence.", "generateur.html?type=tonalite"),
  tool("sons", "son-bruit", "≋", "Bruit blanc / rose / brun", "Du bruit pour se concentrer, dormir ou tester l'acoustique.", "generateur.html?type=bruit"),
  tool("sons", "son-balayage", "↗", "Balayage de fréquence", "Une tonalité qui glisse du grave à l'aigu, pour tester enceintes et oreilles.", "generateur.html?type=balayage"),
  tool("sons", "son-binaural", "◑", "Battements binauraux", "Deux tonalités légèrement différentes dans chaque oreille (casque).", "generateur.html?type=binaural"),
  tool("sons", "son-dtmf", "#", "Tonalités DTMF", "Les bips du clavier téléphonique pour n'importe quel numéro.", "generateur.html?type=dtmf"),

  tool("utilitaires", "qr-code", "▣", "Générateur de QR code", "Lien, texte, Wi-Fi… en PNG ou SVG, couleurs et points ronds.", "qr-code.html"),
];

/* Pages hors outils, trouvables via la recherche. */
window.PAGES = [
  { name: "osu! skins", desc: "accueil : mes skins osu! en vidéo, à télécharger", href: "index.html" },
  { name: "Outils", desc: "toute la boîte à outils : images, PDF, vidéo, audio, sons", href: "outils/index.html" },
];
