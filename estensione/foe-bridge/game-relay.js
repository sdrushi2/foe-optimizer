// game-relay.js — game page, the extension's isolated world: only passes
// messages between game-main.js (CustomEvent) and the service worker (runtime).
// It may be injected again into an open tab: a copy whose extension is still
// alive keeps the job, an orphaned one (extension reloaded) is replaced.
(() => {
  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch { return false; } };
  if (globalThis.__foeBridgeRelay && globalThis.__foeBridgeRelay.alive()) return;
  globalThis.__foeBridgeRelay = { alive };

  const EVENT_OUT = "foe-optimizer-bridge:game";
  const EVENT_IN = "foe-optimizer-bridge:relay";
  const EVENT_PING = "foe-optimizer-bridge:ping";
  const EVENT_PONG = "foe-optimizer-bridge:pong";
  let VERSION = null;
  try { VERSION = chrome.runtime.getManifest().version; } catch { /* extension gone */ }

  /** The two forms game-main.js sends: JSON of the message, or (0.11.0, a city or a part
   *  of the definitions) `["field",{…, field: 0, …}]` + "\n" + the text of that field. JSON
   *  never holds a raw line break, so the first one ends the JSON. Same message either way. */
  function decode(d) {
    if (typeof d !== "string") return null;
    if (d.charCodeAt(0) !== 91 /* [ */) return JSON.parse(d);
    const nl = d.indexOf("\n");
    if (nl < 0) return null;
    const [field, m] = JSON.parse(d.slice(0, nl));
    if (typeof field !== "string" || !m || typeof m !== "object" || !(field in m)) return null;
    m[field] = d.slice(nl + 1);
    return m;
  }

  document.addEventListener(EVENT_OUT, (e) => {
    if (!alive()) return;
    let m = null; try { m = decode(e.detail); } catch { return; }
    if (!m || typeof m !== "object") return;
    // an early prototype's script sends its own version (so the menu and the monitor can flag it)
    try { chrome.runtime.sendMessage({ from: "game", ...m, version: m.version || VERSION }).catch(() => {}); } catch { /* extension gone */ }
  });

  // "is the extension there?" (game-main.js asks before any work): only a live copy answers
  document.addEventListener(EVENT_PING, () => { if (alive()) document.dispatchEvent(new CustomEvent(EVENT_PONG)); });
  if (alive()) document.dispatchEvent(new CustomEvent(EVENT_PONG));   // "here I am" for a game-main.js already running

  chrome.runtime.onMessage.addListener((m) => {
    if (m && m.type === "request-snapshot")
      document.dispatchEvent(new CustomEvent(EVENT_IN, { detail: JSON.stringify({ request: "snapshot" }) }));
    else if (m && m.type === "request-definitions")
      document.dispatchEvent(new CustomEvent(EVENT_IN, { detail: JSON.stringify({ request: "definitions" }) }));
  });
})();
