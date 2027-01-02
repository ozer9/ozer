/* =========================================================
   Page « Mes matchs osu! » (matchs.html).
   Lit les main sheets avec sheets.js et garde les réglages dans
   ce navigateur (localStorage) : aucun serveur, aucun compte.
   ========================================================= */
(() => {
  "use strict";

  const { Sheets } = window;
  const STORE = "matchs-osu";
  const EVERY = 15 * 60e3;
  const root = document.getElementById("matchs");
  const settings = document.getElementById("matchs-side");
  const tools = document.getElementById("matchs-tools");
  const page = root.closest("main");

  /* ---------- Réglages ---------- */
  const empty = () => ({ pseudo: "", tournaments: [], manual: [] });
  function load() {
    try { return { ...empty(), ...JSON.parse(localStorage.getItem(STORE)) }; } catch { return empty(); }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { say("Ton navigateur refuse d'enregistrer tes réglages : ils seront perdus en fermant la page.", true); }
  }
  let state = load();

  /* ---------- Petits outils ---------- */
  /** Crée un élément. Le texte des sheets passe toujours par ici, jamais par innerHTML. */
  function el(tag, props, ...kids) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...kids.flat().filter((k) => k || k === 0));
    return e;
  }
  const link = (href, text) => el("a", { href, target: "_blank", rel: "noopener" }, text);
  const warn = (text) => el("p", { className: "match-warn" }, text);
  const soft = (...kids) => el("p", { className: "match-soft" }, ...kids);
  const btn = (text, onclick, main) => el("button", { type: onclick ? "button" : "submit", className: main ? "btn btn-primary" : "btn", onclick: onclick || null }, text);
  const field = (label, props) => el("label", { className: "field" }, label, el("input", { autocomplete: "off", ...props }));
  const form = (onsubmit, ...kids) => el("form", { onsubmit: (e) => { e.preventDefault(); onsubmit(Object.fromEntries(new FormData(e.target)), e.target); } }, ...kids);
  const fold = (key, title, ...kids) => { const d = el("details", {}, el("summary", {}, title), ...kids); d.dataset.key = key; return d; };

  /** Question au milieu de l'écran : true ou false ; avec `value`, un champ à remplir : texte ou null. */
  const ask = (text, yes, value) => new Promise((answer) => {
    const input = value !== undefined && el("input", { autocomplete: "off", value });
    const d = el("dialog", { className: "ask-dialog", ariaLabel: text,
      onmousedown: (e) => { if (e.target === d) d.close(); }, // clic sur le fond
      onclose: () => { d.remove(); const ok = d.returnValue === "ok"; answer(input ? (ok ? input.value : null) : ok); } },
    el("form", { method: "dialog" }, input ? el("label", { className: "field" }, text, input) : el("p", {}, text),
      el("div", { className: "row" }, btn("Annuler", () => d.close()), Object.assign(btn(yes, null, true), { value: "ok" }))));
    page.append(d);
    d.showModal();
  });

  const date = (ms, o) => new Intl.DateTimeFormat("fr-FR", o).format(ms);
  const full = (ms) => date(ms, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const short = (ms) => date(ms, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  // Valeur d'un champ date : heure de l'appareil, comme le reste de la page.
  const toInput = (ms) => new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short" }).format(ms).replace(" ", "T");
  const myZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  function countdown(start) {
    const min = Math.round((start - Date.now()) / 60000);
    if (min <= 0) return "Commencé ou sur le point de commencer";
    const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
    return `Dans ${d ? `${d} j ${h} h` : h ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`}`;
  }

  /* ---------- Lecture des sheets ---------- */
  /** En cas d'échec, les derniers horaires connus sont conservés. */
  async function read(t) {
    try {
      const book = await Sheets.download(t.id);
      const now = Date.now();
      const res = Sheets.analyse(book.tabs, state.pseudo, { team: t.team, zone: t.zone ?? null, now, reserve: t.reserve });
      const onlyReserve = !res.teams.length && res.reserves.length;
      if (t.found && !res.matches.length && !onlyReserve) throw new Error("Ton équipe a disparu du planning. Les derniers horaires connus sont conservés.");
      // Les matchs d'une équipe où il est réserve, lus avant, ne sont pas « disparus de la sheet ».
      const ignored = t.reserve ? [] : res.reserves.map(Sheets.norm);
      const matches = Sheets.mergeMatches(t.matches.filter((m) => !ignored.includes(Sheets.norm(m.us))), res.matches, now);
      Object.assign(t, {
        rosters: Sheets.findRosters(book.tabs, matches.filter((m) => !m.lobby).flatMap((m) => [m.us, m.opp])),
        name: book.title, teams: res.teams, reserves: res.reserves, matches, pools: res.pools, found: res.matches.length, hasSchedule: res.hasSchedule, status: res.status,
        sides: res.teams.length ? [] : res.sides, guess: res.guess, okAt: now, error: null,
      });
    } catch (e) {
      t.error = e.name === "TimeoutError" ? "Google met trop de temps à répondre." : e.message;
    }
  }

  // Une lecture à la fois, dans l'ordre demandé.
  let queue = Promise.resolve(), waiting = 0, lastTry = 0;
  function refresh(list = state.tournaments) {
    if (!state.pseudo || !list.length) return queue;
    waiting++;
    lastTry = Date.now();
    queue = queue.then(async () => {
      for (const t of [...list]) {
        if (!state.tournaments.includes(t)) continue;
        say(`Lecture de ${t.name || "la sheet"}…`);
        await read(t);
        save();
        render();
      }
      waiting--;
      say(`Sheets relues à ${date(Date.now(), { hour: "2-digit", minute: "2-digit" })}, puis toutes les 15 minutes tant que la page est ouverte.`);
    });
    return queue;
  }

  /** Après un changement de pseudo, d'équipe ou de fuseau : on repart de la sheet, sans crier au reschedule. */
  function reread(t, changes) {
    const fixes = new Map(t.matches.filter((m) => m.fix !== undefined).map((m) => [m.key, m.fix]));
    Object.assign(t, changes, { matches: [], found: 0, okAt: null, error: null });
    return refresh([t]).then(() => {
      if (!("zone" in changes || "reserve" in changes)) return;
      t.matches.forEach((m) => { if (fixes.has(m.key)) setFix(m, fixes.get(m.key)); });
      save();
      render();
    });
  }

  /* ---------- Actions ---------- */
  function setFix(m, start) {
    if (m.start !== start) m.was = m.start;
    Object.assign(m, { start, fix: start, fixFrom: m.sheetStart });
  }

  function parseLocal(value) {
    const ms = new Date(value).getTime();
    if (!(ms > Date.now())) { say("Cette date est déjà passée.", true); return null; }
    return ms;
  }

  function addTournament(url, team) {
    const id = Sheets.sheetId(url);
    if (!id) return say("Ce lien ne ressemble pas à un lien Google Sheets.", true);
    if (state.tournaments.some((t) => t.id === id)) return say("Ce tournoi est déjà suivi.", true);
    state.tournaments.push({ id, team: (team || "").trim(), zone: null, matches: [], pools: {} });
    save();
    render();
    return refresh(state.tournaments.slice(-1));
  }

  function setPseudo(pseudo) {
    state.pseudo = pseudo.trim();
    state.tournaments.forEach((t) => Object.assign(t, { team: "", teams: [], reserves: [], reserve: false, picked: {}, matches: [], found: 0, okAt: null, error: null }));
    save();
    render();
    return refresh();
  }

  /* ---------- Lien vers un autre appareil ---------- */
  const encode = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const decode = (s) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
  const shareLink = () => `${location.origin}${location.pathname}#r=${encode({ p: state.pseudo, t: state.tournaments.map((t) => [t.id, t.team, t.zone, !!t.reserve]) })}`;

  async function importLink() {
    const { hash } = location;
    if (!hash.startsWith("#r=")) return;
    history.replaceState(null, "", location.pathname);
    try {
      const { p, t } = decode(hash.slice(3));
      const tournaments = t.filter(([id]) => /^[\w-]{20,}$/.test(id))
        .map(([id, team, zone, reserve]) => ({ id, reserve: reserve === true, team: String(team || ""), zone: zone === "local" || Number.isFinite(zone) ? zone : null, matches: [], pools: {} }));
      if (!state.pseudo || await ask(`Remplacer tes réglages par ceux du lien (joueur : ${p}) ?`, "Remplacer")) {
        state = { ...empty(), pseudo: String(p), tournaments };
        save();
      }
    } catch { say("Ce lien de réglages est incomplet ou abîmé.", true); }
  }

  /* ---------- Affichage ---------- */
  const status = el("p", { className: "match-status", role: "status" });
  const alertBox = el("div", { role: "alert" });
  const list = el("div", { className: "match-list" });
  function say(text, bad) {
    status.textContent = bad ? "" : text;
    alertBox.replaceChildren(...(bad ? [warn(text)] : []));
    if (bad) alertBox.scrollIntoView({ block: "center" });
  }

  /* ---------- Images des maps ---------- */
  // La sheet donne le numéro de la map, osu! range ses images par numéro de set : osu.direct fait le lien.
  // Chaque numéro trouvé est gardé, il ne change jamais.
  const COVERS = "matchs-osu-sets";
  let sets = {};
  try { sets = JSON.parse(localStorage.getItem(COVERS)) || {}; } catch { /* images redemandées */ }
  const wanted = new Set();
  let fetching = false;

  function showCover(box) {
    const set = sets[box.dataset.map];
    if (!set || box.firstChild) return;
    box.append(el("img", { src: `https://assets.ppy.sh/beatmaps/${set}/covers/list.jpg`, alt: "", loading: "lazy", onerror: (e) => e.target.remove() }));
  }

  /** Appelé à l'ouverture d'un mappool. Après une vingtaine de demandes, osu.direct bloque 10 s : on attend puis on reprend. Deux échecs de suite : on réessaiera à la prochaine ouverture. */
  async function loadCovers(pool) {
    pool.querySelectorAll("[data-map]").forEach((box) => { if (!sets[box.dataset.map]) wanted.add(box.dataset.map); });
    if (fetching) return;
    fetching = true;
    let failed = false;
    for (const id of wanted) {
      wanted.delete(id);
      if (!page.querySelector(`details[open] [data-map="${id}"]`)) continue; // mappool refermé ou changé entre-temps
      let pause = 250;
      try {
        const res = await fetch(`https://osu.direct/api/v2/b/${id}`, { signal: AbortSignal.timeout(10000) });
        if (res.status === 429) throw new Error("Trop de demandes");
        failed = false;
        const set = res.ok && (await res.json()).beatmapset_id;
        if (Number.isInteger(set)) {
          sets[id] = set;
          try { localStorage.setItem(COVERS, JSON.stringify(sets)); } catch { /* gardé jusqu'à la fermeture de la page */ }
          page.querySelectorAll(`[data-map="${id}"]`).forEach(showCover);
        }
      } catch { // refus (souvent vu comme une panne réseau par le navigateur) ou panne
        if (failed) { wanted.clear(); break; }
        failed = true;
        wanted.add(id); // repassera en dernier
        pause = 12000;
      }
      await new Promise((r) => setTimeout(r, pause));
    }
    fetching = false;
  }

  /* ---------- Équipes ---------- */
  const PLAYERS = "matchs-osu-joueurs"; // numéros de profil déjà trouvés
  let profiles = {};
  try { profiles = JSON.parse(localStorage.getItem(PLAYERS)) || {}; } catch { /* redemandés */ }

  function showAvatar(box) {
    const id = profiles[box.dataset.player];
    if (!id) return;
    box.href = `https://osu.ppy.sh/users/${id}`;
    const face = box.querySelector(".match-face");
    if (!face.firstChild) face.append(el("img", { src: `https://a.ppy.sh/${id}`, alt: "", loading: "lazy", onerror: (e) => e.target.remove() }));
  }

  /** À l'ouverture : les liens des profils sont dans la version web de la sheet. Sans réponse, les noms restent sans photo. */
  async function loadProfiles(t, rosters) {
    const gids = new Set(rosters.filter((r) => r.players.some(([name]) => !profiles[Sheets.norm(name)])).map((r) => r.gid));
    for (const gid of gids) {
      try { Object.assign(profiles, await Sheets.playerIds(t.id, gid)); } catch { continue; }
      try { localStorage.setItem(PLAYERS, JSON.stringify(profiles)); } catch { /* gardés jusqu'à la fermeture de la page */ }
    }
    page.querySelectorAll("[data-player]").forEach(showAvatar);
  }

  function teamBox(name, color, roster) {
    const player = ([pseudo, rank, role]) => {
      const a = link(`https://osu.ppy.sh/users/@${encodeURIComponent(pseudo)}`, "");
      a.append(el("span", { className: "match-face" }), el("span", {}, el("b", {}, pseudo),
        el("small", {}, [rank && `#${rank.toLocaleString("fr-FR")}`, role === "c" && "capitaine"].filter(Boolean).join(" · "))));
      a.dataset.player = Sheets.norm(pseudo);
      showAvatar(a);
      return el("li", {}, a);
    };
    const main = roster && roster.players.filter((p) => p[2] !== "r"), bench = roster && roster.players.filter((p) => p[2] === "r");
    return el("section", { className: `match-team match-${color}` },
      el("h3", {}, name),
      soft([color === "red" ? "Équipe rouge" : "Équipe bleue", roster && roster.seed && `seed ${roster.seed}`].filter(Boolean).join(" · ")),
      roster ? el("ul", {}, main.map(player)) : soft("Joueurs pas trouvés dans la sheet."),
      bench && bench.length > 0 && [soft("Réserves"), el("ul", {}, bench.map(player))]);
  }

  /** Les deux équipes du match, rouge à gauche. Rien si la sheet ne liste les joueurs d'aucune des deux (tournoi 1v1…). */
  function teamsFold(key, t, m) {
    const roster = (name) => (t.rosters || {})[Sheets.norm(name)];
    const sides = m.red ? [m.us, m.opp] : [m.opp, m.us];
    const rosters = sides.map(roster).filter(Boolean);
    if (m.lobby || !rosters.length) return null;
    const d = fold(`teams${key}`, "Équipes", el("div", { className: "match-teams" }, teamBox(sides[0], "red", roster(sides[0])), teamBox(sides[1], "blue", roster(sides[1]))));
    d.addEventListener("toggle", () => { if (d.open) loadProfiles(t, rosters); });
    return d;
  }

  /** Numéro de la map, copié d'un clic. */
  function copyId(id) {
    const b = el("button", { type: "button", className: "match-id", title: "Copier l'ID de la map", onclick: async () => {
      try { await navigator.clipboard.writeText(id); } catch { prompt("Copie cet ID :", id); return; }
      b.textContent = "Copié";
      setTimeout(() => { b.textContent = id; }, 1200);
    } }, id);
    return b;
  }

  /** Mappool d'un round. Le visiteur peut en choisir un autre (division qui joue avec un pool de retard…) : le choix vaut pour tout ce round. */
  function poolList(key, t, round) {
    const rounds = Object.keys(t.pools);
    if (!rounds.length) return soft("Mappool pas encore trouvé dans la sheet.");
    const picked = (t.picked || {})[round];
    const shown = t.pools[picked] ? picked : round;
    const pool = t.pools[shown];
    const name = (r) => (r ? Sheets.roundName(r) : "à choisir");
    const pick = el("select", { onchange: () => {
      t.picked = { ...t.picked, [round]: pick.value };
      save();
      render();
      page.querySelector(`[data-key="${CSS.escape(`pool${key}`)}"] select`).focus({ preventScroll: true });
    } },
    !t.pools[round] && el("option", { value: "" }, round ? `${name(round)} (pas encore dans la sheet)` : "Choisis…"),
    rounds.map((r) => el("option", { value: r }, `${name(r)} (${t.pools[r].maps.length} maps${t.pools[r].bo ? `, BO${t.pools[r].bo}` : ""})`)));
    pick.value = pool ? shown : "";
    const d = fold(`pool${key}`, `Mappool : ${name(shown)}${pool || !round ? "" : " (pas encore publié)"}`,
      (rounds.length > 1 || !pool) && el("label", { className: "field" }, "Pool à afficher", pick),
      pool && el("ul", { className: "match-maps" }, pool.maps.map(([slot, title, sr, id]) => {
        const box = el("span", { className: "match-cover" });
        box.dataset.map = id;
        showCover(box);
        return el("li", {}, box, el("b", {}, slot), copyId(id), link(`https://osu.ppy.sh/b/${id}`, title || id), el("span", {}, sr));
      })));
    d.addEventListener("toggle", () => { if (d.open) loadCovers(d); });
    return d;
  }

  function matchCard(m, t, isNext) {
    const key = (t ? t.id : "manual") + m.key;
    const dated = m.start !== null;
    const done = () => { save(); render(); };
    const count = dated && el("p", { className: "match-count" }, countdown(m.start));
    if (count) count.dataset.start = m.start;
    return el("article", { className: `match${isNext ? " match-next" : ""}` },
      el("div", { className: "match-split" }, el("div", {},
        el("p", { className: "match-soft" }, [t ? t.name : m.tour, m.title, m.id].filter(Boolean).join(" · ")),
        el("h2", {}, m.lobby ? `${m.us} : ${m.opp}` : `${m.us} vs ${m.opp}`),
        el("p", { className: "match-when" }, dated ? full(m.start) : `Horaire à venir${m.raw ? ` (la sheet indique « ${m.raw} »)` : ""}`)),
      count),
      typeof m.was === "number" && m.was !== m.start && warn(`Reschedule : c'était ${short(m.was)}.`),
      m.fix !== undefined && soft(`Horaire corrigé par toi. La sheet indique ${m.sheetStart === null ? "un horaire à venir" : short(m.sheetStart)}.`),
      m.missing && warn("Ce match n'est plus dans la sheet. Vérifie s'il a été déplacé."),
      m.warn && warn(m.warn),
      m.guess && warn("La sheet ne précise pas son fuseau horaire : UTC supposé. Si c'est faux, règle-le dans « Tournois suivis »."),
      t && el("div", { className: "match-split" }, el("div", {},
        el("p", {}, `Arbitre : ${m.ref || "pas encore indiqué"}`),
        m.stream && el("p", {}, `Stream : ${m.stream}`),
        m.cast && el("p", {}, `Casters : ${m.cast}`)),
      el("p", { className: "chips" },
        m.mp && Object.assign(link(m.mp, "Lobby du match ↗"), { className: "chip" }),
        Object.assign(link(Sheets.sheetUrl(t.id, m.gid), "Ouvrir la sheet ↗"), { className: "chip" }))),
      t && teamsFold(key, t, m),
      t && poolList(key, t, m.round),
      fold(`fix${key}`, "Corriger l'horaire",
        form(({ when }) => {
          const start = parseLocal(when);
          if (start === null) return;
          if (t) setFix(m, start); else { if (m.start !== start) m.was = m.start; m.start = start; }
          done();
        },
        field("Nouvel horaire, à ton heure", { name: "when", type: "datetime-local", required: true, value: dated ? toInput(m.start) : "" }),
        el("div", { className: "row" }, btn("Enregistrer l'horaire", null, true),
          m.fix !== undefined && btn("Revenir à l'horaire de la sheet", () => { m.start = m.sheetStart; delete m.fix; delete m.fixFrom; delete m.was; done(); }),
          !t && btn("Supprimer ce match", async () => { if (await ask("Supprimer ce match ?", "Supprimer")) { state.manual = state.manual.filter((x) => x !== m); done(); } })))));
  }

  function zoneSelect(t) {
    const s = el("select", { onchange: () => reread(t, { zone: s.value === "" ? null : s.value === "local" ? "local" : +s.value }) },
      el("option", { value: "" }, "Automatique (UTC par défaut)"),
      el("option", { value: "local" }, `Mon heure (${myZone})`),
      Array.from({ length: 26 }, (_, i) => i - 11).map((h) => el("option", { value: h * 60 }, `UTC${h < 0 ? "−" : "+"}${Math.abs(h)}`)));
    s.value = t.zone ?? "";
    return el("label", { className: "field" }, "Fuseau horaire de la sheet", s);
  }

  function teamPicker(t) {
    if (!t.sides || !t.sides.length) {
      return form(({ team }) => reread(t, { team: team.trim() }), field("Nom exact de ton équipe", { name: "team", required: true }), btn("Valider l'équipe", null, true));
    }
    const s = el("select", { name: "team", required: true }, el("option", { value: "" }, "Choisis…"), t.sides.map((n) => el("option", { value: n, selected: n === t.guess }, n)));
    return form(({ team }) => reread(t, { team }), el("label", { className: "field" }, "Ton équipe dans ce tournoi", s), btn("Valider l'équipe", null, true));
  }

  const STATES = {
    in: "Toujours en lice : ton prochain match n'est pas encore planifié.",
    lower: "Une défaite, mais ce tournoi a un repêchage : tu es sans doute encore en lice. Ton prochain match n'est pas encore planifié.",
    out: "Éliminé de ce tournoi.",
    final: "Tu as joué le dernier round de ce tournoi.",
    new: "Ton équipe n'est pas encore dans le planning.",
    noscore: "Ton dernier match est passé, mais son résultat n'est pas encore dans la sheet.",
    lost: "Pas de prochain match planifié. La sheet ne dit pas si ta défaite t'élimine.",
    quiet: "Pas d'autre match pour ton équipe dans la sheet pour le moment.",
    waiting: "Ton prochain match n'est pas encore dans la sheet.",
  };

  /** Stade du tournoi et situation de l'équipe. */
  function statusLines({ status: s, matches }) {
    if (!s) return [];
    const last = !matches.length && s.last;
    return [
      s.stage && el("p", { className: "match-stage" }, `Stade : ${[s.stage, s.division].filter(Boolean).join(" · ")}`),
      !matches.length && STATES[s.state] && el("p", {}, STATES[s.state]),
      last && soft(`Dernier match : ${last.title}${last.score ? `, ${last.score[0] > last.score[1] ? "victoire" : "défaite"} ${last.score.join(" à ")}` : ""}${last.opp ? ` contre ${last.opp}` : ""}.`),
    ];
  }

  /** Mappool du stade en cours, tant que l'équipe n'est pas éliminée. */
  function stagePool(t) {
    const s = t.status;
    if (!s || !s.round || s.state === "out") return null;
    return poolList(`stage${t.id}`, t, s.round);
  }

  function tournamentCard(t) {
    const known = t.teams && t.teams.length > 0;
    const reserves = t.reserves || [];
    const names = reserves.join(", ");
    return el("div", { className: "match" },
      el("p", {}, link(Sheets.sheetUrl(t.id), t.name || "Sheet en attente de lecture")),
      known && soft(t.teams.join(", ")),
      t.error && t.okAt && soft(`Dernière lecture réussie : ${short(t.okAt)}`),
      t.error && warn(t.error),
      t.okAt && !t.hasSchedule && soft("Pas encore de planning reconnu dans cette sheet. Tu peux ajouter tes matchs à la main."),
      t.okAt && !known && reserves.length > 0 && el("p", {}, `${state.pseudo} est seulement réserve chez ${names} : ses matchs ne sont pas suivis.`),
      t.okAt && !known && reserves.length > 0 && btn("Suivre quand même", () => reread(t, { reserve: true })),
      t.okAt && !known && !reserves.length && warn(t.guess ? `Ton équipe est peut-être « ${t.guess} ». Vérifie et valide.` : `L'équipe de « ${state.pseudo} » n'a pas été trouvée dans cette sheet.`),
      t.okAt && !known && !reserves.length && teamPicker(t),
      ...(t.okAt && known && t.hasSchedule ? [...statusLines(t), stagePool(t)] : []),
      fold(`zone${t.id}`, "Réglages de ce tournoi", zoneSelect(t),
        known && reserves.length > 0 && el("label", { className: "check" }, el("input", { type: "checkbox", checked: !!t.reserve, onchange: (e) => reread(t, { reserve: e.target.checked }) }), `Suivre aussi ${names} (réserve)`),
        el("div", { className: "row" }, (known || reserves.length > 0) && btn("Changer d'équipe", async () => {
          const team = await ask("Nom exact de ton équipe dans la sheet (vide : recherche automatique)", "Changer", t.teams[0] || reserves[0]);
          if (team !== null) reread(t, { team: team.trim(), picked: {} });
        }), btn("Ne plus suivre", async () => {
          if (!await ask(`Ne plus suivre ${t.name || "ce tournoi"} ?`, "Ne plus suivre")) return;
          state.tournaments = state.tournaments.filter((x) => x !== t);
          save();
          render();
        }))));
  }

  function renderWelcome() {
    list.replaceChildren(el("section", { className: "match" }, form(({ pseudo, url }) => {
      if (!Sheets.sheetId(url)) return say("Ce lien ne ressemble pas à un lien Google Sheets.", true);
      state.pseudo = pseudo.trim();
      addTournament(url);
    },
    field("Ton pseudo osu!", { name: "pseudo", required: true, pattern: ".*\\S.*" }),
    field("Lien de la main sheet d'un tournoi", { name: "url", type: "url", required: true, placeholder: "https://docs.google.com/spreadsheets/d/…" }),
    btn("Voir mes matchs", null, true)),
    soft("Pas de compte ni de connexion osu!. Tes réglages restent dans ce navigateur, et les sheets sont lues directement chez Google. Les images des maps viennent d'osu!, avec l'aide d'osu.direct.")));
    settings.replaceChildren();
    tools.replaceChildren();
    settings.hidden = tools.hidden = true;
    page.classList.remove("with-side");
  }

  /** Onglet de la barre d'options ; `name` : en ouvrir un referme l'autre. */
  const tool = (key, title, ...kids) => Object.assign(fold(key, title, el("div", { className: "tool-panel" }, ...kids)), { name: "outils" });

  function render() {
    if (!state.pseudo) return renderWelcome();
    settings.hidden = tools.hidden = false;
    page.classList.add("with-side");
    const open = new Set([...page.querySelectorAll("details[open]")].map((d) => d.dataset.key));
    const now = Date.now();
    state.manual = state.manual.filter((m) => Sheets.isLive(m, now));
    const matches = [...state.tournaments.flatMap((t) => t.matches.map((m) => [m, t])), ...state.manual.map((m) => [m, null])]
      .filter(([m]) => Sheets.isLive(m, now))
      .sort(([a], [b]) => (a.start === null) - (b.start === null) || a.start - b.start);
    const next = matches.findIndex(([m]) => m.start !== null);
    const late = state.tournaments.filter((t) => t.error && t.matches.length);
    list.replaceChildren(
      ...state.tournaments.filter((t) => t.okAt && !t.teams.length && !(t.reserves || []).length).map((t) => warn(`${t.name} : choisis ton équipe dans « Tournois suivis ».`)),
      ...(late.length ? [warn(`Horaires peut-être périmés pour : ${late.map((t) => t.name).join(", ")}.`)] : []),
      ...(matches.length ? matches.map(([m, t], i) => matchCard(m, t, i === next)) : [el("p", { className: "empty" }, "Aucun match à venir pour le moment.")]));

    settings.replaceChildren(
      el("p", { className: "eyebrow" }, "// suivi"),
      el("h2", {}, "Tournois suivis"),
      el("div", { className: "match-tours" }, state.tournaments.map(tournamentCard)));

    tools.replaceChildren(
      tool("addT", "Ajouter un tournoi", form(({ url }) => addTournament(url),
          field("Lien de la main sheet", { name: "url", type: "url", required: true, placeholder: "https://docs.google.com/spreadsheets/d/…" }),
          btn("Ajouter le tournoi", null, true))),
      tool("addM", "Ajouter un match à la main", form((f) => {
          const start = parseLocal(f.when);
          if (start === null) return;
          state.manual.push({ key: String(Date.now()), tour: f.tour.trim() || "Match ajouté à la main", us: f.us.trim() || state.pseudo, opp: f.opp.trim(), title: f.round.trim(), start });
          save();
          render();
          say("Match ajouté.");
        },
        field("Tournoi", { name: "tour" }), field("Ton équipe", { name: "us" }), field("Adversaire", { name: "opp", required: true }),
        field("Round", { name: "round" }), field("Date et heure, à ton heure", { name: "when", type: "datetime-local", required: true }),
        btn("Ajouter le match", null, true))),
      tool("me", `Joueur : ${state.pseudo}`, form(({ pseudo }) => setPseudo(pseudo),
          field("Pseudo osu!", { name: "pseudo", required: true, pattern: ".*\\S.*", value: state.pseudo }), btn("Changer de pseudo", null, true))),
      tool("share", "Ouvrir sur un autre appareil",
          soft("Ce lien contient ton pseudo et tes tournois, pas tes corrections ni les matchs ajoutés à la main."),
          btn("Copier le lien", async () => {
            try { await navigator.clipboard.writeText(shareLink()); say("Lien copié."); } catch { prompt("Copie ce lien :", shareLink()); }
          })));
    page.querySelectorAll("details").forEach((d) => { d.open = open.has(d.dataset.key); });
  }

  /* ---------- Démarrage ---------- */
  root.append(el("div", { className: "match-bar" }, status, btn("Actualiser", () => { if (!waiting) refresh(); }, true)), alertBox, list);
  render();
  importLink().then(() => { render(); refresh(); });

  // Ne pas redessiner la page pendant une saisie ou une question.
  const typing = () => page.querySelector(".ask-dialog") || page.contains(document.activeElement) && /^(INPUT|SELECT)$/.test(document.activeElement.tagName);
  const poll = () => {
    if (!document.hidden && !typing() && !waiting && Date.now() - lastTry > EVERY) refresh();
  };
  setInterval(poll, 60e3);
  document.addEventListener("visibilitychange", poll);
  setInterval(() => root.querySelectorAll("[data-start]").forEach((c) => { c.textContent = countdown(+c.dataset.start); }), 15e3);
  // Page ouverte dans deux onglets : reprendre les derniers réglages enregistrés.
  window.addEventListener("storage", (e) => { if (e.key === STORE && !waiting && !typing()) { state = load(); render(); } });
  window.addEventListener("hashchange", () => importLink().then(() => { render(); refresh(); }));
})();
