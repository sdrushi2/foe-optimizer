# FoE Optimizer Changelog

## Version 2.060 (27/12/2026)
### Update
- Phone and tablet: ribbon, filters, Kit catalog and city map are easier to use
- A new version of the tool waits until you finish with Planner, MAXIMIZE and Settlements before reloading the page
- Editor: Undo and Delete buttons, the map scrolls by itself while you drag, and it now works well with touch too
### Bug Fixes
- Planner: no more overlapping buildings or buildings left without a road in some solutions
- Settlements: solutions and jobs are always right, even after adding or removing an expansion
- Great Building report: full-screen charts always in place and readable
- Numbers in the tables use the English format: 1,448 and 500.1 instead of 1.448 and 500,1
- Reset now really clears every City and Inventory filter
- Event filters: the right buildings in every event, low levels included
- Goods with a bonus: fixed the rounding that gave one unit too many
- Inventory: fixed the level of the buildings you can get with your kits, too high or too low in some cases
- Inventory: copies used for kit upgrades are no longer counted twice
- Era change: fixed the "all buildings in the city" comparison
- GB Calculator: choices and favourites are no longer lost when reloading the page or with two tabs open
- Beta server cities: fixed wrong coins, supplies and goods of some buildings (re-import your city)
- Editor: the saved JSON keeps the levels and bonuses of Great Buildings
- Editor: asks for confirmation before losing unsaved changes
- If the city list gets damaged in the browser storage, your cities are no longer deleted
- If the network drops during an update, the tool keeps working offline

---

## Version 2.059 (26/12/2026)
### New
- Settlements: Aztecs planner
### Update
- Settlements: much smoother page while Optimize is running
- GB Calculator and report: spots with no reward are taken with 1 FP
- Extension 1.0.3: settlement, Castle and expansions update by themselves, with Forge Hammer too
### Bug Fixes
- With several tabs open the cities stay in step and are not lost
- When the browser storage is full a notice says so, and the city stays as it was
- With no network or a stuck one the tool opens from its saved copy instead of loading forever
- Settlements: in some cases the expansions still to be unlocked appeared shifted by one block

---

## Version 2.058 (25/12/2026)
### Bug Fixes
- Settlements: no more duplicate solutions in the Solutions panel

---

## Version 2.057 (24/12/2026)
### Update
- Settlements: Add and Remove expansions stay open, so you can do several in a row
### Bug Fixes
- Settlements: Last mission in two steps when new buildings must first be built on a road

---

## Version 2.056 (23/12/2026)
### Update
- Settlements: Optimize currency and Optimize diplomacy rebuilt, better and faster solutions
- Settlements: solutions in two steps when you have to wait for a house that takes long to build
- Settlements: "Remove an obstacle" option, Optimize chooses which one
- Settlements: Solutions panel redone, clearer and the same for all optimizers

---

## Version 2.055 (22/12/2026)
### New
- Settlements: Vikings planner
- Pirates: Last mission
### Update
- Help: "How to import your city" redone
### Bug Fixes
- Inventory: the search also finds buildings whose name changes with the kits
- Inventory: all the versions a kit lets you choose now appear
- Settlements: no longer lost when reloading the game

---

## Version 2.053 (20/12/2026)
### Update
- Search: every tab (and every Database catalogue) has its own, switching tabs no longer keeps the other one
- Settlements: the optimizers use up to 8 computer cores; Last mission uses more than one and finds better solutions in the same time

---

## Version 2.048 (15/12/2026)
### New
- Settlements: new Japan planner (Optimize koban and Optimize diplomacy)
- Edit & Maximize: "Production buildings" option for the event quests "Complete N productions": solutions keep in the city at least this many buildings producing supplies, building Bronze Age Blacksmiths if needed

### Update
- Edit & Maximize: the search tries about 9 times more combinations per second and finds better solutions in the same time

---

## Version 2.047 (14/12/2026)
### New
- Edit & Maximize: lock on the In city rows, to stop Maximize from removing a building
- Polynesia: the planner is complete
### Update
- Maximize keeps the changes made by hand (buildings removed or added, also from the Database) and looks for the rest around them

---

## Version 2.046 (13/12/2026)
### New
- Database: new Kits catalogue, with every kit in the game, who produces its fragments and a card for each building (how to get it, level chain, whether it can be upgraded)

---

## Version 2.045 (12/12/2026)
### Update
- Settlements: next to the currency, how much the map produces every 5 hours; AREA and POP show the free amount

---

## Version 2.044 (11/12/2026)
### Bug Fixes
- City and Planner: roads not connected to the town hall no longer count, neither for "needlessly connected" nor in the Current layout

---

## Version 2.043 (10/12/2026)
### Update
- Settlements: the wand recognizes the imported settlement and opens the right planner by itself

---

## Version 2.041 (08/12/2026)
### Update
- Settlements › Pirates: no roads, like Polynesia
- Settlements › Optimize doubloons and shells: one solution for each amount of work
- Planner › Maximize: a ? button that explains every control in plain words
- Planner › Maximize: the best for FP, Goods, Fields and Expeditions at the top; the puzzle protects fragment producers
- Planner › Edit and PNG: the age of buildings older than yours

### Bug Fixes
- Planner › Maximize: no more swaps for the worse, no set buildings; FP instead of PF in the solutions
- Settlements: Embassy in the Pirates too; Optimize diplomacy with a single ★, sorted by wait, rebuild and work

---
## Version 2.040 (07/12/2026)
### New
- Planner › Edit & Maximize: Empty space tab to reserve areas in the city
- Settlements › Mughal: the planner is complete

### Update
- Planner › Edit & Maximize: set FP, goods, GBG and Expeditions to Free, Keep or Raise, with ⚖️ Balance to even out attack and defense
- City and Inventory: one row for each age of a building's copies
- Stats › Military values: full numbers and In battle column
- Settlements › Last mission: Wait and Jobs columns and change per type

### Bug Fixes
- Planner: city limit respected (e.g. Eternal Markets) and player's age values for buildings from kits
- Import: no more Stellar colony buildings among the city ones
- Settlements: jobs always counted against the game

---

## Version 2.038 (05/12/2026)
### New
- Settlements › Mughal: Last mission, to reach 1500 diplomacy rebuilding the city from scratch

### Update
- Planner › Edit & Maximize: Maximize searches until you stop it, balancing FP, goods and GBG, with ALL GREEN, a limit on changes, protections (QI, military, productions, past ages), Removed/Placed columns with Store Building kits and Save, Load and Clear results
- Planner: city changes are kept when you switch tabs and with Reset
- Settlements › Optimize diplomacy: also tries slow-to-build buildings and shows waiting and rebuild time; the legend shows construction times

### Bug Fixes
- City › Military values: allies no longer change with the filters of the Allies tab
- Planner: the ribbon could get stuck with every button off
- Planner › Maximize: no more pointless swaps (removing a building and placing an identical one)
- Settlements: buildings the game unlocks together now both show as unlocked

---

## Version 2.035 (02/12/2026)
### New
- Planner: Boost, to raise a production by choosing what to remove from the city and what to place from the inventory
- Planner › Edit becomes Edit & Maximize: what FSPs are worth in FP and goods when used on a building of your choice, and Maximize FP & goods to find the best combinations

### Update
- Planner › Edit: lists like in Boost (sortable Area, Pop., Eff. and Copies columns), free population; if it isn't enough Optimize stays disabled

### Bug Fixes
- Planner › Edit: kits that several buildings need are no longer counted more than once
- Optimize rupees: no extra roads when moving a building by one tile is enough

---

## Version 2.033 (30/11/2026)
### New
- Settlements › Polynesia: new planner, with import from the game, Optimize shells and Optimize diplomacy
- Settlements: Recommended start button, with the first layout of a newly founded settlement

### Update
- Settlements: the legend checkboxes choose the buildings the optimizers use; the padlock unlocks by hand. Optimize rupees solutions have Work and Pop columns, and no needless swaps between buildings of the same size
- Help › About: Discord contact
- FoE Optimizer Bridge: now also on Firefox Add-ons

### Bug Fixes
- Settlements › Optimize diplomacy: changing level it starts again from the starting map and warns at once if the level can't be reached
- Settlements › Optimize rupees: more factories can be added (the optimizer checks room and population), solutions show even if they produce less than now and + places factories next to a connected road
- Planner: when the search ends on its own the buttons no longer all stay disabled

---

## Version 2.032 (29/11/2026)
### New
- FoE Optimizer Bridge extension 1.0.0, the first stable version: your cities (with their settlement) arrive with the game closed too and the empty tool opens the first one by itself. Full review: it no longer makes the game stutter and does much less background work
- Settlements: every city saves its own settlement. It goes into the full city file and the backup, and shows up without the extension too

### Update
- FoE Optimizer Bridge extension: clearer menu (LIVE only with the game open, ✕ always visible next to the switch, settlement line always there)
- Settlements: "in development" notice in Pirates too

### Bug Fixes
- Settlements: every city has its own settlement; visited cities and cities without one show the empty settlement
- FoE Optimizer Bridge extension: fixed stuck or failed imports, lost city copies and deleted cities coming back in the tool; going back to the tool with the browser's Back it reconnects at once

---

## Version 2.031 (28/11/2026)
### New
- Settlements: the tool opens by itself the active settlement of the selected city and marks it with a green dot in the ribbon
- Settlements › Mughals: new Optimize diplomacy (choose the Embassy level and the tool finds the quickest way to get there) and Optimize rupees rebuilt like the Planner, faster

### Update
- Settlements › Mughals: one optimizer at a time (re-enabled by Reset), Lock the Embassy option, buildings moved only by the optimizers
- Settlements: same legend sections for all, full game names and 5-hour production; Reset goes back to the game settlement

### Bug Fixes
- Settlements: fixed another city's settlement shown when switching city and the missing import after reloading the page

---

## Version 2.030 (27/11/2026)
### New
- The FoE Optimizer Bridge extension is on the Chrome Web Store (also for Edge, Brave and Opera, Firefox coming soon): it brings your city here by itself while you play. If you don't have it, the OFF indicator next to the wand explains what it does and where to install it
- City menu: each city can be downloaded as JSON, complete or map only, and all cities can be deleted at once
- Database › Tools › Editor: opens the empty city editor, with Import JSON and Save JSON
- Import from JSON recognises the complete city, with inventory and allies

### Update
- FoE Optimizer Bridge extension 0.10: the visited cities you switch on in the extension menu arrive too
- Settlements › Mughals, Optimize: it also uses Chhatri, Baldachin and Chahar Bagh when unlocked
- Options › Backup: Export backup and Restore backup save and restore everything, cities and settings
- Downloaded files start with the city name and the JSON files include avatar and world

### Bug Fixes
- Fixes to importing JSON files in the Planner and to the Map JSON

---

## Version 2.029 (26/11/2026)
### New
- Settlements › Mughals: comparison between the game map and the new one, with a summary of what to remove, move and build
- Settlements: total diplomacy next to POP
- Allies: View group to hide columns, and Sum goods like in the building tables

### Update
- FoE Optimizer Bridge extension: switching back to LIVE after a pause reimports everything

---

## Version 2.028 (25/11/2026)
### New
- Settlements: new Mughal settlement, with import, expansions, unlocked buildings and Rupees
- Settlements › Mughals: Optimize (first version) looks for the layout with the most rupees and the fewest roads
- Settlements: with the FoE Optimizer Bridge extension the settlement updates by itself while you play
- Settlements: the building legend is a table with size, population, diplomacy and currency

### Update
- On phones and tablets the wand no longer appears, since it can't work there

---

## Version 2.027 (24/11/2026)
### New
- FoE Optimizer Bridge, first version of the extension that links the game to the tool: your city updates by itself at every change, without the wand. Next to the wand the LIVE / PAUSED / OFF indicator

---

## Version 2.026 (23/11/2026)
### Update
- GB Calculator: favourite Great Buildings per world (with your imported cities), short name and spots to include in the text to copy, editable text and GOLD 50% chat
- Planner: video tutorial in English too

### Bug Fixes
- Planner, Connectors: with small cities in a large area the search didn't start

---

## Version 2.025 (22/11/2026)
### Update
- Database, City and Inventory: GB Calc. button in the Tools group

---

## Version 2.024 (21/11/2026)
### Update
- Planner: better scenarios with two-lane roads (Connectors and Pinwheel), fewer roads and fewer buildings left out in large cities
- Planner: warning and switches for chain links detached from their chains, and Smooth also moves links between chains
- The site opens faster, especially on phones

### Bug Fixes
- Planner: after changing the chains in the editor the search didn't restart

---

## Version 2.023 (20/11/2026)
### New
- Database: Era selector, to see buildings with the values of any era

### Update
- Building tables: the page opens and responds much faster

---

## Version 2.022 (19/11/2026)
### Update
- Planner: list of the buildings not placed yet
- City menu: bar showing the browser space used

### Bug Fixes
- Planner: much faster start in cities with many identical small buildings, and better two-lane roads
- Wand: a neighbour's city not yet loaded by FoE Helper is no longer saved empty

---

## Version 2.021 (18/11/2026)
### Update
- Building tables: Sum goods merges the goods of the three eras into one column
- Planner: "vertical comb" for cities with many horizontal buildings, with many fewer roads

### Bug Fixes
- Planner: no more 2×2 squares of roads, and roads on the map edge are avoided

---

## Version 2.020 (17/11/2026)
### Update
- Planner: faster completion and Smooth, and fewer scattered holes after COMPLETE

### Bug Fixes
- Planner: the Hippodrome has both heads connected to the road

---

## Version 2.019 (16/11/2026)
### Update
- City and Inventory: "Buildings shown" counts every copy

---

## Version 2.018 (15/11/2026)
### Bug Fixes
- Planner: at completion large buildings are no longer left out when there is enough space

---

## Version 2.016 (13/11/2026)
### New
- City, Inventory and Database: icon and filter for buildings that can be made from fragments produced by other buildings

---

## Version 2.014 (11/11/2026)
### New
- Planner, Edit city: table of what changes in area, roads, population, military values and production
- GB Calculator: GB progress bar like in the game

### Bug Fixes
- After an update the page could stay blank: now the tool repairs itself

---

## Version 2.013 (10/11/2026)
### New
- City, Inventory and Database: the EFF column can measure military, goods, Forge Points or guild goods per tile
- New Coin boost, Supply boost and Medal boost columns
- "Downgradable" becomes "Ageable", with the filter in the Inventory too

### Bug Fixes
- Science allies: FP and goods are those of their level

---

## Version 2.012 (09/11/2026)
### New
- Planner: switches for buildings disconnected in the city, and automatic Smooth when the optimizer stops
- GB Calculator: FP already invested and spots at risk, like in FoE Helper
- Buildings disconnected from the road no longer count in military values and production

---

## Version 2.011 (08/11/2026)
### New
- New wand (needs to be recreated): it imports the Castle level, which counts in production and military values
- City: Era and Era goods filters
- City › Statistics › Production: goods split by era and detail of who produces what

---

## Version 2.010 (07/11/2026)
### New
- Inventory: Era and Era goods filters
- Great Buildings: report with bonuses, costs and unlock cost level by level

---

## Version 2.009 (06/11/2026)
### New
- New Great Buildings Calculator (foe-optimizer.com/gb)
- City: multiplicative Great Building bonuses applied to military values and efficiency

---

## Version 2.008 (05/11/2026)
### New
- Database: Great Buildings catalog, with level selector and Copper / Gold tier

---

## Version 2.006 (03/11/2026)
### New
- Production filter: second click to see the buildings that do NOT produce a resource

### Update
- Set buildings: all set bonuses are counted

---

## Version 2.005 (02/11/2026)
### New
- Allies: Scrolls panel, telling which allies to level up

### Update
- New wand (needs to be recreated): cities of the same player on different worlds stay separate
- Double-click the city name to rename it

---

## Version 2.001 (29/10/2026)
### New
- Hide / Show only: new "Needs road" entry

---

## Version 2.000 (28/10/2026)
### New
- NEW VERSION 2.0: redesigned interface, with tabs at the top and the command ribbon
- Saved cities: your cities, visited ones and those from JSON in the selector at the top
- City import and export in JSON, compatible with FoE Helper and Forge Hammer
- Planner: "comb" network for cities with many two-lane roads
- Medals column, allies catalog in the Database, light and dark theme
- No ads, cookies or tracking

---

## Version 1.296 (23/10/2026)
### New
- Planner: new "Current layout" scenario
- "Edit city" to try the city removing and adding buildings

---

## Version 1.295 (22/10/2026)
### New
- Planner video tutorial

---

## Version 1.294 (21/10/2026)
### New
- Planner: two-lane road support; choice of military buildings to connect; new Connector 5 scenario; CPU power choice (MIN/MED/MAX); English translation

---

## Version 1.293 (20/10/2026)
### Update
- Planner: more searches in parallel, fewer roads

---

## Version 1.292 (19/10/2026)
### New
- New city EDITOR
### Update
- Planner: more compact city

---

## Version 1.289 (16/10/2026)
### New
- Planner: support for building "chains"

---

## Version 1.288 (15/10/2026)
### Update
- Planner: new finishing step and bug fixes

---

## Version 1.287 (14/10/2026)
### New
- Planner: new "pinwheel" layout, fixes, new button colour

---

## Version 1.286 (13/10/2026)
### Update
- Planner: updates and fixes (road efficiency, smoothing)

---

## Version 1.285 (12/10/2026)
### New
- PLANNER: new city planner that works out building placement with as few roads as possible

---

## Version 1.283 (10/10/2026)
### New
- New "Ally potential and Valor Tokens" panel (Allies tab)
### Update
- The bookmarklet also imports the resource storage
### Bug Fixes
- Inventory optimizer fixes

---

## Version 1.275 (02/10/2026)
### Update
- New bookmarklet version
### Bug Fixes
- Outpost import and Pirates tool fixes

---

## Version 1.272 (29/09/2026)
### Bug Fixes
- Bookmarklet fix

---

## Version 1.271 (28/09/2026)
### Update
- Help, guide and privacy policy updated
### Bug Fixes
- Various bug fixes

---

## Version 1.260 (17/09/2026)
### Update
- Cosmetic tweaks

---

## Version 1.255 (12/09/2026)
### Bug Fixes
- Fix for "AllAge" buildings

---

## Version 1.247 (04/09/2026)
### Bug Fixes
- Bug fixes and inventory optimizer improvements

---

## Version 1.239 (27/08/2026)
### New
- Support for "Special goods"
### Bug Fixes
- Smartphone layout fixes

---

## Version 1.238 (26/08/2026)
### Update
- More security and privacy (bookmarklet and data saved in the browser)
- SAD data update

---

## Version 1.236 (24/08/2026)
### New
- PIRATES: new tool to plan the Pirate Settlement (Cultural Outpost import) and fixes

---

## Version 1.235 (23/08/2026)
### New
- Buildings that change with the age are now recognised

---

## Version 1.232 (20/08/2026)
### New
- Option to hide 🚫 items
### Update
- Cosmetic tweaks

---

## Version 1.229 (17/08/2026)
### Update
- Bookmarklet and texts updated

---

## Version 1.228 (16/08/2026)
### Update
- "FSB" building disabled

---

## Version 1.227 (15/08/2026)
### Update
- Kits updated and optimizer improvements

---

## Version 1.226 (14/08/2026)
### Update
- New default age "Stellar Age: Discovery"

---

## Version 1.225 (13/08/2026)
### New
- Full Forge Hammer support (besides FoE Helper)
- New "AGE ->" panel
### Update
- Guides updated

---

## Version 1.224 (12/08/2026)
### Update
- The bookmarklet also imports the player name

---

## Version 1.223 (11/08/2026)
### New
- City export to PNG
### Update
- Ally handling updated

---

## Version 1.215 (03/08/2026)
### Update
- New buildings and kits

---

## Version 1.212 (31/07/2026)
### Update
- Improved city map

---

## Version 1.210 (29/07/2026)
### Bug Fixes
- Road handling fixed

---

## Version 1.208 (27/07/2026)
### New
- Unique buildings (not obtainable from kits)
- SAD support
### Update
- Tab headers
- Cosmetic tweaks

---

## Version 1.205 (24/07/2026)
### Update
- Cosmetic tweaks

---

## Version 1.204 (23/07/2026)
### Update
- New buildings and cosmetic tweaks

---

## Version 1.203 (22/07/2026)
### New
- The City tab can also show the inventory
- Column sorting
### Bug Fixes
- Style fixes

---

## Version 1.202 (21/07/2026)
### New
- Fragment badge (shows what a building produces)
- Road efficiency
### Update
- Landscape orientation

---

## Version 1.201 (20/07/2026)
### Update
- New app icons
### Bug Fixes
- Fixes (inventory, optimizer)

---

## Version 1.200 (19/07/2026)
### Update
- Graphic tweaks and new icons

---

## Version 1.198 (17/07/2026)
### Update
- Interface and text tweaks

---

## Version 1.196 (15/07/2026)
### Update
- New bookmarklet

---

## Version 1.195 (14/07/2026)
### Update
- New iPhone/iPad icon

---

## Version 1.194 (13/07/2026)
### New
- Privacy policy

---

## Version 1.192 (11/07/2026)
### Bug Fixes
- Fixes (inventory, building data, app update)

---

## Version 1.190 (09/07/2026)
### New
- Online guide (Italian and English)
- 404 error page

---

## Version 1.188 (07/07/2026)
### Update
- The building filter is now remembered

---

## Version 1.183 (02/07/2026)
### Update
- Cosmetic tweaks

---

## Version 1.182 (01/07/2026)
### New
- Ally slot filter
### Update
- Smoother search

---

## Version 1.181 (30/06/2026)
### New
- Detection of "downgradable" buildings
- Player avatar in the city bar
### Update
- Better ally handling

---

## Version 1.180 (29/06/2026)
### New
- FIRST VERSION: building database, city and inventory import, inventory optimizer, allies, profiles, installable as an app
