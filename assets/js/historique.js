/* =========================================================
   Page « Historique de tournois » (historique.html).
   Chaque visiteur a le sien : tournois ajoutés à la main, et/ou lus
   en direct dans sa copie de la Google Sheet de Squink. Tout reste
   dans ce navigateur (localStorage). ?exemple montre celui d'ozer.
   ========================================================= */
(() => {
  "use strict";

  const { Sheets } = window;
  const STORE = "historique-osu";
  const EXAMPLE = "1pnJ6YK-C4XJ3lFJXSNk2pRaXFCx379QhYMcp23ZNLkQ";
  const TEMPLATE = "18UWiooGGDMMkltJGm_Td1b72MVRnQQ5ceS21w2zm16U";
  // gid des onglets « tourneys » et « players » : les mêmes dans toutes les copies du modèle.
  const TOURNEYS = 270144620;
  const PLAYERS = 1677194137;
  const root = document.getElementById("historique");
  const isExample = new URLSearchParams(location.search).has("exemple");

  /* ---------- Réglages : { sheet: id ou "", manual: [tournois] } ---------- */
  function load() {
    try { return { sheet: "", manual: [], ...JSON.parse(localStorage.getItem(STORE)) }; } catch { return { sheet: "", manual: [] }; }
  }
  let state = isExample ? { sheet: EXAMPLE, manual: [] } : load();
  let book = { tourneys: [], players: [] }; // contenu de la sheet
  let message = "";

  /** Repart de ce qui est enregistré : la page peut être ouverte dans deux onglets. */
  function update(change) {
    state = load();
    change(state);
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
      message = "";
    } catch { message = "Ton navigateur refuse d'enregistrer : ces changements seront perdus en fermant la page."; }
    render();
  }

  /* ---------- Petits outils ---------- */
  /** Crée un élément. Le texte saisi ou lu dans une sheet passe toujours par ici, jamais par innerHTML. */
  function el(tag, props, ...kids) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...kids.flat().filter((k) => k || k === 0));
    return e;
  }
  const link = (href, ...kids) => /^https?:\/\//i.test(href) && el("a", { href, target: "_blank", rel: "noopener" }, ...kids);
  const btn = (text, onclick, main) => el("button", { type: onclick ? "button" : "submit", className: main ? "btn btn-primary" : "btn", onclick: onclick || null }, text);

  /** Fenêtre au milieu de l'écran. onsubmit reçoit les champs ; une erreur levée s'affiche et la fenêtre reste ouverte. */
  function popup(title, yes, onsubmit, ...kids) {
    const error = el("p", { className: "hist-error", role: "alert" });
    const ok = btn(yes, null, true);
    const d = el("dialog", { className: "ask-dialog hist-dialog", ariaLabel: title, onclose: () => d.remove() },
      el("form", { onsubmit: async (e) => {
        e.preventDefault();
        ok.disabled = true;
        error.textContent = "";
        try {
          await onsubmit(Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()])));
          d.close();
        } catch (err) { error.textContent = err.message; }
        ok.disabled = false;
      } }, el("p", {}, title), ...kids, error, el("div", { className: "row" }, btn("Annuler", () => d.close()), ok)));
    document.body.append(d);
    d.showModal();
  }

  /* ---------- Lecture de la sheet ---------- */
  /** Lignes d'un onglet en objets { titre: valeur }. Un titre en double garde sa première colonne. */
  async function table(id, gid) {
    const [head, ...rows] = Sheets.parseCsv(await Sheets.get(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`))
      .map((row) => row.map((c) => c.trim()));
    return rows.map((row) => Object.fromEntries(row.map((c, i) => [head[i], c]).reverse()));
  }

  /** « 05/25/2024 » (mois en premier) → « 2024-05-25 ». */
  function isoDay(text) {
    const [, m, d, y] = (text || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) || [];
    return y ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : "";
  }

  async function readSheet(id) {
    let tourneys, players;
    try {
      [tourneys, players] = await Promise.all([table(id, TOURNEYS), table(id, PLAYERS)]);
    } catch (e) {
      console.error(e);
    }
    if (!tourneys || !tourneys.some((t) => "tourney name" in t) || !players.some((p) => "username" in p)) {
      throw new Error("Impossible de lire cette sheet. Vérifie qu'elle est partagée en « Tous les utilisateurs disposant du lien », et que c'est bien une copie du modèle de Squink.");
    }
    return {
      players: players.filter((p) => p.username),
      tourneys: tourneys.filter((t) => t["tourney name"]).map((t) => ({
        date: isoDay(t.date), name: t["tourney name"], team: t["team name"], format: t.format, size: t["teams of"], range: t.range, seed: t.seed,
        result: t["stage finished"], notes: t.notes, forum: t["forum post link"], sheet: t["main sheet link"], bracket: t["bracket link"],
        players: Array.from({ length: 16 }, (_, i) => t[i ? `player ${i + 1}` : "captain/solo"]).filter(Boolean),
      })),
    };
  }

  async function refresh() {
    const id = state.sheet;
    if (!id) return;
    try {
      const fresh = await readSheet(id);
      if (state.sheet !== id) return; // sheet changée ou retirée entre-temps
      book = fresh;
      message = "";
    } catch (e) { message = e.message; }
    render();
  }

  /* ---------- Coéquipiers donnés par un lien de profil ---------- */
  const PROFILES = "historique-osu-joueurs"; // { numéro: { name, rank, flag, at } }
  const DAY = 24 * 3600e3;
  let profiles = {};
  try { profiles = JSON.parse(localStorage.getItem(PROFILES)) || {}; } catch { /* redemandés */ }
  const profileId = (text) => (String(text).match(/osu\.ppy\.sh\/u(?:sers)?\/(\d+)/i) || [])[1];

  /** Pseudo et rang chez osu!track, pays chez osuworld (absent pour certains joueurs). osu! ne répond pas aux autres sites. */
  async function fetchProfile(id) {
    const get = async (url, method = "GET") => {
      const res = await fetch(url, { method, signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`${new URL(url).host} a répondu ${res.status}`);
      return res.json();
    };
    const query = `user=${id}&mode=0`;
    const country = get(`https://osuworld.octo.moe/api/users/${id}`).then((u) => u.country_id, () => "");
    const { username } = await get(`https://osutrack-api.ameo.dev/update?${query}`, "POST"); // relève le rang du jour
    const from = new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10);
    const last = (await get(`https://osutrack-api.ameo.dev/stats_history?${query}&from=${from}`)).pop();
    return { name: username, rank: last && last.pp_rank ? last.pp_rank.toLocaleString("en-US") : "", flag: await country, at: Date.now() };
  }

  /** Un profil à la fois, au plus une fois par jour. En cas d'échec, le dernier rang connu reste affiché. */
  const asked = new Set();
  async function loadProfiles() {
    for (const id of new Set(state.manual.flatMap((t) => t.players.map(profileId)).filter(Boolean))) {
      if (asked.has(id) || Date.now() - ((profiles[id] || {}).at || 0) < DAY) continue;
      asked.add(id);
      try { profiles[id] = await fetchProfile(id); } catch (e) { console.error(e); continue; }
      try { localStorage.setItem(PROFILES, JSON.stringify(profiles)); } catch { /* gardés jusqu'à la fermeture de la page */ }
      render();
    }
  }

  /* ---------- Fenêtres ---------- */
  const RESULT_NAMES = ["Upcoming", "Ongoing", "DNQ", "Group Stage", "Round of 64", "Round of 32", "Round of 16", "Quarterfinals", "Semifinals", "4th Place", "3rd Place", "2nd Place", "1st Place"];

  /** Ajout (sans t) ou modification d'un tournoi saisi à la main. */
  function editTournament(t) {
    const field = (label, name, props) => el("label", { className: "field" }, label, el("input", { name, autocomplete: "off", value: (t && t[name]) || "", ...props }));
    const choices = el("datalist", { id: "hist-results" }, RESULT_NAMES.map((value) => el("option", { value })));
    const result = field("Résultat", "result", { placeholder: "Round of 16, 3rd Place…" });
    result.querySelector("input").setAttribute("list", choices.id);
    popup(t ? "Modifier le tournoi" : "Ajouter un tournoi", t ? "Enregistrer" : "Ajouter", (f) => {
      if (!f.name) throw new Error("Donne un nom au tournoi.");
      const entry = { ...f, id: t ? t.id : crypto.randomUUID(), players: f.players.split(",").map((p) => p.trim()).filter(Boolean) };
      update((s) => { s.manual = t ? s.manual.map((x) => (x.id === t.id ? entry : x)) : [...s.manual, entry]; });
      loadProfiles();
    },
    el("div", { className: "hist-fields" },
      field("Nom du tournoi", "name", { required: true }), field("Date", "date", { type: "date" }),
      field("Ton équipe", "team"), result, choices,
      field("Format", "format", { placeholder: "4v4" }), field("Taille des équipes", "size", { placeholder: "Teams of 8" }),
      field("Rangs", "range", { placeholder: "10k - 99.9k" }), field("Seed", "seed", { inputMode: "numeric" }),
      Object.assign(field("Coéquipiers, sans toi, séparés par des virgules : pseudo, ou lien du profil osu! pour avoir le rang", "players", { placeholder: "Saumon, https://osu.ppy.sh/users/…", value: t ? t.players.join(", ") : "" }), { className: "field hist-wide" }), field("Note", "notes"),
      field("Lien du forum", "forum", { type: "url", placeholder: "https://…" }), field("Lien de la main sheet", "sheet", { type: "url", placeholder: "https://…" }),
      field("Lien du bracket", "bracket", { type: "url", placeholder: "https://…" })));
  }

  const removeTournament = (t) => popup(`Supprimer ${t.name} ?`, "Supprimer", () => update((s) => { s.manual = s.manual.filter((x) => x.id !== t.id); }));

  const importSheet = () => popup("Partir d'une Google Sheet (modèle de Squink)", "Utiliser cette sheet", async ({ url }) => {
    const id = Sheets.sheetId(url);
    if (!id) throw new Error("Ce lien ne ressemble pas à un lien Google Sheets.");
    book = await readSheet(id);
    update((s) => { s.sheet = id; });
  },
  el("label", { className: "field" }, "Lien de ta sheet", el("input", { name: "url", type: "url", required: true, autocomplete: "off", placeholder: "https://docs.google.com/spreadsheets/d/…", value: state.sheet && Sheets.sheetUrl(state.sheet) })),
  el("div", { className: "hist-help" }, "La sheet doit être une copie du ", link(Sheets.sheetUrl(TEMPLATE), "modèle de Squink"), ", partagée en « Tous les utilisateurs disposant du lien ». Elle est relue à chaque visite."));

  const removeSheet = () => popup("Ne plus utiliser ta sheet ? Elle n'est pas supprimée de Google, et les tournois ajoutés à la main restent.", "Retirer", () => {
    book = { tourneys: [], players: [] };
    update((s) => { s.sheet = ""; });
  });

  /* ---------- Affichage ---------- */
  /** Drapeau d'osu! : Windows n'affiche pas les drapeaux emoji. */
  function flag(code) {
    if (!/^[a-z]{2}$/i.test(code)) return null;
    const file = [...code.toUpperCase()].map((c) => (0x1f1a5 + c.charCodeAt(0)).toString(16)).join("-");
    return el("img", { className: "flag", src: `https://osu.ppy.sh/assets/images/flags/${file}.svg`, alt: code, title: code, width: 20, height: 14 });
  }

  const RESULTS = [[/^(1st|1re|1er|winner)( place)?$/i, "gold"], [/^(2nd|2e)( place)?$/i, "silver"], [/^(3rd|3e)( place)?$/i, "bronze"],
    [/^dnq/i, "out"], [/^(ongoing|en cours)/i, "live"], [/^(upcoming|à venir)/i, "soon"]];
  const resultOf = (t) => (RESULTS.find(([re]) => re.test(t.result)) || [])[1] || "";
  const day = (iso) => iso && new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(iso));

  function actions() {
    if (isExample) {
      return el("div", { className: "row hist-actions" }, el("span", {}, "Exemple : l'historique d'ozer, lu dans sa Google Sheet."), el("a", { className: "btn btn-primary", href: "historique.html" }, "Faire le mien"));
    }
    return el("div", { className: "row hist-actions" }, btn("Ajouter un tournoi", () => editTournament(), true),
      btn(state.sheet ? "Changer de sheet" : "Partir d'une Google Sheet (modèle de Squink)", importSheet), state.sheet && btn("Retirer la sheet", removeSheet));
  }

  function render() {
    const { players } = book;
    const me = players.length && players[0].username; // le modèle met le propriétaire de la sheet en premier
    const profileLink = (id) => `https://osu.ppy.sh/users/${id}`;
    // Joueurs connus par pseudo ; la sheet passe avant les profils demandés.
    const known = new Map([...Object.entries(profiles).map(([id, p]) => ({ username: p.name, rank: p.rank, flag: p.flag, "player link": profileLink(id) })), ...players].map((p) => [p.username, p]));
    const nameOf = (text) => {
      const id = profileId(text);
      if (!id) return text;
      const inSheet = players.find((p) => p["player id"] === id);
      if (inSheet) return inSheet.username;
      const name = (profiles[id] || {}).name || `Profil ${id}`; // pas encore lu, ou osu!track en panne
      if (!known.has(name)) known.set(name, { "player link": profileLink(id) });
      return name;
    };
    // Du plus ancien au plus récent, sans date en premier : l'affichage est inversé plus bas.
    const all = [...book.tourneys, ...state.manual.map((t) => ({ ...t, players: t.players.map(nameOf), source: t }))].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const mates = new Map();
    for (const t of all) for (const name of new Set(t.players)) if (name !== me) mates.set(name, (mates.get(name) || 0) + 1);

    const player = (name, ...more) => {
      const p = known.get(name) || {};
      return el("li", {}, link(p["player link"] || `https://osu.ppy.sh/users/@${encodeURIComponent(name)}`, flag(p.flag || ""), el("span", {}, name), ...more));
    };
    const count = (result) => all.filter((t) => resultOf(t) === result).length;
    const stat = (label, value, color) => el("div", { className: color ? `res-${color}` : "" }, el("dt", {}, label), el("dd", {}, value));
    const countries = new Set([...mates.keys()].map((name) => (known.get(name) || {}).flag).filter(Boolean));

    const card = (t, i) => el("li", { className: "hist" },
      el("p", { className: "hist-when" }, el("b", {}, `#${i + 1}`), day(t.date)),
      el("div", { className: "hist-main" },
        el("h2", {}, t.name),
        t.team && el("p", {}, t.team),
        t.players.some((name) => name !== me) && el("ul", { className: "hist-team" }, t.players.map((name) => player(name))),
        t.notes && el("p", { className: "hist-note" }, t.notes),
        el("p", { className: "hist-links" }, link(t.forum, "Forum"), link(t.sheet, "Main sheet"), link(t.bracket, "Bracket"),
          t.id && el("button", { type: "button", ariaLabel: `Modifier ${t.name}`, onclick: () => editTournament(t.source) }, "Modifier"),
          t.id && el("button", { type: "button", ariaLabel: `Supprimer ${t.name}`, onclick: () => removeTournament(t) }, "Supprimer"))),
      el("p", { className: "hist-info" }, el("span", {}, [t.format, t.size].filter(Boolean).join(" · ")), el("span", {}, t.range), t.seed && el("span", {}, `Seed ${t.seed}`)),
      el("p", { className: `hist-result res-${resultOf(t)}` }, t.result));

    root.replaceChildren(...[
      actions(),
      message && el("p", { className: "hist-error", role: "alert" }, message),
      !all.length && el("p", { className: "empty" }, "Ton historique est vide. Ajoute tes tournois un par un, ou pars d'une Google Sheet déjà remplie. ", el("a", { href: "historique.html?exemple" }, "Voir un exemple")),
      all.length && el("dl", { className: "hist-stats" },
        stat("Tournois", all.length), stat("Coéquipiers", mates.size), countries.size > 0 && stat("Pays", countries.size),
        stat("1re place", count("gold"), "gold"), stat("2e place", count("silver"), "silver"), stat("3e place", count("bronze"), "bronze")),
      all.length && el("ol", { className: "hist-list", reversed: true }, all.map(card).reverse()),
      mates.size && el("section", {}, el("h2", { className: "hist-title" }, "Coéquipiers"),
        el("ul", { className: "hist-mates" }, [...mates].sort((a, b) => b[1] - a[1]).map(([name, n]) => {
          const { rank } = known.get(name) || {};
          return player(name, el("small", {}, [rank && `#${rank.replace(/,/g, "\u202f")}`, n > 1 && `${n} tournois`].filter(Boolean).join(" · ")));
        }))),
      !isExample && el("p", { className: "hist-help" }, "Ton historique reste dans ce navigateur : personne d'autre ne le voit, et vider les données du site efface les tournois ajoutés à la main."),
    ].filter(Boolean));
  }

  if (state.sheet) root.replaceChildren(el("p", { className: "empty" }, "Lecture de la sheet…"));
  else render();
  refresh();
  loadProfiles();
  window.addEventListener("storage", (e) => {
    if (e.key !== STORE || isExample) return;
    const { sheet } = state;
    state = load();
    if (state.sheet !== sheet) book = { tourneys: [], players: [] };
    render();
    if (state.sheet !== sheet) refresh();
    loadProfiles();
  });
})();
