/* =========================================================
   Lecture des main sheets osu! (Google Sheets publiques), sans serveur.
   Chaque tournoi a sa mise en page : on repère les colonnes par
   leurs titres (plusieurs langues), jamais par leur position.
   Utilisé par matchs.js. Ne connaît ni la page ni le stockage.
   ========================================================= */
(() => {
  "use strict";

  const HOUR = 3600e3;
  const PAST_AFTER = 3 * HOUR; // sans score, un match est considéré comme joué après ce délai

  const clean = (s) => String(s).replace(/\s+/g, " ").trim();
  const norm = (s) => clean(s).toLowerCase();
  const filled = (row, from = 0, to = row.length) => row.slice(from, to).map(clean).filter(Boolean);

  /* ---------- Téléchargement ---------- */
  const SHEETS = "https://docs.google.com/spreadsheets/d/";
  const sheetUrl = (id, gid) => `${SHEETS}${id}/edit${gid === undefined ? "" : `#gid=${gid}`}`;
  const sheetId = (url) => (String(url).match(/\/d\/([\w-]{20,})/) || [])[1] || null;
  // Onglets sans horaires, équipes ni mappools : inutile de les télécharger.
  const SKIP_TAB = /result|résultat|resultado|stat|leaderboard|staff|rules?\b|form responses|free agents?|bws|calculator/i;

  async function get(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000), cache: "no-store" });
    if (!res.ok) throw new Error(`Google a répondu ${res.status}`);
    return res.text();
  }

  function parseCsv(text) {
    const rows = [[]];
    let cell = "", quoted = false;
    const endCell = () => { rows[rows.length - 1].push(cell); cell = ""; };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === ",") endCell();
      else if (c === "\n") { endCell(); rows.push([]); }
      else if (c !== "\r") cell += c;
    }
    endCell();
    return rows;
  }

  /** La liste des onglets vient de la vue publique de la sheet (format non documenté par Google). */
  function parseTabs(html) {
    const text = (s) => JSON.parse(`"${s.replace(/\\x([0-9a-f]{2})/gi, "\\u00$1").replace(/\\(['/])/g, "$1")}"`);
    const tabs = [...html.matchAll(/items\.push\(\{name: "((?:[^"\\]|\\.)*)", pageUrl: "[^"]*?gid(?:=|\\x3d)(\d+)/g)]
      .map((m) => ({ name: text(m[1]), gid: +m[2] }));
    const el = document.createElement("textarea"); // décode &amp; et compagnie, sans exécuter de HTML
    el.innerHTML = (html.match(/<title>([^<]*)/) || [])[1] || "";
    return { title: clean(el.value).replace(/ - Google \S+$/, "").replace(/\s*[-|·]*\s*main ?sheet\s*$/i, "").trim(), tabs };
  }

  async function download(id) {
    let book;
    try {
      book = parseTabs(await get(`${SHEETS}${id}/htmlview`));
    } catch (e) {
      throw new Error("Impossible d'ouvrir cette sheet. Vérifie ta connexion, et que la sheet est bien publique.");
    }
    const queue = book.tabs.filter((t) => !SKIP_TAB.test(t.name));
    if (!queue.length) throw new Error("Aucun onglet lisible dans cette sheet.");
    const tabs = [...queue];
    // 6 à la fois : rapide sans se faire bloquer par Google. Un seul échec annule la lecture (planning incomplet).
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let t; (t = queue.shift());) t.rows = parseCsv(await get(`${SHEETS}${id}/export?format=csv&gid=${t.gid}`));
    }));
    return { title: book.title, tabs };
  }

  /* ---------- Rounds ---------- */
  const ROUND_NAMES = { GF: "Grande finale", F: "Finale", SF: "Demi-finale", QF: "Quart de finale", GS: "Phase de groupes", Q: "Qualifications" };
  const roundName = (code) => ROUND_NAMES[code] || code.replace(/^RO/, "Round of ");

  function roundOf(text) {
    const s = clean(text);
    if (!s || s.length > 60) return null;
    if (/grand ?finals?|^gf\W?\d*$/i.test(s)) return "GF";
    if (/semi|^sf\W?\d*$/i.test(s)) return "SF";
    if (/quarter|^qf\W?\d*$/i.test(s)) return "QF";
    const ro = s.match(/\b(?:round of|ro) ?(\d+)/i);
    if (ro) return ro[1] === "8" ? "QF" : ro[1] === "4" ? "SF" : `RO${ro[1]}`;
    if (/qualif|\bquals?\b/i.test(s)) return "Q";
    if (/\bgroups?\b/i.test(s)) return "GS";
    if (/\bfinals?\b|^f$/i.test(s)) return "F";
    return null;
  }

  /* ---------- En-têtes de planning ---------- */
  const ROLES = {
    date: /\bdate\b|^data\b|datum|fecha|日期|^ngày|^scheduled match$/i,
    time: /^(start(ing)? )?time\b|^hora\b|^zeit|^uhrzeit|^godz|^heure|時間|时间|^utc|^giờ/i,
    ref: /^(ref|arbit|sędzia|schiri|裁判)|─ ?referee/i,
    stream: /^(stream|直播)/i,
    cast: /^(cast|comm|koment|coment|賽評)/i,
    mp: /^mp\b|^(mp|match|lobby)[ _]?(link|history)|^link mp/i,
    score: /^(scores?|results?|points|scheduled match|wynik|placar|resultado|分數|比分)\b|^(分數|比分)/i,
    round: /^(stage|round|phase|etapa|輪次)$|\/ round$/i,
  };
  const SIDE = /^(?:p\d+|(?:team|player|equipo|jugador|jogador|gracz|dru[żz]yna|[ée]quipe|joueur|隊伍|队伍|команда|игрок) ?#?(?:red|blue|rot|blau|rouge|bleu|[a-h]|\d+)|(?:red|blue)(?: (?:team|player))?|.+ \/ team (?:red|blue))$/i;
  const ID = /^((match|lobby)( ?id| ?#)?|id|#|編號|no\.?)$|\/ match$/i;

  /** Un titre couvre sa colonne et les suivantes, jusqu'au prochain titre (cellules fusionnées). */
  function span(row, i) {
    const next = row.findIndex((c, j) => j > i && c);
    return [i, next < 0 ? row.length : next];
  }

  function parseHeader(raw) {
    const row = raw.map(clean);
    const at = (re) => row.findIndex((c) => re.test(c));
    const h = { sides: [] };
    Object.keys(ROLES).forEach((role) => { const i = at(ROLES[role]); if (i >= 0) h[role] = span(row, i); });
    if (!h.date && !h.time) return null;
    // Plusieurs fuseaux côte à côte : prendre la colonne UTC.
    const utc = row.findIndex((c) => ROLES.time.test(c) && /UTC\s*[±+-]?\s*0?\)?$/i.test(c));
    if (utc >= 0) h.time = span(row, utc);

    // Un titre décoratif collé à gauche (« ⬢ », « |။|| ») fait partie de la colonne de l'équipe.
    const decor = (c) => c && !/[\p{L}\p{N}#]/u.test(c);
    h.sides = row.map((c, i) => (SIDE.test(c) ? [decor(row[i - 1]) ? i - 1 : i, span(row, i)[1]] : null)).filter(Boolean);
    const ids = row.map((c, i) => (ID.test(c) ? i : -1)).filter((i) => i >= 0);
    const id = ids.find((i) => !/^#$/.test(row[i])) ?? ids[0];
    if (id !== undefined) h.id = span(row, id);
    // « Match » sur plusieurs colonnes : « Joueur A | 5 | : | 0 | Joueur B ».
    const both = row.findIndex((c, i) => /^match$/i.test(c) && i !== id);
    if (!h.sides.length && both >= 0 && span(row, both)[1] - both > 2) h.versus = span(row, both);
    if (h.sides.length < 2 && !h.versus && !h.ref && !h.mp) return null;
    h.lobby = h.sides.length !== 2 && !h.versus;
    h.zone = [h.date, h.time].filter(Boolean).map((s) => row[s[0]]).join(" ");
    h.label = filled(row, 0, h.id ? h.id[0] : 0).find(roundOf) || "";
    return h;
  }

  /* ---------- Dates ---------- */
  // Anglais, français, allemand, espagnol, portugais, italien, polonais.
  const MONTHS = ["jan|ene|sty|gen", "feb|f[ée]v|lut", "mar|m[äa]r", "apr|avr|abr|kwi", "may|mai|maj|mag", "jun|juin|cze|giu", "jul|juil|lip|lug",
    "aug|ao[uû]|ago|sie", "sep|set|wrz", "oct|okt|out|ott|pa[źz]", "nov|lis", "dec|d[ée]c|dez|dic|gru"].map((m) => new RegExp(`(?:^|[^a-zà-ž])(?:${m})`, "i"));
  const DAYS = ["sun|dim|dom|so\\b|niedz|週日|周日", "mon|lun|mo\\b|seg|pon|週一|周一", "tue|mar|di\\b|ter\\b|wt|週二|周二", "wed|mer|mi[ée]|mi\\b|qua|[śs]r|週三|周三",
    "thu|jeu|jue|do\\b|qui|czw|週四|周四", "fri|ven|vie|fr\\b|sex|pt|pi[ąa]t|週五|周五", "sat|sam|s[áa]b|sa\\b|sob|週六|周六"].map((d) => new RegExp(`(?:^|[^a-zà-ž])(?:${d})`, "i"));
  // Abréviations courantes, en heures. L'heure d'été a sa propre abréviation (CEST, EDT…).
  const ZONES = { CET: 1, CEST: 2, MEZ: 1, MESZ: 2, BST: 1, WEST: 1, EET: 2, EEST: 3, MSK: 3, IST: 5.5, WIB: 7, ICT: 7, PHT: 8, PHST: 8, SGT: 8, MYT: 8, HKT: 8, JST: 9, KST: 9,
    AEST: 10, AEDT: 11, BRT: -3, ART: -3, EDT: -4, EST: -5, CDT: -5, CST: -6, MDT: -6, MST: -7, PDT: -7, PST: -8 };

  /** Décalage en minutes écrit dans un texte, sinon null. */
  function zoneOf(text) {
    const utc = text.match(/(?:UTC|GMT)(?:\s*([±+-])\s*(\d{1,2})(?::?(\d{2}))?)?/i);
    if (utc) return utc[1] ? (utc[1] === "-" ? -1 : 1) * (+utc[2] * 60 + +(utc[3] || 0)) : 0;
    const abbr = (text.match(/\b[A-Z]{3,4}\b/g) || []).find((z) => z in ZONES);
    return abbr ? ZONES[abbr] * 60 : null;
  }

  function splitWhen(text) {
    const time = text.match(/(\d{1,2})\s?[:h]\s?(\d{2})(?::\d{2})?\s*([ap]m\b)?/i) || text.match(/(\d{1,2})()()\s*UTC/i);
    return { time, date: time ? text.replace(time[0], " ").replace(/\([^)]*UTC[^)]*\)/i, " ") : text };
  }

  const NUMERIC = /(?:^|[^\d])(\d{1,2})[-\/.](\d{1,2})(?![-\/.]?\d)|(?:^|[^\d])(\d{1,2})[-\/.](\d{1,2})[-\/.](?:20)?\d\d(?!\d)/;

  /** Lit une date sans la situer : options [mois, jour] possibles, année écrite, jour de la semaine s'il est net. */
  function parseDay(date, order) {
    const iso = date.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
    const cjk = date.match(/(\d{1,2})\s*月\s*(\d{1,2})/);
    const num = date.match(NUMERIC);
    const day = date.match(/(?:^|[^\d])(\d{1,2})(?!\d)/);
    const month = MONTHS.findIndex((re) => re.test(date));
    let options = [];
    if (iso) options = [[+iso[2], +iso[3]]];
    else if (cjk) options = [[+cjk[1], +cjk[2]]];
    else if (num) {
      const [a, b] = [+(num[1] || num[3]), +(num[2] || num[4])];
      options = order === "dm" ? [[b, a]] : order === "md" ? [[a, b]] : a === b ? [[a, b]] : [[b, a], [a, b]];
    } else if (month >= 0 && day) options = [[month + 1, +day[1]]];
    options = options.filter(([m, d]) => m >= 1 && m <= 12 && d >= 1 && d <= 31);
    // Un nom de mois peut ressembler à un jour (« mar » = mardi ou mars) : on ne garde que les cas nets.
    const days = DAYS.map((re, i) => (re.test(date) ? i : -1)).filter((i) => i >= 0);
    const weekday = days.length === 1 && !(month === 2 && days[0] === 2) ? days[0] : null;
    return { options, weekday, year: +(date.match(/\b20\d\d\b/) || [])[0] || null };
  }

  /** Sans année dans la sheet : la plus proche d'aujourd'hui, décalée de `shift` pour les vieux tournois. */
  function nearestYear([m, d], now, shift = 0) {
    const y = new Date(now).getUTCFullYear();
    return [y - 1, y, y + 1].sort((a, b) => Math.abs(Date.UTC(a, m - 1, d) - now) - Math.abs(Date.UTC(b, m - 1, d) - now))[0] + shift;
  }
  const weekdayOf = (y, [m, d]) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();

  /**
   * 25/07 ou 07/25 ? Tournoi de cette année ou d'une année passée ? Une date seule ne le dit pas toujours,
   * mais toutes les dates de la sheet ensemble, avec leurs jours de la semaine, oui.
   */
  function dateStyle(texts, now) {
    const dates = texts.map((t) => splitWhen(t).date);
    const fits = (order) => dates.every((d) => !NUMERIC.test(d) || parseDay(d, order).options.length);
    const count = (order, shift) => dates.filter((d) => {
      const { options: [o], weekday, year } = parseDay(d, order);
      return o && weekday !== null && !year && weekdayOf(nearestYear(o, now, shift), o) === weekday;
    }).length;
    const orders = ["dm", "md"].filter(fits);
    const tries = (orders.length ? orders : ["dm", "md"]).flatMap((order) => [0, -1, -2].map((shift) => ({ order, shift, n: count(order, shift) })));
    const best = tries.reduce((a, b) => (b.n > a.n ? b : a));
    const tie = orders.length !== 1 && tries.some((t) => t.order !== best.order && t.n === best.n);
    return { order: tie ? null : best.order, shift: best.shift };
  }

  /**
   * Renvoie start = null plutôt que de deviner une date incomplète ou ambiguë.
   * style : voir dateStyle. zone : minutes, "local" (fuseau du visiteur) ou null (inconnu : UTC supposé, signalé par guess).
   */
  function parseWhen(text, zone, { order = null, shift = 0 }, now) {
    const { time, date } = splitWhen(text);
    const { options, weekday, year } = parseDay(date, order);
    if (!time || !options.length) return { start: null };

    let hour = +time[1];
    if (time[3]) hour = (hour % 12) + (/pm/i.test(time[3]) ? 12 : 0);
    const minute = +(time[2] || 0);
    // « 20:00 (13:00 UTC) » : l'écart entre les deux heures donne le fuseau.
    const pair = text.match(/\((\d{1,2}):(\d{2})\s*UTC\)/i);
    if (pair) {
      zone = hour * 60 + minute - (+pair[1] * 60 + +pair[2]);
      if (zone <= -720) zone += 1440;
      if (zone > 840) zone -= 1440;
    } else if (zone !== "local") zone = zoneOf(text) ?? zone;

    let dates = options.map((o) => [year || nearestYear(o, now, shift), o]);
    const out = {};
    if (weekday !== null) {
      const ok = dates.filter(([y, o]) => weekdayOf(y, o) === weekday);
      if (ok.length) dates = ok;
      else out.warn = "Dans la sheet, le jour de la semaine ne correspond pas à la date.";
    }
    if (dates.length > 1) return { start: null }; // 09/01 : 9 janvier ou 1er septembre ?
    if (zone === null) out.guess = true;
    const [y, [m, d]] = dates[0];
    const start = zone === "local" ? new Date(y, m - 1, d, hour, minute).getTime() : Date.UTC(y, m - 1, d, hour, minute) - (zone || 0) * 60e3;
    return { start, ...out };
  }

  /* ---------- Matchs ---------- */
  const isTeamTab = (name) => /team|player|roster|registr|listing|[ée]quip|druż|druz|zapisy|spieler|inscri/i.test(name) && !/sched/i.test(name);
  const isPoolTab = (name) => /pool/i.test(name);
  const SEPARATORS = /\s*[,;\/&|•·✢✧✦\n]\s*/; // « joueur A, joueur B » dans une même cellule

  /** Toutes les lignes de planning de la sheet, quelle que soit l'équipe. */
  function readSchedule(tabs) {
    const rows = [];
    let headers = 0;
    tabs.filter((t) => !isPoolTab(t.name) && !isTeamTab(t.name)).forEach((tab) => {
      let h = null, label = "", title = "";
      // Le fuseau est parfois écrit une seule fois dans l'onglet : on l'accepte s'il n'y en a qu'un.
      const zones = new Set(tab.rows.slice(0, 15).flat().filter((c) => /\bUTC\b/.test(c)).map(zoneOf));
      const tabZone = zones.size === 1 ? [...zones][0] : null;
      tab.rows.forEach((row) => {
        const header = parseHeader(row);
        if (header) { h = header; label = h.label || title; title = ""; headers++; return; }
        const section = filled(row).length <= 4 && row.find(roundOf);
        const idCells = h && h.id ? filled(row, ...h.id) : [];
        const when = h && [...(h.date ? filled(row, ...h.date) : idCells.slice(1)), ...(h.time ? filled(row, ...h.time) : [])].join(" ");
        if (!h || (!when && !idCells.length)) { if (section) title = clean(section); return; }

        // Le round est écrit à gauche du numéro de match, souvent sur la première ligne seulement.
        const left = (h.round ? filled(row, ...h.round) : []).concat(filled(row, 0, h.id ? h.id[1] : 0)).find(roundOf);
        if (left) label = left;
        const id = idCells.find((c) => !(roundOf(c) && idCells.length > 1)) || "";
        let sides, scores = h.score ? filled(row, ...h.score) : [];
        const name = (cells) => cells.find((c) => !/^#\s?[\d,]+$/.test(c)); // « #8 » est le seed
        if (h.versus) {
          const cells = filled(row, ...h.versus);
          sides = [cells[0], cells[cells.length - 1]].map((c) => (c ? [c] : []));
          scores = cells.slice(1, -1);
        } else {
          sides = h.sides.map((s) => filled(row, ...s));
        }
        const numbers = (scores.join(" ").match(/-?\d+/g) || []).map(Number);
        rows.push({
          tab, h, row, id, when, label,
          zone: zoneOf(h.zone) ?? tabZone,
          names: sides.map(name), all: sides,
          done: (numbers.length > 1 && numbers.some((n) => n !== 0)) || /\bff\b|\bw\/?o\b/i.test(scores.join(" ")),
        });
      });
    });
    return { rows, headers };
  }

  /** Équipes ou joueurs cités dans les vrais matchs (pour reconnaître une équipe, ou la proposer). */
  function sidesOf(schedule) {
    const sides = new Map();
    schedule.rows.filter((r) => !r.h.lobby).forEach((r) => r.names.forEach((n) => {
      if (n && !/^([wl]\d+|(winner|loser)s?\b.*|tbd|tba|bye|\?+|-)$/i.test(n)) sides.set(norm(n), n);
    }));
    return sides;
  }

  /**
   * Cherche l'équipe d'un joueur dans les onglets qui listent les équipes.
   * teams : trouvées à coup sûr. guess : supposée, à faire confirmer (nom d'équipe au-dessus des joueurs,
   * qui peut être celui de l'équipe voisine).
   */
  function findTeams(tabs, pseudo, sides) {
    const me = norm(pseudo);
    const teams = new Map();
    let guess = null;
    tabs.filter((t) => isTeamTab(t.name)).forEach((tab) => {
      let head = null;
      tab.rows.forEach((row, r) => {
        const i = row.findIndex((c) => /^(teams?|(team|nazwa) ?names?|nazwa teamu|dru[żz]yna|region|隊伍名稱)$/i.test(clean(c)));
        if (i >= 0) { head = span(row.map(clean), i); return; }
        const col = row.findIndex((c) => norm(c) === me || c.split(SEPARATORS).some((p) => norm(p) === me));
        if (col < 0) return;
        // 1. une équipe du planning sur la même ligne, la plus proche à gauche ; 2. la colonne « Team ».
        const onRow = row.map((c, j) => (j !== col && sides.has(norm(c)) ? j : -1)).filter((j) => j >= 0);
        const at = onRow.filter((j) => j < col).pop() ?? (onRow.length === 1 ? onRow[0] : -1);
        const team = at >= 0 ? row[at] : head && col >= head[1] && filled(row, ...head)[0];
        for (let up = 1; !team && !guess && /team|roster|druz|druż|equip/i.test(tab.name) && up <= 10 && r - up >= 0; up++) {
          const near = tab.rows[r - up].map((c, j) => [Math.abs(j - col), c]).filter(([, c]) => sides.has(norm(c))).sort((x, y) => x[0] - y[0])[0];
          if (near) guess = clean(near[1]);
        }
        if (team && !/^#?[\d.,]+$/.test(clean(team))) teams.set(norm(team), clean(team));
      });
    });
    return { teams: [...teams.values()], guess };
  }

  function findMatches(schedule, names, { now, zone = null }) {
    const mine = new Set(names.map(norm));
    const style = dateStyle(schedule.rows.map((r) => r.when), now);
    const matches = [];
    schedule.rows.forEach((r) => {
      const { h, row, tab } = r;
      let us = r.all.findIndex((cells) => cells.some((c) => mine.has(norm(c))));
      let who = us >= 0 ? r.names[us] : null;
      if (h.lobby) {
        // Lobby à plusieurs : notre nom peut être n'importe où, sauf dans les colonnes du staff.
        const staff = [h.ref, h.stream, h.cast].filter(Boolean);
        const cells = row.filter((c, i) => !staff.some(([a, b]) => i >= a && i < b));
        who = cells.flatMap((c) => [c, ...c.split(SEPARATORS)]).find((c) => mine.has(norm(c)));
      }
      if (!who) return;
      if (h.lobby && !splitWhen(r.when).time && !NUMERIC.test(r.when)) return; // simple liste de joueurs, pas un horaire
      const round = roundOf(r.label) || roundOf(tab.name) || (h.lobby ? "Q" : null);
      const opp = h.lobby ? "lobby à plusieurs" : r.names[1 - us] || "à déterminer";
      const mp = h.mp ? filled(row, ...h.mp)[0] || "" : "";
      const text = (role) => (h[role] ? filled(row, ...h[role]).filter((c) => c !== "null").join(", ") : "");
      const group = /^group\b/i.test(r.label) ? r.label.replace(/group/i, "Groupe") : "";
      const m = {
        key: [tab.name, round || r.label, r.id || norm(opp)].join("|"),
        gid: tab.gid, round, id: r.id, us: clean(who), opp: clean(opp), lobby: h.lobby, raw: r.when,
        title: [round ? roundName(round) : clean(r.label) || tab.name, group].filter(Boolean).join(", "),
        ref: text("ref"), stream: text("stream"), cast: text("cast"),
        ...parseWhen(r.when, zone ?? r.zone, style, now),
        done: r.done,
      };
      if (/^\d{6,}$/.test(mp)) m.mp = `https://osu.ppy.sh/community/matches/${mp}`;
      else if (/^https:\/\/osu\.ppy\.sh\//.test(mp)) m.mp = mp;
      // Le même match peut être recopié dans un onglet récapitulatif.
      if (!matches.some((x) => x.key === m.key || (x.gid !== m.gid && x.start !== null && x.start === m.start && x.opp === m.opp))) matches.push(m);
    });
    return matches;
  }

  /* ---------- Mappools ---------- */
  /** { SF: { bo, maps: [[pick, titre, SR, id], …] }, … } */
  function findPools(tabs) {
    // shortcut: un seul mappool par round, à revoir si un tournoi a des pools différents par division.
    const pools = {};
    tabs.filter((t) => isPoolTab(t.name)).forEach((tab) => {
      let h = null, title = tab.name, round = null;
      tab.rows.forEach((raw) => {
        const row = raw.map(clean);
        const at = (re) => { const i = row.findIndex((c) => re.test(c)); return i < 0 ? null : span(row, i); };
        const pick = at(/^(picks?|slot|mods?)$/i), id = at(/^((beat)?map ?id|id)$/i);
        if (pick && id) {
          round = roundOf(title);
          if (round && !pools[round]) pools[round] = { gid: tab.gid, bo: +(title.match(/\bBO ?(\d+)/i) || [])[1] || null, maps: [] };
          title = "";
          h = { pick, id, map: at(/title|^(beat)?map$|^song|^artist/i), sr: at(/^(sr|stars?|star rating|★)$/i) };
          return;
        }
        const slot = h ? filled(row, ...h.pick)[0] || "" : "";
        if (/^[A-Z]{2,5} ?\d*$/i.test(slot)) {
          const mapId = filled(row, ...h.id)[0] || "";
          const cell = (s) => (s ? filled(row, ...s)[0] || "" : "");
          if (pools[round] && pools[round].gid === tab.gid && /^\d+$/.test(mapId)) pools[round].maps.push([slot, cell(h.map), cell(h.sr), mapId]);
          return;
        }
        title = row.find(roundOf) || title;
      });
    });
    Object.keys(pools).forEach((r) => { if (!pools[r].maps.length) delete pools[r]; });
    return pools;
  }

  /* ---------- Tout ensemble ---------- */
  /** opts : { team, zone, now }. Ne lance une erreur que si la sheet n'est pas exploitable. */
  function analyse(tabs, pseudo, opts) {
    const schedule = readSchedule(tabs);
    const sides = sidesOf(schedule);
    const isPlayer = sides.has(norm(pseudo)); // tournoi 1v1
    const { teams, guess } = opts.team || isPlayer ? { teams: [opts.team].filter(Boolean) } : findTeams(tabs, pseudo, sides);
    const matches = findMatches(schedule, opts.team ? [opts.team, pseudo] : [pseudo, ...teams], opts);
    return {
      teams: teams.length ? teams : isPlayer || matches.length ? [pseudo] : [],
      guess: guess || null,
      sides: [...sides.values()].sort((a, b) => a.localeCompare(b)),
      hasSchedule: schedule.headers > 0,
      matches,
      pools: findPools(tabs),
    };
  }

  const isLive = (m, now) => !m.done && (m.start === null || m.start > now - PAST_AFTER);

  /** Compare l'ancien planning au nouveau : corrections manuelles, rescheds, matchs disparus. */
  function mergeMatches(prev, fresh, now) {
    const old = new Map(prev.map((m) => [m.key, m]));
    const matches = fresh.map((m) => {
      const p = old.get(m.key);
      old.delete(m.key);
      m.sheetStart = m.start;
      if (!p) return m;
      if (p.was !== undefined) m.was = p.was;
      // La correction du visiteur reste prioritaire tant que la sheet n'a pas bougé depuis.
      if (p.fix !== undefined && p.fixFrom === m.sheetStart) Object.assign(m, { fix: p.fix, fixFrom: p.fixFrom, start: p.fix });
      if (p.start !== m.start) m.was = p.start;
      return m;
    });
    old.forEach((p) => { if (p.start !== null) matches.push({ ...p, missing: true }); });
    return matches.filter((m) => isLive(m, now));
  }

  const api = { download, analyse, mergeMatches, isLive, sheetUrl, sheetId, parseCsv, parseWhen, dateStyle, readSchedule, sidesOf, findTeams, zoneOf, norm, isTeamTab };
  if (typeof module === "object") module.exports = api; // tests
  else window.Sheets = api;
})();
