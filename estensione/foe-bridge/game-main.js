// ─────────────────────────────────────────────────────────────────────────────
//  game-main.js — runs INSIDE the game page (MAIN world), next to FoE Helper or Forge Hammer.
//
//  READ-ONLY. It does not wrap any game function (XMLHttpRequest, fetch,
//  WebSocket), sends no requests to the game server and changes nothing. It
//  only uses the helper extension the player already has, FoE Helper or Forge
//  Hammer. The one read outside the helper is the client version, taken from the
//  game script the browser has already loaded (clientVersion, below). The two can never work together (both install their own proxy on
//  the game's requests; Forge Hammer shows a warning and stops when it finds
//  FoE Helper): if both are in the page the bridge sends nothing and reports
//  the conflict until the player disables one and reloads the game.
//   - its internal events "CityMapUpdated" and "InventoryUpdated"
//     (FoE Helper: FoEproxy.addFoeHelperHandler; Forge Hammer:
//     FH.proxy.addCustomHandler);
//   - its response handlers for InventoryService and AllyService
//     (FoEproxy.addHandler / FH.proxy.addHandler): buying a building in the
//     shop, assembling an ally or selling a building from the inventory do
//     not change the map. (1.0.3) Also the services of the settlement and of the Castle:
//     there FoE Helper updates its data without any signal.
//  One second after the last signal it reads the city data (FoE Helper:
//  MainParser; Forge Hammer: FH.Main) and builds the same package as the FoE
//  Optimizer magic wand (v9, same fields), for the player's OWN city (kind "own").
//
//  Visited cities (0.10.0): the response to OtherPlayerService.visitPlayer (the
//  same data FoE Helper and Forge Hammer read for their city map) becomes the
//  wand's package of a visited city (kind "visited": map, areas, name, avatar;
//  no inventory or allies, as with the wand). The helper's "ActiveMapUpdated"
//  event tells when the player leaves the visited city ("map" message).
//  Whether a city goes on to FoE Optimizer is decided by the extension (the
//  switches in its menu), not here.
//
//  The building definitions (CityEntities, ~63 MB) do not fit in a Chrome
//  message (64 MB limit) and do not change during a session: they are left out
//  of the package and sent separately, in small parts (512 KB, 0.11.0) prepared in small slices
//  when the browser is idle (the game never freezes), only when the extension
//  asks for them (it keeps one copy per game version). Their signature is the
//  version code of the game's metadata file (MainParser.MetaUrls), free to read.
//
//  Messages leave this script as strings in CustomEvents, picked up by
//  game-relay.js: small ones as JSON; a city or a part of the definitions as
//  `["json",{…}]` + "\n" + the big text itself (0.11.0), so that the text is not
//  escaped into a second JSON here and parsed back there (the relay turns both
//  forms into the same message for the extension).
//
//  Cost in the game page (0.11.0): all the work runs in idle moments of the
//  browser (requestIdleCallback), in short pieces: reading and turning the city
//  into text is one piece, handing it to the extension another. Nothing is done
//  while the extension is gone (disabled or removed with the game still open:
//  the relay stops answering its "ping").
//
//  The extension may inject this script again into an already open game tab
//  (after being enabled, updated or reloaded): the newest copy takes over and
//  the previous one goes silent (its handlers in the helper stay registered but
//  do nothing, and it lets go of its data and timers), so the game does not
//  need a reload.
// ─────────────────────────────────────────────────────────────────────────────
(() => {
  // the newest copy wins: an older one (previous extension version) stops emitting
  const ME = Math.random().toString(36).slice(2);
  window.__foeOptimizerBridge = ME;
  const active = () => window.__foeOptimizerBridge === ME;
  // tell the older copies (0.11.0 and later) at once, so they let go of their data now
  const EVENT_TAKEOVER = "foe-optimizer-bridge:takeover";
  document.dispatchEvent(new CustomEvent(EVENT_TAKEOVER));

  // the version is added by game-relay.js (it reads the manifest): never a number to update by hand
  const WAND_VERSION = 9;          // same as CURRENT_BOOKMARKLET_VERSION in the tool
  const DELAY_MS = 1000;           // groups close signals (a move sends two)
  const EVENT_OUT = "foe-optimizer-bridge:game";
  const EVENT_IN = "foe-optimizer-bridge:relay";
  const EVENT_PING = "foe-optimizer-bridge:ping";
  const EVENT_PONG = "foe-optimizer-bridge:pong";

  /** `big`: the name of a long text field of obj (the city's "json", a part's "text"). It
   *  travels after the JSON of the rest, as it is: no escaping into JSON here, no parsing in
   *  the relay. In the JSON the field keeps its place (value 0), so the relay rebuilds the
   *  same object, with the same keys in the same order. */
  const emit = (o0, big) => {
    if (!active()) return;
    // (1.0.3) `page`: this load of the game page. The extension forgets what it knew of the tab
    // when it changes (reload, other world, helper turned off)
    const obj = { ...o0, page: ME };
    // every status says which helper we are hooked to (the menu and the monitor show it)
    if (obj.type === "status" && !obj.helper && hookedName) { const src = source(); obj.helper = { n: hookedName, v: src ? src.version() : null }; }
    let detail;
    if (big && typeof obj[big] === "string") { const h = { ...obj }; h[big] = 0; detail = "[" + JSON.stringify(big) + "," + JSON.stringify(h) + "]\n" + obj[big]; }
    else detail = JSON.stringify(obj);
    document.dispatchEvent(new CustomEvent(EVENT_OUT, { detail }));
  };

  /** Is the extension still there? Its relay answers a ping at once (events are synchronous).
   *  Before any answer was ever seen nothing is assumed (the relay may simply not be loaded
   *  yet); once seen, no answer means the extension was disabled or removed with the game
   *  open: then nothing is read or turned into text, for nobody would get it. */
  let relaySeen = false, pong = false;
  document.addEventListener(EVENT_PONG, () => {
    pong = true;
    if (relaySeen) return;
    relaySeen = true;
    // (1.0.3) first sign of the relay: a new page of the game, also without any helper
    setTimeout(() => emit({ type: "status", status: "bridge script started", server: serverId() }), 0);
  });
  function relayAlive() {
    pong = false;
    document.dispatchEvent(new CustomEvent(EVENT_PING));
    return pong || !relaySeen;
  }

  /** The browser's idle moments (at most `timeout` ms of wait), so that the work never
   *  falls in the middle of a frame of the game. */
  const idle = (timeout = 200) => new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout }) : setTimeout(() => ok(null), 16)));
  /** Messages with a big text, handed to the relay one per idle moment, in order. */
  const outbox = [];
  function post(obj, big) {
    outbox.push([obj, big]);
    if (outbox.length === 1) (async () => {
      while (outbox.length) {
        await idle();
        if (!active()) { outbox.length = 0; return; }
        const [o, b] = outbox.shift();
        emit(o, b);
      }
    })();
  }
  /** (1.0.2) Resources of each settlement: currency, total population, goods. The game sets them
   *  to 0 when the settlement ends and the helpers read them at the start, without opening it.
   *  A settlement just founded has population and goods at 0 but always some currency (the
   *  first of each list): all at 0 = over. Same table as RISORSE in the tool (data/ponte.ts). */
  const SETTLEMENT_RESOURCES = {
    Vikings: ["copper_coins", "total_vikings", "axes", "mead", "horns", "wool"],
    Japanese: ["koban_coins", "total_japanese", "soy", "paintings", "armor", "instruments"],
    Egyptians: ["deben", "total_egyptians", "barley", "pottery", "flowers", "sacrificial_offerings"],
    Aztecs: ["cocoa_beans", "total_aztecs", "maize", "vegetables", "headdress", "stone_figures"],
    Mughals: ["rupees", "total_mughals", "basmati", "spices", "saree", "lotus"],
    Polynesia: ["shells", "total_polynesians", "fresh_fish", "coconuts", "kava", "catamarans"],
    Pirates: ["doubloons", "total_pirates", "pirate_fish", "pirate_spice", "pirate_rum", "pirate_cannons"],
  };
  /** Civilizations with every known resource at 0 ([] = resources not read yet). */
  const settlementsOver = (r) => (!r || typeof r !== "object" ? [] : Object.keys(SETTLEMENT_RESOURCES).filter((f) => {
    const v = SETTLEMENT_RESOURCES[f].map((k) => r[k]).filter((x) => typeof x === "number");
    return v.length > 0 && v.every((x) => x <= 0);
  }));
  /** (1.0.3) Is the settlement still in the helper's memory over? (Its currency must be there:
   *  a map is never dropped on a guess.) */
  const settlementOver = (civ, r) => !!civ && !!SETTLEMENT_RESOURCES[civ] && !!r && typeof r[SETTLEMENT_RESOURCES[civ][0]] === "number" && settlementsOver(r).includes(civ);
  /** Civilization of a settlement ("Mughals"…) from its town hall, or null. */
  const civilization = (entities) => {
    for (const e of entities || []) { const m = /^H_([A-Za-z]+)_Townhall$/.exec((e && e.cityentity_id) || ""); if (m) return m[1]; }
    return null;
  };
  /** Own object with at least one key (without listing 63 MB of definitions to count them). */
  const hasKeys = (o) => { for (const k in o) if (Object.prototype.hasOwnProperty.call(o, k)) return true; return false; };

  // The helpers' variables are top-level "let" globals (e.g. `let MainParser`,
  // `let CityMap`): they are not on window and can only be reached by name. No
  // eval (the game's CSP may forbid it). Forge Hammer keeps most of its data
  // in the global FH object (globalThis.FH), but shares CityMap, Castle and
  // srcLinks with FoE Helper's names.
  /* global MainParser, FoEproxy, CityMap, Allies, srcLinks, ExtPlayerAvatar, ExtPlayerName, ExtPlayerID, extVersion, ResourceStock, Castle, ActiveMap, Outposts */
  const READERS = {
    MainParser: () => typeof MainParser !== "undefined" ? MainParser : undefined,
    FoEproxy: () => typeof FoEproxy !== "undefined" ? FoEproxy : undefined,
    CityMap: () => typeof CityMap !== "undefined" ? CityMap : undefined,
    Allies: () => typeof Allies !== "undefined" ? Allies : undefined,
    srcLinks: () => typeof srcLinks !== "undefined" ? srcLinks : undefined,
    ExtPlayerAvatar: () => typeof ExtPlayerAvatar !== "undefined" ? ExtPlayerAvatar : undefined,
    ExtPlayerName: () => typeof ExtPlayerName !== "undefined" ? ExtPlayerName : undefined,
    ExtPlayerID: () => typeof ExtPlayerID !== "undefined" ? ExtPlayerID : undefined,
    extVersion: () => typeof extVersion !== "undefined" ? extVersion : undefined,
    ResourceStock: () => typeof ResourceStock !== "undefined" ? ResourceStock : undefined,
    Castle: () => typeof Castle !== "undefined" ? Castle : undefined,
    ActiveMap: () => typeof ActiveMap !== "undefined" ? ActiveMap : undefined,
    Outposts: () => typeof Outposts !== "undefined" ? Outposts : undefined,
    FH: () => (typeof globalThis.FH === "object" && globalThis.FH) || undefined,
  };
  const g = (name) => { try { return READERS[name](); } catch { return undefined; } };

  function serverId() {
    const m = location.hostname.match(/^([a-z]+[1-9]\d*)\.forgeofempires\.com$/);
    return m ? m[1] : null;
  }

  /** The helper extensions, with the same view of their data. */
  function helperFoE() {
    const MP = g("MainParser"), FP = g("FoEproxy");
    if (MP && FP && typeof FP.addFoeHelperHandler === "function") return {
      name: "FoE Helper", S: MP,
      onEvent: (ev, f) => FP.addFoeHelperHandler(ev, f),
      onResponse: typeof FP.addHandler === "function" ? (service, f, method) => (method ? FP.addHandler(service, method, f) : FP.addHandler(service, f)) : null,
      version: () => g("extVersion") ?? null,
      playerName: () => g("ExtPlayerName"), playerId: () => g("ExtPlayerID") ?? null, avatar: () => g("ExtPlayerAvatar"),
      allies: () => g("Allies") || MP.Allies,
      resources: () => g("ResourceStock"),
      map: () => g("ActiveMap") ?? null,
    };
    return null;
  }
  function helperHammer() {
    const FH = g("FH");
    if (FH && FH.Main && FH.proxy && typeof FH.proxy.addCustomHandler === "function") return {
      name: "Forge Hammer", S: FH.Main,
      onEvent: (ev, f) => FH.proxy.addCustomHandler(ev, f),
      onResponse: typeof FH.proxy.addHandler === "function" ? (service, f, method) => (method ? FH.proxy.addHandler(service, method, f) : FH.proxy.addHandler(service, f)) : null,
      version: () => (FH.BaseData && FH.BaseData.extVersion) ?? null,
      playerName: () => FH.Player && FH.Player.Name, playerId: () => (FH.Player && FH.Player.ID) || null, avatar: () => FH.Player && FH.Player.Avatar,
      allies: () => g("Allies") || FH.Main.Allies,
      resources: () => FH.RessourceStock || FH.ResourceStock,
      map: () => FH.ActiveMap ?? null,
    };
    return null;
  }
  /** FoE Helper and Forge Hammer both in the page? (Raw signs, not their data:
   *  Forge Hammer stops before loading its data when it finds FoE Helper.) */
  function conflict() {
    const foe = !!(g("FoEproxy") || g("MainParser"));
    const FH = g("FH");
    const hammer = !!(FH && (FH.proxy || FH.BaseData));
    return foe && hammer;
  }
  let conflictReported = 0;
  /** Report the conflict (at most once a minute) and say whether there is one. */
  function blockedByConflict() {
    if (!conflict()) return false;
    // (1.0.3) only once the relay listens: the first notice was lost and the menu said nothing for a minute
    if (relayAlive() && relaySeen && Date.now() - conflictReported > 60000) {
      conflictReported = Date.now();
      emit({ type: "status", status: "conflict: FoE Helper and Forge Hammer are both active, they cannot work together. Disable one in the browser's extensions page and reload the game", conflict: true, server: serverId() });
    }
    return true;
  }

  /** The helper we are hooked to: once chosen it stays the same (events and data
   *  must come from the same extension). */
  let hookedName = null;
  function source() {
    if (hookedName === "FoE Helper") return helperFoE();
    if (hookedName === "Forge Hammer") return helperHammer();
    return helperFoE() || helperHammer();
  }

  /** (1.0.3) Areas bought in this session (Forge Hammer does not add them to its list until the
   *  game is reloaded: the expansion was missing and the buildings on it were left out). */
  const boughtAreas = [];
  /** Settlements whose resources were all 0 in the last package. */
  let overSent = null;

  /** Same package as the wand v9, without CityEntities, always for the OWN city. */
  function collect() {
    const src = source();
    if (!src) return { error: "no helper found (FoE Helper or Forge Hammer)" };
    const S = src.S;
    const N = serverId();
    if (!N) return { error: "unknown game server: " + location.hostname };
    const CM = S.CityMapData || {};
    // (1.0.3) also without the player: it was stored as a second city, named "?"
    if (!hasKeys(CM) || !hasKeys(S.CityEntities || {}) || (!src.playerId() && !src.playerName())) return { error: "city data not loaded yet in the helper", retry: true };
    const W = [];
    const C = g("CityMap") || null;
    const M = (C && C.Main) || {};
    const AO = src.allies();
    let A = null;
    try { const sl = g("srcLinks"); if (sl) A = sl.GetPortrait(src.avatar()); } catch { A = null; }
    // (1.0.3) "not read yet" also while the game loads: FoE Helper starts with an empty
    // inventory and a null list of allies, and the tool emptied them (it keeps its own now)
    if (!AO || !AO.allyList) W.push("allies");
    if (!hasKeys(S.Inventory || {})) W.push("inventory");
    if (!M.unlockedAreas) W.push("areas");
    if (!A) W.push("avatar");
    const d = {
      _v: WAND_VERSION,
      helper: { n: src.name, v: src.version() },
      activeMap: "main",
      server: N,
      inventory: Object.values(S.Inventory || {}),
      allies: (AO || {}).allyList || {},
      CityMapData: CM,
      UnlockedAreas: areas([...(M.unlockedAreas || []), ...boughtAreas.filter(b => !(M.unlockedAreas || []).some(o => (o.x || 0) === b.x && (o.y || 0) === b.y))]),
      portraitUrl: A,
      playerName: src.playerName() || null,
    };
    const R = src.resources();
    const o = C && (C.cultural_outpost || C.CulturalOutpost);
    const civ = o && o.areas && o.areas.length ? civilization(Object.values(o.data || {})) : null;
    // (1.0.3) the helper keeps the map of a settlement that is over until the game is reloaded
    const over = settlementOver(civ, R);
    overSent = String(settlementsOver(R));
    if (o && o.areas && o.areas.length && !over) {
      d.pirateOutpost = {
        _v: WAND_VERSION,
        areas: o.areas.map(a => ({ x: a.x || 0, y: a.y || 0, width: a.width, length: a.length })),
        entities: Object.values(o.data || {}).filter(Boolean).map(e => ({ x: e.x || 0, y: e.y || 0, cityentity_id: e.cityentity_id, type: e.type })),
      };
      // building unlocks of the settlement (FoE Helper keeps them only in memory, after the
      // settlement was opened in this session): {e: unlocked cityentity_id, u: unlocked, r: cost}
      const Z = (g("Outposts") || {}).Advancements;
      if (Array.isArray(Z) && Z.length) {
        d.pirateOutpost.advancements = Z.map(a => {
          const x = (a.rewards || [])[0];
          return { e: typeof x === "string" ? x : (x && x.id) || null, u: !!a.isUnlocked, r: (a.requirements && a.requirements.resources) || {} };
        });
      }
    } else W.push("outpost");   // (1.0.2) an empty map too: FoE Helper creates it empty at every start, it does not mean "none"
    if (!R || typeof R !== "object" || Array.isArray(R) || !Object.keys(R).length) W.push("resources"); else d.resources = R;
    const Q = (g("Castle") || {}).curLevel || 0;
    if (Q > 0) d.castleLevel = Q; else W.push("castle");
    d.warn = W;
    return { data: d, playerId: src.playerId(), helper: d.helper, map: src.map() };
  }

  /** Definitions signature: the version code of the game's entity metadata file
   *  (the new client has "building_entity_lookup", the old one "city_entities")
   *  plus the number of definitions; null without them or without that address. */
  function definitionsSignature(S) {
    const ent = S.CityEntities || {}, k = Object.keys(ent);
    if (!k.length) return null;   // not loaded yet
    const mu = S.MetaUrls || {};
    const url = mu.city_entities || mu.building_entity_lookup;
    if (url) { const m = String(url).match(/[?&]id=([^&]+)/); return "url:" + (m ? m[1] : String(url).split("/").pop()) + ":" + k.length; }
    // no address of the metadata file: no reliable signature. Better nothing (the definitions
    // are not stored, the tool does not import and the monitor says why) than a weak one that
    // could keep old definitions in silence.
    return null;
  }

  /** Last city sent: a game signal that changed nothing (same package, to the last
   *  character) is not sent again. A request (tool or monitor just opened) always is. */
  let lastJson = null, retries = 0;
  /** (1.0.3) Time of the last signal of the game in this tab (at first, when the page was
   *  loaded): with two tabs of the same world the extension trusts the one that moved last. */
  let gameTs = Math.round(performance.timeOrigin || Date.now());
  /** Light snapshot: the wand package WITHOUT the definitions, with their signature. */
  function send(reason) {
    if (!active() || !relayAlive() || blockedByConflict()) return;
    const t0 = performance.now();
    try {
      const r = collect();
      if (r.error) {
        emit({ type: "status", status: r.error, server: serverId() });
        // the helper is still loading (the city is there but not its data yet): try again by
        // itself, every 2 s for half a minute, then every 10 s (1.0.3: it stopped there, and a
        // slow start left the city out until the next move in the game)
        if (r.retry) { retries++; later(reason, retries <= 15 ? 2000 : 10000); }
        return;
      }
      retries = 0;
      const json = JSON.stringify(r.data);
      if (json === lastJson && reason !== "request" && reason !== "hooked") return;
      lastJson = json;
      // settlement read by the helper (0.10.1): its civilization ("Mughals"…), null = not read yet
      // (the helpers read it only once the player opens it in the game) or none
      const outpost = r.data.pirateOutpost ? civilization(r.data.pirateOutpost.entities) : null;
      // handed over in the next idle moment: reading and handing over are two short pieces of work
      post({
        // (1.0.2) An empty map does not mean "none" (it is empty after every reload of the game):
        // outpostGone lists the civilizations whose resources are all 0, the only sign that a
        // settlement is over
        type: "city", kind: "own", reason, ts: Date.now(), gameTs, outpost,
        ...(outpost ? {} : { outpostGone: settlementsOver(r.data.resources) }),
        server: r.data.server, player: r.data.playerName || "", playerId: r.playerId, avatar: r.data.portraitUrl || null,
        helper: r.helper, map: r.map, ...(clientVerKnown ? { gameVersion: clientVerKnown } : {}),
        signature: definitionsSignature(source().S), prepMs: Math.round(performance.now() - t0), json,
      }, "json");
    } catch (e) {
      emit({ type: "status", status: "error while reading the city: " + (e && e.message), server: serverId() });
    }
  }

  /**
   * Client version written by the game at startup ("1.348.aac04d6"). No helper has it: it is
   * a text inside the game's own script (ForgeHX-….js). The script is read again with
   * cache "force-cache": the browser gives the copy it has just loaded; if that copy is gone
   * it downloads the same file again from InnoGames' CDN (static files), never from the
   * game server. Once per script (its name changes with every client update); null if the
   * text (form 1.NNN.hash: 1.348.aac04d6, since 1.351 with 11 digits, 1.351.d1ddc2ff83f) is not found or
   * found more than once. Only information for the monitor and the stored definitions.
   * (0.11.0) The ~26 MB are read as a stream and searched piece by piece in idle moments:
   * read whole, they cost one block of ~150 ms (the text) plus ~15 ms (the search), and the
   * whole text stayed in memory meanwhile.
   */
  let clientSrc = null, clientVer = Promise.resolve(null);
  const VERSION_RE = /\b1\.\d{3,4}\.[0-9a-f]{7,16}\b/g;
  /** The distinct matches of VERSION_RE in the response body, as the same search on the
   *  whole text would find them. Each piece is searched together with the end of the one
   *  before (TAIL characters, longer than a match): a match cut by the end of a piece is
   *  found whole in the next one; a match touching an edge of the window is not trusted
   *  there (\b would see a cut word as a whole word). */
  async function scanVersions(r) {
    const TAIL = 32;
    const found = new Set(), dec = new TextDecoder();
    const reader = r.body.getReader();
    let tail = "", first = true, t = performance.now();
    for (;;) {
      const { done, value } = await reader.read();
      const text = tail + (done ? dec.decode() : dec.decode(value, { stream: true }));
      for (const m of text.matchAll(VERSION_RE)) {
        if (!first && m.index === 0) continue;                         // could be the end of a longer word
        if (!done && m.index + m[0].length === text.length) continue; // could go on in the next piece
        found.add(m[0]);
      }
      if (done) break;
      if (text.length > TAIL) { tail = text.slice(-TAIL); first = false; } else tail = text;
      if (performance.now() - t > SLICE_MS) { await idle(1000); if (!active()) { reader.cancel().catch(() => {}); return []; } t = performance.now(); }
    }
    return [...found];
  }
  /** The version once read: it travels with every city, so the extension gets it back even
   *  after Chrome restarted its service worker (which keeps the tab state in memory only). */
  let clientVerKnown = null;
  function clientVersion() {
    const src = [...document.scripts].map(s => s.src).find(s => /\/ForgeHX[^/]*\.js(\?|$)/.test(s));
    if (!src) return Promise.resolve(null);
    if (src !== clientSrc) {
      clientSrc = src;
      clientVer = fetch(src, { cache: "force-cache", credentials: "omit" })
        .then(r => (r.ok && r.body ? scanVersions(r) : []))
        .then(v => { clientVerKnown = v.length === 1 ? v[0] : null; return clientVerKnown; })
        .catch(() => null);
    }
    return clientVer;
  }

  /**
   * The definitions, in parts: only when the extension asks (it has none for this game
   * version: first start, game update, definitions cleared). ~63 MB of text: turned into
   * JSON in one go it would freeze the game page for about a second (no redraw, no
   * clicks). So it is done in small slices when the browser is idle (requestIdleCallback,
   * at most ~8 ms each, less than a frame), then the parts go one per idle moment: the game
   * never stops, the whole thing just takes a few seconds in the background.
   * (0.11.0) Handing a part to the extension costs about 10 ms per MB in the game page
   * (chrome.runtime.sendMessage turns it into JSON once more: unavoidable), so the parts are
   * small: PART_MIN characters (~5 ms each), more only when the definitions grow so much that they would
   * need more than MAX_PARTS parts (the extension takes up to 512). A request that comes
   * while a transmission is on its way (the service worker was stopped and lost the parts
   * it had) starts a new one, with a new id: the old one stops at its next slice.
   */
  const SLICE_MS = 8;
  const PART_MIN = 512 * 1024, MAX_PARTS = 120;
  // at most this wait for an idle moment (then it runs anyway: each piece is short), and the
  // idle time a part needs (handing one over takes ~5-10 ms)
  const IDLE_WAIT = 50, PART_ROOM_MS = 12;
  let definitionsRun = 0;
  async function sendDefinitions() {
    if (!relayAlive() || blockedByConflict()) return;
    const src = source();
    const S = src && src.S;
    if (!S || !hasKeys(S.CityEntities || {})) {
      emit({ type: "status", status: "definitions requested but not loaded yet in the helper", server: serverId() });
      return;
    }
    const run = ++definitionsRun;
    const current = () => active() && run === definitionsRun;   // false: a newer copy or a newer request took over
    try {
      const gameVersion = await clientVersion();
      if (!current()) return;
      const t0 = performance.now();
      const signature = definitionsSignature(S);
      if (!signature) { emit({ type: "status", status: "definitions not sent: no signature (address of the game's metadata file not found in the helper)", server: serverId() }); return; }
      // one id per transmission: the extension never mixes the parts of two of them
      const tx = Math.random().toString(36).slice(2) + Date.now().toString(36);
      const ents = S.CityEntities, keys = Object.keys(ents);
      // 1) JSON text in slices: one piece per definition. The pieces stay apart until their
      // part is sent: nearly all are Latin-1 text, one byte per character, while a joined text
      // with one other character anywhere takes two (63 MB held as joined parts: ~126 MB)
      const pieces = ["{"];
      let total = 1, i = 0, n = 0, busy = 0, slices = 0;
      while (i < keys.length) {
        const dl = await idle(IDLE_WAIT);
        if (!current()) return;
        const t = performance.now();
        slices++;
        do {
          const k = keys[i++];
          // as JSON.stringify(ents) does: a value with no JSON form (undefined, a function) leaves its key out
          const v = JSON.stringify(ents[k]);
          if (v === undefined) continue;
          const piece = (n++ ? "," : "") + JSON.stringify(k) + ":" + v;
          pieces.push(piece); total += piece.length;
        } while (i < keys.length && performance.now() - t < (dl && dl.timeRemaining ? Math.min(SLICE_MS, Math.max(2, dl.timeRemaining())) : SLICE_MS));
        busy += performance.now() - t;
      }
      pieces.push("}"); total += 1;
      // 2) parts of `size` characters (the last one shorter), cut anywhere in the text, also
      // inside a long definition, but never between the two halves of a surrogate pair
      const size = Math.max(PART_MIN, Math.ceil(total / MAX_PARTS));
      const cuts = [];
      for (let g = size, pi = 0, ps = 0; g < total; g += size) {
        while (ps + pieces[pi].length <= g - 1) { ps += pieces[pi].length; pi++; }
        const c = pieces[pi].charCodeAt(g - 1 - ps);
        if (c >= 0xD800 && c <= 0xDBFF) g--;
        cuts.push(g);
      }
      cuts.push(total);
      // 3) one part per idle moment; the pieces sent are let go at once (the memory goes down as they leave)
      let sent = 0, pi = 0, off = 0, dl = null;
      for (let p = 0; p < cuts.length; p++) {
        // another part in the same idle moment if the browser says there is time left for it
        if (!(dl && !dl.didTimeout && dl.timeRemaining && dl.timeRemaining() > PART_ROOM_MS)) dl = await idle(IDLE_WAIT);
        if (!current()) return;
        const t = performance.now();
        const out = [];
        for (let need = cuts[p] - sent; need > 0;) {
          const pc = pieces[pi], take = Math.min(need, pc.length - off);
          out.push(off === 0 && take === pc.length ? pc : pc.slice(off, off + take));
          need -= take; off += take;
          if (off === pc.length) { pieces[pi++] = null; off = 0; }
        }
        const text = out.join("");
        // the last part carries the total length: the extension checks the joined text against it
        emit({ type: "definitions", signature, tx, gameVersion, part: p, parts: cuts.length, text, ...(p === cuts.length - 1 ? { total: sent + text.length } : {}) }, "text");
        sent += text.length;
        busy += performance.now() - t;
      }
      emit({ type: "status", status: `definitions sent to the extension in the background: ${((performance.now() - t0) / 1000).toFixed(1)} s in total, ${Math.round(busy)} ms of work in ${slices + cuts.length} slices (${(sent / 1e6).toFixed(1)} MB, ${cuts.length} parts)`, server: serverId() });
    } catch (e) {
      if (current()) emit({ type: "status", status: "error while sending the definitions: " + (e && e.message), server: serverId() });
    }
  }

  /** entities → { id: entity }, as Object.assign({}, ...entities.map(e => ({ [e.id]: e }))) gave
   *  (same keys, same order, the last one wins) without a call with thousands of arguments. */
  const byId = (list) => { const o = {}; for (const e of list) o[e.id] = e; return o; };

  /** Map areas as the wand writes them (4×4 blocks without their size). */
  const areas = (list) => (list || []).map(o => {
    const x = o.x || 0, y = o.y || 0;
    return o.width == 4 && o.length == 4 ? { x, y } : { x, y, width: o.width, length: o.length };
  });

  /**
   * A visit to another player's city (OtherPlayerService.visitPlayer): the same package as
   * the wand clicked while visiting (activeMap "OtherPlayer"), built from the game's answer
   * itself, so it does not depend on when the helper copies it into CityMap.OtherPlayer.
   * Every visit is sent (also the same city twice): the extension keeps the list of the
   * last visits and decides what goes to FoE Optimizer.
   */
  function visited(data, at = Date.now(), tries = 0) {
    if (!active() || !relayAlive() || blockedByConflict()) return;
    const t0 = performance.now();
    try {
      const src = source();
      const rd = data && data.responseData;
      const op = rd && rd.other_player, cm = rd && rd.city_map;
      const N = serverId();
      if (!src || !op || !cm || !Array.isArray(cm.entities) || !N) return;
      // (1.0.3) visit during the start of the helper, without definitions yet: a package without
      // their signature could never be imported. Wait for them (at most two minutes)
      if (!hasKeys(src.S.CityEntities || {}) && tries < 60) { setTimeout(() => visited(data, at, tries + 1), 2000); return; }
      const signature = definitionsSignature(src.S);
      let A = null;
      try { const sl = g("srcLinks"); if (sl && op.avatar) A = sl.GetPortrait(op.avatar); } catch { A = null; }
      const W = [];
      if (!cm.unlocked_areas) W.push("areas");
      if (!A) W.push("avatar");
      const d = {
        _v: WAND_VERSION,
        helper: { n: src.name, v: src.version() },
        activeMap: "OtherPlayer",
        server: N,
        inventory: [],
        allies: {},
        CityMapData: byId(cm.entities),
        UnlockedAreas: areas(cm.unlocked_areas),
        portraitUrl: A,
        playerName: op.name || null,
        warn: W,
      };
      // the text now (the game's answer as it is now), handed over in the next idle moment
      const json = JSON.stringify(d);
      post({
        type: "city", kind: "visited", reason: "visit", ts: at,
        server: N, player: op.name || "", playerId: op.player_id ?? null, avatar: A,
        helper: d.helper, map: "OtherPlayer", ...(clientVerKnown ? { gameVersion: clientVerKnown } : {}),
        signature, prepMs: Math.round(performance.now() - t0), json,
      }, "json");
      // sent late: the player may have left meanwhile
      if (tries && src.map() !== "OtherPlayer") post({ type: "map", map: src.map(), server: N });
    } catch (e) {
      emit({ type: "status", status: "error while reading the visited city: " + (e && e.message), server: serverId() });
    }
  }

  /** One send waiting at a time: `ms` after the last signal, then in an idle moment (a newer
   *  signal replaces the send still waiting). */
  let timer = null, waiting = 0;
  function later(reason, ms, timeout = 1000) {
    clearTimeout(timer);
    const w = ++waiting;
    timer = setTimeout(() => idle(timeout).then(() => { if (w === waiting) send(reason); }), ms);
  }
  /** A signal of the game: a second after the last one, but at most 10 s after the first of a
   *  series (1.0.3: moving without a pause, nothing was sent until the end). */
  const DELAY_MAX_MS = 10000;
  let seriesFrom = 0;
  const schedule = (reason) => {
    if (!active()) return;
    const now = gameTs = Date.now();
    if (now - seriesFrom > DELAY_MAX_MS + DELAY_MS) seriesFrom = now;
    later(reason, Math.max(0, Math.min(DELAY_MS, seriesFrom + DELAY_MAX_MS - now)));
  };
  /** (1.0.3) Resources change at every action: they matter here only when they say that the
   *  settlement is over (in memory, or only in the stored copy), or that a new one has started. */
  let resTimer = null;
  const checkSettlement = () => {
    if (!active() || overSent === null || resTimer) return;
    resTimer = setTimeout(() => {
      resTimer = null;
      const src = source();
      if (src && String(settlementsOver(src.resources())) !== overSent) schedule("settlement");
    }, 1000);
  };
  /** (1.0.3, Forge Hammer) A bought expansion of the city: its place is in the request. */
  const expansion = (data, postData) => {
    const src = source();
    if (!src || src.name !== "Forge Hammer" || (src.map() ?? "main") !== "main") return;
    const p = (Array.isArray(postData) ? postData : [postData]).find(r => r && r.requestMethod === "placeExpansion");
    const a = p && p.requestData && p.requestData[0] && p.requestData[0].expansion;
    if (!a || typeof a !== "object") return;
    const [b] = areas([{ width: 4, length: 4, ...a }]);
    if (!boughtAreas.some(o => o.x === b.x && o.y === b.y)) boughtAreas.push(b);
  };

  document.addEventListener(EVENT_IN, (e) => {
    if (!active()) return;
    let m = null; try { m = JSON.parse(e.detail); } catch { /* ignore */ }
    // a request (tool or menu just opened): soon, in an idle moment (the menu waits 0.7 s at most)
    if (m && m.request === "snapshot") idle(300).then(() => send("request"));
    else if (m && m.request === "definitions") sendDefinitions();
  });

  // a newer copy took over: let go of the last city, of what waits to be sent and of the timers
  let retired = false;
  document.addEventListener(EVENT_TAKEOVER, () => {
    if (active() || retired) return;
    retired = true;
    clearTimeout(timer); waiting++; outbox.length = 0; lastJson = null; definitionsRun++;
  });

  // the helpers load their scripts after the page: wait for one of them
  let attempts = 0;
  const hook = () => {
    if (!active()) return true;   // replaced by a newer copy: stop waiting
    if (blockedByConflict()) return false;   // keep checking: maybe the player fixes it (it needs a reload anyway)
    const src = source();
    if (!src) {
      ++attempts;
      if (attempts === 30 || attempts % 600 === 0) emit({ type: "status", status: "no helper found yet (FoE Helper or Forge Hammer): still waiting", server: serverId() });
      return false;
    }
    hookedName = src.name;
    src.onEvent("CityMapUpdated", () => schedule("CityMapUpdated"));
    src.onEvent("InventoryUpdated", () => schedule("InventoryUpdated"));
    if (src.onResponse) {
      src.onResponse("InventoryService", () => schedule("InventoryService"));
      src.onResponse("AllyService", () => schedule("AllyService"));
      // (1.0.3) the settlement (built, sold, collected, obstacles removed, buildings unlocked)
      // and the level of the Castle: no signal from FoE Helper. A package equal to the last one
      // is not sent, so a signal too many costs nothing
      for (const s of ["CityMapService", "CityProductionService", "ImpedimentRemovalService", "AdvancementService", "CastleSystemService"]) src.onResponse(s, () => schedule(s));
      src.onResponse("ResourceService", checkSettlement);
      src.onResponse("CityMapService", expansion, "placeExpansion");
      src.onResponse("OtherPlayerService", (data) => visited(data), "visitPlayer");
    }
    // which map the game shows (main, OtherPlayer, settlements…): the menu marks the city being visited
    src.onEvent("ActiveMapUpdated", () => { if (active()) emit({ type: "map", map: src.map(), server: serverId() }); });
    emit({ type: "status", status: "hooked to " + src.name + (src.version() ? " " + src.version() : ""), helper: { n: src.name, v: src.version() }, server: serverId() });
    // the game client version for the monitor, a little after the startup (not while the game loads)
    setTimeout(() => clientVersion().then(v => { if (v && active()) emit({ type: "status", status: "game client " + v, gameVersion: v, server: serverId() }); }), 10000);
    // the startup signal may already have passed: if the city is there, send it
    if (hasKeys(src.S.CityMapData || {})) schedule("hooked");
    return true;
  };
  // looking for the helper: every second for the first minute, then every 5 s (a game tab
  // without FoE Helper or Forge Hammer costs next to nothing)
  if (!hook()) {
    const t0 = Date.now();
    const look = () => { if (!hook()) setTimeout(look, Date.now() - t0 < 60000 ? 1000 : 5000); };
    setTimeout(look, 1000);
  }
})();
