/* =========================================================
   Script commun à toutes les pages.
   Construit, à partir de la liste des skins (skins.js) :
   la barre latérale, la barre du haut, la recherche (Ctrl+K),
   la grille de l'accueil (#skins) et la fiche d'un skin (#skin).
   Chaque page déclare sa position via <body data-root="">.
   ========================================================= */
(() => {
  "use strict";

  const ROOT = document.body.dataset.root || "";
  const { SKINS } = window;
  const params = new URLSearchParams(location.search);
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const page = (skin) => `${ROOT}skin.html?id=${encodeURIComponent(skin.id)}`;
  const media = (skin, file) => `${ROOT}assets/skins/${skin.id}/${file}`;
  const current = document.getElementById("skin") && SKINS.find((s) => s.id === params.get("id"));
  if (current) document.title = `${current.name} — ozer`;

  /* ---------- Barre latérale ---------- */
  const icon = (ch) => `<span class="icon" aria-hidden="true">${ch}</span>`;
  const aria = (on) => (on ? ' aria-current="page"' : "");
  const searchBtn = () =>
    `<button class="search-btn" type="button" data-open-search aria-label="Rechercher (Ctrl+K)"><span aria-hidden="true">⌕</span><span class="label">Rechercher</span><kbd>Ctrl</kbd><kbd>K</kbd></button>`;
  const grid = document.getElementById("skins");

  document.getElementById("sidebar").innerHTML = `
    <a class="brand" href="${ROOT}index.html"><img class="brand-mark" src="${ROOT}assets/img/logo.png" alt="" width="34" height="34">ozer</a>
    ${searchBtn()}
    <nav class="side-nav" aria-label="Principal">
      <a href="${ROOT}index.html"${aria(grid && !params.get("tag"))}>${icon("▦")}Tous les skins<span class="count">${SKINS.length}</span></a>
      <p class="nav-title">// skins</p>
      ${SKINS.map((s) => `<a href="${page(s)}"${aria(s === current)}>${icon("●")}<span class="name">${esc(s.name)}</span></a>`).join("")}
    </nav>
    <p class="sidebar-foot">fait main · ${new Date().getFullYear()}</p>`;

  /* ---------- Barre du haut ---------- */
  const topbar = document.getElementById("topbar");
  topbar.innerHTML = `
    <button class="menu-btn" type="button" aria-label="Menu" aria-controls="sidebar" aria-expanded="false">☰</button>
    <span class="crumb">${esc(document.title.split(" — ")[0])}</span>
    ${searchBtn()}`;
  const setNav = (open) => {
    document.body.classList.toggle("nav-open", open);
    topbar.querySelector(".menu-btn").setAttribute("aria-expanded", open);
  };

  /* ---------- Accueil : tags et grille ---------- */
  const tagLink = (tag, label = tag, on = false) =>
    `<a class="chip" href="${ROOT}index.html${tag ? `?tag=${encodeURIComponent(tag)}` : ""}"${aria(on)}>${esc(label)}</a>`;

  if (grid) {
    const tag = params.get("tag") || "";
    const tags = [...new Set(SKINS.flatMap((s) => s.tags))].sort((a, b) => a.localeCompare(b, "fr"));
    document.getElementById("tags").innerHTML = tagLink("", "tous", !tag) + tags.map((t) => tagLink(t, t, t === tag)).join("");

    const list = SKINS.filter((s) => !tag || s.tags.includes(tag));
    grid.innerHTML = list.map((s) => `
      <article class="card">
        <a class="card-link" href="${page(s)}">
          <video class="card-media" src="${media(s, "gameplay.mp4")}" poster="${media(s, "gameplay.webp")}" preload="none" muted loop playsinline aria-hidden="true" tabindex="-1"></video>
          <h2>${esc(s.name)}</h2>
          <p>par ${esc(s.author)}</p>
          <p>${esc([s.mode, ...s.tags].join(" · "))}</p>
        </a>
      </article>`).join("") || `<p class="empty">Aucun skin avec le tag « ${esc(tag)} ».</p>`;
    // Survol (ou focus clavier) d'une carte : son gameplay se lance.
    grid.querySelectorAll(".card-link").forEach((a) => {
      const v = a.querySelector("video");
      for (const ev of ["mouseenter", "focus"]) a.addEventListener(ev, () => v.play().catch(() => {}));
      for (const ev of ["mouseleave", "blur"]) a.addEventListener(ev, () => v.pause());
    });
  }

  /* ---------- Fiche d'un skin ---------- */
  const sheet = document.getElementById("skin");
  if (sheet && !current) {
    sheet.innerHTML = `
      <header class="page-head">
        <h1 class="display">Skin introuvable</h1>
        <div class="row"><a class="btn btn-primary" href="${ROOT}index.html">Voir tous les skins</a></div>
      </header>`;
  } else if (sheet) {
    const s = current;
    const shot = (file, label) => `
      <figure class="skin-cell">
        <a class="zoom-link" href="${media(s, file)}" title="Agrandir"><img src="${media(s, file)}" alt="${esc(`${label} : ${s.name}`)}"></a>
        <figcaption>${label}</figcaption>
      </figure>`;
    // Date lue en UTC : sinon elle recule d'un jour à l'ouest de Greenwich.
    const added = new Date(s.added).toLocaleDateString("fr", { dateStyle: "long", timeZone: "UTC" });
    const infos = [["Auteur", s.author], ["Mode", s.mode], ["Taille", s.size], ["Ajouté le", added]].filter(([, v]) => v);
    sheet.innerHTML = `
      <header class="page-head">
        <p class="eyebrow">// skin</p>
        <h1 class="display">${esc(s.name)}</h1>
        <div class="chips">${s.tags.map((t) => tagLink(t)).join("")}</div>
      </header>
      <div class="skin-main">
        <figure class="skin-cell">
          <video src="${media(s, "gameplay.mp4")}" poster="${media(s, "gameplay.webp")}" muted loop playsinline controls preload="metadata" aria-label="${esc(`Gameplay : ${s.name}`)}"></video>
          <figcaption>Gameplay vidéo</figcaption>
        </figure>
        <div class="skin-info">
          <dl>${infos.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
          ${s.size ? `<a class="btn btn-primary" href="${media(s, "skin.osk")}" download="${esc(s.name)}.osk">⬇ Télécharger</a>` : ""}
          ${s.source ? `<a class="btn" href="${esc(s.source)}" rel="noopener">Page d'origine ↗</a>` : ""}
        </div>
      </div>
      <div class="skin-shots">${shot("gameplay.webp", "Gameplay")}${shot("menu.webp", "Menu")}${shot("mods.webp", "Mods")}</div>`;

    // Fichier absent : un emplacement « à venir » remplace le média.
    sheet.querySelectorAll("video, img").forEach((m) => m.addEventListener("error", () => {
      const box = document.createElement("div");
      box.className = "skin-placeholder";
      box.textContent = "à venir";
      (m.closest(".zoom-link") ?? m).replaceWith(box);
    }, { once: true }));

    // Agrandissement : la capture s'affiche au milieu de la page ; clic ou Échap pour fermer.
    const zoom = document.createElement("dialog");
    zoom.className = "zoom-dialog";
    zoom.setAttribute("aria-label", "Capture agrandie");
    const zoomImg = document.createElement("img");
    zoom.append(zoomImg);
    zoom.addEventListener("click", () => zoom.close());
    document.body.append(zoom);
    sheet.addEventListener("click", (e) => {
      const link = e.target.closest(".zoom-link");
      if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return; // Ctrl+clic : nouvel onglet, comme un lien normal
      e.preventDefault();
      zoomImg.src = link.href;
      zoomImg.alt = link.firstElementChild.alt;
      zoom.showModal();
    });
  }

  /* ---------- Recherche (Ctrl+K) ---------- */
  const dialog = document.createElement("dialog");
  dialog.className = "search-dialog";
  dialog.setAttribute("aria-label", "Rechercher");
  dialog.innerHTML = `
    <input type="search" placeholder="Rechercher un skin, un auteur, un tag…" aria-label="Rechercher" autocomplete="off">
    <ul class="search-results"></ul>`;
  document.body.append(dialog);
  const input = dialog.querySelector("input");
  const results = dialog.querySelector("ul");
  // Insensible à la casse et aux accents.
  const norm = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

  function search() {
    const q = norm(input.value.trim());
    const hits = SKINS.filter((s) => norm([s.name, s.author, s.mode, ...s.tags].join(" ")).includes(q));
    results.innerHTML = hits.map((s) => `<li><a href="${page(s)}">${esc(s.name)}<small>${esc(s.author)}</small></a></li>`).join("")
      || `<li class="empty">Aucun résultat</li>`;
  }
  function openSearch() {
    setNav(false);
    input.value = "";
    search();
    dialog.showModal();
    input.focus();
  }
  input.addEventListener("input", search);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") results.querySelector("a")?.click();
  });
  // Flèches haut/bas : naviguer entre le champ et les résultats.
  dialog.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [input, ...results.querySelectorAll("a")];
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
  });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); }); // clic sur le fond
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      dialog.open ? dialog.close() : openSearch();
    }
    if (e.key === "Escape") setNav(false);
  });

  /* ---------- Clics (délégués) ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest("[data-open-search]")) return openSearch();
    if (t.closest(".menu-btn")) return setNav(!document.body.classList.contains("nav-open"));
    // Menu mobile : fermer en cliquant à côté ou sur un lien.
    if (document.body.classList.contains("nav-open") && (!t.closest(".sidebar") || t.closest("a"))) setNav(false);
  });
})();
