# FoE Optimizer

A free web app for **Forge of Empires** players: building database, city imports,
weighted efficiency scoring, an inventory optimizer that calculates every buildable
combination of kits, levels, and upgrades, and an automatic **city planner** that
rearranges your buildings with as few roads as possible.

🔗 **[foe-optimizer.com](https://foe-optimizer.com)**

## Features

- **Building database** — every building in the game, with combat boosts, goods
  production, Forge Points, Quantum Incursions stats, and more.
- **City import** — import your city with the bookmarklet (FoE Helper or Forge
  Hammer), with the FoE Optimizer Bridge browser extension or from a JSON file, to see real, era-accurate stats instead of catalog
  defaults; export it back to JSON.
- **Inventory import** — import your inventory and let the optimizer work out every
  buildable combo, including partial upgrades and selection kits.
- **City planner** — starting from your imported city, it searches several layouts in
  parallel for the arrangement with the fewest roads, with two-lane roads, building
  chains and military buildings handled; built-in editor, PNG/JSON export
  ([overview](https://foe-optimizer.com/planner.html)).
- **Weighted efficiency scoring** — rank buildings by attack/defense weight, tile size,
  and your own priorities (PvP, GBG, Guild Expedition, Quantum Incursions), or by
  goods, Forge Points or guild goods per tile.
- **Allies manager** — track owned allies and rarity, with database comparison and an
  ally advisor.
- **Great Building calculator** — for every Great Building and level: the level's
  Forge Points, how much each patron spot pays with the usual chat rates (Copper
  90/95/100%, Gold 20%, 25% or custom) and how many FP the owner needs to secure each
  spot, with a ready-to-paste chat line. Mobile friendly, in English
  ([foe-optimizer.com/gb](https://foe-optimizer.com/gb)) and Italian
  ([foe-optimizer.com/ge](https://foe-optimizer.com/ge)).
- **Settlement planners** — Vikings, Japan, Aztecs, Mughals, Polynesia and Pirates: import your
  settlement and let the optimizers find the layout with the most currency or the
  quickest way to the next diplomacy stage.
- **FoE Optimizer Bridge** — an optional extension
  ([Chrome](https://chromewebstore.google.com/detail/eedhjnglkiejoklcpnmgdbklblojhmgn),
  [Firefox](https://addons.mozilla.org/firefox/addon/foe-optimizer-bridge/)) that updates
  your city and settlement in the tool while you play. It only reads data already in the
  game page.
- **Saved cities** — your own cities, visited ones and JSON imports, all stored
  locally in your browser.
- **Light and dark theme**, Italian and English interface.
- **Installable PWA** — works offline once installed, with instant loading on repeat
  visits.

## Tech stack

- [Preact](https://preactjs.com/) (as a React drop-in) + TypeScript
- [Vite](https://vitejs.dev/) (multi-file build; game data in `public/data/`, loaded
  at startup and checked at build time)
- Tailwind CSS
- A custom service worker for offline support and cache-first loading
- Zero backend, no ads, no profiling — everything runs client-side, data stays in your
  browser's `localStorage`. The only third-party script is Cloudflare Web Analytics
  (visit counts)

## Local development

```bash
npm install
npm run dev        # start the dev server
npm run build      # production build (outputs to dist/)
npm run typecheck  # TypeScript check, no emit
npm run lint       # ESLint
npm run knip       # unused files/exports/dependencies (informative)
```

## Deployment

Pushing to `main` triggers a GitHub Actions workflow that builds the project and
publishes it to GitHub Pages automatically — no manual build step required.

## Documentation

Both in Italian: [docs/V2.md](docs/V2.md) is the technical diary of version 2 (every
change, up to date); [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md) describes version 1.x
in depth and is still useful for the data model.

## Privacy

FoE Optimizer has zero backend: everything runs client-side, your data never leaves
your browser. See [PRIVACY.md](PRIVACY.md) for the full policy (Italian/English).

## License

This is a free, fan-made tool for Forge of Empires. Not affiliated with InnoGames.
Forge of Empires is a trademark of InnoGames GmbH.
