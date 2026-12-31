// ─────────────────────────────────────────────────────────────────────────────
//  Bookmarklet (Bacchetta Magica)
//
//  Tutto ciò che riguarda il payload prodotto dal bookmarklet di Forge of Empires:
//  - lo script JS eseguito sul gioco
//  - il tipo del JSON prodotto e copiato negli appunti
//  - la funzione di validazione del payload
//
//  Convenzione: i nomi dei campi seguono quelli usati dal gioco (camelCase misto
//  a PascalCase) e non vengono normalizzati per restare 1:1 col JSON originale.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Versione corrente del formato payload prodotto dal bookmarklet (campo `_v`).
 *
 * Unica fonte di verità: è interpolata direttamente dentro {@link BOOKMARKLET_JS}
 * (niente numero duplicato da tenere sincronizzato a mano) ed è quella con cui
 * l'app confronta il `_v` di un payload importato per capire se il bookmarklet
 * usato è più vecchio dell'attuale (vedi `handleWandClick` in App.tsx).
 *
 * Da incrementare ogni volta che cambia in modo non retrocompatibile il modo in
 * cui il bookmarklet legge i dati dal gioco (es. FoE Helper che ristruttura un
 * oggetto globale) — non per semplici modifiche cosmetiche del payload.
 *
 * v2 (luglio 2026): FoE Helper ha spostato gli alleati da `MainParser.Allies`
 * a un oggetto globale a sé stante `Allies`. Il bookmarklet prova prima il
 * nuovo percorso e ripiega sul vecchio se assente (vedi `allies:` sotto), così
 * funziona sia con FoE Helper aggiornato sia con versioni precedenti.
 *
 * v3 (agosto 2026) — bookmarklet "universale" FoE Helfer + Forge Hammer, e
 * supporto import città di un altro giocatore in visita:
 * - Sorgente dati unificata in `S` = `MainParser` (FoE Helfer) o `FH.Main`
 *   (Forge Hammer, stessa forma dati — `Inventory`/`CityMapData`/
 *   `CityEntities`/`Allies` — dietro un namespace diverso).
 * - Rilevamento città propria vs. in visita tramite `ActiveMap`/`FH.ActiveMap`
 *   (variabile globale con lo stesso nome/semantica in entrambi gli helper):
 *   se vale `'OtherPlayer'`, `CityMapData`/`UnlockedAreas`/`playerName`/
 *   `portraitUrl` vengono dalla città visitata (`CityMap.OtherPlayer` per i
 *   primi due, `Profile.otherPlayer.other_player` per nome/avatar — FoE
 *   Helfer li popola entrambi dallo stesso handler `visitPlayer`), mentre
 *   `inventory`/`allies` restano SEMPRE vuoti (il gioco non espone mai
 *   l'inventario/gli alleati di un altro giocatore).
 * - Guard aggiornato di conseguenza: fallisce se non esiste NÉ `MainParser`
 *   NÉ `FH.Main`, oppure se nessuno dei due percorsi alleati (`Allies`
 *   globale o `Src.Allies`) è disponibile.
 * - `try/catch` esterno rimosso deliberatamente: un errore nella lettura dei
 *   dati non mostra più un alert dedicato, risale silenziosamente — la
 *   diagnosi in quel caso è delegata all'app (vedi `validateBookmarkletData`/
 *   `handleWandClick`), che già copre appunti vuoti, JSON non valido, e
 *   campi mancanti con messaggi propri. Resta invece il `try/catch` interno
 *   alla funzione di fallback clipboard (`c()` sotto), che è meccanica di
 *   copia, non validazione dati.
 *
 * v3.1 (agosto 2026, STORICO — sostituita dalla v4 sotto) — aveva innestato
 * il branch Insediamento dei Pirati (`ActiveMap === 'cultural_outpost'`)
 * come PRIMO controllo dello script, con un `return` anticipato: catturava
 * SOLO `CityMap.CulturalOutpost`, ignorando `MainParser`/`FH.Main` anche se
 * ancora popolati. Corretto per "sei sull'Insediamento, hai cliccato la
 * bacchetta sulla tab Pirati", ma rompeva l'import città se l'utente si
 * trovava sull'Insediamento e voleva importare il profilo città (mancava
 * tutto quello che il branch pirati non catturava — vedi v4 sotto per il
 * fix). Non era un nuovo numero di `_v`: il branch si riconosceva dal campo
 * `activeMap` del payload stesso, non da `_v`.
 *
 * v4 (agosto 2026) — CATTURA UNIFICATA città + Insediamento in un solo
 * click, sostituisce il branch v3.1 col `return` anticipato. Il gioco carica
 * SEMPRE prima la città all'avvio (popolando `MainParser`/`FH.Main`) e poi,
 * se l'utente entra nell'Insediamento, aggiunge `CityMap.CulturalOutpost`
 * SENZA scaricare i dati città — quindi entrambi i set restano disponibili
 * in memoria contemporaneamente. Lo script ora prova SEMPRE a popolare
 * entrambi i blocchi nello stesso payload — `d` (dati città/inventario,
 * come v3, sempre presente se `MainParser`/`FH.Main` esiste) e
 * `d.pirateOutpost` (dati Insediamento, presente in più SOLO se
 * `CityMap.CulturalOutpost` esiste E non si è in visita da un altro
 * giocatore: `V` — il proprio Insediamento non ha senso mentre si guarda
 * la città di qualcun altro). Fallisce con l'alert "helper non trovato"
 * SOLO se manca il blocco città (sempre atteso all'avvio del gioco); il
 * blocco pirati è puramente opzionale e la sua assenza non blocca nulla.
 * Il payload del ramo pirati ha anche lui `_v` (prima assente nella v3.1:
 * il branch si riconosceva da `activeMap`, non serviva) per poter rilevare
 * un bookmarklet vecchio importato nella tab Pirati — vedi
 * `piratiImportOutdatedBookmarklet` in ui-strings.ts e il controllo in
 * `importCulturalOutpostPayload`.
 *
 * v4.1 (agosto 2026, stesso `_v: 4` — solo hardening, nessun cambio di
 * struttura payload) — la v4 costruiva `d` senza `try/catch` esterno né
 * fallback su nessun campo annidato letto dal client di gioco (`S.Inventory`,
 * `S.Allies`/`Allies.allyList`, `S.CityMapData`, `S.CityEntities`,
 * `M.unlockedAreas`, `M` stesso quando `CityMap.Main`/`CityMap.OtherPlayer`
 * fosse assente): se uno qualsiasi di questi campi risultava `undefined` in
 * una variante di FoE Helfer/Forge Hammer non ancora vista, un `.map`/
 * `Object.values` su `undefined` lanciava un `TypeError` non gestito —
 * lo script moriva SILENZIOSAMENTE (niente `alert`, niente clipboard
 * aggiornata), lasciando l'utente senza alcun indizio del problema reale.
 * Fix: (1) ogni campo vulnerabile ha un fallback (`||{}`/`||[]`), incluso
 * `M` stesso; (2) l'intera costruzione+copia del payload città (inclusa la
 * costruzione del blocco pirati) è avvolta in un `try/catch` con
 * `alert('Magic wand error: '+e.message)` — stesso pattern già usato dal
 * branch pirati storico e dalla funzione di copia clipboard `c()`/`f()`,
 * ora applicato coerentemente a TUTTO lo script. Nessun campo del payload è
 * cambiato: un payload v4.1 e uno v4 "puro" sono strutturalmente identici,
 * la differenza è solo la robustezza dello script che li produce.
 *
 * v4.2 (settembre 2026, stesso `_v: 4` — solo hardening, nessun cambio di
 * struttura payload) — bug reale segnalato da un utente: alert "Magic wand
 * error: Cannot read properties of undefined (reading 'allyList')" dopo aver
 * cliccato il bookmarklet in gioco. Causa: `allies:` leggeva
 * `(typeof Allies!='undefined'?Allies.allyList:S.Allies.allyList)||{}` — il
 * `||{}` finale protegge solo il RISULTATO (se `Allies`/`S.Allies` esistono
 * ma non hanno `.allyList`), non l'ACCESSO stesso: se `Allies`/`S.Allies` è
 * `undefined` nel momento in cui si legge `.allyList`, l'eccezione parte
 * prima che `||{}` possa intervenire — esattamente il buco che la v4.1
 * doveva chiudere ovunque, rimasto qui per una svista (unico campo dello
 * script dove il fallback protegge il risultato di un accesso annidato
 * invece dell'oggetto letto). Il guard iniziale (`if(!S||(typeof
 * Allies=='undefined'&&!S.Allies))`) avrebbe dovuto escludere il caso
 * "nessuno dei due esiste" mostrando "No supported helper found" invece di
 * questo TypeError — la causa più probabile è una finestra di race/refresh
 * lato client di gioco fra il controllo del guard e la lettura di `allies:`
 * poche righe sotto (FoE Helfer/Forge Hammer che invalida e ripopola i dati
 * alleati in background), non riproducibile a comando: da qui la scelta di
 * non fidarsi del guard per questo campo e blindare l'accesso stesso. Fix:
 * `((typeof Allies!='undefined'?Allies:S.Allies)||{}).allyList||{}` — il
 * `||{}` ora protegge l'oggetto PRIMA di leggere `.allyList`, non il
 * risultato dopo. Validato con un harness che simula tutte le combinazioni
 * (`Allies`/`S.Allies` presenti, assenti, vuoti, `null`): nessuna lancia più,
 * il guard continua a intercettare correttamente il caso "nessun helper".
 * v4.3 (ottobre 2026, stesso `_v: 4` — nessun cambio di struttura payload) —
 * Forge Hammer 1.8.0 ha rinominato i contenitori delle mappe secondarie in
 * `CityMap` usando l'id della mappa: `CulturalOutpost` → `cultural_outpost`
 * (stessa forma `{data, areas}`; analogamente `EraOutpost` → `era_outpost`,
 * `QI` → `guild_raids`, nuovo `stellar_city`). Con la vecchia chiave il blocco
 * Pirati veniva saltato e l'app mostrava "visita prima l'Insediamento".
 * Ora lo script legge `CityMap.cultural_outpost||CityMap.CulturalOutpost`
 * (nuovo nome prima, vecchio come ripiego per FoE Helper e FH < 1.8).
 * Verificato dall'utente in console su FH 1.8.0: `cultural_outpost` ha
 * areas=7, data=38. Le versioni FH precedenti (repo locale: 1.5.0) usavano
 * ancora `CulturalOutpost`.
 *
 * v5 (ottobre 2026) — la bacchetta diventa a prova di aggiornamenti degli
 * helper (Forge Hammer si aggiorna da solo: 1.8.0 ha già rotto due volte la
 * lettura, `Allies` e `cultural_outpost`). Struttura dei dati invariata, ma
 * sale `_v` così chi ha la bacchetta vecchia riceve l'avviso di riscaricarla.
 * Cambiamenti:
 * 1. `CityMap.cultural_outpost||CityMap.CulturalOutpost` (v4.3, FH ≥ 1.8).
 * 2. Il gioco OMETTE le coordinate uguali a 0 (verificato su dati reali: edifici
 *    e un Grande Edificio senza `y`). Ora lo script normalizza `x:…||0`,
 *    `y:…||0` per aree sbloccate, aree e entità dell'Insediamento; l'app
 *    tollera comunque i payload vecchi (vedi insediamenti/importa/importaInsediamento.ts).
 * 3. Campi diagnostici nuovi, opzionali e non letti dalla logica di import:
 *    `helper: {n, v}` (nome e versione dell'helper in uso, per il supporto) e
 *    `warn: string[]` con i dati che lo script NON ha trovato (`allies`,
 *    `inventory`, `map`, `entities`, `areas`, `avatar`, `outpost`). Prima un
 *    helper cambiato produceva un import "riuscito" ma incompleto, senza
 *    alcun avviso; ora l'app lo segnala (vedi `readPayloadDiagnostics`).
 * 4. Il guard iniziale richiede solo l'helper (`S`): l'assenza degli alleati
 *    non blocca più l'intero import, diventa il warning `allies`.
 * 5. L'avatar ha un proprio `try/catch`: se `srcLinks.GetPortrait` lancia non
 *    fa più fallire l'import (warning `avatar`).
 * 6. `pirateOutpost` viene incluso solo se ha almeno un'area: un Insediamento
 *    non ancora visitato (oggetto vuoto) equivale a "assente".
 */
/*
 * v6 (ottobre 2026) — importa l'intero magazzino risorse del giocatore
 * (`ResourceStock` di FoE Helper, `FH.RessourceStock` di Forge Hammer — sic,
 * con due "s"; `FH.ResourceStock` come ripiego). ~344 chiavi, ~7 KB: si
 * importa tutto per non dover cambiare di nuovo la bacchetta quando servirà
 * un'altra risorsa. Primo uso: Gettoni Valore (`historical_allies_valor_token`)
 * per il consigliere alleati. Campo `resources` (oggetto risorsa→quantità),
 * assente in visita a un altro giocatore; warning `resources` se l'helper non
 * l'ha (ancora) popolato. Il pannello del consigliere appare SOLO se il
 * profilo ha risorse salvate, cioè se è stato importato con la v6.
 *
 * v7 (novembre 2026, bacchetta modificata dall'utente): campo `server` = mondo
 * di gioco preso dall'indirizzo della pagina (`it1`, `zz1`, `en23`…, regola
 * /^([a-z]+[1-9]\d*)\.forgeofempires\.com$/ sull'hostname; mondo 0 escluso:
 * it0/zz0 sono le pagine pubbliche di accesso, non un mondo di gioco, e lì
 * l'avviso giusto è "apri il gioco ed entra", non "manca l'estensione"). Controllo a monte
 * voluto dall'utente: se l'indirizzo non è quello di un mondo del gioco la
 * bacchetta si ferma con un avviso (niente import da server falsi). Altri
 * controlli nuovi: fuori dal gioco / estensione mancante hanno messaggi
 * distinti; mappa o catalogo ancora vuoti ("dati non ancora caricati") →
 * avviso e stop (per questo spariscono i warning `map` ed `entities`); la
 * copia di riserva (execCommand) segnala se il browser la rifiuta.
 * ⚠️ Nel template qui sotto le barre della regola sono raddoppiate (\\d,
 * \\.): in un template literal `\d` diventerebbe `d` e la regola non
 * riconoscerebbe più nessun server.
 *
 * v8 (08/11/2026, utente): campo `castleLevel` = livello del Castello
 * (`Castle.curLevel`, variabile globale sia di FoE Helper sia di Forge Hammer,
 * popolata da CastleSystemService all'avvio del gioco). Solo nella propria
 * città; 0/assente → warning `castle` (non bloccante, non mostrato all'utente:
 * l'helper potrebbe non aver ancora ricevuto i dati del castello).
 *
 * v9 (25/11/2026): `pirateOutpost.advancements` = sblocchi degli edifici dell'insediamento
 * ({e: cityentity_id sbloccato, u: sbloccato, r: costo in risorse}), da `Outposts.Advancements`
 * di FoE Helper (solo in memoria, presente dopo aver aperto l'insediamento in questa sessione;
 * con Forge Hammer non ancora verificato). Facoltativo: assente → il tool usa le caselle salvate.
 * Vedi src/insediamenti/importa/sblocchi.ts.
 */
export const CURRENT_BOOKMARKLET_VERSION = 9;

/**
 * Versione minima del bookmarklet il cui blocco `pirateOutpost` è ancora
 * accettato dall'import dei Pirati. Il blocco è nato nella v4 e non ha
 * cambiato forma: rifiutare i payload v4 perché `_v < CURRENT` farebbe
 * riscaricare la bacchetta a chi ha già un Insediamento valido. I payload
 * senza `pirateOutpost` restano invece "bacchetta vecchia" (vedi
 * {@link isLegacyBookmarkletPayload}).
 */
export const MIN_PIRATE_BOOKMARKLET_VERSION = 4;

/**
 * Codice JavaScript del bookmarklet "bacchetta magica" (versione universale,
 * vedi commento v4/v4.1/v3.1 sopra per lo storico completo delle decisioni).
 *
 * L'utente lo trascina nella barra dei preferiti del browser; clickandolo
 * mentre Forge of Empires è aperto, raccoglie SEMPRE i dati città/inventario
 * ({@link BookmarkletData}) e, se disponibili (utente ha visitato il proprio
 * Insediamento nella stessa sessione), aggiunge anche `pirateOutpost`
 * ({@link BookmarkletPirateOutpostData}) nello stesso payload — un solo
 * click, un solo JSON, usato da entrambe le tab (Città/Inventario/Alleati
 * legge i campi in cima, Pirati legge `pirateOutpost`).
 *
 * Le aree sbloccate vengono compresse rimuovendo `__class__` e, per le aree
 * standard 4×4, anche `width`/`length` (sono il valore di default e si possono
 * dedurre lato app).
 *
 * Robustezza (v4.1): l'intera costruzione del payload città (+ pirati, se
 * presente) è avvolta in un `try/catch` con `alert` diagnostico
 * (`'Magic wand error: '+e.message`), e ogni campo annidato letto dal client
 * di gioco ha un fallback (`||{}`/`||[]`) prima di essere iterato/spreaddato
 * — nessun punto dello script può più lanciare un'eccezione silenziosa che
 * lascia l'utente senza feedback. Unico punto SENZA `try/catch` è il guard
 * iniziale ("helper non trovato"): è un controllo `if`, non un accesso a
 * campo annidato, non può lanciare.
 */
export const BOOKMARKLET_JS = `javascript:(function(){var E=(typeof ActiveMap!='undefined'?ActiveMap:(typeof FH!='undefined'?FH.ActiveMap:null))||'main';function c(s){function f(){try{var t=document.createElement('textarea');t.value=s;t.style.cssText='position:fixed;opacity:0';document.body.appendChild(t);t.focus();t.select();var ok=document.execCommand('copy');document.body.removeChild(t);if(!ok)throw new Error('browser refused the copy');}catch(e){alert('Copy failed: '+e.message);}}navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(s).catch(f):f();}function serverId(){var m=location.hostname.match(/^([a-z]+[1-9]\\d*)\\.forgeofempires\\.com$/);return m?m[1]:null}var K=typeof MainParser!='undefined';var S=K?MainParser:(typeof FH!='undefined'?FH.Main:null);if(!S){alert(serverId()===null?'Click this bookmarklet while on the game tab, after logging in.':'This bookmarklet only works if FoE Helper or Forge Hammer is installed.');return;}var N=serverId();if(N===null){alert('Server not recognized. Open the game on your world page and try again.');return;}try{var W=[];var V=E=='OtherPlayer';var C=typeof CityMap!='undefined'?CityMap:null;var M=(C&&(V?C.OtherPlayer:C.Main))||{};var P=typeof FH!='undefined'&&FH.Player?FH.Player:{};var AO=typeof Allies!='undefined'?Allies:S.Allies;var A=null;try{if(typeof srcLinks!='undefined'){A=srcLinks.GetPortrait(V?(typeof Profile!='undefined'&&Profile.otherPlayer&&Profile.otherPlayer.other_player?Profile.otherPlayer.other_player.avatar:null):(typeof ExtPlayerAvatar!='undefined'?ExtPlayerAvatar:P.Avatar));}}catch(e){A=null;}var CM=V?M.mapData:S.CityMapData;if(!Object.keys(CM||{}).length||!Object.keys(S.CityEntities||{}).length){alert('Game data not loaded yet. Wait for the city to finish loading, or reload the game, then try again.');return;}if(!V&&!AO)W.push('allies');if(!V&&!S.Inventory)W.push('inventory');if(!M.unlockedAreas)W.push('areas');if(!A)W.push('avatar');var d={_v:${CURRENT_BOOKMARKLET_VERSION},helper:{n:K?'FoE Helper':'Forge Hammer',v:K?(typeof extVersion!='undefined'?extVersion:null):(typeof FH!='undefined'&&FH.BaseData?FH.BaseData.extVersion:null)},activeMap:E,server:N,inventory:V?[]:Object.values(S.Inventory||{}),allies:V?{}:((AO||{}).allyList)||{},CityMapData:CM||{},CityEntities:S.CityEntities||{},UnlockedAreas:(M.unlockedAreas||[]).map(function(o){var x=o.x||0,y=o.y||0;return o.width==4&&o.length==4?{x:x,y:y}:{x:x,y:y,width:o.width,length:o.length};}),portraitUrl:A,playerName:V?M.name:(typeof ExtPlayerName!='undefined'?ExtPlayerName:P.Name)};if(!V){var o=C&&(C.cultural_outpost||C.CulturalOutpost);if(o&&o.areas&&o.areas.length){d.pirateOutpost={_v:${CURRENT_BOOKMARKLET_VERSION},areas:o.areas.map(function(a){return{x:a.x||0,y:a.y||0,width:a.width,length:a.length};}),entities:Object.values(o.data||{}).filter(Boolean).map(function(e){return{x:e.x||0,y:e.y||0,cityentity_id:e.cityentity_id,type:e.type};})};var Z=typeof Outposts!='undefined'&&Outposts?Outposts.Advancements:null;if(Array.isArray(Z)&&Z.length){d.pirateOutpost.advancements=Z.map(function(a){var x=(a.rewards||[])[0];return{e:typeof x=='string'?x:(x&&x.id)||null,u:!!a.isUnlocked,r:(a.requirements&&a.requirements.resources)||{}};});}}else if(!C||(!('cultural_outpost' in C)&&!('CulturalOutpost' in C))){W.push('outpost');}}if(!V){var R=K?(typeof ResourceStock!='undefined'?ResourceStock:null):(typeof FH!='undefined'?(FH.RessourceStock||FH.ResourceStock):null);if(!R||typeof R!='object'||Array.isArray(R)||!Object.keys(R).length){W.push('resources');}else{d.resources=R;}var Q=typeof Castle!='undefined'&&Castle?Castle.curLevel:0;if(Q>0){d.castleLevel=Q;}else{W.push('castle');}}d.warn=W;c(JSON.stringify(d));}catch(e){alert('Magic wand error: '+e.message);}})();`;

// ─── Tipi del payload ──────────────────────────────────────────────────────

/**
 * Una entry di `CityMapData`: un edificio piazzato in città.
 * I dati sono mantenuti grezzi (così come fornisce il gioco).
 */
export interface CityMapEntry {
  cityentity_id?: string;
  type?: string;
  x?: number;
  y?: number;
  connected?: number;
  level?: number;
  max_level?: number;
  bonuses?: unknown[];
  bonus?: unknown;
  /** (GE) invested_forge_points = PF già nel livello in corso, di tutti i giocatori insieme;
   *  forge_points_for_level_up = PF del livello. */
  state?: { current_product?: unknown; invested_forge_points?: unknown; forge_points_for_level_up?: unknown;
    /** (edifici a tempo) scadenza e fine della costruzione, in secondi */
    decaysAt?: unknown; constructionFinishedAt?: unknown };
  [key: string]: unknown;
}

/**
 * Struttura annidata delle risorse statiche di un edificio.
 * Il doppio livello `resources.resources` rispecchia la struttura originale del gioco.
 */
interface StaticResourcesBlock {
  resources?: {
    resources?: { population?: number };
  };
}

/** Un singolo boost dichiarato in CityEntities (es. att_boost_attacker per battleground). */
export interface BoostHint {
  type?: string;
  value?: number;
  targetedFeature?: string;
  [key: string]: unknown;
}

/**
 * Componente di una specifica era di un edificio (es. components.BronzeAge,
 * components.SpaceAgeSpaceHub) oppure la componente comune components.AllAge.
 * Solo i campi effettivamente letti dall'app sono tipizzati; il resto resta libero.
 */
interface EraComponent {
  boosts?: { boosts?: BoostHint[] };
  placement?: { size?: { x?: number; y?: number } };
  staticResources?: StaticResourcesBlock;
  happiness?: { provided?: number };
  streetConnectionRequirement?: unknown;
  chain?: { config?: { bonuses?: Array<{ boosts?: BoostHint[] }> } };
  [key: string]: unknown;
}

/** Livello legacy di un edificio (sistema pre-components). */
interface EntityLevel {
  era?: string;
  provided_population?: number;
  required_population?: number;
  provided_happiness?: number;
  [key: string]: unknown;
}

/** Abilità di un edificio (ChainLinkAbility, BoostAbility, ecc.). */
interface EntityAbility {
  __class__?: string;
  bonusGiven?: { boost?: Record<string, BoostHint> };
  boostHints?: Array<{ boostHintEraMap?: Record<string, BoostHint> }>;
  [key: string]: unknown;
}

/**
 * Una definizione di `CityEntities`: la "scheda" statica di un edificio,
 * con bonus, dimensioni, requisiti stradali, abilità, livelli ecc.
 * Mantenuta grezza per non perdere informazioni che potremmo voler estrarre
 * in futuro.
 */
export interface CityEntityDefinition {
  id?: string;
  name?: string;
  width?: number;
  length?: number;
  type?: string;
  components?: Record<string, EraComponent>;
  abilities?: EntityAbility[];
  entity_levels?: EntityLevel[];
  requirements?: { street_connection_level?: unknown; [key: string]: unknown };
  [key: string]: unknown;
}

/** Una entry di `UnlockedAreas`: una porzione 4×4 (o custom) di terreno sbloccato. */
export interface UnlockedArea {
  x: number;
  y: number;
  /** Se assente, il default è 4 (area standard 4×4). */
  width?: number;
  /** Se assente, il default è 4 (area standard 4×4). */
  length?: number;
}

/** Un item dell'inventario del gioco. Forma grezza, normalizzata altrove. */
export interface InventoryItem {
  name?: string;
  inStock?: number;
  item?: {
    __class__?: string;
    cityEntityId?: string;
    selectionKitId?: string;
    upgradeItemId?: string;
    reward?: { assembledReward?: { type?: string; subType?: string; rarity?: { value?: string } } };
    [key: string]: unknown;
  };
  itemAssetName?: string;
  [key: string]: unknown;
}

/** Una entry di `Allies.allyList` (FoE Helper attuale; in passato viveva in
 *  `MainParser.Allies.allyList`, percorso ancora letto in fallback dal
 *  bookmarklet): alleato posseduto dal giocatore. */
export interface RawAlly {
  __class__?: string;
  id?: number;
  allyId?: string;
  level?: number;
  rarity?: { value?: string };
  /** Id dell'istanza edificio sulla mappa che ospita l'alleato. Nel payload
   *  reale è un NUMERO: è parseAllyData a convertirlo con String() nella
   *  chiave (stringa) di CityMapData. Union tipizzata onestamente — il tipo
   *  `string` da solo mentirebbe sul dato che arriva davvero dal gioco. */
  mapEntityId?: string | number;
  [key: string]: unknown;
}

/** Voci che stanno fuori dalle espansioni anche nella città vera (municipio a parte, che è dentro):
 *  hub delle ere future, taverna, navi degli avamposti, edifici fuori griglia (Castello, Gilda…). */
const FUORI_MAPPA_OK = new Set(["main_building", "hub_main", "hub_part", "off_grid", "outpost_ship", "friends_tavern"]);
/**
 * (07/12/2026, utente) Solo gli edifici della città principale. FoE Helper mette in
 * MainParser.CityMapData anche gli edifici costruiti o aggiornati in altre mappe che non conosce
 * (la colonia della Scoperta Stellare, griglia "stellar_city", a y ≈ 1000+), finché il gioco non si
 * ricarica: si tengono solo quelli con l'angolo dentro le espansioni sbloccate. Senza espansioni nel
 * pacchetto non si scarta niente. `fuori` = scartati (id del pacchetto → voce), per il Debug.
 */
export function soloCittaPrincipale<T extends { CityMapData: Record<string, CityMapEntry>; UnlockedAreas?: UnlockedArea[] }>(d: T): { dati: T; fuori: Array<[string, CityMapEntry]> } {
  const aree = Array.isArray(d.UnlockedAreas) ? d.UnlockedAreas : [];
  if (!aree.length || !d.CityMapData || typeof d.CityMapData !== "object") return { dati: d, fuori: [] };
  const celle = new Set<string>();
  for (const a of aree) {
    const ax = Number(a.x ?? 0), ay = Number(a.y ?? 0), aw = Number(a.width ?? 4), al = Number(a.length ?? 4);
    if (Number.isNaN(ax) || Number.isNaN(ay) || !(aw > 0) || !(al > 0)) continue;
    for (let dx = 0; dx < aw; dx++) for (let dy = 0; dy < al; dy++) celle.add(`${ax + dx},${ay + dy}`);
  }
  const fuori: Array<[string, CityMapEntry]> = [];
  const dentro: Record<string, CityMapEntry> = {};
  for (const [k, e] of Object.entries(d.CityMapData)) {
    if (e && !FUORI_MAPPA_OK.has(String(e.type)) && !celle.has(`${Number(e.x ?? 0)},${Number(e.y ?? 0)}`)) fuori.push([k, e]);
    else dentro[k] = e;
  }
  return fuori.length ? { dati: { ...d, CityMapData: dentro }, fuori } : { dati: d, fuori };
}

/**
 * Forma del JSON prodotto dal bookmarklet e poi importato dall'app.
 *
 * I 5 blocchi sono tutti obbligatori per considerare un import valido —
 * vedi {@link validateBookmarkletData}.
 */
export interface BookmarkletData {
  /** Versione del bookmarklet. Assente nei payload generati prima dell'introduzione del versionamento. */
  _v?: number;
  /** Mappa attiva al momento della cattura ('main' | 'OtherPlayer'), presente
   *  solo con il bookmarklet v3.1+. Non usato dall'import città/inventario. */
  activeMap?: string;
  inventory: InventoryItem[];
  allies: Record<string, RawAlly>;
  CityMapData: Record<string, CityMapEntry>;
  CityEntities: Record<string, CityEntityDefinition>;
  UnlockedAreas: UnlockedArea[];
  /** URL dell'avatar del giocatore, risolto dal CDN di FoE al momento dell'import.
   *  Presente solo con il bookmarklet aggiornato (versione che cattura ExtPlayerAvatar).
   *  Assente nei payload importati con bookmarklet vecchi. */
  portraitUrl?: string;
  /** v7+: mondo di gioco dall'indirizzo della pagina (es. "it1"). Dato non
   *  fidato: lo legge {@link infoImport} (data/citta.ts) con la stessa regola. */
  server?: string;
  /** Nome del giocatore visitato (CityMap.OtherPlayer.name), usato per proporre
   *  il nome del nuovo profilo all'import. Presente solo con il bookmarklet
   *  aggiornato; assente nei payload importati con bookmarklet vecchi. */
  playerName?: string;
  /** Dati dell'Insediamento dei Pirati (vedi {@link BookmarkletPirateOutpostData}),
   *  presenti in più SOLO dal bookmarklet v4 e SOLO se l'utente ha visitato
   *  il proprio Insediamento nella stessa sessione di gioco (mai in visita da
   *  un altro giocatore). Letto solo da PlannerInsediamento.tsx — il ramo città/
   *  inventario lo ignora del tutto. Vedi commento v4 sopra
   *  CURRENT_BOOKMARKLET_VERSION per il perché della cattura unificata. */
  pirateOutpost?: BookmarkletPirateOutpostData;
  /** v5+: helper che ha prodotto il payload (solo diagnostica/supporto).
   *  Dato non fidato: passare da {@link readPayloadDiagnostics}. */
  helper?: { n?: unknown; v?: unknown };
  /** v5+: sezioni che lo script NON ha trovato nell'helper (`allies`,
   *  `inventory`, `map`, `entities`, `areas`, `avatar`, `outpost`,
   *  `resources` dalla v6). */
  warn?: unknown;
  /** v6+: magazzino risorse del giocatore (risorsa → quantità). Dato non
   *  fidato: passare SEMPRE da {@link sanitizeResources}. */
  resources?: unknown;
  /** v8+: livello del Castello (Castle.curLevel). Dato non fidato: passare da
   *  {@link sanitizeCastleLevel}. */
  castleLevel?: unknown;
}

// ─── Payload Insediamento dei Pirati ───────────────────────────────────────
//
// Dalla v4 questa forma arriva annidata in `BookmarkletData.pirateOutpost`
// (cattura unificata, vedi commento v4 su CURRENT_BOOKMARKLET_VERSION); la
// v3.1 la produceva invece come payload a sé, dal ramo 'cultural_outpost' col
// `return` anticipato. Tipi/validazione portati 1:1 dal tool standalone
// "foe-pirati" (D:\FOE\pirati\src\bookmarklet.ts).

/** Un'area sbloccata dell'Insediamento (allineata a blocchi 4×4). */
interface BookmarkletPirateArea {
  /** Assente = 0 (il gioco omette le coordinate uguali a 0; la v5 le scrive
   *  già normalizzate, i payload v4 no). */
  x?: number;
  y?: number;
  width: number;
  length: number;
}

/** Un'entità piazzata nell'Insediamento (municipio, ostacolo, edificio). */
export interface BookmarkletPirateEntity {
  /** Assente = 0 (vedi {@link BookmarkletPirateArea}). */
  x?: number;
  y?: number;
  cityentity_id: string;
  type: string;
}

/** Forma del JSON prodotto dal ramo 'cultural_outpost' del bookmarklet. */
export interface BookmarkletPirateOutpostData {
  /** Versione del bookmarklet (campo `_v`, vedi CURRENT_BOOKMARKLET_VERSION).
   *  Assente nei payload generati dal bookmarklet v3.1 (prima che questo ramo
   *  avesse `_v`): serve a `PlannerInsediamento` per distinguere "bookmarklet vecchio,
   *  ricrealo" da un generico errore di struttura. */
  _v?: number;
  areas: BookmarkletPirateArea[];
  entities: BookmarkletPirateEntity[];
  /** v9: sblocchi degli edifici (non fidati, li ripulisce leggiSblocchi). */
  advancements?: unknown;
}

/** Riconosce un payload prodotto da una bacchetta magica PRECEDENTE alla v4
 *  (`_v` assente o < MIN_PIRATE_BOOKMARKLET_VERSION), in una delle due forme che
 *  quelle versioni potevano copiare negli appunti:
 *  - payload città/inventario (`BookmarkletData`: CityMapData/inventory/allies/
 *    UnlockedAreas) — v3 "puro", senza alcun ramo Pirati, o v3.1 cliccata
 *    fuori dall'Insediamento;
 *  - `{activeMap, areas, entities}` in cima — v3.1 cliccata sull'Insediamento
 *    (ramo 'cultural_outpost' col `return` anticipato, senza `_v`).
 *  In entrambi i casi il payload non avrà mai `pirateOutpost` e l'unica azione
 *  utile è ricreare la bacchetta: PlannerInsediamento lo usa per mostrare quel messaggio
 *  invece di "visita prima l'Insediamento" o del generico "struttura non valida".
 *
 *  ⚠️ Il discriminante è `_v`, NON la forma. Dalla v4 OGNI payload è un
 *  payload città (con `pirateOutpost` annidato solo se disponibile): la
 *  versione precedente di questa funzione guardava solo la forma (campi città
 *  presenti, niente areas/entities in cima), quindi classificava come "vecchio"
 *  anche ogni payload v4 senza `pirateOutpost` (es. bacchetta cliccata in visita
 *  da un altro giocatore) o con `pirateOutpost` malformato, e all'opposto NON
 *  riconosceva il payload v3.1 dell'Insediamento (bug corretto settembre 2026). */
export function isLegacyBookmarkletPayload(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const payload = value as Record<string, unknown>;
  const isCityPayload =
    typeof payload.CityMapData === "object" ||
    typeof payload.inventory === "object" ||
    typeof payload.allies === "object" ||
    typeof payload.UnlockedAreas === "object";
  const isV31OutpostPayload = Array.isArray(payload.areas) || Array.isArray(payload.entities);
  if (!isCityPayload && !isV31OutpostPayload) return false;
  const version = typeof payload._v === "number" ? payload._v : 0;
  // Soglia pirata, non CURRENT: un v4 senza pirateOutpost va a "visita prima
  // l'Insediamento" (azione giusta), non a "ricrea la bacchetta".
  return version < MIN_PIRATE_BOOKMARKLET_VERSION;
}

/**
 * Host consentiti per l'avatar del giocatore (`portraitUrl`). Il campo arriva
 * dal payload del bookmarklet — cioè da `srcLinks.GetPortrait()` nel gioco —
 * ed è l'UNICO URL esterno che l'app carica su indicazione di dati importati.
 * Gli avatar stanno sul CDN di InnoGames, che usa host per mercato
 * (foeit/foezz/foeen/...): il match è quindi sul suffisso del dominio.
 */
const PORTRAIT_ALLOWED_HOST_SUFFIX = ".innogamescdn.com";

/**
 * Normalizza `portraitUrl` accettando SOLO https su un host InnoGames noto.
 *
 * ⚠️ Non è un problema di XSS (`javascript:` non esegue dentro `<img src>`, e un
 * SVG caricato via `<img>` non può eseguire script), ma di PRIVACY: senza questo
 * filtro un profilo condiviso da terzi — i file di export nascono proprio per
 * essere scambiati — poteva puntare a un server arbitrario, che riceveva una
 * richiesta a ogni apertura dell'app rivelando IP e user-agent di chi lo aveva
 * importato, e confermando all'attaccante che quel file era stato aperto.
 *
 * Restituisce "" per qualunque valore non conforme: il chiamante mostra
 * semplicemente l'avatar segnaposto, esattamente come per un profilo importato
 * con un bookmarklet più vecchio che l'avatar non lo catturava affatto.
 */
export function sanitizePortraitUrl(value: unknown): string {
  if (typeof value !== "string" || value === "") return "";
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return "";
    if (!parsed.hostname.endsWith(PORTRAIT_ALLOWED_HOST_SUFFIX)) return "";
    return parsed.toString();
  } catch {
    // URL relativo o malformato: scartato.
    return "";
  }
}

/**
 * Valida un payload dell'Insediamento dei Pirati. Solo le AREE devono essere
 * tutte ben formate: sono l'ancora dell'offset assoluto→relativo, una
 * malformata renderebbe inaffidabile tutto l'import. Le singole ENTITÀ no:
 * dati reali di gioco possono avere un impediment senza 'y' — vengono
 * filtrate a valle (import Pirati), qui si verifica solo che sia un array.
 */
export function validateBookmarkletPirateOutpostData(value: unknown): value is BookmarkletPirateOutpostData {
  if (!value || typeof value !== "object") return false;
  const payload = value as Record<string, unknown>;
  if (!Array.isArray(payload.areas) || !Array.isArray(payload.entities)) return false;
  // x/y possono mancare (coordinata 0 omessa dal gioco): se presenti, numeri.
  const optNum = (v: unknown) => v === undefined || typeof v === "number";
  return payload.areas.every(
    (a) => a && typeof a === "object" &&
      optNum((a as Record<string, unknown>).x) &&
      optNum((a as Record<string, unknown>).y) &&
      typeof (a as Record<string, unknown>).width === "number" &&
      typeof (a as Record<string, unknown>).length === "number"
  );
}

/** Diagnostica v5 estratta dal payload, già sanitizzata (campi non fidati). */
export interface PayloadDiagnostics {
  helperName: string;
  helperVersion: string;
  warnings: string[];
}

const KNOWN_WARNINGS = ["allies", "inventory", "map", "entities", "areas", "avatar", "outpost", "resources", "castle"];

/** Livello del Castello del payload v8: intero 1…50 (oggi 20 livelli), altrimenti null. */
export function sanitizeCastleLevel(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 50 ? value : null;
}

/** Limiti di sanità per `resources` (v6): ~344 chiavi reali, nomi snake_case. */
const RESOURCES_MAX_KEYS = 5000;
const RESOURCE_KEY_RE = /^[A-Za-z0-9_.-]{1,100}$/;

/**
 * Normalizza il magazzino risorse del payload v6. Tiene solo chiavi con un
 * nome plausibile e valori numerici finiti >= 0; scarta `__proto__` & co.
 * (oggetto senza prototipo). Restituisce null se il campo è assente, non è
 * un oggetto o non contiene alcuna risorsa valida: per l'app "nessuna
 * risorsa" = profilo non importato con la v6 (pannello consigliere nascosto).
 */
export function sanitizeResources(value: unknown): Record<string, number> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, number> = Object.create(null) as Record<string, number>;
  let n = 0;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (n >= RESOURCES_MAX_KEYS) break;
    if (!RESOURCE_KEY_RE.test(k) || k === "__proto__" || k === "constructor" || k === "prototype") continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) continue;
    out[k] = v;
    n++;
  }
  return n > 0 ? out : null;
}

/** Legge `helper`/`warn` di un payload v5+ con whitelist: stringhe corte, codici
 *  noti. Payload vecchi o campi malformati → valori vuoti. */
export function readPayloadDiagnostics(value: unknown): PayloadDiagnostics {
  const out: PayloadDiagnostics = { helperName: "", helperVersion: "", warnings: [] };
  if (!value || typeof value !== "object") return out;
  const p = value as Record<string, unknown>;
  const h = p.helper as Record<string, unknown> | undefined;
  if (h && typeof h === "object") {
    if (typeof h.n === "string") out.helperName = h.n.slice(0, 40);
    if (typeof h.v === "string") out.helperVersion = h.v.slice(0, 20);
  }
  if (Array.isArray(p.warn)) {
    out.warnings = p.warn.filter((w): w is string => typeof w === "string" && KNOWN_WARNINGS.includes(w));
  }
  return out;
}

// ─── Validazione ──────────────────────────────────────────────────────────

/**
 * Esito della validazione del payload. `null` = valido. Altrimenti un oggetto
 * con un `code` STABILE (non testo localizzato: bookmarklet.ts è un modulo dati
 * puro, senza accesso a uiLang/t()). Il chiamante (App.tsx) mappa il code alla
 * stringa tradotta — vedi bookmarkletInvalidFormat / bookmarkletMissingFields
 * in ui-strings.ts. `missingFields` è popolato solo per il code "MISSING_FIELDS".
 */
export type BookmarkletValidationError =
  | { code: "INVALID_FORMAT" }
  | { code: "MISSING_FIELDS"; missingFields: string[] };

/**
 * Perché gli appunti non sono JSON (messaggio "Dati non validi" più preciso,
 * senza toccare il bookmarklet). Il contenuto NON viene mostrato all'utente
 * (potrebbe essere una password o altro di privato): solo categoria e lunghezza.
 *  - "script":   il testo del bookmarklet stesso (copiato invece di eseguito);
 *  - "troncato": inizia come il payload ({"_v": …) ma è interrotto o rovinato;
 *  - "url":      un indirizzo web;
 *  - "altro":    qualunque altro testo → la copia del bookmarklet non è avvenuta.
 */
export type ClipboardNonJson = "script" | "troncato" | "url" | "altro";
export function diagnosiClipboard(text: string): ClipboardNonJson {
  const s = text.trim();
  if (/^javascript:/i.test(s) || (s.includes("MainParser") && s.includes("function("))) return "script";
  if (/^\{\s*"_v"\s*:/.test(s) || (s.startsWith("{") && s.includes("CityEntities"))) return "troncato";
  if (/^https?:\/\//i.test(s)) return "url";
  return "altro";
}

/**
 * Valida un payload (tipicamente uscito da `JSON.parse` del contenuto degli
 * appunti) verificando che siano presenti tutti i 5 blocchi attesi e con il
 * tipo corretto.
 *
 * @param parsed payload parsato (qualsiasi cosa, non si fida del tipo in input)
 * @returns `null` se il payload è una {@link BookmarkletData} valida, altrimenti
 *          un {@link BookmarkletValidationError} con codice stabile da tradurre
 *          lato chiamante.
 */
export function validateBookmarkletData(parsed: unknown): BookmarkletValidationError | null {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { code: "INVALID_FORMAT" };
  }
  const p = parsed as Record<string, unknown>;
  // Normalizzazione, non validazione: il bookmarklet scrive `allies:
  // Allies.allyList` così com'è in game, che per un giocatore senza ancora
  // nessun alleato è `null` (non `{}` — non è il bookmarklet a poterlo
  // sapere/normalizzare, è proprio lo stato del client di gioco). `null` è un
  // caso legittimo ("zero alleati"), non un payload malformato: lo trattiamo
  // qui, PRIMA della validazione sotto, mutando `p.allies` a `{}` così sia il
  // controllo di tipo sia il cast a BookmarkletData più a valle vedono sempre
  // un oggetto valido. Deliberatamente non tocchiamo BOOKMARKLET_JS.
  if (p.allies === null || p.allies === undefined) p.allies = {};
  const missing: string[] = [];
  if (!Array.isArray(p.inventory)) missing.push("inventory");
  if (!p.allies || typeof p.allies !== "object" || Array.isArray(p.allies)) missing.push("allies");
  if (!p.CityMapData || typeof p.CityMapData !== "object" || Array.isArray(p.CityMapData)) missing.push("CityMapData");
  if (!p.CityEntities || typeof p.CityEntities !== "object" || Array.isArray(p.CityEntities)) missing.push("CityEntities");
  if (!Array.isArray(p.UnlockedAreas)) missing.push("UnlockedAreas");
  if (missing.length > 0) {
    return { code: "MISSING_FIELDS", missingFields: missing };
  }
  return null;
}
