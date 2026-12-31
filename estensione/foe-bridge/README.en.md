# FoE Optimizer Bridge

*Italiano: [README.md](README.md)*

A small extension, separate from FoE Optimizer. When your city changes in the game
(buildings moved, placed, sold, upgraded, items bought in the shop, allies assembled…)
it reads it from FoE Helper or Forge Hammer and passes it to FoE Optimizer, which updates
without the magic wand. It also passes the cities you visit, if you switch them on in the
menu.

**Read-only.** It does not modify game functions, does not intercept traffic and sends
no requests to the game server (the only read outside the helpers is the client version,
see Debugging). It only uses the helper extension you already have,
**FoE Helper or Forge Hammer** (only one of them can be active): its internal
events `CityMapUpdated` and `InventoryUpdated` and its response handlers for
`InventoryService` and `AllyService`, then reads the city data (`MainParser` in FoE
Helper, `FH.Main` in Forge Hammer: the same data the magic wand reads). One of the two is
required.

**Visited cities**: when you visit another player's city the bridge reads the game's answer
to the visit (`OtherPlayerService.visitPlayer`, the same one FoE Helper and Forge Hammer
read) and turns it into the wand's package of a visited city (map, expansions, name and
avatar; no inventory or allies). The extension remembers the last 10 visited cities of each
world; only those you switch on in the menu go to FoE Optimizer.

**Your cities with the game closed too**: the extension keeps the last copy of each of your
cities (saved at most 5 seconds after a change), with its settlement. Opening FoE Optimizer
with the game closed, that copy arrives, like the visited cities switched on; the tool uses
it only to create a city it does not have yet (one it has waits for the game to be open).
With the game open the fresh city always arrives. The ✕ of the world in the menu removes the
copy too.

## Browsers

Chrome and the other Chromium-based browsers (**Edge, Opera, Brave, Vivaldi**), from the
[Chrome Web Store](https://chromewebstore.google.com/detail/eedhjnglkiejoklcpnmgdbklblojhmgn).
**Firefox 140 or later**, from [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/foe-optimizer-bridge/):
same code, only the manifest changes (an event page instead of the service worker, the Firefox
id). **Not Safari**: it would need a conversion with Apple's tools. Phones are not supported. FoE Helper or Forge Hammer must be installed in the
same browser.

## Installation

From the **Chrome Web Store** or **addons.mozilla.org**: "Add" and that's it. Game and FoE Optimizer tabs that are
already open are connected automatically (no reload needed); updates arrive by themselves.

**By hand** (test versions, development):

1. Unzip into a folder you will not move (for example `D:\FOE\foe-optimizer-bridge`).
2. Open `chrome://extensions` (Edge: `edge://extensions`, Opera: `opera://extensions`,
   Brave: `brave://extensions`, Vivaldi: `vivaldi://extensions`).
3. Turn on **Developer mode** (top right in Chrome; in Edge it is in the left column).
4. **Load unpacked** → choose the `foe-optimizer-bridge` folder.
5. That's it: tabs that are already open are connected automatically. This version also
   reaches FoE Optimizer on `localhost` (the store one does not).

For a new version by hand: replace the files in the folder and press ↻ on the extension
card in `chrome://extensions`. Open game and FoE Optimizer tabs reconnect by themselves, in
a few moments.

## How it works

- **Light snapshots.** One second after the last change the game sends the magic wand
  package without the building definitions (~1 MB, a few ms).
- **No duplicates.** When a game signal changes nothing (identical package) the city is
  not sent again.
- **Building definitions** (`CityEntities`, ~63 MB, too big for one Chrome message) are
  stored by the extension (IndexedDB, last 3 versions, up to 6 when a remembered city still
  needs them). Their signature is the version
  code of the game's metadata file. The game sends them only when the extension does not
  have them for that version: normally **once per game update**, a few seconds after the
  game loads. They are prepared in small slices (a few milliseconds each, less than a
  frame) when the browser is idle and sent in half-MB parts: no noticeable freeze, it just
  takes a few seconds in the background.
- **FoE Optimizer** shows **LIVE** (green: connected; amber: waiting for the game),
  **PAUSED** (you paused it by clicking the tool's indicator; click again to resume) or
  **OFF** (no extension, disabled or not answering) next to the wand. It imports the city
  when you look at its tab (same import as the wand) and asks for the definitions of that
  world only, from the extension's copy (also with the game closed). It keeps them in
  memory while its tab is open: later imports do not ask for them again.
- **What goes to FoE Optimizer** is decided by the switches in the menu (below): your city
  (on at the start) and the visited cities you switch on. Visited cities switched on and the
  copies of your cities also come from the copy stored in the extension (when the tool
  opens, when resuming from the tool's pause, after "Delete all cities" in the tool),
  without visiting them again.
- **Light.** In FoE Optimizer's pages the extension sends a presence signal every 15
  seconds; in the game page it does nothing until the city changes (or until FoE Optimizer,
  opening or coming to the front, asks for a snapshot).

## The menu

Click the extension icon to open the menu: two groups of rows, like a table, always there
(with a line of explanation when empty). **Your cities** (one row per world, the open ones
first) and **Visited cities** (all worlds, most recent first). The menu follows the
browser's language: Italian if the browser is in Italian, English otherwise. The **IT | EN**
switch in the header changes it (the choice is saved). The monitor
and the log stay in English.

- **The row of a world**: your city's avatar (or the world's letter, β for Beta), the
  player, the world, **LIVE**, your city's switch and the ✕. The helper and the last update
  are in the tooltip (on hover).
- **The second line** says whether the extension has stored the city's **settlement**:
  "Mughals settlement" in green, or "No settlement" in grey. The helpers read the settlement
  only when you open it in the game: enter it once and the extension stores it with the city
  (it is not lost when you reload the game; it goes when the settlement is over) and it
  reaches FoE Optimizer with the city, also with the game closed. With no settlement the line
  stays "No settlement". With the game open, when there is a problem the second line says
  so: what is missing (reload the game, wait for the helper…), FoE Helper and Forge Hammer
  both active, or the city arrives but the tool cannot import it (the helper no longer points
  to the definitions file: use the wand and send the report).
- **LIVE** is only a status: it shows when the game of that world is open and your city
  (switched on) arrives live.
- **The switch** of the row is your city's: on at the start; off, the city does not go to
  FoE Optimizer (where it stays as it is).
- **Click the row** (or Enter): if the game is already open on that world its tab comes to
  the front, otherwise the game opens on that world. Before the first game there is no row
  (the extension cannot know your server and language), only a short note.
- **The ✕** (always visible, to the right of the switch; off while the game of that world is
  open, as it would send the city back at once) removes your city of that world from the
  extension at once, with its copy and the building definitions no longer needed
  (definitions are per game version: two live worlds usually share them, the Beta does not;
  those used by another world, an open game tab or a stored visited city stay). The visited
  cities of that world stay in their group. Your city comes back by itself when you play that
  world again, and the game sends the definitions once more, in the background.
- **Visited cities**: the last 10 of each world, all together most recent first, with the
  world next to the name, the avatar and "visited … ago"; the **green dot** marks the one you
  are visiting now. The switch (off at the start) brings it to FoE Optimizer at once and keeps
  it updated at every visit; switched off, it stays in FoE Optimizer as it is. From the
  eleventh visit on, the oldest one switched off goes (those switched on always stay). The ✕
  (always visible, with a confirmation in the row) removes it from the extension only: it
  stays in FoE Optimizer.
- **Delete all**, on the title row of the visited cities (with a confirmation on the same
  row), removes every visited city from the extension, also those switched on; they stay in
  FoE Optimizer.
- Removing everything (the ✕ of your cities, "Delete all" of the visited ones) leaves the
  extension empty as just installed. The cities in FoE Optimizer stay (you delete them in
  the tool).
- **The number on the icon** is how many cities the extension remembers (yours and
  visited, all worlds): 1 to 9, then "9+"; with no city there is none.
- **Open FoE Optimizer ↗** (under the header): brings the tool tab used last to the front
  (online or on localhost), otherwise opens the site. **Monitor**: the test page.
- The menu updates by itself when something changes while it is open (a new visit, a new
  world). With the keyboard: Tab between the controls, Enter or Space to use them, Esc
  cancels a confirmation.

## Debugging

The menu shows, on the row of every open game, whether the bridge runs there, which
helper it uses and when the city was last updated (or what is missing: "reload the game",
"waiting for FoE Helper or Forge Hammer"…).

**Monitor** (debug, in English) shows:

- **Game tabs**: world, helper and its version, version of the bridge script in the tab
  (red if different from the extension: reload the game), active map, last snapshot
  (reason, preparation time), last status;
- connected pages (FoE Optimizer, monitor);
- **Stored definitions** (signature, game version, size, date). The client version (for
  example 1.348.aac04d6, the one written when the game starts) is not in the helpers: it
  is read from the game script already loaded, from the browser's cached copy, once per
  version. If that copy is gone, the browser downloads the same file again from
  InnoGames' CDN (the game's static files), never from the game server. Finding the
  version in the file takes a few milliseconds. It goes with the definitions the game uses:
  it is added to those stored before too, and when a client update keeps the same
  definitions both show (for example `game 1.348.aac04d6 / 1.349.…`). It also shows under
  the world in **Game tabs**;
- **Cities received** (also those switched off, marked "not sent to FoE Optimizer"), with
  the list of changes at every package;
- the **log** (lines starting with "·" are steps of the extension; repeated lines
  become one line with "×N").

**Copy debug report** copies all of this as text (versions, browser, game tabs, stored
definitions, worlds, switches, cities, log) to paste into a bug report.

## Test with the monitor

1. Open the game with FoE Helper or Forge Hammer active and wait for the city to load.
2. Click the extension icon, then **Monitor**: the **monitor** opens.
3. Your city appears (name, server, number of buildings).
4. Move, place, sell or upgrade a building in the game: after about a second the monitor
   shows the new package and the list of changes.
5. Go back to the FoE Optimizer tab: after about 2 seconds the city is up to date.
6. **Clear stored definitions** lets you see the first load again (the cities shown go too
   and come back at once with a fresh snapshot); **Clear log** empties the log.

## Special cases

- **FoE Helper and Forge Hammer active together**: they can never work together (both
  install their own proxy on the game's requests). The bridge then sends nothing and the menu and the monitor say so: disable one in
  `chrome://extensions` and reload the game.
- **Switching helper** during a session (disable one, enable the other, reload the
  game): the bridge hooks to the active one; the stored definitions stay valid.
- **Outposts, Quantum Incursions, GBG**: the bridge reads your main city (with its
  settlement) and the cities you visit; the other maps do not go through it.
- **Several accounts on the same world**: each has its own row under "Your cities",
  recognised by the player id.
- **The same world open in two tabs**: the tab you played in last counts; the other one has the
  city of when it was loaded and is ignored.
- **Several worlds open** (for example Beta and live): each tab sends its own city;
  FoE Optimizer keeps them apart.
- **Extension updated, disabled or enabled again**: FoE Optimizer shows OFF at once when
  the extension goes off; when it is back, the open tabs reconnect by themselves.
- **Other pages on localhost** (another project in development, only with the version
  loaded by hand): the extension enters them too but stays silent until the page introduces
  itself as FoE Optimizer: pages that do not introduce themselves get no cities, names or
  definitions. It is not an access control (a local page introducing itself on purpose
  would get everything): it only keeps the other pages from getting them unknowingly.
- **Incognito windows**: the extension works there only if you allow it
  (`chrome://extensions` → Details → Allow in Incognito).
- **Game update**: the building definitions get a new signature and are asked to the
  game once more, in the background; the last 3 versions are kept (up to 6 when a remembered
  city still needs them).

## Permissions

- **Site access** to `*.forgeofempires.com` (to read the city in the game page) and
  `foe-optimizer.com` (to pass it to the tool); the version loaded by hand also `localhost`.
- **storage** and **unlimitedStorage**: switches, copies of the cities (about 1 MB each:
  yours and up to 10 visited per world soon go past the 10 MB allowed without this
  permission) and the building definitions (~63 MB per game version), which this way the
  browser does not delete when it is short of space.
- **scripting**: to connect the game and tool tabs that are already open when the
  extension is installed, updated or enabled again, without reloading them.

## Files

- `game-main.js` – in the game page, next to FoE Helper or Forge Hammer: reads and builds
  the package.
- `game-relay.js` – passes messages between the game page and the extension.
- `background.js` – forwards packages, stores the definitions, the switches, the copies of
  the cities and the number on the icon.
- `tool.js` – on the FoE Optimizer page: presence signal, packages via `postMessage`.
- `popup.html` / `popup.js` – the menu opened by the extension icon (Italian and English).
- `monitor.html` / `monitor.js` – test page (in English).
- `_locales/` – the extension description in Italian and English (`chrome://extensions`
  shows it in the browser's language, in English for languages other than Italian).
- `icons/` – the FoE Optimizer icon (16, 32, 48, 128 px).
- `README.md` (Italian) / `README.en.md` (English) – this guide (not in the store packages).
- `istruzioni.txt` – short instructions for testers (Italian; not in the store packages).

## Versions

- **1.0.4** – the menu starts in the browser's language (Italian or English) and the extension
  description is in English for the other languages; the copies of the cities can no longer be
  read by the scripts in the pages (Chrome and similar); if the browser closes the store of the
  definitions, the extension opens it again by itself.
- **1.0.3** – the city also updates for changes in the settlement and the Castle level; the
  stored settlement reaches the tool from a game just opened too, and one that is over goes at
  once; with Forge Hammer bought expansions arrive without reloading the game; a second tab of
  the same world no longer puts the old city back; imports no longer get stuck on a city without
  definitions; the menu updates while it is open and says in full what is missing; deleting
  cities also removes the definitions nothing needs any more.
- **1.0.2** – reloading the game (F5) no longer loses the stored settlement: it stays until you
  open it again, and goes only when it is over (currency, population and goods at zero).
- **1.0.1** – the menu no longer says "Bridge not running here · reload the game" for a game
  left in the background for a long time: the state of the tabs stays when Chrome stops the
  service worker, and a tab put to sleep by Chrome shows "Tab paused · open it to update".
  New short description in the stores.
- **1.0.0** – first stable version: 0.11 after the full review and the tests on the real
  game, with no other changes.
- **0.11.1** – a FoE Optimizer page coming back with the browser's Back/Forward reconnects at
  once; no more "Unchecked runtime.lastError" among the extension's errors.
- **0.11.0** – full review: definitions and game version are read and sent in small pieces in
  idle moments (the game no longer stutters); much less background work and fewer writes;
  imports no longer get stuck (close requests, service worker suspended mid-transfer); the
  copy of your city is saved safely; FoE Optimizer's pages reconnect at once after an update of the extension; one
  snapshot less asked to the game when the tool opens; definitions asked for an import are no
  longer lost when the tool asks for a snapshot right after; menu: the world stays visible
  also with long names, keyboard focus kept, Esc cancels confirmations; the monitor keeps the
  extension awake while it is open.
- **0.10.8** – a city removed from the extension is forgotten by the open tool too.
- **0.10.7** – the ✕ of a world is off while its game is open.
- **0.10.6** – the ✕ of visited cities always visible.
- **0.10.5** – settlement stored with the city, shown also with the game closed.
- **0.10.3** – the pause of a world is gone (the city's switch does it); LIVE is only a
  status.
- **0.10.1–0.10.2** – your cities with the game closed too (stored copy, definitions from
  the extension's copy); settlement in the menu.
- **0.10.0** – visited cities, switches in the menu, number on the icon.
