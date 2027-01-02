/* =========================================================
   Lecture des main sheets osu! (Google Sheets publiques), sans serveur.
   Chaque tournoi a sa mise en page : on repère les colonnes par
   leurs titres (plusieurs langues), jamais par leur position.
   Utilisé par matchs.js et historique.js. Ne connaît ni la page ni le stockage.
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

  /** Décode &amp; et compagnie, sans exécuter de HTML. */
  function decode(html) {
    const el = document.createElement("textarea");
    el.innerHTML = html;
    return el.value;
  }

  /** La liste des onglets vient de la vue publique de la sheet (format non documenté par Google). */
  function parseTabs(html) {
    const text = (s) => JSON.parse(`"${s.replace(/\\x([0-9a-f]{2})/gi, "\\u00$1").replace(/\\(['/])/g, "$1")}"`);
    const tabs = [...html.matchAll(/items\.push\(\{name: "((?:[^"\\]|\\.)*)", pageUrl: "[^"]*?gid(?:=|\\x3d)(\d+)/g)]
      .map((m) => ({ name: text(m[1]), gid: +m[2] }));
    return { title: clean(decode((html.match(/<title>([^<]*)/) || [])[1] || "")).replace(/ - Google \S+$/, "").replace(/\s*[-|·]*\s*main ?sheet\s*$/i, "").trim(), tabs };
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
    h.blueFirst = /blue|blau|bleu/i.test(row.find((c) => SIDE.test(c)) || "");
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
        // Un nom de round seul sur sa ligne est un titre, même placé dans la colonne des numéros de match.
        const alone = section && filled(row).length === 1;
        if (!h || alone || (!when && !idCells.length)) { if (section) title = clean(section); if (alone) label = title; return; }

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
        // « 6-1 » est un score, « -1 » un forfait : le signe ne compte que s'il ne suit pas un chiffre.
        const numbers = scores.flatMap((c) => c.match(/(?<!\d\s?)-?\d+/g) || []).map(Number);
        rows.push({
          tab, h, row, id, when, label,
          zone: zoneOf(h.zone) ?? tabZone,
          names: sides.map(name), all: sides,
          score: numbers.length === 2 && numbers[0] !== numbers[1] ? numbers : null,
          done: (numbers.length > 1 && numbers.some((n) => n !== 0)) || /\bff\b|\bw\/?o\b/i.test(scores.join(" ")),
        });
      });
    });
    return { rows, headers };
  }

  const PLACEHOLDER = /^([wl]\d+|(winner|loser)s?\b.*|tbd|tba|bye|\?+|-)$/i; // « Winner of 18 » : équipe pas encore connue

  /** Équipes ou joueurs cités dans les vrais matchs (pour reconnaître une équipe, ou la proposer). */
  function sidesOf(schedule) {
    const sides = new Map();
    schedule.rows.filter((r) => !r.h.lobby).forEach((r) => r.names.forEach((n) => {
      if (n && !PLACEHOLDER.test(n)) sides.set(norm(n), n);
    }));
    return sides;
  }

  const TEAM = /^(teams?|(team|nazwa) ?names?|nazwa teamu|dru[żz]yna|region|隊伍名稱)$/i; // colonne du nom de l'équipe
  const CAPTAIN = /^(team )?(captain|capitaine|capit[aáà]n|capitano|kapitan|leader)$/i;
  const PLAYER = /^(player|joueur|jugador|jogador|gracz|spieler|giocatore|member|membre|p) ?#?\d+$/i;
  const RESERVE = /^(r[ée]serves?|r[ée]servistes?|sub(stitute)?s?|backups?|bench|alternates?) ?#?\d*$/i; // colonne de remplaçants

  /**
   * Cherche l'équipe d'un joueur dans les onglets qui listent les équipes.
   * teams : trouvées à coup sûr. reserves : celles où il n'est que remplaçant. guess : supposée, à faire confirmer (nom d'équipe au-dessus des joueurs,
   * qui peut être celui de l'équipe voisine).
   */
  function findTeams(tabs, pseudo, sides) {
    const me = norm(pseudo);
    const teams = new Map(), reserves = new Map();
    let guess = null;
    tabs.filter((t) => isTeamTab(t.name)).forEach((tab) => {
      let head = null, bench = [];
      tab.rows.forEach((row, r) => {
        const i = row.findIndex((c) => TEAM.test(clean(c)));
        if (i >= 0) {
          const titles = row.map(clean);
          head = span(titles, i);
          bench = titles.flatMap((c, j) => (RESERVE.test(c) ? [span(titles, j)] : []));
          return;
        }
        const col = row.findIndex((c) => norm(c) === me || c.split(SEPARATORS).some((p) => norm(p) === me));
        if (col < 0) return;
        // 1. une équipe du planning sur la même ligne, la plus proche à gauche ; 2. la colonne « Team ».
        const onRow = row.map((c, j) => (j !== col && sides.has(norm(c)) ? j : -1)).filter((j) => j >= 0);
        const at = onRow.filter((j) => j < col).pop() ?? (onRow.length === 1 ? onRow[0] : -1);
        const team = at >= 0 ? row[at] : head && col >= head[1] && filled(row, ...head)[0];
        const isReserve = bench.some(([a, b]) => col >= a && col < b);
        for (let up = 1; !team && !guess && !isReserve && /team|roster|druz|druż|equip/i.test(tab.name) && up <= 10 && r - up >= 0; up++) {
          const near = tab.rows[r - up].map((c, j) => [Math.abs(j - col), c]).filter(([, c]) => sides.has(norm(c))).sort((x, y) => x[0] - y[0])[0];
          if (near) guess = clean(near[1]);
        }
        if (team && !/^#?[\d.,]+$/.test(clean(team))) (isReserve ? reserves : teams).set(norm(team), clean(team));
      });
    });
    teams.forEach((_, k) => reserves.delete(k));
    return { teams: [...teams.values()], reserves: [...reserves.values()], guess };
  }

  /**
   * Composition des équipes demandées : { nom normalisé: { seed, gid, players: [[pseudo, rang, rôle]] } }, rôle « c » capitaine, « r » réserve.
   * shortcut: lit les listes « une équipe par ligne, une colonne par joueur » ; à étendre si un tournoi suivi liste ses joueurs autrement.
   */
  function findRosters(tabs, names) {
    const wanted = new Set(names.map(norm)), rosters = {};
    tabs.filter((t) => isTeamTab(t.name)).forEach((tab) => {
      let h = null;
      tab.rows.forEach((raw, r) => {
        const row = raw.map(clean);
        const i = row.findIndex((c) => TEAM.test(c));
        if (i >= 0) {
          const seed = row.findIndex((c) => /^seed$/i.test(c));
          h = { team: span(row, i), seed: seed >= 0 && span(row, seed), players: [] };
        }
        // Les titres des joueurs sont parfois une ligne sous celui de l'équipe.
        if (h && !h.players.length) {
          h.players = row.flatMap((c, j) => (CAPTAIN.test(c) || PLAYER.test(c) || RESERVE.test(c) ? [[span(row, j), CAPTAIN.test(c) ? "c" : RESERVE.test(c) ? "r" : ""]] : []));
        }
        if (!h || i >= 0) return;
        const key = filled(row, ...h.team).map(norm).find((k) => wanted.has(k));
        if (!key || rosters[key]) return;
        const below = (tab.rows[r + 1] || []).map(clean);
        const players = h.players.flatMap(([cols, role]) => {
          const [name, ...rest] = filled(row, ...cols);
          // Le rang est à côté du pseudo (« 17155 ») ou juste dessous (« #16,941 // @discord »).
          const rank = [...rest, ...filled(below, ...cols)].map((c) => (c.match(/^#?\s?(\d[\d\s,.]*)(?![\w:])/) || [])[1]).find(Boolean);
          return name ? [[name, rank ? +rank.replace(/\D/g, "") : null, role]] : [];
        });
        if (players.length) rosters[key] = { seed: (h.seed && filled(row, ...h.seed)[0]) || null, gid: tab.gid, players };
      });
    });
    return rosters;
  }

  /** Numéros de profil osu! : la version web de l'onglet garde le lien de chaque joueur, pas l'export CSV. */
  async function playerIds(id, gid) {
    const html = await get(`${SHEETS}${id}/htmlview/sheet?headers=true&gid=${gid}`);
    const ids = {};
    for (const [, user, name] of html.matchAll(/osu\.ppy\.sh\/u(?:sers)?\/(\d+)[^>]*>(?:<[^>]+>)*([^<]+)/g)) ids[norm(decode(name))] = +user;
    return ids;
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
        gid: tab.gid, round, id: r.id, us: clean(who), opp: clean(opp), red: (us === 0) !== h.blueFirst, lobby: h.lobby, raw: r.when,
        title: [round ? roundName(round) : clean(r.label) || tab.name, group].filter(Boolean).join(", "),
        ref: text("ref"), stream: text("stream"), cast: text("cast"),
        ...parseWhen(r.when, zone ?? r.zone, style, now),
        done: r.done,
        division: divisionOf(tab.name),
        lower: /\b(lb|losers?)\b/i.test([tab.name, ...filled(row, 0, h.id ? h.id[1] : 0)].join(" ")), // match de repêchage
        score: r.score && !h.lobby ? [r.score[us], r.score[1 - us]] : null,
      };
      if (/^\d{6,}$/.test(mp)) m.mp = `https://osu.ppy.sh/community/matches/${mp}`;
      else if (/^https:\/\/osu\.ppy\.sh\//.test(mp)) m.mp = mp;
      // Le même match peut être recopié dans un onglet récapitulatif.
      if (!matches.some((x) => x.key === m.key || (x.gid !== m.gid && x.start !== null && x.start === m.start && x.opp === m.opp))) matches.push(m);
    });
    return matches;
  }

  /* ---------- Stade du tournoi, équipe encore en lice ---------- */
  const divisionOf = (tabName) => (tabName.match(/\b(t\d+|tier ?\d+|major|minor|div(ision)? ?\w+)\b/i) || [""])[0];
  const BRACKET = 2, SEMI = 8; // rang du premier round à élimination, rang des demi-finales
  function rankOf(round) {
    if (!round) return -1;
    return round.startsWith("RO") ? 10 - Math.log2(+round.slice(2)) : { Q: 0, GS: 1, QF: 7, SF: SEMI, F: 9, GF: 10 }[round];
  }

  /** Une défaite suffit-elle à être éliminé ? true : repêchage, false : élimination directe, null : la sheet ne permet pas de le savoir. */
  function hasLosersBracket(rows) {
    if (rows.some((r) => r.names.some((n) => /^(l\d+|losers?\b.*)$/i.test(n || "")))) return true;
    // Les perdants des demies peuvent rejouer pour la 3e place : ils ne prouvent rien.
    const lost = rows.filter((r) => r.score && r.rank >= BRACKET && r.rank < SEMI)
      .map((r) => ({ team: norm(r.names[r.score[0] < r.score[1] ? 0 : 1] || ""), rank: r.rank, division: r.division })).filter((l) => l.team);
    if (lost.some((l) => rows.some((r) => r.rank > l.rank && r.names.some((n) => norm(n || "") === l.team)))) return true;
    const known = (list) => list.length && list.every((r) => r.names[0] && r.names[1] && !r.names.some((n) => PLACEHOLDER.test(n)));
    // Round suivant entièrement rempli sans aucun perdant : élimination directe.
    return lost.some((l) => {
      const later = rows.filter((r) => r.division === l.division && r.rank > l.rank).map((r) => r.rank);
      return known(rows.filter((r) => r.division === l.division && r.rank === Math.min(...later)));
    }) ? false : null;
  }

  /**
   * state : "live" (un match à venir est dans la sheet), "in" (en lice, match pas encore planifié), "lower" (une défaite, repêchage), "out" (éliminé),
   * "final" (dernier round joué), "new" (pas encore de match), "quiet" (la suite est jouée sans elle, ou tournoi terminé), ou, quand la sheet ne permet pas de conclure :
   * "noscore", "lost" (défaite, repêchage inconnu), "waiting" (qualifications, groupes ou round inconnu joués).
   */
  function statusOf(schedule, matches, { now, zone = null }) {
    const style = dateStyle(schedule.rows.map((r) => r.when), now);
    const rows = schedule.rows.filter((r) => !r.h.lobby).map((r) => {
      const round = roundOf(r.label) || roundOf(r.tab.name);
      const { start } = parseWhen(r.when, zone ?? r.zone, style, now);
      return { names: r.names, score: r.score, division: divisionOf(r.tab.name), round, rank: rankOf(round), dated: start !== null, over: !isLive({ done: r.done, start }, now) };
    });
    const byDate = (a, b) => (a.start ?? Infinity) - (b.start ?? Infinity);
    const byRank = (a, b) => rankOf(a.round) - rankOf(b.round);
    const next = matches.filter((m) => isLive(m, now)).sort((a, b) => byDate(a, b) || byRank(a, b))[0];
    if (next) return { state: "live", division: next.division, round: next.round, stage: next.round && roundName(next.round) };

    const played = [...matches].sort(matches.every((m) => m.start !== null) ? byDate : byRank);
    const scored = played.filter((m) => m.score);
    const last = scored[scored.length - 1] || played[played.length - 1];
    const division = last ? last.division : "";
    const rank = last ? rankOf(last.round) : -1;
    // Passé mais sans score : résultat pas encore saisi, ou match « si nécessaire » du même round, jamais joué.
    const unscored = last && played.slice(played.indexOf(last)).some((m) => !m.score && !m.lobby && (rankOf(m.round) > rank || m.start > now - 7 * 24 * HOUR));

    const own = rows.filter((r) => r.rank >= 0 && (!last || r.division === division));
    const reached = Math.max(-1, ...own.filter((r) => r.over).map((r) => r.rank)); // round le plus avancé déjà commencé
    const end = Math.max(-1, ...own.map((r) => r.rank));
    // En finale, une ligne vide après un match joué est un match « si nécessaire », pas la suite du tournoi.
    const current = own.filter((r) => !r.over && r.rank >= Math.max(rank, reached) && (r.rank < end || reached < end || r.dated)).sort((a, b) => a.rank - b.rank)[0];
    const following = Math.min(...own.filter((r) => r.rank > rank).map((r) => r.rank));
    const missed = own.some((r) => r.rank === following) && own.every((r) => r.rank !== following || r.over); // round suivant joué sans nous

    const defeats = scored.filter((m) => rankOf(m.round) >= BRACKET && m.score[0] < m.score[1]);
    const losses = defeats.some((m) => m.lower) ? 2 : defeats.length; // perdre en repêchage élimine
    const again = losses === 1 ? hasLosersBracket(rows) : null;
    let state = "in";
    if (!last) state = "new";
    else if (rank > SEMI && rank === end) state = "final";
    else if (losses > 1 || again === false) state = "out";
    else if (missed || last.start < now - 45 * 24 * HOUR) state = "quiet";
    else if (unscored || (!last.score && !last.lobby)) state = "noscore";
    else if (last.lobby || rank < BRACKET) state = "waiting";
    else if (losses) state = again ? "lower" : "lost";
    return { state, division, round: current ? current.round : null, stage: current ? roundName(current.round) : null, last: last && { title: last.title, opp: last.opp, score: last.score } };
  }

  /* ---------- Mappools ---------- */
  /** { SF: { bo, maps: [[pick, titre, SR, id], …] }, … } */
  function findPools(tabs) {
    // shortcut: un seul mappool par round ; si un tournoi a des pools par division, seul le premier est lu.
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
  /** opts : { team, zone, now, reserve : suivre aussi les équipes où le joueur est remplaçant }. Ne lance une erreur que si la sheet n'est pas exploitable. */
  function analyse(tabs, pseudo, opts) {
    const schedule = readSchedule(tabs);
    const sides = sidesOf(schedule);
    const isPlayer = sides.has(norm(pseudo)); // tournoi 1v1
    const found = opts.team || isPlayer ? { teams: [opts.team].filter(Boolean), reserves: [] } : findTeams(tabs, pseudo, sides);
    const { reserves, guess } = found;
    const teams = opts.reserve ? [...found.teams, ...reserves] : found.teams;
    const matches = findMatches(schedule, opts.team ? [opts.team, pseudo] : [pseudo, ...teams], opts);
    return {
      teams: teams.length ? teams : isPlayer || matches.length ? [pseudo] : [],
      reserves,
      guess: guess || null,
      sides: [...sides.values()].sort((a, b) => a.localeCompare(b)),
      hasSchedule: schedule.headers > 0,
      matches,
      status: statusOf(schedule, matches, opts),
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

  const api = { get, roundName, findRosters, playerIds, download, analyse, mergeMatches, isLive, sheetUrl, sheetId, parseCsv, parseWhen, dateStyle, readSchedule, sidesOf, findTeams, zoneOf, norm, isTeamTab };
  if (typeof module === "object") module.exports = api; // tests
  else window.Sheets = api;
})();
