/* =========================================================
   Kit : briques partagées par les pages d'outils.
   À charger après tools.js et app.js. Tout est exposé dans window.Kit.
   ========================================================= */
(() => {
  "use strict";

  /* ---------- Bibliothèques externes (chargées à la demande, versions figées) ---------- */
  const LIBS = {
    mediabunny: "https://cdn.jsdelivr.net/npm/mediabunny@1.66.5/+esm",
    pdflib: "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm",
    pdfjs: "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.min.mjs",
    gifenc: "https://cdn.jsdelivr.net/npm/gifenc@1.0.3/+esm",
    qrcode: "https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/+esm",
    soundtouch: "https://cdn.jsdelivr.net/npm/soundtouchjs@0.3.0/+esm",
    qpdf: "https://cdn.jsdelivr.net/npm/@neslinesli93/qpdf-wasm@0.3.1/+esm",
  };
  const PDF_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs";
  const QPDF_WASM = "https://cdn.jsdelivr.net/npm/@neslinesli93/qpdf-wasm@0.3.1/dist/qpdf.wasm";
  const cache = {};
  function lib(name) {
    cache[name] ??= import(LIBS[name]).then((m) => {
      if (name === "pdfjs") m.GlobalWorkerOptions.workerSrc = PDF_WORKER;
      return m;
    });
    return cache[name];
  }
  // qpdf est un module Emscripten : une nouvelle instance par appel (callMain ne se relance pas proprement).
  async function qpdf() {
    const create = (await lib("qpdf")).default;
    return create({ locateFile: () => QPDF_WASM, noInitialRun: true });
  }

  /* ---------- DOM et formats ---------- */
  // Crée un élément ; les textes passés en enfants deviennent des nœuds texte (pas d'injection HTML).
  function el(tag, { dataset, ...props } = {}, ...kids) {
    const e = Object.assign(document.createElement(tag), props);
    Object.assign(e.dataset, dataset);
    e.append(...kids.filter((k) => k != null && k !== false));
    return e;
  }
  const fmtSize = (n) =>
    n < 1024 ? `${n} o` : n < 1048576 ? `${(n / 1024).toFixed(1)} Ko` : `${(n / 1048576).toFixed(1)} Mo`;
  // 26.43 → "00:26.4"
  function fmtTime(t) {
    t = Math.round(t * 10) / 10;
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${(t % 60).toFixed(1).padStart(4, "0")}`;
  }
  console.assert(fmtTime(59.96) === "01:00.0" && fmtTime(26.43) === "00:26.4", "fmtTime() incorrect");
  const param = (name) => new URLSearchParams(location.search).get(name);
  const baseName = (file) => file.name.replace(/\.[^.]+$/, "");
  const $ = (sel, root = document) => root.querySelector(sel);

  /* ---------- Petits contrôles ---------- */
  // Choix segmenté : options = [[valeur, libellé], …] ; lire la valeur avec radio(name).
  const seg = (name, options, value = options[0][0]) =>
    el("div", { className: "seg", role: "radiogroup" }, ...options.map(([v, l]) =>
      el("label", {}, el("input", { type: "radio", name, value: v, checked: v === value }), el("span", {}, l))));
  const radio = (name) => $(`input[name="${name}"]:checked`)?.value;
  // Les curseurs d'un .field affichent leur valeur dans l'<output> voisin (unité : data-unit).
  const showValue = (r) => { const o = r.closest(".field")?.querySelector("output"); if (o) o.textContent = r.value + (r.dataset.unit ?? ""); };
  const syncOutputs = (root = document) => root.querySelectorAll(".field input[type=range]").forEach(showValue);
  document.addEventListener("input", (e) => e.target.matches?.(".field input[type=range]") && showValue(e.target));
  setTimeout(syncOutputs); // après le script de la page
  // Téléchargement direct, toujours déclenché par un clic de l'utilisateur.
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    el("a", { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  /* ---------- Messages et résultat ---------- */
  function statusEl() {
    let s = $("#status");
    if (!s) {
      s = el("p", { id: "status", className: "status", role: "status" });
      ($("[data-dropzone]") || $("main").firstElementChild).after(s);
    }
    return s;
  }
  function status(msg, isError = false) {
    const s = statusEl();
    s.replaceChildren(...[].concat(msg ?? ""));
    s.classList.toggle("is-error", isError);
  }
  // Exécute une tâche longue : bouton désactivé, erreurs affichées proprement.
  async function run(btn, label, task) {
    btn && (btn.disabled = true);
    status(label);
    try {
      await task();
    } catch (err) {
      console.error(err);
      status(`Échec : ${err.message || err}`, true);
    } finally {
      btn && (btn.disabled = false);
    }
  }

  // Carte « fichier prêt » : nom, taille, infos, bouton de téléchargement. Rien ne part sans clic.
  let resultUrl = null;
  // quiet : mise à jour en direct (pas de défilement ni de message « Terminé »).
  function result(blob, name, info = "", { quiet = false } = {}) {
    let box = $("#result");
    if (!box) {
      box = el("div", { id: "result", className: "trim-result fade-in" }); // première apparition en fondu
      $("main").append(box);
    }
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = URL.createObjectURL(blob);
    box.replaceChildren(
      el("div", {},
        el("strong", {}, name),
        el("p", { className: "trim-result-info" }, [fmtSize(blob.size), info].filter(Boolean).join(" · "))),
      el("a", { className: "btn btn-primary", href: resultUrl, download: name }, `⬇ Télécharger (${fmtSize(blob.size)})`)
    );
    box.hidden = false;
    if (quiet) return;
    status("Terminé ✓");
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  const hideResult = () => { const b = $("#result"); if (b) b.hidden = true; };

  /* ---------- Fichiers ---------- */
  const IMAGE_TYPES = { "image/png": "PNG", "image/jpeg": "JPEG", "image/webp": "WebP", "image/avif": "AVIF" };
  let encodable;
  async function imageFormats() {
    encodable ??= Promise.all(Object.keys(IMAGE_TYPES).map(async (t) => {
      const c = Object.assign(document.createElement("canvas"), { width: 2, height: 2 });
      const b = await new Promise((ok) => c.toBlob(ok, t));
      return b?.type === t ? t : null;
    })).then((l) => l.filter(Boolean));
    return encodable;
  }
  const extOf = (type) => ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif" })[type] ?? "bin";
  function loadImage(src) {
    const img = new Image();
    img.src = src instanceof Blob ? URL.createObjectURL(src) : src;
    return img.decode().then(() => img);
  }
  const canvasBlob = (canvas, type = "image/png", quality) =>
    new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error("export d'image impossible"))), type, quality));

  // ZIP sans compression (les images, PDF et sons sont déjà compressés).
  const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  console.assert(crc32(new TextEncoder().encode("123456789")) === 0xcbf43926, "crc32() incorrect");
  // entries : [{ name, data: Blob | Uint8Array }]
  // shortcut: pas de ZIP64 (> 4 Go ou > 65 535 fichiers), largement suffisant ici.
  async function makeZip(entries) {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    for (const { name, data } of entries) {
      const bytes = data instanceof Uint8Array ? data : new Uint8Array(await data.arrayBuffer());
      const nameBytes = enc.encode(name);
      const crc = crc32(bytes);
      const head = new DataView(new ArrayBuffer(30));
      head.setUint32(0, 0x04034b50, true);
      head.setUint16(4, 20, true);
      head.setUint16(6, 0x0800, true); // noms en UTF-8
      head.setUint32(14, crc, true);
      head.setUint32(18, bytes.length, true);
      head.setUint32(22, bytes.length, true);
      head.setUint16(26, nameBytes.length, true);
      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true);
      cd.setUint16(4, 20, true);
      cd.setUint16(6, 20, true);
      cd.setUint16(8, 0x0800, true);
      cd.setUint32(16, crc, true);
      cd.setUint32(20, bytes.length, true);
      cd.setUint32(24, bytes.length, true);
      cd.setUint16(28, nameBytes.length, true);
      cd.setUint32(42, offset, true);
      parts.push(head, nameBytes, bytes);
      central.push(cd, nameBytes);
      offset += 30 + nameBytes.length + bytes.length;
    }
    const cdSize = central.reduce((n, p) => n + p.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: "application/zip" });
  }

  /* ---------- Vidéo (Mediabunny / WebCodecs) ---------- */
  const mediaInput = async (file) => {
    const M = await lib("mediabunny");
    return new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(file) });
  };
  // Convertit avec les options de Conversion.init (trim, video, audio…) ; progression dans #progress s'il existe.
  async function convert(file, options = {}, format = "mp4") {
    if (!("VideoEncoder" in window)) throw new Error("ton navigateur ne gère pas WebCodecs : utilise un Chrome, Edge, Firefox ou Safari récent");
    const M = await lib("mediabunny");
    const output = new M.Output({ format: format === "webm" ? new M.WebMOutputFormat() : new M.Mp4OutputFormat(), target: new M.BufferTarget() });
    const conversion = await M.Conversion.init({ input: await mediaInput(file), output, ...options });
    if (!conversion.isValid) throw new Error("format ou codec non pris en charge par ce navigateur");
    const bar = $("#progress");
    if (bar) bar.hidden = false;
    conversion.onProgress = (p) => { if (bar) bar.value = p; status(`Traitement… ${Math.round(p * 100)} %`); };
    try { await conversion.execute(); } finally { if (bar) bar.hidden = true; }
    const blob = new Blob([output.target.buffer], { type: format === "webm" ? "video/webm" : "video/mp4" });
    return { blob, dropped: conversion.discardedTracks.length ? `${conversion.discardedTracks.length} piste(s) ignorée(s)` : "" };
  }
  // Fiche technique d'un fichier audio ou vidéo : [[libellé, valeur], …].
  const TAGS = { title: "Titre", artist: "Artiste", album: "Album", albumArtist: "Artiste de l'album", genre: "Genre", date: "Date", comment: "Commentaire", trackNumber: "Piste", discNumber: "Disque", description: "Description", lyrics: "Paroles" };
  async function mediaInfo(file) {
    const input = await mediaInput(file);
    let fmt;
    try { fmt = await input.getFormat(); } catch { throw new Error(`format de ${file.name} non reconnu`); }
    const kbps = (b) => (b ? `${Math.round(b / 1000)} kb/s` : "");
    const rows = [["Fichier", `${file.name} · ${fmtSize(file.size)}`], ["Conteneur", `${fmt.name} · ${await input.getMimeType()}`],
      ["Durée", fmtTime(await input.computeDuration())]];
    const vts = await input.getVideoTracks(), ats = await input.getAudioTracks();
    for (const [i, t] of vts.entries()) {
      const n = vts.length > 1 ? ` ${i + 1}` : "";
      const fr = await t.computeFrameRateMetrics().catch(() => null);
      const st = await t.computePacketStats(300).catch(() => null);
      const color = await t.getColorSpace().catch(() => null);
      rows.push([`Vidéo${n}`, (await t.getCodecParameterString().catch(() => null)) ?? t.codec ?? "inconnu"],
        [`Résolution${n}`, `${t.displayWidth} × ${t.displayHeight} px${t.rotation ? ` · rotation ${t.rotation}°` : ""}`],
        [`Images/s${n}`, fr ? `${+fr.bestGuessFrameRate.toFixed(3)}${fr.frameRateIsConstant ? "" : " (variable)"}` : ""],
        [`Débit vidéo${n}`, kbps(st?.averageBitrate)],
        [`Couleurs${n}`, color?.primaries ? `${color.primaries} · ${color.transfer}${(await t.hasHighDynamicRange().catch(() => false)) ? " · HDR" : ""}` : ""]);
    }
    for (const [i, t] of ats.entries()) {
      const n = ats.length > 1 ? ` ${i + 1}` : "";
      const st = await t.computePacketStats(300).catch(() => null);
      rows.push([`Audio${n}`, (await t.getCodecParameterString().catch(() => null)) ?? t.codec ?? "inconnu"],
        [`Canaux${n}`, `${t.numberOfChannels} · ${t.sampleRate} Hz`],
        [`Débit audio${n}`, kbps(st?.averageBitrate)],
        [`Langue${n}`, t.languageCode !== "und" ? t.languageCode : ""]);
    }
    const tags = await input.getMetadataTags().catch(() => ({}));
    for (const [k, v] of Object.entries(tags)) {
      const val = v instanceof Date ? v.toLocaleDateString("fr") : typeof v === "string" || typeof v === "number" ? String(v) : "";
      rows.push([TAGS[k] ?? k, val]);
    }
    return rows.filter(([, v]) => v);
  }
  const infoTable = (rows) => el("table", { className: "info-table" },
    el("tbody", {}, ...rows.map(([k, v]) => el("tr", {}, el("th", {}, k), el("td", {}, v)))));

  /* ---------- PDF ---------- */
  // "1-3, 5, 8-" sur 10 pages → [[0,1,2],[4],[7,8,9]] (index à partir de 0, un groupe par morceau).
  function ranges(str, count) {
    const groups = [];
    for (const part of str.split(/[,;]/).map((p) => p.trim()).filter(Boolean)) {
      const m = part.match(/^(\d+)$|^(\d*)\s*-\s*(\d*)$/);
      if (!m) throw new Error(`plage invalide : « ${part} »`);
      const a = m[1] ? +m[1] : m[2] ? +m[2] : 1, b = m[1] ? +m[1] : m[3] ? +m[3] : count;
      if (a < 1 || b > count || a > b) throw new Error(`« ${part} » hors limites (pages 1 à ${count})`);
      groups.push(Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i));
    }
    return groups;
  }
  console.assert(JSON.stringify(ranges("1-3, 5, 8-", 10)) === "[[0,1,2],[4],[7,8,9]]", "ranges() incorrect");
  // Ouvre un PDF avec pdf-lib (édition) ; message clair pour les PDF protégés.
  async function loadPdf(file) {
    const { PDFDocument } = await lib("pdflib");
    try {
      return await PDFDocument.load(await file.arrayBuffer());
    } catch (e) {
      throw new Error(/encrypted/i.test(e.message)
        ? `${file.name} est protégé : déverrouille-le d'abord avec « Déverrouiller un PDF »`
        : `${file.name} est illisible ou abîmé`);
    }
  }
  const pdfBlob = (bytes) => new Blob([bytes], { type: "application/pdf" });
  // Ouvre un PDF avec pdf.js (affichage).
  async function pdfView(file) {
    const pdfjs = await lib("pdfjs");
    try {
      return await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    } catch (e) {
      throw new Error(e.name === "PasswordException"
        ? `${file.name} est protégé : déverrouille-le d'abord avec « Déverrouiller un PDF »`
        : `${file.name} est illisible ou abîmé`);
    }
  }
  // Rend une page pdf.js dans un canvas ; rotation = rotation supplémentaire en degrés.
  async function renderPage(page, scale, rotation = 0, canvas = document.createElement("canvas")) {
    const viewport = page.getViewport({ scale, rotation: (page.rotate + rotation) % 360 });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport }).promise;
    return canvas;
  }

  /* ---------- Audio ---------- */
  let ctx;
  const audioCtx = () => (ctx ??= new AudioContext());
  // Décode l'audio d'un fichier audio ou vidéo, à sa fréquence d'origine (ou à « rate » si donnée).
  async function decodeAudio(file, rate) {
    rate ??= await mediaInput(file).then((i) => i.getPrimaryAudioTrack()).then((t) => t?.sampleRate).catch(() => null);
    const ctx = rate >= 8000 && rate <= 192000 ? new OfflineAudioContext(1, 1, rate) : audioCtx();
    try {
      return await ctx.decodeAudioData(await file.arrayBuffer());
    } catch {
      throw new Error("impossible de lire l'audio de ce fichier");
    }
  }
  const newBuffer = (channels, length, sampleRate) =>
    new AudioBuffer({ numberOfChannels: channels, length: Math.max(1, Math.round(length)), sampleRate });
  // Copie [start, end[ (en secondes) d'un buffer.
  function slice(buf, start, end) {
    const a = Math.floor(start * buf.sampleRate), b = Math.min(buf.length, Math.floor(end * buf.sampleRate));
    const out = newBuffer(buf.numberOfChannels, b - a, buf.sampleRate);
    for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c).subarray(a, b), c);
    return out;
  }
  // Gain et fondus linéaires, appliqués sur place.
  function gainFade(buf, { gain = 1, fadeIn = 0, fadeOut = 0 } = {}) {
    const fi = fadeIn * buf.sampleRate, fo = fadeOut * buf.sampleRate, n = buf.length;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < n; i++) {
        let g = gain;
        if (i < fi) g *= i / fi;
        if (n - i < fo) g *= (n - i) / fo;
        d[i] = Math.max(-1, Math.min(1, d[i] * g));
      }
    }
    return buf;
  }
  const peak = (buf) => {
    let p = 0;
    for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) p = Math.max(p, Math.abs(v));
    return p;
  };
  // Encode en WAV : 16 ou 24 bits entiers, ou 32 bits flottants.
  function encodeWav(buf, bits = 16) {
    const ch = buf.numberOfChannels, n = buf.length, bps = bits / 8, float = bits === 32;
    const view = new DataView(new ArrayBuffer(44 + n * ch * bps));
    const str = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
    str(0, "RIFF"); view.setUint32(4, 36 + n * ch * bps, true); str(8, "WAVE");
    str(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, float ? 3 : 1, true);
    view.setUint16(22, ch, true); view.setUint32(24, buf.sampleRate, true);
    view.setUint32(28, buf.sampleRate * ch * bps, true); view.setUint16(32, ch * bps, true);
    view.setUint16(34, bits, true); str(36, "data"); view.setUint32(40, n * ch * bps, true);
    const data = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
    let o = 44;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < ch; c++, o += bps) {
        const s = Math.max(-1, Math.min(1, data[c][i]));
        if (float) view.setFloat32(o, s, true);
        else if (bits === 16) view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        else { const v = Math.round(s < 0 ? s * 0x800000 : s * 0x7fffff); view.setUint8(o, v & 255); view.setUint8(o + 1, (v >> 8) & 255); view.setUint8(o + 2, (v >> 16) & 255); }
      }
    }
    return new Blob([view], { type: "audio/wav" });
  }

  // Forme d'onde : un trait vertical par colonne de pixels (pic min/max de tous les canaux).
  // width / height : taille en pixels (par défaut celle affichée).
  function drawWave(canvas, buf, { color = "#5ee6a8", background = null, width, height } = {}) {
    const dpr = devicePixelRatio || 1;
    const w = (canvas.width = Math.max(1, Math.round(width ?? canvas.clientWidth * dpr)));
    const h = (canvas.height = Math.max(1, Math.round(height ?? canvas.clientHeight * dpr)));
    const g = canvas.getContext("2d");
    if (background) { g.fillStyle = background; g.fillRect(0, 0, w, h); } else g.clearRect(0, 0, w, h);
    g.fillStyle = color;
    const chans = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    const step = buf.length / w;
    for (let x = 0; x < w; x++) {
      let lo = 0, hi = 0;
      const a = Math.floor(x * step), b = Math.max(a + 1, Math.floor((x + 1) * step));
      for (const d of chans) for (let i = a; i < b; i++) { if (d[i] < lo) lo = d[i]; if (d[i] > hi) hi = d[i]; }
      g.fillRect(x, ((1 - hi) / 2) * h, 1, Math.max(1, ((hi - lo) / 2) * h));
    }
  }

  /* ---------- Timeline à poignées (vidéo ou audio) ---------- */
  // Retourne { root, canvas, start, end, playRange(), onchange } ; root est à insérer sous le média.
  function timeline(media, { thumbs = media instanceof HTMLVideoElement } = {}) {
    const root = el("div", { className: "timeline-wrap" });
    root.innerHTML = `
      <div class="timeline">
        <canvas class="timeline-thumbs"></canvas>
        <div class="timeline-shade is-left"></div>
        <div class="timeline-shade is-right"></div>
        <div class="timeline-sel"></div>
        <div class="timeline-head"></div>
        <input class="timeline-range" type="range" min="0" max="0" step="0.1" value="0" aria-label="Début du passage">
        <output class="timeline-tip is-start"></output>
        <input class="timeline-range" type="range" min="0" max="0" step="0.1" value="0" aria-label="Fin du passage">
        <output class="timeline-tip is-end"></output>
      </div>
      <div class="timeline-labels"><span></span><span class="is-length"></span><span></span></div>`;
    const bar = $(".timeline", root), canvas = $("canvas", root);
    const [start, end] = root.querySelectorAll("input");
    const [tipS, tipE] = root.querySelectorAll("output");
    const [labS, labL, labE] = root.querySelectorAll(".timeline-labels span");
    const dur = () => media.duration || 0;
    // Le max est arrondi au dixième supérieur : on rabat sur la durée réelle.
    const val = (r) => Math.min(+r.value, dur());
    const pct = (t) => `${(Math.min(t, dur()) / dur()) * 100}%`;
    const api = {
      root, canvas, onchange: null,
      get start() { return val(start); },
      get end() { return val(end); },
      playRange() { media.currentTime = val(start); playing = true; media.play(); },
    };

    function sync(changed) {
      if (+end.value - +start.value < 0.1) {
        if (changed === end) start.value = Math.max(0, +end.value - 0.1);
        else end.value = Math.min(+end.max, +start.value + 0.1);
      }
      const s = val(start), e = val(end);
      bar.style.setProperty("--s", pct(s));
      bar.style.setProperty("--e", pct(e));
      tipS.textContent = labS.textContent = fmtTime(s);
      tipE.textContent = labE.textContent = fmtTime(e);
      labL.textContent = fmtTime(e - s);
      // Quand les poignées se touchent, celle qui est près d'un bord doit rester attrapable.
      start.style.zIndex = s > dur() / 2 ? 4 : 3;
      if (changed) { media.currentTime = val(changed); api.onchange?.(); }
    }
    start.addEventListener("input", () => sync(start));
    end.addEventListener("input", () => sync(end));
    media.addEventListener("loadedmetadata", () => {
      if (!Number.isFinite(dur())) return status("Durée illisible.", true);
      start.max = end.max = Math.ceil(dur() * 10) / 10;
      start.value = 0;
      end.value = end.max;
      sync();
      if (thumbs) drawThumbs(media.src, dur(), canvas);
    });

    // Tête de lecture, et arrêt en fin de passage avec playRange().
    let playing = false;
    function tick() {
      bar.style.setProperty("--p", pct(media.currentTime));
      if (playing && media.currentTime >= val(end)) media.pause();
      if (!media.paused) requestAnimationFrame(tick);
    }
    media.addEventListener("play", tick);
    media.addEventListener("seeked", tick);
    media.addEventListener("pause", () => (playing = false));
    // Cliquer ou glisser sur la bande déplace la tête de lecture.
    const seekAt = (e) => {
      const r = bar.getBoundingClientRect();
      media.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * dur();
    };
    bar.addEventListener("pointerdown", (e) => {
      if (e.target.matches(".timeline-range")) return;
      bar.setPointerCapture(e.pointerId);
      seekAt(e);
    });
    bar.addEventListener("pointermove", (e) => bar.hasPointerCapture(e.pointerId) && seekAt(e));
    return api;
  }

  // Miniatures : une vidéo invisible est positionnée à intervalles réguliers et dessinée dans le canvas.
  // shortcut: pas de redessin au redimensionnement de la fenêtre (le canvas s'étire).
  const once = (target, ev) => new Promise((ok, ko) => {
    target.addEventListener(ev, ok, { once: true });
    target.addEventListener("error", () => ko(new Error("lecture de la vidéo impossible")), { once: true });
  });
  let thumbJob = 0;
  async function drawThumbs(src, duration, canvas) {
    const job = ++thumbJob, dpr = devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const g = canvas.getContext("2d");
    const v = el("video", { src, muted: true, preload: "auto" });
    try {
      await once(v, "loadeddata");
      const slot = h * (v.videoWidth / v.videoHeight || 16 / 9);
      const n = Math.ceil(w / slot);
      for (let i = 0; i < n && job === thumbJob; i++) {
        v.currentTime = Math.min(duration - 0.05, ((i + 0.5) * duration) / n);
        await once(v, "seeked");
        g.drawImage(v, i * slot * dpr, 0, slot * dpr, h * dpr);
      }
    } catch { /* miniatures facultatives */ }
    v.removeAttribute("src");
    v.load();
  }
  // Positionne une vidéo à t secondes et attend l'image.
  async function seek(video, t) {
    if (Math.abs(video.currentTime - t) < 1e-3 && video.readyState >= 2) return;
    video.currentTime = t;
    await once(video, "seeked");
  }

  /* ---------- Liste ordonnable (fusion, assemblage, GIF) ---------- */
  // Affiche les fichiers avec ↑ ↓ ✕ ; extra(file, i) peut ajouter des champs par ligne.
  function fileList(container, files, { extra, onchange } = {}) {
    function render() {
      container.replaceChildren(...files.map((f, i) => el("li", { className: "file-row" },
        el("span", { className: "file-name" }, `${i + 1}. ${f.name}`),
        el("span", { className: "chip" }, fmtSize(f.size)),
        extra?.(f, i),
        el("button", { className: "btn btn-sm", type: "button", disabled: i === 0, ariaLabel: `Monter ${f.name}`, onclick: () => move(i, -1) }, "↑"),
        el("button", { className: "btn btn-sm", type: "button", disabled: i === files.length - 1, ariaLabel: `Descendre ${f.name}`, onclick: () => move(i, 1) }, "↓"),
        el("button", { className: "btn btn-sm", type: "button", ariaLabel: `Retirer ${f.name}`, onclick: () => { files.splice(i, 1); changed(); } }, "✕"))));
    }
    const changed = () => { render(); onchange?.(); };
    function move(i, d) { [files[i], files[i + d]] = [files[i + d], files[i]]; changed(); }
    render();
    return { render: changed };
  }

  // Passe de la zone de dépôt à l'espace de travail ; « Autre fichier » rouvre le sélecteur.
  function showWork(work) {
    const zone = $("[data-dropzone]");
    zone.hidden = true;
    work.hidden = false;
    hideResult();
    status("");
  }
  const pickAgain = () => $("[data-dropzone] input[type=file]").click();

  window.Kit = {
    lib, qpdf, el, $, seg, radio, syncOutputs, download, fmtSize, fmtTime, param, baseName, status, run, result, hideResult,
    convert, mediaInfo, infoTable, ranges, loadPdf, pdfBlob, pdfView, renderPage, loadImage, canvasBlob, imageFormats, IMAGE_TYPES, extOf, makeZip, crc32, audioCtx, decodeAudio, newBuffer, slice, gainFade, peak,
    encodeWav, drawWave, timeline, seek, once, fileList, showWork, pickAgain,
  };
})();
