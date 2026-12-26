// ─────────────────────────────────────────────────────────────────────────────
//  tool.js — FoE Optimizer page (foe-optimizer.com or localhost), isolated
//  world. Tells the site the bridge is there and passes it the cities with
//  window.postMessage ({ type: "foe-bridge", event, … }). Without the
//  extension nothing happens and the site works as always.
//
//  - Silent until the page introduces itself: nothing is sent and no connection is
//    opened before the first { type: "foe-bridge-request" } from the page (FoE
//    Optimizer sends one at startup and, while the bridge is not there, every few
//    seconds). Any other page on localhost (another project's dev server) never gets
//    cities, player names or definitions.
//  - Presence signal every 15 s ("presence", with the number of open game
//    tabs): the site shows LIVE / OFF and goes back to OFF when the signals
//    stop (extension disabled or removed). The signal also keeps the service
//    worker awake while the page is visible (each message resets Chrome's 30 s
//    idle timer), so the connection does not drop and reopen every half minute
//    (every reopening asks the open games for their city).
//  - The building definitions (63 MB) arrive only when the site asks for them
//    ({ type: "foe-bridge-request", what: "definitions", signature }), every
//    time, and only for that world.
//  - { type: "foe-bridge-request", what: "presence" | "snapshot" } from the site.
//  - When the extension is disabled or removed the connection closes and cannot
//    be reopened: "offline" is sent right away, so the site shows OFF at once
//    (the 45 s without signals remain as a safety net). When Chrome only puts
//    the service worker to sleep the connection reopens and nothing is sent.
// ─────────────────────────────────────────────────────────────────────────────
//  It may be injected again into an open tab (extension enabled, updated or
//  reloaded): a copy whose extension is still alive keeps the job. After an
//  update or a reload the new copy runs in a new isolated world and cannot see
//  the old one's variables: they talk with two DOM events on `document` (only a
//  "who is there" and its answer, no data). A new copy that replaces an orphaned
//  one which had already been started (the page had introduced itself) starts
//  at once: the page would otherwise stay OFF until it introduces itself again
//  (up to 10 s). The orphaned copy, once replaced, no longer sends "offline" (it
//  would make the site drop the cities the new copy has just passed).
(() => {
  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch { return false; } };
  if (globalThis.__foeBridgeTool && globalThis.__foeBridgeTool.alive()) return;
  const me = { alive, started: false };
  globalThis.__foeBridgeTool = me;
  const WHO = "foe-bridge-tool:who", HERE = "foe-bridge-tool:here";
  /** The extension's id, kept: an orphaned copy no longer has chrome.runtime.id. Copies of
   *  another installation (e.g. the store version and one loaded by hand) ignore each other. */
  const ID = chrome.runtime.id;
  /** Other copies of this extension in this page: "alive" (one is working: this copy stays
   *  out), "started" (an orphaned one the page had already introduced itself to) or null. */
  let other = null;
  const onHere = (e) => {
    let d = null; try { d = JSON.parse(e.detail); } catch { return; }
    if (!d || d.id !== ID) return;
    if (d.alive) other = "alive"; else if (d.started && other !== "alive") other = "started";
  };
  document.addEventListener(HERE, onHere);
  document.dispatchEvent(new CustomEvent(WHO, { detail: ID }));   // the answers arrive during this call
  document.removeEventListener(HERE, onHere);
  if (other === "alive") return;
  /** Replaced by a newer copy (extension updated or reloaded): no more "offline" from here. */
  let replaced = false;
  document.addEventListener(WHO, (e) => {
    if (e.detail !== ID) return;
    const live = alive();
    if (!live) replaced = true;
    document.dispatchEvent(new CustomEvent(HERE, { detail: JSON.stringify({ id: ID, alive: live, started: me.started }) }));
  });
  const VERSION = chrome.runtime.getManifest().version;
  const toSite = (m) => window.postMessage({ type: "foe-bridge", version: VERSION, ...m }, location.origin);
  let port = null;
  /** Signature of the definitions already passed to this page (all parts arrived). */
  let known = null;
  /** Parts of the definitions arrived, by index (signature → Set): a transmission
   *  restarted after a reconnection does not count the same part twice. */
  const parts = new Map();
  /** Definitions the site asked for and has not received yet (signature or ""): asked
   *  again after a reconnection, so the request is not lost while the worker sleeps. */
  let wanted = null, wantedAt = 0;
  const WANTED_MS = 60000;   // the site gives up after a minute: so do we
  const waiting = () => {
    if (wanted !== null && Date.now() - wantedAt > WANTED_MS) wanted = null;
    return wanted !== null;
  };
  /** Visited cities passed to this page (server|player id → time of the visit): the extension
   *  does not send them again from its store when the page reconnects or asks for a snapshot. */
  const visits = {};
  /** When the last hello / request went out on the current connection: a snapshot asked
   *  right after it (the site asks for presence and a snapshot together at startup) would
   *  only make every open game prepare its city a second time. */
  let askedAt = 0;
  const ASK_MERGE_MS = 1500;
  /** A snapshot asked while definitions are on their way: sent when they have arrived (at
   *  most DEFER_MS after asking for them). A "request" that does not want definitions, sent
   *  while the extension is still reading them from its store for this page, would make it
   *  skip them (the site waited a minute and its import failed). */
  let snapshotDue = false, dueTimer = null;
  const DEFER_MS = 10000;
  /** A message to the service worker; false if the connection is gone (it is reopened). */
  const post = (m) => {
    if (!port) return false;
    try { port.postMessage(m); } catch { port = null; setTimeout(connect, 0); return false; }
    if (m.type === "hello" || m.type === "request") askedAt = Date.now();
    return true;
  };
  const askDefinitions = () => post({ type: "request", kind: "tool", signature: null, noDefinitions: false, only: wanted || null, visits });
  const askSnapshot = () => { snapshotDue = false; clearTimeout(dueTimer); post({ type: "request", kind: "tool", signature: known, noDefinitions: true, visits }); };
  const deferSnapshot = () => {
    if (snapshotDue) return;
    snapshotDue = true;
    dueTimer = setTimeout(() => { if (snapshotDue && port) askSnapshot(); }, Math.max(0, wantedAt + DEFER_MS - Date.now()));
  };
  const hello = () => {
    if (!port) return;
    snapshotDue = false; clearTimeout(dueTimer);   // the hello is a snapshot request too
    if (waiting()) askDefinitions();
    else post({ type: "hello", kind: "tool", signature: known, noDefinitions: true, visits });
  };
  let offline = false;
  let beat = null;
  const goOffline = () => {
    if (offline) return;
    offline = true;
    clearInterval(beat);
    // replaced by a newer copy: that one talks to the site now
    if (replaced || globalThis.__foeBridgeTool !== me) return;
    // the orphaned script can still talk to the page: tell the site right away
    toSite({ event: "offline" });
  };
  const connect = () => {
    if (offline || port) return;   // one connection at a time (a reconnection may already have happened)
    if (!alive()) { goOffline(); return; }
    try { port = chrome.runtime.connect({ name: "foe-bridge" }); } catch { port = null; goOffline(); return; }
    askedAt = 0;
    const mine = port;
    port.onMessage.addListener((m) => {
      if (!m) return;
      // kind (0.10.0): "own" or "visited" (a site that does not know it treats every city as own)
      if (m.type === "city" && m.kind === "visited") { const k = m.server + "|" + String(m.playerId ?? m.player ?? ""); visits[k] = Math.max(visits[k] || 0, m.ts || 0); }
      if (m.type === "city") toSite({ event: "city", kind: m.kind === "visited" ? "visited" : "own", reason: m.reason, ts: m.ts, server: m.server, player: m.player, playerId: m.playerId, signature: m.signature, json: m.json,
        ...(Number.isFinite(m.outpostTs) ? { outpostTs: m.outpostTs } : {}) });   // (1.0.2) when the settlement was read
      else if (m.type === "definitions") {
        toSite({ event: "definitions", signature: m.signature, part: m.part, parts: m.parts, text: m.text });
        let got = parts.get(m.signature);
        if (!got) { got = new Set(); parts.set(m.signature, got); }
        got.add(m.part);
        if (got.size === m.parts) {
          known = m.signature; parts.clear();
          if (!wanted || wanted === m.signature) wanted = null;
          if (snapshotDue && wanted === null) askSnapshot();
        }
      }
      else if (m.type === "no-definitions") {
        // (1.0.3) not stored and no open game has them: the site stops waiting
        if (wanted === m.signature) wanted = null;
        toSite({ event: "no-definitions", signature: m.signature });
        if (snapshotDue && wanted === null) askSnapshot();
      }
      else if (m.type === "forgotten") {
        if (m.kind === "visited" && m.playerId != null) delete visits[m.server + "|" + m.playerId];
        toSite({ event: "forgotten", server: m.server, player: m.player, playerId: m.playerId, kind: m.kind });
      }
      else if (m.type === "game-tabs") toSite({ event: "game-tabs", n: m.n });
      else if (m.type === "pong") toSite({ event: "presence", gameTabs: m.gameTabs });
    });
    // the service worker may fall asleep: reconnect and get a fresh snapshot
    // (the error, e.g. page put in the back/forward cache, is read: unread, Chrome lists it among the extension's errors)
    port.onDisconnect.addListener(() => { void chrome.runtime.lastError; if (port === mine) port = null; setTimeout(connect, alive() ? 1000 : 0); });
    hello();
  };
  const ping = () => {
    if (!alive()) { goOffline(); return; }   // extension disabled or reloaded
    if (!port) connect();
    post({ type: "ping" });   // a failed one reconnects (and the next beat pings again)
  };
  // (0.11.1) page back from the back/forward cache: Chrome closed its port on the way in, but
  // here the port can still look open (no onDisconnect): drop it and reconnect at once, instead
  // of waiting for the next heartbeat (up to 15 s without cities)
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted || !me.started || replaced) return;
    const old = port; port = null;
    try { if (old) old.disconnect(); } catch { /* already closed */ }
    connect();
  });
  const start = () => {
    me.started = true;
    connect();
    beat = setInterval(ping, 15000);
  };
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.type !== "foe-bridge-request" || !alive()) return;
    const first = !me.started;
    const what = e.data.what;
    if (what === "definitions") {
      // the site wants them for an import: again, even if already passed
      known = null; parts.clear();
      const s = e.data.signature;
      wanted = typeof s === "string" && s.length <= 300 ? s : ""; wantedAt = Date.now();
    }
    // the first message opens the connection; its hello already asks for a snapshot (and for
    // the definitions, if this message wants them)
    if (first) start();
    if (what === "presence") ping();
    else if (what === "definitions") { if (!first) { if (!port) connect(); else askDefinitions(); } }
    else {
      // fresh (the site emptied its cities or resumed from its pause): everything again, also
      // the visited cities it already had
      const fresh = !!e.data.fresh;
      if (fresh) for (const k of Object.keys(visits)) delete visits[k];
      // snapshot: with the connection closed (worker asleep, tab hidden) the reconnection asks
      // for one by itself (hello = fresh snapshot); one has just been asked on this connection
      // (it has just opened): that one is enough; definitions on their way: after them
      if (!port) connect();
      else if (waiting() && Date.now() - wantedAt < DEFER_MS) deferSnapshot();
      else if (fresh || Date.now() - askedAt > ASK_MERGE_MS) askSnapshot();
    }
    if (first && what !== "presence") ping();   // the first presence signal, with the game tabs
  });
  // replacing a copy orphaned by an update or a reload of the extension in a page that had
  // already introduced itself: start now (connection, snapshot, presence)
  if (other === "started") { start(); ping(); }
})();
