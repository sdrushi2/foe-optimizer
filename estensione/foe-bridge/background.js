// ─────────────────────────────────────────────────────────────────────────────
//  background.js — the bridge's service worker.
//
//  Forwards the game's light snapshots to the connected pages (FoE Optimizer
//  and the monitor). It keeps the building definitions (CityEntities, ~63 MB)
//  in IndexedDB, one copy per signature (= version of the game's file):
//  - a snapshot with a signature it does not have → it asks the game for the
//    definitions (once per game version), joins the parts and stores them;
//  - a page that does not have that signature → the extension sends them
//    itself, in parts, before the snapshot. The game never resends them.
//  When connecting, each page says what it is ("tool" or "monitor") and which
//  signature it already has ("hello"). FoE Optimizer asks for definitions only
//  when importing, and only for the world it is importing ("only").
//
//  Debug: the state of every game tab (world, helper, script version, last
//  status, last snapshot) is kept in memory and sent to the monitor and the
//  menu; diagnostic lines ("log") go to the monitor only.
//
//  Which cities go to FoE Optimizer (0.10.0, switches in the menu): per city a
//  switch. The player's own city starts ON; the last 10 visited cities of each
//  world are remembered (with their last package) and start OFF: switched ON,
//  the stored package goes to FoE Optimizer at once and every new visit keeps
//  it updated. Everything lives in storage.local (the service worker can be
//  stopped at any moment). The number on the icon (badge) is the number of
//  remembered cities.
//
//  (0.11.0) The service worker is stopped by Chrome ~30 s after the last event
//  and everything in memory goes. What must survive is in storage: the switches
//  ("sync", also cached in memory while the worker lives: only this file writes
//  it), the copies ("own:" / "visit:"), the worlds; in storage.session (emptied
//  with the browser or the extension) the fingerprints of the stored copies (an
//  unchanged city is not written again after a restart) and the definitions
//  asked to the game (their parts are accepted also by a restarted worker).
// ─────────────────────────────────────────────────────────────────────────────
const VERSION = chrome.runtime.getManifest().version;
const PART = 8 * 1024 * 1024;
const KEEP = 3;                  // stored definitions (most recent)
const KEEP_USED = 6;             // (1.0.3) at most, with the older ones a remembered city still needs
const GAME = ["https://*.forgeofempires.com/game*"];
// (1.0.4) the stored copies are for the extension's own pages only, not for its scripts in the
// game and in FoE Optimizer (they never read them; Firefox has no such setting)
try { chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" })?.catch?.(() => {}); } catch { /* not available */ }
/** Connected pages: port → { kind: "tool" | "monitor" | "?", known, noDefinitions, only, visits, sending } */
const ports = new Map();

// ── IndexedDB: "definitions" (signature → text) and "index" (signature → ts, MB) ──
let dbP = null;
function db() {
  dbP ||= new Promise((ok, ko) => {
    const r = indexedDB.open("foe-bridge", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("definitions", { keyPath: "signature" }); r.result.createObjectStore("index", { keyPath: "signature" }); };
    r.onsuccess = () => {
      const d = r.result;
      // (1.0.4) closed by the browser (site data cleared, disk error): opened again at the next
      // use. Before, no definitions were read or stored until the worker restarted
      const gone = () => { dbP = null; storedSigs = null; };
      d.onclose = gone;
      d.onversionchange = () => { d.close(); gone(); };
      ok(d);
    };
    r.onerror = () => { dbP = null; ko(r.error); };
  });
  return dbP;
}
const req = (r) => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
/** End of a transaction, whatever it is (an abort, e.g. disk full, fires no "error"). */
const ended = (t) => new Promise((ok) => { t.oncomplete = t.onerror = t.onabort = ok; });
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new Error(what + ": no answer in " + ms + " ms")), ms))]);
const short = (s) => String(s).slice(0, 48);
const str = (v, max) => typeof v === "string" && v.length <= max;

const send = (port, m) => { try { port.postMessage(m); return true; } catch (e) { ports.delete(port); log("a page went away (" + (e && e.message) + ")"); return false; } };
const monitors = () => [...ports].filter(([, st]) => st.kind === "monitor").map(([p]) => p);
const toMonitors = (m) => { for (const p of monitors()) send(p, m); };
/** Diagnostics in the log of the monitor (not sent to FoE Optimizer). */
function log(text) {
  for (const [p, st] of ports) if (st.kind === "monitor") { try { p.postMessage({ type: "log", text }); } catch { /* closed */ } }
}

/** Signatures stored in IndexedDB (from the small "index" store, cached). */
let storedSigs = null;
async function storedList() {
  try {
    const list = (await withTimeout((async () => req((await db()).transaction("index").objectStore("index").getAll()))(), 10000, "listing definitions")).sort((a, b) => b.ts - a.ts);
    storedSigs = new Set(list.map(v => v.signature));
    return list;
  } catch (e) { log("error listing definitions: " + (e && e.message)); return []; }
}
/** Are definitions stored for this signature? Cheap: no 63 MB read. */
async function hasDefinitions(signature) {
  if (!storedSigs) await storedList();
  return !!storedSigs && storedSigs.has(signature);
}
async function readDefinitions(signature) {
  const t0 = Date.now();
  try {
    if (!(await hasDefinitions(signature))) { log(`stored definitions for ${short(signature)}: none`); return null; }
    const v = await withTimeout((async () => req((await db()).transaction("definitions").objectStore("definitions").get(signature)))(), 10000, "reading definitions");
    log(`stored definitions for ${short(signature)}: ${v ? (v.text.length / 1e6).toFixed(1) + " MB" : "none"} (read in ${Date.now() - t0} ms)`);
    return v ? v.text : null;
  } catch (e) { log("error reading definitions: " + (e && e.message)); return null; }
}

/** (0.11.0) The text of the last definitions read (or just arrived from the game) is kept a
 *  little while: two pages asking together, the city that follows a request and the stored
 *  cities sent with it share ONE read of ~63 MB (before: one read and one copy per page and
 *  per city, and a page could get the same definitions two or three times). */
const HOLD_MS = 20000;
let held = null;   // { signature, p: Promise<string|null>, timer }
function hold(signature, p) {
  if (held) clearTimeout(held.timer);
  held = { signature, p, timer: setTimeout(() => { held = null; }, HOLD_MS) };
  return p;
}
function definitionsText(signature) {
  if (held && held.signature === signature) return hold(signature, held.p);
  return hold(signature, readDefinitions(signature));
}
const unhold = (signatures) => { if (held && (!signatures || signatures.includes(held.signature))) { clearTimeout(held.timer); held = null; } };

async function storeDefinitions(signature, text, gameVersion) {
  const d = await db();
  const t = d.transaction(["definitions", "index"], "readwrite");
  t.objectStore("definitions").put({ signature, text });
  t.objectStore("index").put({ signature, ts: Date.now(), mb: +(text.length / 1e6).toFixed(1), gameVersion: gameVersion || null, gameVersions: gameVersion ? [gameVersion] : [] });
  await new Promise((ok, ko) => { t.oncomplete = ok; t.onerror = () => ko(t.error); t.onabort = () => ko(t.error || new Error("transaction aborted")); });
  // (1.0.3) the older ones a remembered city still needs stay too: without them it could never
  // be imported again
  const inUse = await signaturesInUse().catch(() => new Set());
  const old = (await storedList()).filter((v, i) => i >= KEEP_USED || (i >= KEEP && !inUse.has(v.signature)));
  if (old.length) {
    await deleteDefinitions(old.map(v => v.signature));
    log(`old definitions removed: ${old.map(v => short(v.signature)).join(", ")}`);
    await storedList();
  }
}
async function deleteDefinitions(signatures) {
  const t = (await db()).transaction(["definitions", "index"], "readwrite");
  for (const s of signatures) { t.objectStore("definitions").delete(s); t.objectStore("index").delete(s); }
  await ended(t);
  unhold(signatures);
}
/** Definitions needed by a remembered world, by a stored visited city or by an open game. */
async function signaturesInUse() {
  const used = new Set(Object.values(await worldsGet()).map(w => w.signature).filter(Boolean));
  const visited = await syncEdit(async (sync) => {
    // rows of 0.10.x have no signature: read from their package once, and written in the row
    const sigs = new Set(), old = [];
    for (const [s, x] of Object.entries(sync)) for (const v of x.visited || []) { if (v.sig) sigs.add(v.sig); else old.push([s, v]); }
    let changed = false;
    if (old.length) {
      const got = await chrome.storage.local.get(old.map(([s, v]) => pkgKey(s, v.id)));
      for (const [s, v] of old) { const p = got[pkgKey(s, v.id)]; if (p && typeof p.signature === "string") { v.sig = p.signature; sigs.add(v.sig); changed = true; } }
    }
    return [sigs, changed];
  });
  for (const s of visited) used.add(s);
  const open = new Set((await gameTabs()).map(t => t.id));
  for (const [id, st] of gameState) if (open.has(id) && st.signature) used.add(st.signature);
  return used;
}
/** Deletes the stored definitions nothing uses (after a city was forgotten). Worlds remembered
 *  by the early prototypes have no signature: while one remains nothing is deleted (they could
 *  be its). Always in worldsQueue. */
async function cleanDefinitions() {
  if (Object.values(await worldsGet()).some(w => !w.signature)) return [];
  const used = await signaturesInUse();
  const removed = (await storedList()).map(v => v.signature).filter(s => !used.has(s));
  if (removed.length) await deleteDefinitions(removed);
  toMonitors({ type: "stored", list: await storedList() });
  return removed;
}
async function clearStored() {
  const t = (await db()).transaction(["definitions", "index"], "readwrite");
  t.objectStore("definitions").clear(); t.objectStore("index").clear();
  await ended(t);
  storedSigs = new Set();
  unhold();
  incoming.clear();
}

// ── Game tabs ──
/** tabId → { page, server, url, helper, version, gameVersion, status, statusTs, lastCity, signature, map, player, playerId, stale, visiting, last } (in memory: rebuilt after a restart) */
const gameState = new Map();
async function gameTabs() { return chrome.tabs.query({ url: GAME }); }

/** (1.0.1) The state of the game tabs survives the service worker's restarts: Chrome stops it
 *  after ~30 s without work, and the menu opened later found every tab without a state. The
 *  game tabs left in the background (throttled or frozen by Chrome) answered too late to the
 *  snapshot asked then, and the menu said "Bridge not running here · reload the game" until the
 *  tab was looked at again. Kept in storage.session (emptied when the browser closes or the
 *  extension is updated), without `last` (the city message: too big, and in memory anyway). */
const TABS_KEY = "gameTabs";
let saveTabsTimer = null;
function saveTabs() {
  clearTimeout(saveTabsTimer);
  saveTabsTimer = setTimeout(() => {
    const o = {};
    for (const [id, st] of gameState) { const { last, ...rest } = st; o[id] = rest; }
    chrome.storage.session.set({ [TABS_KEY]: o }).catch(() => {});
  }, 500);
}
const tabsRestored = (async () => {
  try {
    const { [TABS_KEY]: o } = await chrome.storage.session.get(TABS_KEY);
    if (!o || typeof o !== "object") return;
    const open = new Set((await gameTabs()).map(t => t.id));
    for (const [id, st] of Object.entries(o)) {
      const n = Number(id);
      if (!open.has(n) || !st || typeof st !== "object") continue;
      // a message from the tab arrived first: its values are newer, the others stay (1.0.3:
      // before they were lost, and the menu said "waiting for FoE Helper" on a working game).
      // Unless the page was reloaded meanwhile
      const now = gameState.get(n);
      if (!now) gameState.set(n, st);
      else if (now.page === st.page) for (const k of Object.keys(st)) if (!(k in now)) now[k] = st[k];
    }
  } catch { /* not important: the tabs send their state again at the next change */ }
})();

/** (0.11.0) tabId → time a snapshot was last asked to that game. Every page that connects or
 *  comes back to its tab asks for one, and each costs the game page ~20 ms (the city read
 *  and turned into text): asks close together (the tool sends two when it starts, two tool
 *  pages, the menu) are one. The answer goes to every connected page; a page that connects
 *  after it came gets it from memory. `force`: always ask (a switch just turned on). */
const SNAP_MS = 2000;
const asked = new Map();
async function requestSnapshot({ port = null, force = false } = {}) {
  const tabs = await gameTabs();
  const now = Date.now();
  for (const t of tabs) {
    const at = asked.get(t.id) || 0;
    if (!force && now - at < SNAP_MS) {
      const last = gameState.get(t.id)?.last;
      if (port && last && last.at >= at) deliver({ ...last.msg }, { tool: allowed(last.msg, last.toTool), only: [port] });
      continue;
    }
    asked.set(t.id, now);
    chrome.tabs.sendMessage(t.id, { type: "request-snapshot" }).catch((e) => log(`tab ${t.id}: no bridge script answering (${e && e.message}); it is injected again when the extension starts, or reload the game`));
  }
  return tabs.length;
}
function tabInfo(tab, m) {
  let st = gameState.get(tab.id) || {};
  // (1.0.3) another load of the page (reload, other world, helper turned off): start over
  if (str(m.page, 40) && st.page !== m.page) st = { page: m.page };
  st.url = tab.url || st.url;
  if (str(m.server, 20)) st.server = m.server;
  if (str(m.version, 40)) st.version = m.version;
  if (m.helper && str(m.helper.n, 40)) st.helper = { n: m.helper.n, v: str(m.helper.v, 40) ? m.helper.v : null };
  if (str(m.gameVersion, 40)) st.gameVersion = m.gameVersion;
  const map = str(m.map, 40) || m.map === null ? m.map : undefined;
  if (m.type === "city" && m.kind === "visited") { st.visiting = { id: cityKey(m), name: m.player || "" }; st.map = "OtherPlayer"; st.conflict = false; }
  else if (m.type === "city") { st.stale = !newest(m); st.playerId = cityKey(m); st.lastCity = m.ts || Date.now(); st.noSignature = !m.signature; st.signature = m.signature || st.signature; st.map = map ?? st.map; st.player = m.player || st.player; st.reason = m.reason; st.prepMs = Number.isFinite(m.prepMs) ? m.prepMs : null; st.conflict = false; }
  if (m.type === "map") { st.map = map ?? st.map; if (m.map !== "OtherPlayer") st.visiting = null; }
  if (m.type === "status") { st.status = String(m.status).slice(0, 500); st.statusTs = Date.now(); st.conflict = !!m.conflict; }
  gameState.set(tab.id, st);
  saveTabs();
  sendTabs();
  if (st.signature && st.gameVersion) noteGameVersion(st.signature, st.gameVersion);
  return st;
}

/** (1.0.3) Two tabs of the same city: the one where the game moved last is right, the other keeps
 *  the city of when it was loaded and sent it back over the new one at every request.
 *  "server|player id" → time of the last signal of the game seen (kept in storage.session). */
let lastMove = {}, lastMoveTimer = null;
const lastMoveRead = chrome.storage.session.get("lastMove").then(({ lastMove: o }) => { if (o && typeof o === "object") for (const k of Object.keys(o)) lastMove[k] = Math.max(lastMove[k] || 0, Number(o[k]) || 0); }).catch(() => {});
/** Is this own city as new as the newest seen? (Without the time, old script: yes.) */
function newest(m) {
  if (!Number.isFinite(m.gameTs)) return true;
  const k = m.server + "|" + cityKey(m);
  if (m.gameTs < (lastMove[k] || 0)) return false;
  if (m.gameTs > (lastMove[k] || 0)) {
    lastMove[k] = m.gameTs;
    clearTimeout(lastMoveTimer);
    lastMoveTimer = setTimeout(() => lastMoveRead.then(() => chrome.storage.session.set({ lastMove })).catch(() => {}), 300);
  }
  return true;
}

/**
 * The client version goes with the definitions it uses: when a tab knows both (signature
 * of its city, client version) the stored definitions with that signature get it, also
 * those stored before the version was read. A client update that keeps the same
 * definitions adds its version to the list (gameVersions, oldest first, last 5).
 */
const notedVersions = new Set();
async function noteGameVersion(signature, version) {
  const key = signature + "|" + version;
  if (notedVersions.has(key)) return;
  notedVersions.add(key);
  try {
    if (!(await hasDefinitions(signature))) { notedVersions.delete(key); return; }   // not stored yet: tried again later
    const d = await db();
    const v = await req(d.transaction("index").objectStore("index").get(signature));
    if (!v) { notedVersions.delete(key); return; }
    const list = v.gameVersions || (v.gameVersion ? [v.gameVersion] : []);
    if (list.includes(version)) return;
    v.gameVersions = [...list, version].slice(-5);
    v.gameVersion = version;
    const t = d.transaction("index", "readwrite");
    t.objectStore("index").put(v);
    await ended(t);
    const stored = await storedList();
    toMonitors({ type: "stored", list: stored });
  } catch (e) { notedVersions.delete(key); log("could not note the game version: " + (e && e.message)); }
}
let tabsTimer = null;
/** Game tabs → monitors (grouped: at most every 300 ms; nothing without a monitor). */
function sendTabs() {
  clearTimeout(tabsTimer);
  if (!monitors().length) return;
  tabsTimer = setTimeout(async () => {
    const list = await tabsReport();
    toMonitors({ type: "tabs", list, pages: pagesReport() });
  }, 300);
}
async function tabsReport() {
  await tabsRestored;
  const open = await gameTabs();
  const ids = new Set(open.map(t => t.id));
  let gone = false;
  for (const id of [...gameState.keys()]) if (!ids.has(id)) { gameState.delete(id); gone = true; }
  if (gone) saveTabs();
  // (1.0.1) discarded / frozen by Chrome: the menu says to open the tab, not to reload the game
  return open.map(t => { const { last, ...st } = gameState.get(t.id) || {}; return { tab: t.id, url: t.url, incognito: t.incognito, asleep: !!(t.discarded || t.frozen), ...st }; });
}
function pagesReport() {
  const c = { tool: 0, monitor: 0, other: 0 };
  for (const st of ports.values()) c[st.kind === "tool" || st.kind === "monitor" ? st.kind : "other"]++;
  return c;
}
chrome.tabs.onRemoved.addListener((id) => {
  asked.delete(id);
  // definitions on their way from that tab: never complete now (their parts free the memory,
  // and another game of the same version can be asked at once)
  for (const a of incoming.values()) if (a.tab === id) { a.parts = null; a.arrived = 0; a.askedAt = 0; }
  if (gameState.delete(id)) { saveTabs(); sendTabs(); }
});

/** Cuts at about every PART characters, never between the two halves of a surrogate pair
 *  (an emoji cut in two would become "�" on the way). */
function cut(text) {
  const out = [];
  for (let i = 0; i < text.length;) {
    let j = Math.min(i + PART, text.length);
    if (j < text.length) { const c = text.charCodeAt(j - 1); if (c >= 0xD800 && c <= 0xDBFF) j--; }
    out.push(text.slice(i, j)); i = j;
  }
  return out;
}
function sendDefinitions(port, signature, text) {
  const pieces = cut(text);
  log(`sending the definitions to a page (${ports.get(port)?.kind || "?"}): ${pieces.length} parts`);
  for (let i = 0; i < pieces.length; i++)
    if (!send(port, { type: "definitions", signature, part: i, parts: pieces.length, text: pieces[i] })) return false;
  return true;
}
/** (0.11.0) The definitions to one page, once: a send already on its way to that page is
 *  awaited, not repeated (the request of an import and the city that follows it each sent
 *  the 63 MB before). Resolves to true when the page has them. */
async function giveDefinitions(port, st, signature) {
  if (st.known === signature) return true;
  if (st.sending && st.sending.signature === signature) return st.sending.p;
  const p = (async () => {
    const text = await definitionsText(signature);
    if (!text || !ports.has(port)) return false;
    if (st.known === signature) return true;
    if (!sendDefinitions(port, signature, text)) return false;
    st.known = signature; st.gaveAt = Date.now();
    return true;
  })();
  st.sending = { signature, p };
  try { return await p; } finally { if (st.sending && st.sending.p === p) st.sending = null; }
}

/** Definitions on their way from the game: signature → { askedAt, tab, parts[], arrived, waiting: Map(port → Map(city → last snapshot)) } */
const incoming = new Map();
const ASK_AGAIN_MS = 60000;
const PARTS_IDLE_MS = 120000;   // a transmission with no part for 2 minutes is dropped (tab gone, game reloaded)

/** Ask the game for the definitions (once a minute at most per signature). Without a tab
 *  (a stored city): an open game that uses them, if any. */
function askGame(signature, tab, { again = false } = {}) {
  let a = incoming.get(signature);
  if (!a) { a = { askedAt: 0, parts: null, arrived: 0, waiting: new Map() }; incoming.set(signature, a); }
  if (tab == null) for (const [id, s] of gameState) if (s.signature === signature) { tab = id; break; }
  if (tab == null || (!again && Date.now() - a.askedAt < ASK_AGAIN_MS)) return a;
  a.askedAt = Date.now(); a.tab = tab;
  chrome.tabs.sendMessage(tab, { type: "request-definitions" }).catch((e) => log("asking the game for definitions failed: " + (e && e.message)));
  // remembered in storage.session: a worker restarted while the parts arrive still takes them
  chrome.storage.session.get("asked").then(({ asked: s = {} }) => {
    for (const [k, t] of Object.entries(s)) if (Date.now() - t > PARTS_IDLE_MS) delete s[k];
    s[signature] = a.askedAt;
    return chrome.storage.session.set({ asked: s });
  }).catch(() => {});
  toMonitors({ type: "status", status: `new definitions (${short(signature)}): asked the game once (sent in the background, in small slices)` });
  return a;
}
/** A city waiting for the definitions of a page: the last one of each city (an own city and
 *  a visit waiting together both arrive). */
function wait(signature, tab, port, msg) {
  const a = askGame(signature, tab);
  let w = a.waiting.get(port);
  if (!w) a.waiting.set(port, w = new Map());
  w.set((msg.kind === "visited" ? "v|" : "o|") + msg.server + "|" + cityKey(msg), msg);
}

/** Is this city still to go to FoE Optimizer? Checked again right before sending (the
 *  definitions may take seconds, and a switch may change or a city be forgotten meanwhile).
 *  `fallback`: the answer of noteCity, when the switches are not loaded. */
function allowed(msg, fallback = true) {
  if (!syncMem) return fallback;
  const w = syncMem[msg.server];
  const id = cityKey(msg);
  if (msg.kind === "visited") { const v = w && (w.visited || []).find(x => x.id === id); return !!(v && v.on); }
  const o = w && w.own && w.own[id];
  // a live own city not remembered yet is remembered by noteCity (ON); a stored copy needs its row
  return o ? !!o.on : msg.reason === "stored" ? false : fallback;
}

/** Game snapshot → the pages, preceded by the definitions if the page wants them and lacks them.
 *  `tool: false` = not to FoE Optimizer (city switched off: the monitor still gets it);
 *  `only` = just these pages (stored cities sent to one page). Pages are served in parallel:
 *  one waiting for 63 MB does not hold back the others. */
async function deliver(msg, { tool = true, only = null } = {}) {
  const S = msg.signature;
  const targets = [...ports].filter(([port, st]) => (!only || only.includes(port)) && (tool || st.kind === "monitor"));
  if (!S) {
    // no reliable signature (see game-main.js): the city goes to the monitor, no definitions
    log(`snapshot from ${msg.server} without a definitions signature: nothing stored, FoE Optimizer cannot import it`);
    for (const [port, st] of targets) if (st.kind === "monitor") send(port, msg);
    return;
  }
  log(`${msg.kind === "visited" ? "visited city" : "snapshot"} from ${msg.server} (${msg.player || "?"}, ${msg.reason}, ${(msg.json.length / 1024).toFixed(0)} KB, signature ${short(S)})${tool ? "" : ", NOT for FoE Optimizer (switched off)"}, connected pages: ${ports.size}`);
  const out = (port, st) => { if (st.kind === "monitor" || allowed(msg, tool)) send(port, msg); };
  let waiting = false;
  await Promise.all(targets.map(async ([port, st]) => {
    if (msg.kind === "visited" && st.kind !== "monitor") {
      const k = msg.server + "|" + cityKey(msg);
      st.visits[k] = Math.max(st.visits[k] || 0, msg.ts || 0);
    }
    // the page has them, or wants the definitions of another world only, or none for now
    if (st.known === S || (st.only && st.only !== S) || st.noDefinitions) { out(port, st); return; }
    if (await giveDefinitions(port, st, S)) out(port, st);
    else if (ports.has(port)) { waiting = true; wait(S, msg.tab, port, msg); }
  }));
  // get them ready anyway (once per game version), even if no page wants them now
  // (1.0.3) not again and again when they could not be saved (disk full): the game would send
  // 63 MB at every change
  if (!waiting && !(await hasDefinitions(S)) && !(await notSavedLately(S))) askGame(S, msg.tab);
}
const NOT_SAVED_MS = 30 * 60000;
const notSavedLately = async (signature) => { const { notSaved } = await chrome.storage.session.get("notSaved").catch(() => ({})); return !!notSaved && notSaved.signature === signature && Date.now() - notSaved.at < NOT_SAVED_MS; };

const MAX_PARTS = 512;              // 0.11.0: parts of 512 K characters (game-main.js): ~120 today, room for four times that
const MAX_PART_CHARS = 16 * 1024 * 1024;
/** signature → time of the last immediate re-ask after a broken text (once a minute at most) */
const retriedBad = new Map();
async function partFromGame(m, tab) {
  // only well-formed parts of definitions the extension asked for (any script in the game
  // page could send messages: they must not fill the worker's memory or the store)
  if (typeof m.signature !== "string" || !m.signature || m.signature.length > 300
      || !Number.isInteger(m.parts) || m.parts < 1 || m.parts > MAX_PARTS
      || !Number.isInteger(m.part) || m.part < 0 || m.part >= m.parts
      || typeof m.text !== "string" || m.text.length > MAX_PART_CHARS) { log("definitions part refused: malformed"); return; }
  let a = incoming.get(m.signature);
  if (!a || !a.askedAt) {
    // (0.11.0) asked by this extension before the worker was restarted (storage.session)?
    const { asked: s = {} } = await chrome.storage.session.get("asked").catch(() => ({}));
    if (!(Date.now() - (s[m.signature] || 0) < PARTS_IDLE_MS)) { log(`definitions part refused: not asked (${short(m.signature)})`); return; }
    a = incoming.get(m.signature);
    if (!a) incoming.set(m.signature, a = { askedAt: 0, parts: null, arrived: 0, waiting: new Map() });
    a.askedAt ||= s[m.signature]; a.tab ??= tab;
  }
  if (m.part % 10 === 0 || m.part === m.parts - 1) log(`definitions part ${m.part + 1}/${m.parts} from the game`);   // one line in ten (0.11.0: ~120 parts)
  // a new transmission (game reloaded, helper changed…) starts over: parts of two are never mixed
  const tx = typeof m.tx === "string" ? m.tx.slice(0, 64) : "";
  if (!a.parts || a.parts.length !== m.parts || a.tx !== tx) { a.parts = new Array(m.parts).fill(null); a.arrived = 0; a.tx = tx; a.total = null; a.tab = tab; }
  if (a.parts[m.part] == null) { a.parts[m.part] = m.text; a.arrived++; }
  if (str(m.gameVersion, 40)) a.gameVersion = m.gameVersion;
  if (Number.isInteger(m.total)) a.total = m.total;
  clearTimeout(a.idle);
  a.idle = setTimeout(() => { if (a.parts) log(`definitions ${short(m.signature)}: no part for ${PARTS_IDLE_MS / 1000} s, the parts arrived are dropped`); a.parts = null; a.arrived = 0; a.askedAt = 0; }, PARTS_IDLE_MS);
  if (a.arrived !== m.parts) {
    // the last part came and some are missing (the worker was restarted in the middle of the
    // transmission): the game sends them again at once, whole (once a minute at most)
    if (m.part === m.parts - 1 && Date.now() - (a.reaskedAt || 0) > ASK_AGAIN_MS) { a.reaskedAt = Date.now(); log("definitions incomplete (parts lost): asked the game again"); askGame(m.signature, tab, { again: true }); }
    return;
  }
  clearTimeout(a.idle);
  incoming.delete(m.signature);
  const text = a.parts.join("");
  a.parts = null;
  const status = (status) => toMonitors({ type: "status", status });
  // complete and from one transmission (tx): the length must be the one the game declared.
  // No JSON.parse here: ~700 ms of worker and +120 MB of memory for 63 MB, once per game
  // version; the pages parse the text anyway when they use it.
  const bad = text[0] !== "{" || text[text.length - 1] !== "}" ? "the parts do not form a JSON object"
    : a.total != null && text.length !== a.total ? `length ${text.length} instead of ${a.total}` : null;
  if (bad) {
    // a broken text reaches nobody: not the store, not the pages waiting for it. They keep
    // waiting: the game is asked again at once (once a minute at most, so a game that always
    // sends broken text cannot make a loop) and the new transmission goes to them.
    const again = tab != null && Date.now() - (retriedBad.get(m.signature) || 0) > ASK_AGAIN_MS;
    status("definitions NOT stored and NOT passed on: " + bad + (again ? " (asked the game again)" : ""));
    if (again) {
      retriedBad.set(m.signature, Date.now());
      const b = askGame(m.signature, tab);
      for (const [port, w] of a.waiting) b.waiting.set(port, w);
    }
    return;
  }
  // the pages waiting for them (and those asking in the next seconds) get this text, not a re-read
  hold(m.signature, Promise.resolve(text));
  try {
    await storeDefinitions(m.signature, text, a.gameVersion);
    status(`definitions stored in the extension (${(text.length / 1e6).toFixed(1)} MB)`);
  } catch (e) {
    status("definitions NOT stored (the pages get them anyway): " + (e && e.message));
    chrome.storage.session.set({ notSaved: { signature: m.signature, at: Date.now() } }).catch(() => {});
  }
  await Promise.all([...a.waiting].map(async ([port, w]) => {
    const st = ports.get(port);
    if (st && await giveDefinitions(port, st, m.signature)) for (const msg of w.values()) if (st.kind === "monitor" || allowed(msg, msg.toTool !== false)) send(port, msg);
  }));
}

/** (1.0.3) Can these definitions still arrive from an open game? (Yes also while it is not known
 *  which ones a game has: just opened, or the worker has just started.) */
async function canCome(signature) {
  const a = incoming.get(signature);
  if (a && a.askedAt && Date.now() - a.askedAt < PARTS_IDLE_MS) return true;
  return (await tabsReport()).some(t => !t.asleep && (!t.signature || t.signature === signature));
}

/** A message from one of the extension's own pages (menu, monitor), not from a web page. */
const fromExtension = (sender) => !!sender && typeof sender.url === "string" && sender.url.startsWith(chrome.runtime.getURL(""));

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "foe-bridge") return;
  // the monitor (an extension page) gets more than FoE Optimizer (cities switched off, the
  // log): a web page never becomes one
  const ext = fromExtension(port.sender);
  ports.set(port, { kind: "?", known: null, noDefinitions: false, only: null, visits: {}, sending: null });
  // (0.11.1) a page put in the back/forward cache closes its port with an error: read it, or
  // Chrome lists it as "Unchecked runtime.lastError" in the extension's errors
  port.onDisconnect.addListener(() => { void chrome.runtime.lastError; ports.delete(port); sendTabs(); });
  port.onMessage.addListener(async (m) => {
    const st = ports.get(port);
    if (!m || !st) return;
    if (m.type === "hello" || m.type === "request") {
      if (m.kind === "tool" || (m.kind === "monitor" && ext)) st.kind = m.kind;
      // (0.11.0) messages of one page are handled while the previous ones still wait (snapshot,
      // 63 MB read): a request for definitions stays open (a minute, as the site waits) until
      // the page has them, also if a plain snapshot request comes right after it (before, that
      // one cleared it and the import failed after 60 s); and definitions given a moment ago
      // are not sent again for a second request of the same import (before: 2 × 63 MB)
      const now = Date.now();
      const only = str(m.only, 300) && m.only ? m.only : null, noDefinitions = !!m.noDefinitions;
      const open = st.only && !st.noDefinitions && st.known !== st.only && now < st.onlyUntil;
      if (!(noDefinitions && open)) { st.noDefinitions = noDefinitions; st.only = only; st.onlyUntil = now + ASK_AGAIN_MS; }
      const sig = str(m.signature, 300) ? m.signature : null;
      if (!(sig === null && st.known && now - (st.gaveAt || 0) < 5000)) st.known = sig;
      // visited cities the page already has (key → time of the visit): not sent again from the store
      if (m.visits && typeof m.visits === "object") {
        st.visits = {};
        for (const [k, t] of Object.entries(m.visits).slice(0, 2000)) if (Number.isFinite(t)) st.visits[k] = t;
      }
      log(`${m.type} from a page (${st.kind}; definitions it has: ${st.known ? short(st.known) : "none"}${st.only ? "; wants " + short(st.only) : ""}${st.noDefinitions ? "; no definitions wanted" : ""})`);
      const n = await requestSnapshot({ port });
      send(port, { type: "game-tabs", n });
      sendTabs();
      if (st.kind !== "monitor") {
        // (0.10.2) the page asks for definitions for an import: from the store at once, also with
        // no game open (before, they went out only together with a city from an open game, so a
        // stored city could never be imported with the game closed)
        const wanted = !st.noDefinitions && st.only && st.known !== st.only ? st.only : null;
        if (wanted && !(await giveDefinitions(port, st, wanted)) && ports.has(port) && !(await canCome(wanted))) {
          // (1.0.3) not stored and no open game has them: the import stops now, not after a minute
          if (st.only === wanted) { st.only = null; st.noDefinitions = true; }
          send(port, { type: "no-definitions", signature: wanted });
        }
        // own cities (last copy) and visited cities switched on are not in the games when they
        // are closed: they come from the store
        sendOwn([port]); sendVisits([port]);
      }
    } else if (m.type === "ping") {
      send(port, { type: "pong", gameTabs: (await gameTabs()).length });
    } else if (m.type === "stored") {
      send(port, { type: "stored", list: await storedList() });
    } else if (m.type === "clear" && ext) {
      await clearStored();
      log("stored definitions cleared: fresh snapshot asked to the open games");
      send(port, { type: "stored", list: [] });
      requestSnapshot({ force: true });   // the cities come back at once and the games send the definitions again
    } else if (m.type === "tabs") {
      send(port, { type: "tabs", list: await tabsReport(), pages: pagesReport() });
    }
  });
  send(port, { type: "welcome", version: VERSION });
});

/** Worlds seen in the game (for the menu): server → { url, player, helper, signature, ts } (signature = the definitions it uses). Writes in a queue (two worlds at once must not overwrite each other). */
let worldsQueue = Promise.resolve();
/** "worlds" as stored (cached: only this file writes it, always in worldsQueue). */
let worldsMem = null;
async function worldsGet() { if (!worldsMem) worldsMem = (await chrome.storage.local.get("worlds")).worlds || {}; return worldsMem; }
async function worldsSet(worlds) {
  try { await chrome.storage.local.set({ worlds }); } catch (e) { worldsMem = null; throw e; }
}
const WORLD_TS_MS = 60000;
function rememberWorld(m, tab) {
  if (!tab || !tab.url || !m.server) return;
  worldsQueue = worldsQueue.then(async () => {
    try {
      const u = new URL(tab.url);
      const worlds = await worldsGet();
      const prev = worlds[m.server] || {};
      const w = { url: u.origin + u.pathname, player: m.player || prev.player || null, helper: (m.helper && str(m.helper.n, 40) && m.helper.n) || prev.helper || null, signature: m.signature || prev.signature || null, ts: Date.now() };
      // (0.11.0) every change in the game sent a city and rewrote "worlds": now only when
      // something in it changes, or once a minute for the time of the last game
      if (w.url === prev.url && w.player === prev.player && w.helper === prev.helper && w.signature === prev.signature && w.ts - (prev.ts || 0) < WORLD_TS_MS) return;
      worlds[m.server] = w;
      await worldsSet(worlds);
    } catch (e) { log("could not remember the world: " + (e && e.message)); }
  });
}

// ── Switches: which cities go to FoE Optimizer (0.10.0) ─────────────────────
// storage.local "sync": server → { paused (always false since 0.10.3), own: { id → { name, on, ts, avatar, outpost } },
//   visited: [{ id, name, avatar, ts, on, sig }] (most recent first) }
// storage.local "visit:<server>:<id>": last package of a visited city.
// id = the player id (the name if the helper gives no id).
const MAX_VISITED = 10;
const cityKey = (m) => String(m.playerId ?? m.player ?? "");
const pkgKey = (server, id) => "visit:" + server + ":" + id;
/** (0.10.1) Last package of an own city: FoE Optimizer gets it also with the game closed. */
const ownKey = (server, id) => "own:" + server + ":" + id;

/** (0.11.0) Fingerprint of a stored package (two 32-bit hashes of the text and the fields
 *  stored with it): a package equal to the stored copy is not written again. ~2 ms for 1 MB,
 *  against a 1 MB write to disk (and its change event to every open extension page). */
function fingerprint(pkg) {
  const s = pkg.json + "\u0000" + [pkg.outpost || "", (Array.isArray(pkg.outpostGone) ? pkg.outpostGone : []).join(","), pkg.player || "", pkg.playerId ?? "", pkg.avatar || "", pkg.signature || "", pkg.kind || ""].join("|");
  let a = 0x811c9dc5, b = 5381;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = (Math.imul(b, 33) + c) | 0; }
  return s.length + "-" + (a >>> 0).toString(36) + "-" + (b >>> 0).toString(36);
}
/** Fingerprints of the stored copies (key → fingerprint), kept in storage.session too: a
 *  worker restarted by Chrome (every minute with a tool tab in the background) does not
 *  write an unchanged city again. */
let fpsP = null, fpsTimer = null;
const fpsGet = () => (fpsP ||= chrome.storage.session.get("fp").then((r) => r.fp || {}, () => ({})));
function fpsSave() { clearTimeout(fpsTimer); fpsTimer = setTimeout(() => fpsGet().then((fp) => chrome.storage.session.set({ fp })).catch(() => {}), 200); }
async function fpsDrop(keys) { const f = await fpsGet(); let n = 0; for (const k of keys) if (k in f) { delete f[k]; n++; } if (n) fpsSave(); }

/** Own packages: the game sends one at every change while playing. Stored (0.11.0):
 *  - a change after a quiet moment (none in the last 5 s) at once: before, always 5 s later,
 *    and a browser closed or a worker stopped in those 5 s lost it;
 *  - changes close together: the last one, 5 s after the game is quiet again, as before, but
 *    at least once a minute while the game never stops changing (before, never until a pause);
 *  - a package equal to the copy already stored: not written at all.
 *  One write at a time per city. key → { timer, running, pkg, fp, last (arrival), since (first change not stored) } */
const OWN_QUIET_MS = 5000, OWN_MAX_MS = 60000;
const ownPending = new Map();
/** Last settlement read of an own city (key → { json | pirateOutpost, outpost, ts } | null = none):
 *  from the last city that had it, or read once from the stored copy. */
const ownSettlement = new Map();
/** (1.0.2) The game says that this settlement is over (its resources are all 0). Without the list
 *  (game script of an older version, resources not read yet) it is not known: false. */
const settlementGone = (m, outpost) => !m.outpost && !!outpost && Array.isArray(m.outpostGone) && m.outpostGone.includes(outpost);
function storeOwn(m, id) {
  const k = ownKey(m.server, id);
  const pkg = { ...m }; delete pkg.tab; delete pkg.from; delete pkg.toTool; delete pkg.page;
  // (1.0.2) when the settlement was read in the game. (1.0.3) Remembered at once, not from the
  // stored copy: a game reloaded within 5 s (copy not written yet) lost it
  if (pkg.outpost) { pkg.outpostTs = pkg.ts; ownSettlement.set(k, { json: pkg.json, outpost: pkg.outpost, ts: pkg.ts }); }
  const fp = fingerprint(pkg);
  const c = ownPending.get(k) || { timer: null, running: false, pkg: null, fp: null, last: 0, since: 0 };
  ownPending.set(k, c);
  const now = Date.now(), quiet = now - c.last >= OWN_QUIET_MS;
  c.last = now;
  if (!c.pkg) c.since = now;
  c.pkg = pkg; c.fp = fp;
  scheduleOwn(k, c, quiet);
}
function scheduleOwn(k, c, now = false) {
  if (c.running || !c.pkg) return;
  clearTimeout(c.timer);
  const at = now ? Date.now() : Math.min(c.last + OWN_QUIET_MS, c.since + OWN_MAX_MS);
  c.timer = setTimeout(() => writeOwn(k, c), Math.max(0, at - Date.now()));
}
/** (1.0.3, from writeOwn) The city with the last settlement read, when it comes without one: game
 *  reloaded and settlement not opened yet (0.10.5). (1.0.2) It is dropped only when its
 *  resources are all 0 (settlementGone); before, reloading the game was enough. */
async function withSettlement(pkg, k) {
  if (pkg.outpost) return pkg;
  if (!ownSettlement.has(k)) {
    const old = (await chrome.storage.local.get(k))[k];
    // (a newer one may have arrived while reading)
    if (!ownSettlement.has(k)) ownSettlement.set(k, old && old.outpost && typeof old.json === "string" ? { json: old.json, outpost: old.outpost, ts: old.outpostTs || old.ts || null } : null);
  }
  const s = ownSettlement.get(k);
  if (!s) return pkg;
  if (settlementGone(pkg, s.outpost)) { ownSettlement.set(k, null); return pkg; }
  if (s.json) { try { s.pirateOutpost = JSON.parse(s.json).pirateOutpost || null; } catch { s.pirateOutpost = null; } delete s.json; }
  if (!s.pirateOutpost) return pkg;
  const d = JSON.parse(pkg.json);
  d.pirateOutpost = s.pirateOutpost;
  if (Array.isArray(d.warn)) d.warn = d.warn.filter(x => x !== "outpost");
  return { ...pkg, json: JSON.stringify(d), outpost: s.outpost, ...(s.ts ? { outpostTs: s.ts } : {}) };
}
async function writeOwn(k, c) {
  let pkg = c.pkg; const fp = c.fp;
  c.timer = null; c.pkg = null;
  if (!pkg || ownPending.get(k) !== c) return;
  c.running = true;
  try {
    const f = await fpsGet();
    if (f[k] === fp) return;   // same as the stored copy
    pkg = await withSettlement(pkg, k);
    if (ownPending.get(k) !== c) return;   // forgotten meanwhile
    await chrome.storage.local.set({ [k]: pkg });
    f[k] = fp; fpsSave();
  } catch (e) { log("own city not stored: " + (e && e.message)); }
  finally { c.running = false; if (ownPending.get(k) === c) scheduleOwn(k, c); }
}
/** Copies waiting to be written: never written now (city forgotten). */
function dropOwn(k) { const c = ownPending.get(k); if (c) clearTimeout(c.timer); ownPending.delete(k); ownSettlement.delete(k); }
const dropOwnWorld = (server) => { for (const k of [...ownPending.keys()]) if (k.startsWith("own:" + server + ":")) dropOwn(k); };

let syncQueue = Promise.resolve();
/** "sync" as stored, cached while the worker lives (only this file writes it, always through
 *  syncEdit: before, every city read it again from storage). */
let syncMem = null;
/** (0.10.8) Cities removed from the extension → the FoE Optimizer pages forget their last package
 *  (kept in memory): otherwise a city deleted in the tool too came back from that copy. */
function tellForgotten(list) {
  if (!list.length) return;
  for (const [p, st] of ports) if (st.kind !== "monitor") for (const c of list) send(p, { type: "forgotten", ...c });
}
/** Changes "sync" in a queue (one change at a time). `f(sync)` returns [result, changed]. */
function syncEdit(f) {
  const p = syncQueue.then(async () => {
    if (!syncMem) syncMem = (await chrome.storage.local.get("sync")).sync || {};
    const sync = syncMem;
    const [r, changed] = await f(sync);
    if (changed) { await chrome.storage.local.set({ sync }); updateBadge(sync); }
    return r;
  });
  // on any error the cache may differ from the store: read again at the next change
  syncQueue = p.catch((e) => { syncMem = null; log("switches: " + (e && e.message)); });
  return p;
}
/** A copy of "sync" for reading (after the changes already queued). */
const syncRead = () => syncEdit((sync) => [JSON.parse(JSON.stringify(sync)), false]);
const worldOf = (sync, server) => (sync[server] ||= { paused: false, own: {}, visited: [] });
// (0.10.3) the pause of a world is gone from the menu (the switch of the city does the same):
// a world left paused keeps not sending its own city (switched off), and is no longer paused.
// Runs at every start of the worker: it is also the load of the cache and of the badge.
syncEdit((sync) => {
  let changed = false;
  for (const w of Object.values(sync)) if (w && w.paused) { w.paused = false; for (const o of Object.values(w.own || {})) o.on = false; changed = true; }
  updateBadge(sync);
  return [null, changed];
});

/** A city from the game: remembered (visited: with its package, at the top of the list).
 *  Resolves to true if it goes to FoE Optimizer (switch on). */
function noteCity(m) {
  const id = cityKey(m);
  if (!m.server || !id) return Promise.resolve(m.kind !== "visited");
  return syncEdit(async (sync) => {
    const w = worldOf(sync, m.server);
    if (m.kind === "visited") {
      const i = w.visited.findIndex(v => v.id === id);
      const prev = i >= 0 ? w.visited.splice(i, 1)[0] : null;
      const v = { id, name: m.player || (prev && prev.name) || "?", avatar: m.avatar || (prev && prev.avatar) || null, ts: m.ts || Date.now(), on: prev ? !!prev.on : false, sig: m.signature || null };
      w.visited.unshift(v);
      const pkg = { ...m }; delete pkg.tab; delete pkg.from; delete pkg.toTool; delete pkg.page;
      // the same city visited again unchanged: its package is not written again
      const k = pkgKey(m.server, id), fp = fingerprint(pkg), f = await fpsGet();
      if (f[k] !== fp) { await chrome.storage.local.set({ [k]: pkg }); f[k] = fp; fpsSave(); }
      // over the limit: the oldest switched-off cities go, with their package (those on stay)
      const gone = [];
      // (1.0.3) never the one just visited: with ten switched on it disappeared at once
      while (w.visited.length > MAX_VISITED) {
        let j = -1;
        for (let x = w.visited.length - 1; x >= 1; x--) if (!w.visited[x].on) { j = x; break; }
        if (j < 0) break;
        gone.push(w.visited.splice(j, 1)[0]);
      }
      if (gone.length) {
        const keys = gone.map(x => pkgKey(m.server, x.id));
        await chrome.storage.local.remove(keys); await fpsDrop(keys);
        log(`visited cities forgotten (over ${MAX_VISITED}): ${gone.map(x => x.name).join(", ")}`);
      }
      return [v.on, true];
    }
    let prev = w.own[id];
    let changed = !prev || (m.player && prev.name !== m.player) || (m.avatar && prev.avatar !== m.avatar);
    // saved by name (the helper gave no id) and now with the id: one entry, same switch
    if (m.playerId != null && m.player) for (const [k, o] of Object.entries(w.own)) {
      if (k !== id && o.name === m.player && !/^\d+$/.test(k)) {
        prev ||= o; delete w.own[k]; changed = true;
        // (0.11.0) and its stored copy, left behind before (never sent, never removed)
        const old = ownKey(m.server, k);
        dropOwn(old); await chrome.storage.local.remove(old); await fpsDrop([old]);
      }
    }
    // (0.10.5) settlement remembered with the city (shown in the menu also with the game closed):
    // read now, gone (1.0.2: its resources are all 0), or the one remembered before (not read yet)
    const before = (prev && prev.outpost) || null;
    const outpost = m.outpost ? m.outpost : settlementGone(m, before) ? null : before;
    if (outpost !== before) changed = true;
    w.own[id] = { name: m.player || (prev && prev.name) || "?", avatar: m.avatar || (prev && prev.avatar) || null, on: prev ? !!prev.on : true, ts: prev && !changed ? prev.ts : (m.ts || Date.now()),
      ...(outpost ? { outpost } : {}) };
    storeOwn(m, id);
    return [w.own[id].on, changed];
  });
}

/** (0.10.1) Stored own cities switched on (not those an open game is sending) → FoE Optimizer pages (`targets`: those pages; null = all). */
async function sendOwn(targets, server = null) {
  try {
    const sync = await syncRead();
    // (1.0.3) an open game counts only if it is awake and has sent THIS city: asleep, without a
    // helper, or with another account, the page got neither its city nor the stored copy
    const live = new Set((await tabsReport()).filter(t => !t.asleep && t.lastCity && !t.stale).map(t => t.server + "|" + t.playerId));
    const keys = [];
    for (const [s, w] of Object.entries(sync)) {
      if (server && s !== server) continue;
      for (const [id, o] of Object.entries(w.own || {})) if (o.on && !live.has(s + "|" + id)) keys.push(ownKey(s, id));
    }
    const pages = targets || [...ports].filter(([, st]) => st.kind !== "monitor").map(([p]) => p);
    if (!keys.length || !pages.length) return;
    const got = await chrome.storage.local.get(keys);
    for (const k of keys) {
      const pkg = got[k];
      if (pkg && typeof pkg.json === "string") await deliver({ ...pkg, reason: "stored" }, { only: pages });
    }
  } catch (e) { log("could not send the stored own cities: " + (e && e.message)); }
}

/** Stored visited cities switched on → FoE Optimizer pages (`targets`: those pages; null = all
 *  of them). Only one world / one city with `server` / `id`. */
async function sendVisits(targets, server = null, id = null) {
  try {
    const sync = await syncRead();
    const pages = targets || [...ports].filter(([, st]) => st.kind !== "monitor").map(([p]) => p);
    const keys = [];
    for (const [s, w] of Object.entries(sync)) {
      if (server && s !== server) continue;
      for (const v of w.visited || []) {
        if (!v.on || (id && v.id !== id)) continue;
        // (0.11.0) only the packages some page lacks are read (before: all of them, at every
        // return of a page to its tab, then most were not sent)
        const vk = s + "|" + v.id;
        if (pages.some(p => { const st = ports.get(p); return st && !(st.visits[vk] >= (v.ts || 0)); })) keys.push(pkgKey(s, v.id));
      }
    }
    if (!keys.length) return;
    const got = await chrome.storage.local.get(keys);
    for (const k of keys) {
      const pkg = got[k];
      if (!pkg || typeof pkg.json !== "string") continue;
      // only to the pages that do not have this visit yet (a page asks again at every return to its tab)
      const vk = pkg.server + "|" + cityKey(pkg);
      const only = pages.filter(p => { const st = ports.get(p); return st && !(st.visits[vk] >= (pkg.ts || 0)); });
      if (only.length) await deliver({ ...pkg, reason: "stored" }, { only });
    }
  } catch (e) { log("could not send the stored visited cities: " + (e && e.message)); }
}

/** Menu: switch of a city, ✕ of a visited city, "Delete all" visited cities. (The pause of a
 *  world, "sync-pause", left the menu in 0.10.3: its message is no longer handled.) */
async function setSwitch(m) {
  const what = await syncEdit(async (sync) => {
    if (m.type === "sync-forget-all") {
      // "Delete all" in the menu: every visited city of every world (the own ones stay)
      const gone = [];
      for (const [srv, w] of Object.entries(sync)) {
        tellForgotten((w.visited || []).map(v => ({ server: srv, player: v.name, playerId: v.id, kind: "visited" })));
        for (const v of w.visited || []) gone.push(pkgKey(srv, v.id));
        w.visited = [];
      }
      // the packages go in the queue: a visit arriving right after keeps its own
      if (gone.length) { await chrome.storage.local.remove(gone); await fpsDrop(gone); }
      return [null, gone.length > 0];
    }
    const w = worldOf(sync, m.server);
    if (m.type === "sync-own") {
      const c = w.own[m.id]; if (!c) return [null, false];
      const was = c.on; c.on = !!m.on;
      return [!was && c.on ? "own" : null, was !== c.on];
    }
    if (m.type === "sync-visited") {
      const v = w.visited.find(x => x.id === m.id); if (!v) return [null, false];
      const was = v.on; v.on = !!m.on;
      return [!was && v.on ? "visit" : null, was !== v.on];
    }
    if (m.type === "sync-forget") {
      const i = w.visited.findIndex(x => x.id === m.id); if (i < 0) return [null, false];
      tellForgotten([{ server: m.server, player: w.visited[i].name, playerId: m.id, kind: "visited" }]);
      w.visited.splice(i, 1);
      const k = pkgKey(m.server, m.id);
      await chrome.storage.local.remove(k); await fpsDrop([k]);
      return [null, true];
    }
    return [null, false];
  });
  log(`menu: ${m.type} ${m.server || ""}${m.id ? " " + m.id : ""}${"on" in m ? " → " + (m.on ? "on" : "off") : ""}`);
  // (1.0.3) and the definitions only they used (before, up to 190 MB stayed with an empty menu)
  if (m.type.startsWith("sync-forget")) worldsQueue = worldsQueue.then(cleanDefinitions).catch((e) => log("definitions not cleaned: " + (e && e.message)));
  // back on: the own city is asked to the game, the visited ones come from the store
  if (what === "own") { requestSnapshot({ force: true }); sendOwn(null, m.server); }
  if (what === "visit") sendVisits(null, m.server, m.id);
}

/** Badge on the icon: how many cities the extension remembers (own + visited, all worlds).
 *  Updated after every change of "sync" (0.11.0: no more storage.onChanged in the worker,
 *  which received every 1 MB copy written, old and new value). */
let badgeText = null;
async function updateBadge(sync) {
  try {
    let n = 0;
    for (const w of Object.values(sync || {})) n += Object.keys((w && w.own) || {}).length + ((w && w.visited) || []).length;
    const text = n <= 0 ? "" : n > 9 ? "9+" : String(n);
    if (text === badgeText) return;
    if (badgeText === null) {
      await chrome.action.setBadgeBackgroundColor({ color: "#475569" });
      if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: "#ffffff" });
    }
    badgeText = text;
    await chrome.action.setBadgeText({ text });
  } catch { /* no badge: not important */ }
}

/** Keys in storage.local starting with `prefix`, without reading the values (getKeys, Chrome
 *  130+; older browsers read everything, as before). */
async function storedKeys(prefix) {
  const all = chrome.storage.local.getKeys ? await chrome.storage.local.getKeys() : Object.keys(await chrome.storage.local.get(null));
  return all.filter(k => k.startsWith(prefix));
}

/**
 * ✕ in the menu (row of your city): forgets your city of that world and the world itself.
 * The visited cities of that world stay (28/11/2026: they are in their own group of the menu,
 * with their own ✕ and "Delete all"). The definitions are per game version, not per world:
 * those still used by another remembered world, by an open game tab or by a stored visited
 * city (needed to bring it to FoE Optimizer) stay (cleanDefinitions). With the last city gone
 * every definition goes, so the extension is clean as just installed.
 * (0.11.0) No more reading of the whole storage (every copy, ~1 MB each) twice: the keys are
 * listed without their values, the signatures of the visited cities are in "sync".
 */
function forgetWorld(server) {
  const done = worldsQueue.then(async () => {
    const worlds = await worldsGet();
    delete worlds[server];
    await worldsSet(worlds);
    // its own city, with its stored package (also a copy waiting to be written: dropped in the
    // queue, after the cities that arrived before); the visited cities stay
    await syncEdit(async (sync) => {
      dropOwnWorld(server);
      const w = sync[server];
      const mine = new Set(Object.keys((w && w.own) || {}).map(id => ownKey(server, id)));
      for (const k of await storedKeys("own:" + server + ":")) mine.add(k);
      if (mine.size) { await chrome.storage.local.remove([...mine]); await fpsDrop([...mine]); }
      if (!w) return [null, false];
      tellForgotten(Object.entries(w.own || {}).map(([id, o]) => ({ server, player: o.name, playerId: id, kind: "own" })));
      if ((w.visited || []).length) { w.own = {}; w.paused = false; } else delete sync[server];
      return [null, true];
    });
    const removed = await cleanDefinitions();
    log(`world ${server} forgotten from the menu` + (removed.length ? `, definitions removed: ${removed.map(short).join(", ")}` : ", no definitions removed") + ` (${Object.keys(worlds).length} worlds left)`);
    return { removed: removed.length };
  });
  worldsQueue = done.catch(() => { worldsMem = null; });
  return done;
}

const MAX_CITY_CHARS = 16 * 1024 * 1024;
/** World code, the tab's world, package size, ids and names of a city from a game page. */
function validCity(m, tab) {
  const bad = (why) => { validCity.why = why; return false; };
  if (typeof m.server !== "string" || !/^[a-z]{1,5}\d{1,4}$/.test(m.server)) return bad("unknown world " + String(m.server).slice(0, 20));
  let host = ""; try { host = new URL(tab.url).hostname; } catch { /* no url */ }
  if (host !== m.server + ".forgeofempires.com") return bad(`world ${m.server} in a tab of ${host || "?"}`);
  if (typeof m.json !== "string" || m.json.length > MAX_CITY_CHARS) return bad("package missing or too big");
  if (m.kind != null && m.kind !== "own" && m.kind !== "visited") return bad("kind");
  if (m.kind === "visited" && (m.playerId == null || String(m.playerId).length > 20)) return bad("visited city without a player id");
  if (m.playerId != null && String(m.playerId).length > 20) return bad("player id");
  if (m.player != null && (typeof m.player !== "string" || m.player.length > 100)) return bad("player name");
  if (m.avatar != null && (typeof m.avatar !== "string" || m.avatar.length > 500)) return bad("avatar");
  if (m.signature != null && !str(m.signature, 300)) return bad("signature");
  if (m.outpost != null && !str(m.outpost, 40)) return bad("settlement");
  if (m.outpostGone != null && !(Array.isArray(m.outpostGone) && m.outpostGone.length <= 20 && m.outpostGone.every((x) => str(x, 40)))) return bad("settlements over");
  if (m.ts != null && !Number.isFinite(m.ts)) return bad("time");
  if (m.gameTs != null && !Number.isFinite(m.gameTs)) return bad("time of the game");
  if (m.reason != null && !str(m.reason, 40)) return bad("reason");
  return true;
}

/** Cities from the games, one after the other (each may wait for the storage). */
let prepare = Promise.resolve();
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (!m) return;
  // switches in the menu
  // (only from the extension's own pages: never from a game page, which any script there could imitate)
  if (typeof m.type === "string" && m.type.startsWith("sync-") && (typeof m.server === "string" || m.type === "sync-forget-all") && fromExtension(sender)) {
    setSwitch(m).then(() => reply({ ok: true }), (e) => { log("switch not changed: " + (e && e.message)); reply({ error: true }); });
    return true;
  }
  // ✕ in the menu
  if (m.type === "forget-world" && typeof m.server === "string" && fromExtension(sender)) {
    // (0.10.7) a world whose game is open: its city is asked again at once (it would come back
    // only at the next change in the game)
    forgetWorld(m.server).then((r) => { requestSnapshot({ force: true }); reply(r); }, (e) => { log("could not forget the world: " + (e && e.message)); reply({ error: true }); });
    return true;
  }
  // the menu asks for the state of the game tabs (`quiet`: again, while it stays open)
  if (m.type === "popup-status" && fromExtension(sender)) {
    (async () => {
      let list = await tabsReport();
      // after a restart of the service worker the state is empty: ask the games and wait a moment
      if (!m.quiet && list.some(t => !t.server || !t.helper || !t.lastCity)) { await requestSnapshot(); await new Promise(r => setTimeout(r, 700)); list = await tabsReport(); }
      reply({ list });
    })().catch((e) => { log("menu without an answer: " + (e && e.message)); reply(null); });
    return true;   // answer asynchronously
  }
  // from the bridge's script in a game page only (top frame of a *.forgeofempires.com tab)
  if (m.from !== "game" || !sender.tab || sender.frameId !== 0 || !/^https:\/\/[a-z0-9-]+\.forgeofempires\.com\//.test(sender.url || "")) return;
  const tab = sender.tab.id;
  // a city must come from the world of its tab and be of a sane size: any script in the game
  // page could send messages, and the visited cities are stored (unlimitedStorage)
  if (m.type === "city" && !validCity(m, sender.tab)) { log("city refused: " + validCity.why); return; }
  if (m.type === "city") {
    const own = m.kind !== "visited";
    prepare = prepare.then(() => (own ? lastMoveRead : null)).then(async () => {
      const st = tabInfo(sender.tab, m);
      // (1.0.3) an old tab of a city another tab has moved on: only for the monitor
      if (own && st.stale) { log(`city from ${m.server} NOT used: another tab of the same city is newer`); deliver({ ...m, tab, toTool: false }, { tool: false }); return; }
      if (own) rememberWorld(m, sender.tab);
      // FoE Optimizer gets it only with its switch on (the monitor always)
      const toTool = await noteCity(m).catch(() => own);
      let msg = { ...m, tab, toTool };
      // (1.0.3) with the settlement remembered, if the game has not read it yet: it reached FoE
      // Optimizer only from the stored copy, that is with the game closed
      if (own && toTool) msg = await withSettlement(msg, ownKey(m.server, cityKey(m)));
      // the last own city of the tab: a page asking a moment later gets it from memory
      if (own) st.last = { msg, toTool, at: Date.now() };
      deliver(msg, { tool: toTool }).catch((e) => log("city not delivered: " + (e && e.message)));
    }).catch((e) => log("city not handled: " + (e && e.message)));
  }
  else if (m.type === "map") tabInfo(sender.tab, m);
  else if (m.type === "definitions") partFromGame(m, tab);
  else if (m.type === "status") { tabInfo(sender.tab, m); toMonitors({ ...m, status: String(m.status).slice(0, 500), tab }); }
});

// ── Tabs already open when the extension starts ──────────────────────────────
// Content scripts enter a page only when it loads: after enabling, updating or
// reloading the extension, already open game and FoE Optimizer tabs would stay
// without the bridge until reloaded (the tool showed OFF). Once per extension
// start (storage.session is emptied when the extension is disabled, reloaded,
// updated and when the browser restarts) the scripts are injected into them.
// The scripts handle a second copy themselves (the newest or the alive one wins).
async function injectIntoOpenTabs() {
  try {
    const { injected } = await chrome.storage.session.get("injected");
    if (injected) return;
    await chrome.storage.session.set({ injected: true });
    for (const t of await chrome.tabs.query({ url: GAME })) {
      chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["game-relay.js"] }).catch(() => {});
      chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["game-main.js"], world: "MAIN" }).catch(() => {});
    }
    for (const t of await chrome.tabs.query({})) {
      let u; try { u = new URL(t.url || ""); } catch { continue; }
      if (!((u.protocol === "https:" && u.hostname === "foe-optimizer.com") || (u.protocol === "http:" && u.hostname === "localhost"))) continue;
      chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["tool.js"] }).catch(() => {});
    }
  } catch { /* not important: a reload of the tab does the same */ }
}
injectIntoOpenTabs();
