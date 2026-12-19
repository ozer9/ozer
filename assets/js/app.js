/* =========================================================
   Script commun à toutes les pages.
   Construit, à partir du registre (tools.js) :
   la barre latérale, la barre du haut, la recherche (Ctrl+K),
   les grilles d'outils et les zones de dépôt de fichier.
   Chaque page déclare sa position via <body data-root="../">.
   ========================================================= */
(() => {
  "use strict";

  const ROOT = document.body.dataset.root || "";
  const { CATEGORIES: CATS, TOOLS, PAGES } = window;
  const catOf = (id) => CATS.find((c) => c.id === id);
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  /* ---------- Liens et page courante ---------- */
  const clean = (u) => u.split(/[?#]/)[0].replace(/index\.html$/, "");
  const here = clean(location.href);
  const link = (href, inner) => {
    const current = !href.includes("#") && clean(new URL(ROOT + href, location.href).href) === here;
    return `<a href="${ROOT}${href}"${current ? ' aria-current="page"' : ""}>${inner}</a>`;
  };
  const icon = (ch) => `<span class="icon" aria-hidden="true">${ch}</span>`;
  const searchBtn = () =>
    `<button class="search-btn" type="button" data-open-search aria-label="Rechercher (Ctrl+K)"><span aria-hidden="true">⌕</span><span class="label">Rechercher</span><kbd>Ctrl</kbd><kbd>K</kbd></button>`;

  /* ---------- Barre latérale ---------- */
  const sidebar = document.getElementById("sidebar");
  if (sidebar) {
    sidebar.innerHTML = `
      <a class="brand" href="${ROOT}index.html"><img class="brand-mark" src="${ROOT}assets/img/logo.png" alt="" width="34" height="34">ozer</a>
      ${searchBtn()}
      <nav class="side-nav" aria-label="Principal">
        ${link("index.html", icon("●") + "osu! skins")}
        <p class="nav-title">// outils</p>
        ${link("outils/index.html", icon("▦") + "Tous les outils" + `<span class="count">${TOOLS.length}</span>`)}
        ${CATS.map((c) => {
          const n = TOOLS.filter((t) => t.cat === c.id).length;
          return n ? link(`outils/index.html#cat-${c.id}`, icon(c.icon) + esc(c.label) + `<span class="count">${n}</span>`) : "";
        }).join("")}
      </nav>
      <p class="sidebar-foot">fait main · ${new Date().getFullYear()}</p>`;
  }

  /* ---------- Outil courant (d'après le registre, paramètres d'URL compris) ---------- */
  const sameUrl = (href) => new URL(ROOT + href, location.href).href.split("#")[0] === location.href.split("#")[0];
  const current = TOOLS.find((t) => sameUrl(t.href));
  if (current) document.title = `${current.name} — ozer`;
  window.CURRENT_TOOL = current;

  /* ---------- Barre du haut ---------- */
  const topbar = document.getElementById("topbar");
  if (topbar) {
    const crumb = current
      ? `<span class="crumb-icon" aria-hidden="true">${current.icon ?? catOf(current.cat)?.icon ?? ""}</span>
         <span class="crumb"><small>${esc(catOf(current.cat)?.label ?? "")}</small>${esc(current.name)}</span>`
      : `<span class="crumb">${esc(document.title.split(" — ")[0])}</span>`;
    topbar.innerHTML = `
      <button class="menu-btn" type="button" aria-label="Menu" aria-controls="sidebar" aria-expanded="false">☰</button>
      ${crumb}
      ${searchBtn()}`;
  }
  const setNav = (open) => {
    document.body.classList.toggle("nav-open", open);
    topbar?.querySelector(".menu-btn")?.setAttribute("aria-expanded", open);
  };

  /* ---------- Favoris (gardés dans ce navigateur) ---------- */
  const FAV_KEY = "ozer-favoris";
  let favs = [];
  try { favs = JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch { /* stockage indisponible : pas de favoris */ }
  const isFav = (id) => favs.includes(id);
  // Ajout : la carte apparaît en fondu dans Favoris. Retrait : elle s'efface, puis la liste est redessinée.
  function toggleFav(id, after) {
    const adding = !isFav(id);
    favs = adding ? [...favs, id] : favs.filter((f) => f !== id);
    try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch { /* idem */ }
    const fadeIn = (el) => el?.classList.add("fade-in");
    const update = () => {
      renderLists();
      if (adding) fadeIn(document.querySelector(`#favoris [data-fav="${id}"]`)?.closest(".card"));
      else if (!favs.length) fadeIn(document.querySelector("#favoris .empty"));
      after?.();
    };
    const leaving = adding ? null : document.querySelector(`#favoris [data-fav="${id}"]`)?.closest(".card");
    if (!leaving) return update();
    let done = false;
    const end = () => { if (!done) { done = true; update(); } };
    leaving.classList.add("fade-out");
    leaving.addEventListener("animationend", end, { once: true });
    setTimeout(end, 600); // filet de sécurité si l'animation ne se termine pas (onglet en arrière-plan…)
  }

  /* ---------- Cartes d'outils ---------- */
  const card = (t) => `
    <article class="card">
      <a class="card-link" href="${ROOT}${t.href}">
        <span class="card-icon" aria-hidden="true">${t.icon ?? catOf(t.cat)?.icon ?? "•"}</span>
        <h3>${esc(t.name)}</h3>
        <p>${esc(t.desc)}</p>
      </a>
      <button class="fav-btn" type="button" data-fav="${t.id}" aria-pressed="${isFav(t.id)}"
        aria-label="${isFav(t.id) ? "Retirer des favoris" : "Ajouter aux favoris"} : ${esc(t.name)}">${isFav(t.id) ? "★" : "☆"}</button>
    </article>`;
  const grid = (list) => `<div class="grid">${list.map(card).join("")}</div>`;
  const section = (id, label, list, empty) =>
    `<section id="${id}"><h2 class="section-head">${esc(label)}<small>${list.length}</small></h2>${list.length ? grid(list) : `<p class="empty">${empty}</p>`}</section>`;

  function renderLists() {
    document.querySelectorAll('[data-tool-list="all"]').forEach((el) => {
      const favTools = favs.map((id) => TOOLS.find((t) => t.id === id)).filter(Boolean);
      el.innerHTML = section("favoris", "Favoris", favTools, "Clique sur ☆ en haut à droite d'un outil pour l'épingler ici.")
        + CATS.map((c) => {
          const list = TOOLS.filter((t) => t.cat === c.id);
          return list.length ? section(`cat-${c.id}`, c.label, list) : "";
        }).join("");
    });
  }
  renderLists();

  /* ---------- Recherche (Ctrl+K) ---------- */
  const dialog = document.createElement("dialog");
  dialog.className = "search-dialog";
  dialog.setAttribute("aria-label", "Rechercher");
  dialog.innerHTML = `
    <input type="search" placeholder="Rechercher un outil, une page…" aria-label="Rechercher" autocomplete="off">
    <ul class="search-results"></ul>`;
  document.body.append(dialog);
  const input = dialog.querySelector("input");
  const results = dialog.querySelector("ul");
  // Insensible à la casse et aux accents : « video » trouve « Vidéo ».
  const norm = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

  function search() {
    const q = norm(input.value.trim());
    const hits = [...TOOLS, ...PAGES].filter((t) => norm(`${t.name} ${t.desc} ${catOf(t.cat)?.label ?? ""}`).includes(q));
    results.innerHTML = hits.length
      ? hits.map((t) => `<li><a href="${ROOT}${t.href}">${esc(t.name)}<small>${esc(catOf(t.cat)?.label ?? "page")}</small></a></li>`).join("")
      : `<li class="empty">Aucun résultat</li>`;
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
  });

  /* ---------- Fondu d'apparition ----------
     Toute zone qui passe de cachée (attribut hidden) à visible apparaît en fondu :
     espace de travail, réglages selon le mode, résultats, aperçus… sans toucher aux outils. */
  new MutationObserver((changes) => {
    for (const { target, oldValue } of changes) {
      if (target.hidden || oldValue === null) continue; // seulement caché → visible
      target.classList.remove("fade-in");
      void target.offsetWidth; // relance l'animation si la zone réapparaît
      target.classList.add("fade-in");
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"], attributeOldValue: true });

  /* ---------- Clics (délégués) ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest("[data-open-search]")) return openSearch();
    const fav = t.closest("[data-fav]");
    if (fav) {
      const id = fav.dataset.fav;
      return toggleFav(id, () => document.querySelector(`[data-fav="${id}"]`)?.focus()); // garde le focus clavier après le rendu
    }
    if (t.closest(".menu-btn")) return setNav(!document.body.classList.contains("nav-open"));

    // Menu mobile : fermer en cliquant à côté ou sur un lien.
    if (document.body.classList.contains("nav-open") && (!t.closest(".sidebar") || t.closest("a"))) setNav(false);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setNav(false); });

  /* ---------- Zones de dépôt ----------
     <section data-dropzone data-title="…" data-sub="…" data-icon="…" data-accept="image/*" data-multiple>
     est rempli automatiquement (sinon, on garde le contenu écrit à la main).
     Émet "files" (detail = File[]) et "file" (detail = premier fichier) sur la zone :
     glisser-déposer (même ailleurs sur la page), choix, ou collage Ctrl+V. */
  const zones = [...document.querySelectorAll("[data-dropzone]")];
  // « image/* », « .pdf », « video/mp4 » : même règle que l'attribut accept.
  const accepts = (file, accept) =>
    !accept || accept.split(",").map((a) => a.trim().toLowerCase()).some((a) =>
      a.startsWith(".") ? file.name.toLowerCase().endsWith(a) : a.endsWith("/*") ? file.type.startsWith(a.slice(0, -1)) : file.type === a);
  zones.forEach((zone) => {
    const d = zone.dataset;
    if (d.title) {
      const many = "multiple" in d;
      zone.classList.add("is-center");
      zone.innerHTML = `
        <input type="file" hidden ${d.accept ? `accept="${esc(d.accept)}"` : ""} ${many ? "multiple" : ""}>
        <div class="dropzone-plus" aria-hidden="true">${d.icon ?? "+"}</div>
        <h1 class="dropzone-title">${esc(d.title)}</h1>
        ${d.sub ? `<p class="dropzone-sub">${esc(d.sub)}</p>` : ""}
        <div class="row">
          <button class="btn btn-light" type="button" data-pick>${many ? "Choisir des fichiers" : "Choisir un fichier"}</button>
          <span class="paste-hint">ou colle <kbd>Ctrl</kbd><kbd>V</kbd></span>
        </div>
        <span class="local-note"><span class="dot" aria-hidden="true"></span>Tes fichiers restent sur cet appareil</span>`;
    }
    const input = zone.querySelector('input[type="file"]');
    zone.emit = (list) => {
      const all = [...(list || [])];
      const files = all.filter((f) => accepts(f, input.accept));
      if (all.length && !files.length) {
        const s = document.getElementById("status");
        if (s) { s.textContent = "Ce type de fichier n'est pas pris en charge ici."; s.classList.add("is-error"); }
        return;
      }
      if (!files.length) return;
      zone.dispatchEvent(new CustomEvent("files", { detail: input.multiple ? files : files.slice(0, 1) }));
      zone.dispatchEvent(new CustomEvent("file", { detail: files[0] }));
    };
    zone.querySelector("[data-pick]")?.addEventListener("click", () => input.click());
    input.addEventListener("change", () => { zone.emit(input.files); input.value = ""; });
    zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("is-over"); });
    zone.addEventListener("dragleave", (e) => { if (!zone.contains(e.relatedTarget)) zone.classList.remove("is-over"); });
    zone.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
      zone.classList.remove("is-over");
      zone.emit(e.dataTransfer.files);
    });
  });
  if (zones.length) {
    // Un fichier lâché ailleurs sur la page va à la zone (utile quand l'espace de travail la remplace).
    window.addEventListener("dragover", (e) => e.preventDefault());
    window.addEventListener("drop", (e) => { e.preventDefault(); zones[0].emit(e.dataTransfer.files); });
    // Ctrl+V d'un fichier ou d'une capture d'écran (sauf dans un champ, et sauf zone qui gère son collage).
    document.addEventListener("paste", (e) => {
      if (zones[0].dataset.paste === "off" || e.target.closest?.("input, textarea, [contenteditable]")) return;
      if (e.clipboardData.files.length) { e.preventDefault(); zones[0].emit(e.clipboardData.files); }
    });
  }
})();
