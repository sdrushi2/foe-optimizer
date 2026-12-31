// popup.js — menu opened by clicking the extension icon. Two groups of rows:
// - Your cities: one row per world (open worlds first): avatar, player · world, the
//   settlement stored with the city (or a problem of the open game tab), LIVE (only a
//   status: game open and city on), the switch of the city (what goes to FoE Optimizer)
//   and a ✕ that forgets the world (switched off while its game is open). Click on the
//   row = focus its game tab if open, otherwise open the game on that world.
// - Visited cities of every world, most recent first: avatar, player · world, a green
//   dot on the city being visited now, "visited … ago", switch and ✕ (with a confirmation
//   in the row); "Delete all" on the title row (with a confirmation there).
// Links: FoE Optimizer (the tool tab used last, or the site) and the monitor.
// The switches live in background.js (storage "sync"); the menu only shows them and is
// redrawn when they change while it is open. In the language of the browser (Italian, or
// English for all the others), changed with the IT | EN switch in the header.
const $ = (id) => document.getElementById(id);
const GAME = ["https://*.forgeofempires.com/game*"];
const isToolUrl = (u) => {
  try { const x = new URL(u); return (x.protocol === "https:" && x.hostname === "foe-optimizer.com") || (x.protocol === "http:" && x.hostname === "localhost"); }
  catch { return false; }
};
const TOOL_URL = "https://foe-optimizer.com/";
const LETTERS = "ABCDEFGHJKLMNOPQRSTUVWXYZ";

// ── Language: the browser's (1.0.4; Italian or English), IT | EN switch in the header (saved) ──
// Only the menu is translated; the monitor (debug) and the logs stay in English.
const TEXT = {
  it: {
    justNow: "ora", minAgo: (n) => `${n} min fa`, hAgo: (n) => `${n} h fa`, dAgo: (n) => `${n} g fa`,
    checking: "controllo…",
    noSignature: "Città non utilizzabile dal tool",
    noSignatureTip: "L'helper non indica più il file delle definizioni degli edifici del gioco (forse un suo aggiornamento): la città arriva ma FoE Optimizer non la può importare. Usa la bacchetta e manda a Sdrushi il Copy debug report del Monitor",
    notRunning: "Bridge non attivo qui · ricarica il gioco",
    asleep: "Scheda in pausa · aprila per aggiornare",
    oldScript: (v) => `Script del bridge vecchio (${v}) · ricarica il gioco`,
    conflictShort: "Due helper attivi: tienine uno",
    conflictTip: "FoE Helper e Forge Hammer sono attivi insieme e non possono funzionare insieme. Disattivane uno nella pagina delle estensioni del browser e ricarica il gioco",
    waitHelper: "In attesa di FoE Helper o Forge Hammer",
    notLoaded: (h) => `${h} · città non ancora caricata`,
    updated: (h, t) => `${h} · aggiornata ${t}`,
    lastPlayed: "Ultima partita", gameTab: "Scheda del gioco", world: (n) => `Mondo ${n}`,
    focusTab: "Porta in primo piano la scheda del gioco", openOn: (s) => `Apri il gioco su ${s}`,
    remove: "Elimina questa città dall'estensione",
    removeAccounts: "Elimina dall'estensione le tue città di questo mondo (tutti gli account)",
    removeOpen: "Chiudi il gioco di questo mondo per eliminare la città dall'estensione",
    empty: "Le tue città compaiono qui dopo che hai giocato con FoE Helper o Forge Hammer attivo.",
    tool: "Apri FoE Optimizer ↗", monitor: "Monitor", langTitle: "Lingua del menu",
    live: "LIVE", liveTip: "Gioco aperto: la città arriva a FoE Optimizer in diretta, a ogni modifica",
    yourCities: "Le tue città", visitedCities: "Città visitate",
    noVisits: "Le città che visiti nel gioco compaiono qui: accendile per portarle in FoE Optimizer.",
    onTip: (n) => `${n}: sincronizzata con FoE Optimizer. Clic per fermarla (in FoE Optimizer resta com'è)`,
    offTip: (n) => `${n}: non va in FoE Optimizer. Clic per portarla subito e tenerla aggiornata a ogni visita`,
    ownOnTip: (n) => `${n}: sincronizzata con FoE Optimizer a ogni modifica nel gioco. Clic per metterla in pausa`,
    ownOffTip: (n) => `${n}: in pausa, non va in FoE Optimizer. Clic per riprendere`,
    visitingNow: "La stai visitando ora", visitedAgo: (t) => `visitata ${t}`,
    confirmRemove: (n) => `Togliere ${n} dall'estensione?`, yes: "Togli", no: "Annulla",
    removeAll: "Elimina tutte", removeAllTip: "Toglie tutte le città visitate dall'estensione (in FoE Optimizer restano)",
    confirmRemoveAll: "Togliere tutte le città visitate?",
    outposts: { Vikings: "Vichinghi", Japanese: "Giappone", Egyptians: "Egizi", Aztecs: "Aztechi", Mughals: "Mughal", Pirates: "Pirati", Polynesia: "Polinesia" },
    outpostOk: (n) => `Insediamento ${n}`,
    outpostOkTip: "Memorizzato dall'estensione: arriva in FoE Optimizer con la città, anche a gioco chiuso. Si aggiorna ogni volta che apri l'insediamento nel gioco",
    outpostNo: "Nessun insediamento",
    outpostNoTip: "L'estensione non ha memorizzato un insediamento di questa città. Gli helper leggono l'insediamento solo quando lo apri nel gioco. Se ne hai uno, entraci una volta: l'estensione lo memorizza e arriva in FoE Optimizer con la città. Se non ne hai, ignora questa riga",
  },
  en: {
    justNow: "just now", minAgo: (n) => `${n} min ago`, hAgo: (n) => `${n} h ago`, dAgo: (n) => `${n} d ago`,
    checking: "checking…",
    noSignature: "City not usable by the tool",
    noSignatureTip: "The helper no longer points to the game's building definitions file (maybe one of its updates): the city arrives but FoE Optimizer cannot import it. Use the wand and send Sdrushi the Copy debug report from the Monitor",
    notRunning: "Bridge not running here · reload the game",
    asleep: "Tab paused · open it to update",
    oldScript: (v) => `Old bridge script (${v}) · reload the game`,
    conflictShort: "Two helpers on: keep only one",
    conflictTip: "FoE Helper and Forge Hammer are both active and cannot work together. Disable one in the browser's extensions page and reload the game",
    waitHelper: "Waiting for FoE Helper or Forge Hammer",
    notLoaded: (h) => `${h} · city not loaded yet`,
    updated: (h, t) => `${h} · updated ${t}`,
    lastPlayed: "Last played", gameTab: "Game tab", world: (n) => `World ${n}`,
    focusTab: "Bring the game tab to the front", openOn: (s) => `Open the game on ${s}`,
    remove: "Delete this city from the extension",
    removeAccounts: "Delete your cities of this world from the extension (every account)",
    removeOpen: "Close the game of this world to delete the city from the extension",
    empty: "Your cities appear here after you play with FoE Helper or Forge Hammer active.",
    tool: "Open FoE Optimizer ↗", monitor: "Monitor", langTitle: "Menu language",
    live: "LIVE", liveTip: "Game open: the city reaches FoE Optimizer live, at every change",
    yourCities: "Your cities", visitedCities: "Visited cities",
    noVisits: "The cities you visit in the game appear here: switch them on to bring them to FoE Optimizer.",
    onTip: (n) => `${n}: synced with FoE Optimizer. Click to stop it (it stays in FoE Optimizer as it is)`,
    offTip: (n) => `${n}: not sent to FoE Optimizer. Click to bring it there now and keep it updated at every visit`,
    ownOnTip: (n) => `${n}: synced with FoE Optimizer at every change in the game. Click to pause it`,
    ownOffTip: (n) => `${n}: paused, not sent to FoE Optimizer. Click to resume`,
    visitingNow: "You are visiting it now", visitedAgo: (t) => `visited ${t}`,
    confirmRemove: (n) => `Remove ${n} from the extension?`, yes: "Remove", no: "Cancel",
    removeAll: "Delete all", removeAllTip: "Removes every visited city from the extension (they stay in FoE Optimizer)",
    confirmRemoveAll: "Remove all visited cities?",
    outposts: { Vikings: "Vikings", Japanese: "Japan", Egyptians: "Egyptians", Aztecs: "Aztecs", Mughals: "Mughals", Pirates: "Pirates", Polynesia: "Polynesia" },
    outpostOk: (n) => `${n} settlement`,
    outpostOkTip: "Stored by the extension: it reaches FoE Optimizer with the city, also with the game closed. It is updated every time you open the settlement in the game",
    outpostNo: "No settlement",
    outpostNoTip: "The extension has not stored a settlement of this city. The helpers read the settlement only when you open it in the game. If you have one, enter it once: the extension stores it and it reaches FoE Optimizer with the city. If you have none, ignore this line",
  },
};
const BROWSER_LANG = /^it\b/i.test(chrome.i18n.getUILanguage()) ? "it" : "en";
let T = TEXT[BROWSER_LANG];

/** "it6" → "F", "zz1" → "Beta" (same rule as FoE Optimizer). */
function worldName(server) {
  if (server === "zz1") return "Beta";
  const m = /^([a-z]+)(\d+)$/.exec(server || "");
  if (!m || !(+m[2] > 0)) return server;
  const l = LETTERS[(+m[2] - 1) % LETTERS.length];
  // (1.0.3) the same letter in two countries (it1, en1): the code too, or the rows look the same
  return twins.has(l) ? `${l} (${server})` : l;
}
/** Letters shared by worlds of different countries among those in the menu. */
let twins = new Set();
function findTwins(servers) {
  const seen = new Map(); twins = new Set();
  for (const s of servers) { if (s === "zz1") continue; const n = +(/\d+$/.exec(s) || [0])[0]; if (!(n > 0)) continue; const l = LETTERS[(n - 1) % LETTERS.length]; if (seen.has(l) && seen.get(l) !== s) twins.add(l); seen.set(l, s); }
}
const timeAgo = (ts) => {
  const s = Math.round((Date.now() - ts) / 1000);
  return s < 60 ? T.justNow : s < 3600 ? T.minAgo(Math.floor(s / 60)) : s < 86400 ? T.hAgo(Math.floor(s / 3600)) : T.dAgo(Math.floor(s / 86400));
};

/** Focus the first tab matching `patterns` (optionally on `host`), or open `url`. */
async function focusOrOpen(patterns, url, host) {
  const tabs = (await chrome.tabs.query({ url: patterns })).filter(t => !host || new URL(t.url).host === host);
  if (tabs.length) {
    const t = tabs[0];
    await chrome.tabs.update(t.id, { active: true });
    await chrome.windows.update(t.windowId, { focused: true });
  } else await chrome.tabs.create({ url });
  window.close();
}

/** State of the game tabs from the service worker (helper found, last snapshot…). `quiet`: only
 *  the state, without asking the games for their city. */
function tabsState(quiet = false) {
  return new Promise((ok) => {
    const tm = setTimeout(() => ok(null), 2000);
    try { chrome.runtime.sendMessage({ type: "popup-status", quiet }, (r) => { clearTimeout(tm); ok(chrome.runtime.lastError ? null : r); }); }
    catch { clearTimeout(tm); ok(null); }
  });
}

/** Last state drawn (redrawn when the switches change while the menu is open). */
let last = null;
/** A ✕ waiting for its confirmation ("server|id", "*all" for "Delete all"): the list is not
 *  redrawn under it while it is open (the row would move away from the pointer). */
let confirming = null;
const redraw = () => draw(last.worlds, last.sync, last.open, last.st, last.VERSION);
/** Control that opened the confirmation (data-k): the keyboard focus goes back to it on Cancel. */
let opener = null, focusNext = null;
const cancel = () => { confirming = null; focusNext = opener; redraw(); };

async function show() {
  const VERSION = chrome.runtime.getManifest().version;
  $("version").textContent = "v" + (chrome.runtime.getManifest().version_name || VERSION);
  const { worlds = {}, sync = {}, lang: saved } = await chrome.storage.local.get(["worlds", "sync", "lang"]);
  setLang(saved === "it" || saved === "en" ? saved : BROWSER_LANG);
  const open = await chrome.tabs.query({ url: GAME });
  last = { worlds, sync, open, st: last && last.st, VERSION };
  draw(worlds, sync, open, last.st, VERSION);                         // at once with what is stored
  if (!open.length) return;
  // then with the live state of the game tabs (asked again if the extension did not answer).
  // (1.0.3) Drawn with the switches of now, not with those read before waiting
  const st = await tabsState() || await tabsState();
  if (st) last.st = st;
  if (!confirming) redraw();
}
// (1.0.3) while the menu is open the state of the game tabs is read again: opened with the game
// still loading, it stayed on "city not loaded yet"
setInterval(async () => {
  if (!last || confirming) return;
  const open = await chrome.tabs.query({ url: GAME });
  const st = open.length ? await tabsState(true) : last.st;
  if (confirming || (open.length && !st)) return;
  if (JSON.stringify([st, open.map(t => t.url)]) === JSON.stringify([last.st, last.open.map(t => t.url)])) return;
  last.st = st; last.open = open;
  redraw();
}, 2000);
// a new visit, a new world or a switch changed while the menu is open (the state is kept up
// to date also during a confirmation, and drawn when it ends)
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== "local" || !last || !(ch.sync || ch.worlds)) return;
  if (ch.sync) last.sync = ch.sync.newValue || {};
  if (ch.worlds) last.worlds = ch.worlds.newValue || {};
  if (!confirming) redraw();
});

/** Tells the extension (background.js) to change a switch, then redraws. */
async function toBackground(m) {
  await new Promise((ok) => { try { chrome.runtime.sendMessage(m, () => { void chrome.runtime.lastError; ok(); }); } catch { ok(); } });
  show();
}

/** State of one open game tab → class (live / wait / no), second line or tooltip. */
function tabLine(t, VERSION) {
  if (!t) return { cls: "wait", l2: T.checking };
  // (1.0.1) a tab put to sleep by Chrome (discarded/frozen) answers only when it is opened
  // (1.0.3: also when its state before the sleep is known, or it still looked LIVE)
  if (t.asleep) return { cls: "wait", l2: T.asleep };
  if (!t.version) return { cls: "wait", l2: T.notRunning };
  if (t.version !== VERSION) return { cls: "wait", l2: T.oldScript(t.version) };
  if (t.conflict) return { cls: "no", l2: T.conflictShort, tip: T.conflictTip };
  if (!t.helper) return { cls: "wait", l2: T.waitHelper };
  if (!t.lastCity) return { cls: "wait", l2: T.notLoaded(t.helper.n) };
  if (t.noSignature) return { cls: "no", l2: T.noSignature, tip: T.noSignatureTip };
  return { cls: "live", l2: T.updated(t.helper.n, timeAgo(t.lastCity)) };
}

/** One row per world in "Your cities" (the open ones first, with their live state, then the others by last use) and the visited cities of every world. */
function draw(worlds, sync, open, st, VERSION) {
  const tabs = (st && st.list) || [];
  const openByHost = new Map(open.map(t => [new URL(t.url).host, t]));
  findTwins(new Set([...Object.keys(worlds), ...Object.keys(sync), ...[...openByHost.keys()].map(h => h.split(".")[0])]));
  const cards = [];
  const shown = new Set();
  for (const [server, w] of Object.entries(worlds)) {
    const host = new URL(w.url).host;
    const tab = openByHost.get(host);
    const state = tab ? tabs.find(x => x.server === server) || tabs.find(x => x.url && new URL(x.url).host === host) : null;
    if (tab) shown.add(host);
    cards.push({ server, player: w.player, url: w.url, host, open: !!tab, state, ts: tab && state && state.lastCity ? state.lastCity : w.ts,
                 line: tab ? tabLine(st ? state : null, VERSION) : { cls: "", l2: `${w.helper || T.lastPlayed} · ${timeAgo(w.ts)}` } });
  }
  // open game tabs of a world not seen yet (no city received so far)
  for (const [host, tab] of openByHost) {
    if (shown.has(host)) continue;
    const state = tabs.find(x => x.url && new URL(x.url).host === host);
    const server = (state && state.server) || host.split(".")[0];
    cards.push({ server, player: state && state.player, url: tab.url, host, open: true, state, ts: Date.now(), line: tabLine(st ? state : null, VERSION) });
  }
  cards.sort((a, b) => (b.open - a.open) || (b.ts - a.ts));

  // two groups, rows like a table: your cities (one row per world, with the switch of the
  // city) and the visited cities of every world, most recent first
  const none = { own: {}, visited: [] };
  const mine = cards.flatMap(c => ownRows(c, sync[c.server] || none));
  // visited cities of every remembered world, also of a world without your city (its ✕ only
  // forgets your city); the state of its open tab, if any, for the green dot
  const visits = [];
  for (const [server, w] of Object.entries(sync)) {
    const c = cards.find(x => x.server === server) || { server, state: null };
    for (const v of w.visited || []) visits.push({ v, c });
  }
  visits.sort((a, b) => (b.v.ts || 0) - (a.v.ts || 0));
  const group = (title, rows, extra) => {
    const g = el("section", "group"), head = el("div", "gtitle"), tb = el("div", "table");
    head.append(el("span", "gname", title));
    if (extra) head.append(...extra);
    tb.append(...rows); g.append(head, tb); return g;
  };
  // "Delete all" on the title row of the visited cities (with a confirmation in the same row)
  const all = () => {
    if (confirming === "*all") {
      return [el("span", "ask-all", T.confirmRemoveAll), ...confirmButtons({ type: "sync-forget-all" })];
    }
    const b = el("button", "all", T.removeAll);
    b.type = "button";
    b.title = T.removeAllTip;
    b.dataset.k = "all";
    b.addEventListener("click", () => { confirming = "*all"; opener = "all"; redraw(); });
    return [b];
  };
  // both groups always, with a line of text when empty. The keyboard focus stays on the same
  // control after a redraw (a switch, a ✕), or goes to "Cancel" of a confirmation.
  const had = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
  $("worlds").replaceChildren(
    group(T.yourCities, mine.length ? mine : [el("div", "empty", T.empty)]),
    group(T.visitedCities, visits.length ? visits.map(x => visitedRow(x.v, x.c)) : [el("div", "empty", T.noVisits)], visits.length ? all() : null));
  const want = confirming ? "no" : focusNext || had;
  focusNext = null;
  const target = want && [...$("worlds").querySelectorAll("[data-k]")].find(x => x.dataset.k === want);
  if (target) target.focus();
}

/** "Remove" / "Cancel" of a confirmation (Escape = Cancel). */
function confirmButtons(m) {
  const yes = el("button", "yes", T.yes), no = el("button", "no", T.no);
  yes.type = no.type = "button";
  no.dataset.k = "no";
  yes.addEventListener("click", () => { confirming = null; toBackground(m); });
  no.addEventListener("click", cancel);
  return [yes, no];
}
// Escape closes a confirmation (and not the whole menu)
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && confirming) { e.preventDefault(); cancel(); } });

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/** Switch (on / off) for a city. */
function toggle(on, tip, onClick) {
  const b = el("button", "switch" + (on ? " on" : ""));
  b.type = "button";
  b.setAttribute("role", "switch");
  b.setAttribute("aria-checked", String(on));
  b.title = tip;
  b.setAttribute("aria-label", tip);
  b.append(el("span", "knob"));
  b.addEventListener("click", (e) => { e.stopPropagation(); b.disabled = true; onClick(); });
  return b;
}

/** Small picture of a city: the player's avatar, or the first letter. */
function face(avatar, name, fallback) {
  const f = el("span", "face");
  const letter = fallback || (name || "?").slice(0, 1).toUpperCase();
  if (avatar && /^https:\/\/[^/]*innogamescdn\.com\//.test(avatar)) {
    const img = document.createElement("img");
    img.src = avatar; img.alt = ""; img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => { img.remove(); f.textContent = letter; });
    f.append(img);
  } else f.textContent = letter;
  return f;
}

/** Rows of a world in "Your cities": one per own city (one per world, except a second
 *  account), or one without switch while no city has arrived yet. Avatar, player · world,
 *  LIVE (a status), switch of the city, ✕. Helper and last update in the tooltip; the second
 *  line is the settlement, or a problem of the open game. Click = its game tab. */
function ownRows(c, sw) {
  const name = worldName(c.server);
  const own = Object.entries(sw.own || {});
  return (own.length ? own : [[null, null]]).map(([id, o], i) => {
    const row = el("div", "row " + c.line.cls);
    row.tabIndex = 0;
    row.dataset.k = "row|" + c.server + "|" + id;
    row.setAttribute("role", "button");
    row.title = [c.line.tip || c.line.l2, c.open ? T.focusTab : T.openOn(c.server)].filter(Boolean).join("\n");
    const pic = face(o && o.avatar, null, name === "Beta" ? "β" : name.slice(0, 2));
    const info = el("span", "info");
    const l1 = el("div", "l1");
    // the world as players call it (A, B… Beta); the server code in the tooltip of the row
    const who = (o && o.name) || c.player;
    if (who) { const w = el("span", "srv", " · " + name); w.title = c.server; l1.append(el("span", "who", who), w); }
    else l1.append(el("span", "who", c.open ? T.gameTab + " · " + name : T.world(name)));
    info.append(l1);
    if (c.line.cls === "wait" || c.line.cls === "no") info.append(el("div", "l2", c.line.l2));
    // (0.10.5) the settlement stored with the city, also with the game closed: "Mughals
    // settlement", or "No settlement" while none was read (the helpers read it only when the
    // player opens it in the game)
    else if (o) {
      const f = o.outpost || null;
      const l2 = el("div", "l2 " + (f ? "ins-ok" : "ins-no"), f ? T.outpostOk(T.outposts[f] || f) : T.outpostNo);
      l2.title = f ? T.outpostOkTip : T.outpostNoTip;
      info.append(l2);
    }
    row.append(pic, info);
    // (0.10.3) LIVE = game open and city arriving: only a status, not a button
    // (1.0.3) on the row of the account that is playing, not always on the first
    if ((c.state && c.state.playerId ? c.state.playerId === id : i === 0) && c.open && c.line.cls === "live" && o && o.on) {
      const pill = el("span", "pill", T.live);
      pill.title = T.liveTip;
      row.append(pill);
    } else row.append(el("span", "pill-space"));
    if (o) {
      const sw1 = toggle(!!o.on, o.on ? T.ownOnTip(o.name) : T.ownOffTip(o.name), () => toBackground({ type: "sync-own", server: c.server, id, on: !o.on }));
      sw1.dataset.k = "sw|" + c.server + "|" + id;
      sw1.addEventListener("keydown", (e) => e.stopPropagation());
      row.append(sw1);
    } else row.append(el("span", "switch-space"));
    // (0.10.3) ✕ always visible, to the right of the switch
    if (i === 0) {
      // ✕: forgets this world and your city of it (background.js forgetWorld: its stored copy
      // and the definitions nothing else uses; with the last world, all of them). The visited
      // cities of that world stay. It comes back by itself at the next update from its game.
      // FoE Optimizer's cities stay. (0.10.7) On an open world it is there but switched off: the
      // game would send the city back at once
      const x = el("button", "forget", "✕");
      x.type = "button";
      x.disabled = c.open;
      x.dataset.k = "x|" + c.server;
      x.title = c.open ? T.removeOpen : own.length > 1 ? T.removeAccounts : T.remove;
      x.setAttribute("aria-label", x.title);
      x.addEventListener("click", async (e) => {
        e.stopPropagation();
        x.disabled = true;
        await new Promise((ok) => { try { chrome.runtime.sendMessage({ type: "forget-world", server: c.server }, () => { void chrome.runtime.lastError; ok(); }); } catch { ok(); } });
        show();
      });
      x.addEventListener("keydown", (e) => e.stopPropagation());
      row.append(x);
    } else row.append(el("span", "forget-space"));
    const go = () => focusOrOpen(GAME, c.url, c.host);
    row.addEventListener("click", go);
    row.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    return row;
  });
}

/** Row of a visited city: avatar, player · world (green dot while visiting it), "visited …
 *  ago", switch, ✕ (the confirmation takes the place of the row). */
function visitedRow(v, c) {
  const row = el("div", "row city");
  const key = c.server + "|" + v.id;
  if (confirming === key) {
    row.classList.add("ask");
    row.append(el("span", "nm", T.confirmRemove(v.name)), ...confirmButtons({ type: "sync-forget", server: c.server, id: v.id }));
    return row;
  }
  const info = el("span", "info");
  const l1 = el("div", "l1");
  const w = el("span", "srv", " · " + worldName(c.server)); w.title = c.server;
  l1.append(el("span", "who", v.name), w);
  if (c.state && c.state.visiting && c.state.visiting.id === v.id) { const dot = el("span", "now"); dot.title = T.visitingNow; dot.setAttribute("role", "img"); dot.setAttribute("aria-label", T.visitingNow); l1.append(dot); }
  info.append(l1);
  const when = el("span", "when", T.visitedAgo(timeAgo(v.ts)));
  const x = el("button", "rm", "✕");
  x.type = "button";
  x.title = T.remove;
  x.setAttribute("aria-label", T.remove + ": " + v.name);
  x.dataset.k = "rm|" + key;
  x.addEventListener("click", () => { confirming = key; opener = x.dataset.k; redraw(); });
  // (0.10.6) ✕ always visible, to the right of the switch, as for your cities
  const sw1 = toggle(!!v.on, v.on ? T.onTip(v.name) : T.offTip(v.name), () => toBackground({ type: "sync-visited", server: c.server, id: v.id, on: !v.on }));
  sw1.dataset.k = "vsw|" + key;
  row.append(face(v.avatar, v.name), info, when, sw1, x);
  return row;
}

/** Applies the language to the fixed texts and the IT | EN switch. */
function setLang(l) {
  T = TEXT[l];
  document.documentElement.lang = l;
  $("tool").textContent = T.tool;
  $("monitor").textContent = T.monitor;
  $("lang").title = T.langTitle;
  $("lang").setAttribute("aria-label", T.langTitle);
  for (const b of $("lang").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.lang === l));
}
for (const b of $("lang").querySelectorAll("button"))
  b.addEventListener("click", async () => { await chrome.storage.local.set({ lang: b.dataset.lang }); show(); });

/** Focus the tool tab used last (online or local, any port), or open the site. */
$("tool").addEventListener("click", async () => {
  const tabs = (await chrome.tabs.query({})).filter(t => isToolUrl(t.url))
    .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  if (tabs.length) {
    await chrome.tabs.update(tabs[0].id, { active: true });
    await chrome.windows.update(tabs[0].windowId, { focused: true });
  } else await chrome.tabs.create({ url: TOOL_URL });
  window.close();
});
$("monitor").addEventListener("click", async () => {
  const url = chrome.runtime.getURL("monitor.html");
  const ctx = chrome.runtime.getContexts ? await chrome.runtime.getContexts({ contextTypes: ["TAB"], documentUrls: [url] }) : [];
  if (ctx.length && ctx[0].tabId >= 0) {
    const t = await chrome.tabs.update(ctx[0].tabId, { active: true });
    await chrome.windows.update(t.windowId, { focused: true });
  } else await chrome.tabs.create({ url });
  window.close();
});
show();
