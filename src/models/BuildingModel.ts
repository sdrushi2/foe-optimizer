import type { Building } from "../data/buildings";
// I tipi del payload di gioco vivono in data/bookmarklet.ts (sorgente di verità):
// definirne versioni locali creerebbe duplicati che divergono silenziosamente.
import type { CityMapEntry, CityEntityDefinition, BoostHint } from "../data/bookmarklet";
import { FALLBACK_ERA, AGE_BY_CODE, AGES_BY_ID } from "../data/ages";
import type { Lang } from "../data/languages";
import { isGreatBuildingId, isMilitaryBuildingId, isGoodsFactoryId } from "../data/buildingClassification";

/** Statistiche di un edificio estratte da CityEntities per una specifica era */
export interface EraStats {
  pop: number;
  fel: number;
  general: [number, number, number, number];
  gbg: [number, number, number, number];
  sped: [number, number, number, number];
  iq: [number, number, number, number];
  iqMonB: number;
  iqMatB: number;
  iqMon: number;
  iqMat: number;
  iqBeni: number;
  iqTruppe: number;
  iqAzioni: number;
  iqCap: number;
  // Produzioni (estratte per l'era corrente del giocatore, override completo).
  bp: number;       // blueprint
  fp: number;       // punti forge (strategy_points, boostabili)
  fpb: number;      // boost % produzione FP
  med: number;      // medaglie prodotte giornalmente
  fur: number;      // furfanti (valore atteso)
  tr: number;       // truppe era attuale
  trne: number;     // truppe era successiva
  beni: number;     // beni era attuale
  benip: number;    // beni era precedente
  benis: number;    // beni era successiva
  /** (09/11/2026) Le singole produzioni di beni che compongono beni/benip/benis:
   *  [colonna 0=beni 1=benip 2=benis, valore, probabilità, quanti beni diversi].
   *  Il gioco applica il bonus % e arrotonda PER SINGOLO BENE di ogni produzione
   *  (es. Excalibur: all_goods_of_age 850 = 5 × 170, +66% → 5 × 282 = 1.410), non sul
   *  totale: serve per il pannello Produzione. Assente nei profili importati prima. */
  beniParti?: Array<[number, number, number, number]>;
  benisp: number;   // beni speciali (random_special_good_up_to_age / each_special_goods_up_to_age)
  benispb: number;  // boost % beni speciali (special_goods_production)
  benib: number;    // boost % beni
  benig: number;    // beni di gilda
  mon: number;      // monete prodotte giornalmente
  mat: number;      // materiali prodotti giornalmente
  /** (10/11/2026) Boost % di produzione della città (coin/supply/medal_production,
   *  "all"), valore/100 come benib: colonne MonB / MatB / MedB. */
  monb: number;
  matb: number;
  medb: number;
  fsp: number; tpm: number; tpb: number; adm: number; mod: number; rin: number; imm: number; // reward speciali (valore atteso frammenti)
}

export interface GreatBuilding {
  entityId: string;
  name: string;
  level: number;
  maxLevel: number;
  /** Prestige (novembre 2026): tier massimo del GE (CityEntities.maxTier.value,
   *  "gold" | "copper"), salvato all'import; assente nelle città salvate prima. */
  tierMax?: string;
  width: number;
  length: number;
  rawEntry: CityMapEntry;
}

// ── Forma (parziale) del payload grezzo di un GE ────────────────────────────
// Solo i campi effettivamente letti da fromGreatBuilding sono tipizzati; il
// resto del CityMapEntry resta libero. Mantenuti permissivi (campi opzionali)
// perché la struttura del gioco varia tra edifici ed ere.
interface GbBonus {
  type?: string;
  value?: number;
  /** "all" | "battleground" | "guild_expedition" | "guild_raids" (bonus militari). */
  targetedFeature?: string;
  /** Prestige (novembre 2026): bonus MOLTIPLICATIVO (moltiplica il totale della
   *  città per quella modalità invece di sommarsi). */
  isBonusMultiplier?: boolean;
  /** Seconda quantità di alcuni bonus (es. totem_drop: % di trovare la reliquia). */
  amount?: number;
}

interface GbProduct {
  name?: string;
  amount?: number;
  goods?: Array<{ value?: number }>;
  product?: { resources?: Record<string, number> };
}

interface GbCurrentProduct {
  name?: string;
  products?: GbProduct[];
}

// Costanti globali al modulo per ottimizzare le performance (non ricreate ad ogni chiamata)
const BOOST_MAP: Record<string, Record<string, string[]>> = {
  "att_boost_attacker": { "all": ["GenAtk_A"], "battleground": ["CampiAtk_A"], "guild_expedition": ["SpedAtk_A"], "guild_raids": ["IQAtk_A"] },
  "def_boost_attacker": { "all": ["GenDef_A"], "battleground": ["CampiDef_A"], "guild_expedition": ["SpedDef_A"], "guild_raids": ["IQDef_A"] },
  "att_boost_defender": { "all": ["GenAtk_D"], "battleground": ["CampiAtk_D"], "guild_expedition": ["SpedAtk_D"], "guild_raids": ["IQAtk_D"] },
  "def_boost_defender": { "all": ["GenDef_D"], "battleground": ["CampiDef_D"], "guild_expedition": ["SpedDef_D"], "guild_raids": ["IQDef_D"] },
  "att_def_boost_attacker": { "all": ["GenAtk_A", "GenDef_A"], "battleground": ["CampiAtk_A", "CampiDef_A"], "guild_expedition": ["SpedAtk_A", "SpedDef_A"], "guild_raids": ["IQAtk_A", "IQDef_A"] },
  "att_def_boost_defender": { "all": ["GenAtk_D", "GenDef_D"], "battleground": ["CampiAtk_D", "CampiDef_D"], "guild_expedition": ["SpedAtk_D", "SpedDef_D"], "guild_raids": ["IQAtk_D", "IQDef_D"] },
  "att_def_boost_attacker_defender": { "all": ["GenAtk_A", "GenDef_A", "GenAtk_D", "GenDef_D"], "battleground": ["CampiAtk_A", "CampiDef_A", "CampiAtk_D", "CampiDef_D"], "guild_expedition": ["SpedAtk_A", "SpedDef_A", "SpedAtk_D", "SpedDef_D"], "guild_raids": ["IQAtk_A", "IQDef_A", "IQAtk_D", "IQDef_D"] },
  "guild_raids_goods_start": { "all": ["IQBeni"] },
  "guild_raids_units_start": { "all": ["IQTruppe"] },
  "guild_raids_action_points_collection": { "all": ["IQAzioni"] },
  "guild_raids_action_points_capacity": { "all": ["IQCap"] },
  "guild_raids_coins_production": { "all": ["IQmonB"] },
  // boost % di produzione della città (10/11/2026, colonne MonB/MatB/MedB)
  "coin_production": { "all": ["MonB"] },
  "supply_production": { "all": ["MatB"] },
  "medal_production": { "all": ["MedB"] },
  "guild_raids_supplies_production": { "all": ["IQmatB"] },
  "guild_raids_coins_start": { "all": ["IQmon"] },
  "guild_raids_supplies_start": { "all": ["IQmat"] },
};

/** Arrotonda a 6 decimali (le percentuali /100 come round(x, 6) di buildings.py). */
const arrot6 = (x: number) => Math.round(x * 1e6) / 1e6;

// ── Costanti produzioni (tradotte da buildings.py, ex city_entities_to_csv.py) ──
// Chiavi delle risorse beni per colonna.
// benisp ("Beni Speciali", agosto 2026): random_special_good_up_to_age (un
// bene speciale casuale fino all'era corrente) o each_special_goods_up_to_age
// (totale PER CIASCUN bene speciale, un solo edificio noto la usa). Le due
// chiavi non sono sinonimi semanticamente equivalenti come per le altre
// colonne Beni* — vedi il commento gemello su GOODS_KEYS["BeniSp"] in
// buildings.py (RECUPERO DATI) per i dettagli.
const GOODS_KEYS: Record<"beni" | "benip" | "benis" | "benisp", string[]> = {
  beni:  ["random_good_of_age", "all_goods_of_age", "random_good_of_age_1", "random_good_of_age_2", "random_good_of_age_3"],
  benip: ["random_good_of_previous_age", "all_goods_of_previous_age"],
  benis: ["random_good_of_next_age", "all_goods_of_next_age"],
  benisp: ["random_special_good_up_to_age", "each_special_goods_up_to_age"],
};

// Ere che sbloccano un nuovo bene speciale: da ArcticFuture (id 14) in poi,
// UNA per era, TRANNE VirtualFuture (id 16) — fatto di dominio del gioco,
// non deducibile dal MainParser. Gemello di SPECIAL_GOOD_FIRST_ERA_ID/
// SPECIAL_GOOD_EXCLUDED_ERA_IDS in buildings.py (RECUPERO DATI): se cambia
// un lato va aggiornato anche l'altro. Confermato in game dall'utente
// (agosto 2026): un edificio "each" con l'era attuale = StellarAgeDiscovery
// (id 23) deve dare valore_unitario × 9, non × 8 come risultava da un
// foglio di validazione esterno (disallineato).
const SPECIAL_GOOD_FIRST_ERA_ID = 14; // ArcticFuture
const SPECIAL_GOOD_EXCLUDED_ERA_IDS = new Set([16]); // VirtualFuture

/** Numero di beni speciali sbloccati da SPECIAL_GOOD_FIRST_ERA_ID fino a
 *  upToAgeId incluso, escludendo SPECIAL_GOOD_EXCLUDED_ERA_IDS. Vedi
 *  _count_special_good_eras() in buildings.py (stessa logica, gemella).
 *  `export`: serve anche in App.tsx (pannello PROD+STAT, agosto 2026) per
 *  scomporre il totale "each" (W_MultiAge_LTE24A11) nel valore per singolo
 *  bene prima di applicare il boost `special_goods_production` — vedi il
 *  commento su EACH_SPECIAL_GOOD_BUILDING_ID in App.tsx. */
export function countSpecialGoodEras(upToAgeId: number): number {
  if (upToAgeId < SPECIAL_GOOD_FIRST_ERA_ID) return 0;
  let count = 0;
  for (let eraId = SPECIAL_GOOD_FIRST_ERA_ID; eraId <= upToAgeId; eraId++) {
    if (!SPECIAL_GOOD_EXCLUDED_ERA_IDS.has(eraId)) count++;
  }
  return count;
}

/** Converte il valore grezzo letto da GOODS_KEYS.benisp nel valore da
 *  sommare. each_special_goods_up_to_age è, nel MainParser, il valore PER
 *  SINGOLO bene speciale (costante, non dipende dall'era nel JSON); il
 *  totale reale mostrato in game moltiplica quel valore per il numero di
 *  beni speciali sbloccati fino a `era` (countSpecialGoodEras) — a
 *  differenza di random_special_good_up_to_age, che è già il valore finale
 *  (un solo bene casuale, nessun moltiplicatore). Gemello di _goods_value()
 *  in buildings.py. `era` è il codice era corrente (AGE_BY_CODE.get(era)?.id
 *  — se non risolvibile, nessun moltiplicatore applicato: meglio il valore
 *  unitario grezzo che un NaN silenzioso). */
function goodsValue(key: string, rawValue: number, era: string): number {
  if (key === "each_special_goods_up_to_age") {
    const ageId = AGE_BY_CODE.get(era)?.id;
    if (ageId === undefined) return rawValue;
    return rawValue * countSpecialGoodEras(ageId);
  }
  return rawValue;
}

// ID base dei reward per le colonne di produzione speciale.
const REWARD_IDS: Record<"fsp" | "tpm" | "tpb" | "adm" | "mod" | "rin" | "imm", string> = {
  fsp: "rush_event_buildings_instant",
  tpm: "rush_mass_supplies_24h",
  tpb: "rush_goods_buildings_instant",
  adm: "mass_self_aid_kit",
  mod: "one_up_kit",
  rin: "renovation_kit",
  imm: "store_building",
};

// Frammenti necessari per assemblare ogni item intero.
const REQUIRED_FRAGMENTS: Record<string, number> = {
  rush_event_buildings_instant: 30,
  rush_mass_supplies_24h: 15,
  rush_goods_buildings_instant: 30,
  mass_self_aid_kit: 30,
  one_up_kit: 30,
  renovation_kit: 30,
  store_building: 15,
};

const BP_BOX_AMOUNTS: Record<string, number> = {
  blueprint_box_2_item: 2, blueprint_box_4_item: 4, blueprint_box_6_item: 6,
};

/** Override manuali per edifici con reward non rilevabili dal JSON di gioco.
 *  GEMELLO di MANUAL_OVERRIDES in buildings.py (RECUPERO DATI): stessi id e
 *  stessi valori, con le colonne CSV tradotte nei campi di EraStats
 *  (Beni→beni, PF→fp, BP→bp, MOD→mod, BeniG→benig). Nel CSV li applica il
 *  Python, ma le tab Città/Inventario sostituiscono i valori del CSV con
 *  extractEraStats (applyEraStats in App.tsx): senza questa tabella proprio
 *  lì sparivano (bug corretto settembre 2026 — Pozzo dei desideri & co. con
 *  Beni 9 invece di 0, Rimesse del bucaniere/dell'uomo morto con PF/BP/MOD/
 *  BeniG a 0). I valori sono quelli noti all'era massima e valgono invariati
 *  a ogni era, esattamente come nel CSV: per questi edifici non esiste un dato
 *  per-era da cui ricavarli. Se cambia un lato va aggiornato anche l'altro. */
const MANUAL_OVERRIDES: ReadonlyMap<string, Partial<Pick<EraStats, "beni" | "fp" | "bp" | "mod" | "benig">>> = new Map([
  // Beni NON raffinati (3 ere precedenti) da drop pool: il valore atteso calcolato è errato, Beni deve essere 0.
  ["W_AllAge_EasterBonus1", { beni: 0 }],
  ["W_AllAge_EasterBonus1Small", { beni: 0 }],
  ["W_AllAge_Expedition16", { beni: 0 }],
  ["W_AllAge_Expedition16Small", { beni: 0 }],
  ["W_AllAge_Expedition24Tiny", { beni: 0 }],
  ["W_AllAge_ShahBonus17", { beni: 0, fp: 0.4 }], // produzione ogni 12h -> PF x2
  // Contenuto dei "bounty item" non presente nel MainParser.
  ["W_MultiAge_SummerBonus22Buccaneer", { mod: 1, fp: 8, bp: 1 }],
  ["W_MultiAge_SummerBonus22Deadman", { fp: 6, benig: 25 }],
]);

/** GE con il tier Oro (MainParser del 05/11/2026, maxTier "gold"): ripiego per
 *  le città salvate prima che l'import registrasse `tierMax`. */
const GE_ORO: ReadonlySet<string> = new Set([
  "X_AllAge_EasterBonus4", "X_ArcticFuture_Landmark2", "X_ArcticFuture_Landmark3", "X_BronzeAge_Landmark2",
  "X_ColonialAge_Landmark2", "X_ContemporaryEra_Landmark1", "X_EarlyMiddleAge_Landmark2", "X_FutureEra_Landmark1",
  "X_HighMiddleAge_Landmark1", "X_IndustrialAge_Landmark1", "X_IronAge_Landmark1", "X_LateMiddleAge_Landmark3",
  "X_OceanicFuture_Landmark2", "X_OceanicFuture_Landmark3", "X_ProgressiveEra_Landmark1", "X_ProgressiveEra_Landmark2",
  "X_SpaceAgeAsteroidBelt_Landmark1", "X_SpaceAgeMars_Landmark2", "X_StellarAgeDiscovery_Landmark1",
  "X_VirtualFuture_Landmark1", "X_VirtualFuture_Landmark2",
]);

/** Bonus militari dei Grandi Edifici → indici di [Atk_A, Def_A, Atk_D, Def_D]
 *  (attacco/difesa dell'esercito attaccante, attacco/difesa del difensore).
 *  I primi tre sono i bonus classici; gli altri quattro arrivano coi tier
 *  argento/oro del rework dei GE (settembre 2026, MainParser: bonuses[].
 *  bonuses[] con tier copper/silver/gold). Semantica presa dal codice di FoE
 *  Helper (unit.js: attack_boost = attacco dell'attaccante, attacker_defense_
 *  boost = difesa dell'attaccante, defender_attack_boost = attacco del
 *  difensore, defense_boost = difesa del difensore). Map (non oggetto) per
 *  non risolvere mai chiavi ereditate dal prototipo. */
const GB_MILITARY_SLOTS: ReadonlyMap<string, ReadonlyArray<0 | 1 | 2 | 3>> = new Map<string, ReadonlyArray<0 | 1 | 2 | 3>>([
  ["military_boost", [0, 1]],
  ["fierce_resistance", [2, 3]],
  ["advanced_tactics", [0, 1, 2, 3]],
  ["attack_boost", [0]],
  ["attacker_defense_boost", [1]],
  ["defender_attack_boost", [2]],
  ["defense_boost", [3]],
]);

/** allyType di components.AllAge.ally.rooms[] → carattere della colonna CSV
 *  "Ally". Gemello di ALLY_TYPE_CODE in buildings.py: là un tipo sconosciuto
 *  fa fallire la pipeline (fail-fast voluto); qui, dentro l'import città del
 *  browser, un tipo sconosciuto viene saltato per non bloccare l'import. */
const ALLY_TYPE_CODE: ReadonlyMap<string, string> = new Map([
  ["military", "M"],
  ["science", "S"],
]);

/** (27/12/2026) Nella beta molti `available_products[].production_time` non sono in
 *  secondi ma in un codice (86400 → 8). Codice → secondi, come risulta dal confronto
 *  fra MainParser beta e live. Gemello di _secondi() in buildings.py, che però ha il
 *  live da cui leggere il tempo vero; qui c'è solo il payload della città. */
const TEMPI_BETA: ReadonlyMap<number, number> = new Map([
  [1, 14400], [2, 28800], [3, 36000], [7, 72000], [8, 86400], [17, 172800],
]);
/** Il codice 1 è ambiguo (sul live 300, 900, 3600, 14400 o 18000 secondi): fra gli
 *  edifici che producono monete, materiali o beni non è 14400 solo in questi. */
const TEMPI_BETA_CODICE_1: ReadonlyMap<string, number> = new Map([
  ["R_MultiAge_ChristmasBonus2", 900],
  ["R_MultiAge_SummerBonus15", 3600],
]);

export class BuildingModel {
  /**
   * Crea un oggetto Building base con tutti i valori inizializzati a zero/default.
   * Utile per evitare duplicazione di codice nei factory methods.
   */
  private static createBaseBuilding(id: string, name: string): Building {
    return {
      id, name, names: { it: name, en: name }, hash: "", cityEntityId: id,
      time: 0, size: "1x1", area: 1, road: 0, roadLvl: 0, pop: 0, fel: 0,
      general: [0, 0, 0, 0], gbg: [0, 0, 0, 0], sped: [0, 0, 0, 0], iq: [0, 0, 0, 0],
      iqMonB: 0, iqMatB: 0, iqMon: 0, iqMat: 0,
      iqBeni: 0, iqTruppe: 0, iqAzioni: 0, iqCap: 0, ally: 0, allyType: "", fp: 0, fpb: 0, med: 0, fur: 0, tr: 0, trne: 0,
      beni: 0, benip: 0, benis: 0, benisp: 0, benispb: 0, benib: 0, benig: 0, mon: 0, mat: 0, monb: 0, matb: 0, medb: 0, bp: 0, fsp: 0, tpm: 0, tpb: 0,
      adm: 0, mod: 0, rin: 0, imm: 0, fragments: ""
    };
  }

  /** Estrae CURRENT_ERA (l'era del municipio della città importata).
   *  Il municipio in-game è sempre presente (fissato dal gioco, id=1),
   *  quindi non serve alcun fallback. Se per dati corrotti non lo si trova,
   *  restituisce stringa vuota. */
  static extractPlayerEraFromCityMap(cityMap: Record<string, CityMapEntry>): string {
    for (const key in cityMap) {
      const entry = cityMap[key];
      if (entry?.type === "main_building") {
        const match = String(entry.cityentity_id ?? "").match(/^H_(.+)_Townhall$/);
        if (match) return match[1];
      }
    }
    return "";
  }

  /** Ottiene le dimensioni [w, h] da un componente cityEntity */
  static getCityEntitySize(cityEntity: CityEntityDefinition | undefined): [number, number] {
    const size = cityEntity?.components?.AllAge?.placement?.size;
    const width = Number(size?.x ?? cityEntity?.width ?? 1) || 1;
    const length = Number(size?.y ?? cityEntity?.length ?? 1) || 1;
    return [width, length];
  }

  /**
   * Livello di strada richiesto da un edificio: 0 = nessuna strada
   * necessaria, 1 = strada a una corsia (tile 1×1), 2 = strada a due
   * corsie (tile 2×2). Nel gioco un edificio è considerato CONNESSO solo
   * se il livello della strada a cui è collegato è >= al livello
   * richiesto — un edificio che richiede 2 corsie ma è collegato solo a
   * una strada a 1 corsia risulta scollegato.
   * Dati reali (MainParser del 27 settembre 2026): richiedono 2 corsie 258
   * entità — 2 nello schema nuovo (`streetConnectionRequirement.
   * requiredLevel`, W_SpaceAgeJupiterMoon_Residential1/Workshop1) e 256 nello
   * schema classico (`requirements.street_connection_level`: gli edifici
   * standard d'era dall'Era Progressista in su — culturali, produzione,
   * beni, militari, residenziali). Il vecchio commento parlava di "solo 2
   * edifici" perché contava il solo schema nuovo.
   * Entrambi i campi sono letti come numero reale, non solo come flag di
   * presenza — bug corretto luglio 2026: prima la sola presenza del campo
   * bastava a considerare l'edificio "richiede strada", ignorando SE
   * richiedesse 1 o 2 corsie. Se l'edificio richieda strada segue invece la
   * truthiness del gemello Python (requires_road() in buildings.py): un
   * `street_connection_level: 0` significa "nessuna strada" (divergenza
   * latente allineata settembre 2026: prima valeva 1).
   * ⚠️ Da verificare in gioco: App.tsx considera scollegato un edificio se
   * `connected` < livello richiesto, mentre FoE Helper e Forge Hammer
   * considerano collegato solo `connected === 1`. Se il gioco mette 1 anche
   * agli edifici a 2 corsie ben collegati, quel controllo li segnalerebbe
   * scollegati per errore (le città esportate finora non contengono edifici
   * a 2 corsie, quindi non è stato possibile verificarlo).
   * I Grandi Edifici richiedono sempre strada a livello 1 (regola fissa
   * di dominio, non letta dal JSON — il riconoscimento del prefisso vive
   * SOLO in buildingClassification/isGreatBuildingId; deciso con l'utente
   * di non differenziare 1/2 corsie per i GE; nei dati tutti i 49 GE hanno
   * comunque street_connection_level 1).
   */
  static requiredRoadLevel(cityEntity: CityEntityDefinition | undefined): number {
    if (!cityEntity) return 0;
    if (isGreatBuildingId(String(cityEntity.id || ""))) return 1;
    const scr = cityEntity.components?.AllAge?.streetConnectionRequirement;
    if (BuildingModel.pyTruthy(scr)) {
      const lvl = BuildingModel.num(BuildingModel.asObj(scr).requiredLevel);
      return lvl > 0 ? lvl : 1;
    }
    const reqLevel = cityEntity.requirements?.street_connection_level;
    if (BuildingModel.pyTruthy(reqLevel)) {
      const lvl = BuildingModel.num(reqLevel);
      return lvl > 0 ? lvl : 1;
    }
    return 0;
  }

  /** Verifica se un edificio richiede strada (qualunque livello). */
  static requiresRoad(cityEntity: CityEntityDefinition | undefined): boolean {
    return BuildingModel.requiredRoadLevel(cityEntity) > 0;
  }

  /** Calcola il fabbisogno stradale */
  static computeRoad(cityEntity: CityEntityDefinition | undefined): number {
    if (!BuildingModel.requiresRoad(cityEntity)) return 0;
    const [width, length] = BuildingModel.getCityEntitySize(cityEntity);
    return Math.min(width, length) / 2;
  }

  static getRoadForGreatBuildingSize(size: string): number {
    const [w, h] = size.toLowerCase().split("x").map(Number);
    if (!w || !h) return 2;
    return Math.min(w, h) / 2;
  }

  /** La wiki FoE ha un sottodominio per ogni lingua del gioco (it.wiki...,
   *  de.wiki..., es.wiki... ecc.): il codice lingua è usato direttamente come
   *  sottodominio, nessuna whitelist o mappatura necessaria. */
  static wikiUrl(displayName: string, lang: Lang = "it"): string {
    return `https://${lang}.wiki.forgeofempires.com/index.php?title=${encodeURIComponent(displayName.replace(/ /g, "_"))}`;
  }

  /** Crea un Building da un Grande Edificio */
  static fromGreatBuilding(gb: GreatBuilding, italianNames: Map<string, string>, hash = ""): Building {
    const size = `${gb.length}x${gb.width}`;
    const area = gb.length * gb.width;

    // Lista dei bonus del GE. Il payload città ha DUE formati (verificati sugli
    // export reali di settembre 2026): mondi col rework dei GE (tier rame/
    // argento/oro) → `bonuses` pieno, un elemento per ogni bonus attivo,
    // passivi e di produzione; mondi "classici" → `bonus` singolo (il solo
    // bonus passivo) accanto a `bonuses: []` vuoto. Normalizzazione identica a
    // FoE Helper (CityBuildings.getGBBonuses): conta solo una lista NON vuota,
    // altrimenti il campo singolo. Bug corretto settembre 2026: prima il campo
    // singolo era letto solo per il bonus militare, quindi nei mondi classici
    // felicità e popolazione dei GE risultavano 0 (Oracolo, Colosseo, Santa
    // Sofia, Alcatraz, Torre di Babele, Campidoglio...).
    const rawBonuses: GbBonus[] = Array.isArray(gb.rawEntry?.bonuses) ? (gb.rawEntry.bonuses as GbBonus[]) : [];
    const singleBonus = (gb.rawEntry?.bonus ?? null) as GbBonus | null;
    const allBonuses: GbBonus[] = rawBonuses.length > 0 ? rawBonuses : (singleBonus ? [singleBonus] : []);

    // Bonus militari: si sommano TUTTI i bonus militari della lista, ognuno
    // sulla sua modalità (targetedFeature: all → general, battleground → gbg,
    // guild_expedition → sped, guild_raids → iq; assente = "all"). Bug
    // corretto settembre 2026: prima si leggeva solo il PRIMO bonus e solo
    // military_boost/fierce_resistance/advanced_tactics, ma col rework i GE
    // aggiungono dal livello 101 (argento) e 201 (oro) altri bonus militari
    // (vedi GB_MILITARY_SLOTS), anche su GBG/Spedizione/IQ, e alcuni tier d'oro
    // hanno un military_boost/fierce_resistance che NON è il primo della lista
    // (Deposito di sementi, Galassia blu). Modalità sconosciuta → bonus
    // ignorato, stessa regola di BOOST_MAP per gli edifici normali.
    // Prestige in live dal 05/11/2026: tier Rame (tutti, fino al 200) e Oro (21
    // GE, dal 101, senza limite); l'Argento della beta non esiste più. Elenco
    // dei tipi di bonus: RECUPERO DATI/GE_PRESTIGE_BONUS.md.
    // Verificato sui GE di 7 città esportate dopo il 05/11 (27/12/2026).
    const general: [number, number, number, number] = [0, 0, 0, 0];
    const gbg: [number, number, number, number] = [0, 0, 0, 0];
    const sped: [number, number, number, number] = [0, 0, 0, 0];
    const iq: [number, number, number, number] = [0, 0, 0, 0];
    // Prestige (novembre 2026): i bonus moltiplicativi (isBonusMultiplier, quasi
    // tutti del tier Oro, più il Rame del Sifone) moltiplicano il totale della
    // città: NON vanno nelle colonne né nell'efficienza (prima si sommavano come
    // un normale +%). Restano in `gbMoltiplicativi` per il tooltip della tabella.
    const moltiplicativi: Array<{ tipo: string; modalita: string; valore: number }> = [];
    let benibGe = 0, benispbGe = 0;
    // Tempio delle Reliquie (totem_drop): amount = % di trovare una reliquia
    // nelle Spedizioni dopo un incontro, value = % che sia rara
    const tot = allBonuses.find(b => b?.type === "totem_drop");
    const reliquie = tot ? { probabilita: Number(tot.amount ?? 0), rara: Number(tot.value ?? 0) } : null;
    // Colpo critico (Serra Artica, Catalizzatore cosmico): Rame contro unità
    // della stessa era, Oro contro unità di tutte le altre ere
    const critico = {
      rame: Number(allBonuses.find(b => b?.type === "critical_hit_chance")?.value ?? 0),
      oro: Number(allBonuses.find(b => b?.type === "all_units_critical_hit_chance")?.value ?? 0),
    };
    for (const b of allBonuses) {
      // +% produzione di beni / beni speciali (San Marco, Trasportatore spaziale,
      // Oro): nelle colonne Boost beni / Boost beni speciali, come gli edifici
      // normali (frazione: 5 → 0,05)
      if (b?.type === "goods_production_boost" || b?.type === "special_goods_production_boost") {
        const v = Number(b.value ?? 0);
        if (Number.isFinite(v) && v) { if (b.type === "goods_production_boost") benibGe += v / 100; else benispbGe += v / 100; }
        continue;
      }
      // (boost agli alleati del Colosseo / Tempio del Loto, Oro: per ora solo nel
      // tooltip, il calcolo sugli alleati attende una città da verificare)
      if (b?.type === "military_ally_boost" || b?.type === "science_ally_boost") {
        const v = Number(b.value ?? 0);
        if (Number.isFinite(v) && v) moltiplicativi.push({ tipo: b.type, modalita: "all", valore: v });
        continue;
      }
      const slots = GB_MILITARY_SLOTS.get(String(b?.type ?? ""));
      if (!slots) continue;
      const feature = b.targetedFeature ?? "all";
      if (b.isBonusMultiplier === true) {
        const v = Number(b.value ?? 0);
        if (Number.isFinite(v) && v) moltiplicativi.push({ tipo: String(b.type), modalita: feature, valore: v });
        continue;
      }
      const target = feature === "all" ? general
        : feature === "battleground" ? gbg
        : feature === "guild_expedition" ? sped
        : feature === "guild_raids" ? iq
        : null;
      if (!target) continue;
      const value = Number(b.value ?? 0);
      if (!Number.isFinite(value)) continue;
      for (const slot of slots) target[slot] += value;
    }
    // NOTA FUTURA: i GE non hanno i bonus IQ di produzione/avvio (IQmonB/
    // IQmatB/IQmon/IQmat/IQBeni/... restano 0 via createBaseBuilding): i bonus
    // IQ dei GE sono solo quelli militari su guild_raids, gestiti qui sopra.
    // Se Inno ne introducesse altri, vanno mappati qui seguendo BOOST_MAP.
    // (novembre 2026, Prestige: benib/benispb dei GE ora dai bonus Oro di San Marco
    // e del Trasportatore spaziale, goods_production_boost / special_goods_production_boost)

    // Produzioni
    let beniG = 0, beni = 0, beniP = 0, beniS = 0, beniSp = 0, fp = 0, tr = 0, fel = 0, pop = 0, mon = 0, mat = 0, med = 0;
    allBonuses.forEach((b) => {
      if (b?.type === "happiness") fel += Number(b.value ?? 0);
      else if (b?.type === "population") pop += Number(b.value ?? 0);
    });

    const currentProduct = gb.rawEntry?.state?.current_product as GbCurrentProduct | undefined;
    // Produzioni del tier Oro (Prestige, novembre 2026): viste nel prodotto
    // corrente? Altrimenti si usa il bonus come per clan_goods (sotto).
    let visteEstese = false, visteRiserve = false, riserve = 0;
    if (currentProduct) {
      const products: GbProduct[] = currentProduct.products || (currentProduct.name ? [currentProduct] : []);
      const sumRes = (res: Record<string, number> | undefined) =>
        Object.values(res || {}).reduce<number>((s, v) => s + Number(v ?? 0), 0);
      products.forEach((p) => {
        const resources = p.product?.resources ?? {};
        if (p.name === "clan_goods") beniG += Array.isArray(p.goods) ? p.goods.reduce((s, g) => s + Number(g.value ?? 0), 0) : 0;
        else if (p.name === "clan_goods_extended") { visteEstese = true; beniG += Array.isArray(p.goods) ? p.goods.reduce((s, g) => s + Number(g.value ?? 0), 0) : sumRes(resources); }
        else if (p.name === "age_reserves") { visteRiserve = true; riserve += sumRes(resources); beni += sumRes(resources); }
        else if (p.name === "strategy_points") fp += Number(resources.strategy_points ?? 0);
        else if (p.name === "previous_era_goods") beniP += sumRes(resources);
        else if (p.name === "random_goods" || p.name === "current_era_goods" || p.name === "goods") beni += sumRes(resources);
        else if (p.name === "next_era_goods" || p.name === "following_era_goods") beniS += sumRes(resources);
        else if (p.name === "special_goods") beniSp += sumRes(resources);
        else if (p.name === "money") mon += Number(resources.money ?? 0);
        else if (p.name === "supplies") mat += Number(resources.supplies ?? 0);
        else if (p.name === "medals") med += Number(resources.medals ?? 0);
        else if (p.amount) tr += Number(p.amount ?? 0);
      });
    }

    // Fallback sui bonus di produzione (bonusCategory "productionBonus",
    // presenti solo nel formato rework) quando current_product non li porta.
    if (beniG === 0) {
      const clanBonus = allBonuses.find((b) => b?.type === "clan_goods");
      if (clanBonus) beniG = Number(clanBonus.value ?? 0) * 5;
    }
    // Oro (Prestige): Osservatorio "beni di gilda di 3 ere" (clan_goods_extended:
    // `value` di ciascuno dei 5 beni di era precedente, attuale e successiva →
    // ×15, nel tesoro della gilda come i clan_goods → BeniG) e Royal Albert Hall
    // "riserve" (age_reserves: beni ogni 24h di tipo casuale fra gli edifici di
    // beni della città → Beni). ×15 verificato in gioco (05/11/2026, Osservatorio
    // liv. 155: "produce 476 unità di ogni bene dell'Era Precedente, Corrente e
    // Successiva" → 7.140; con i 1.003 ×5 del Rame il tool mostra 12.155).
    if (!visteEstese) {
      const est = allBonuses.find((b) => b?.type === "clan_goods_extended");
      if (est) beniG += Number(est.value ?? 0) * 15;
    }
    if (!visteRiserve) {
      const ris = allBonuses.find((b) => b?.type === "age_reserves");
      if (ris) { riserve += Number(ris.value ?? 0); beni += Number(ris.value ?? 0); }
    }
    // BeniSp (agosto 2026): X_SpaceAgeAsteroidBelt_Landmark1 è l'UNICO GE con
    // una produzione di beni speciali (bonus type="special_goods",
    // bonusCategory "productionBonus" nel MainParser) — diversa da
    // random_special_good_up_to_age/each_special_goods_up_to_age degli
    // edifici W_MultiAge_* normali, che vivono in components.*.production.
    // Stesso schema dei clan_goods qui sopra: prima current_product (prodotto
    // "special_goods", se presente), poi il bonus come fallback — mai sommati,
    // così nel formato rework, che li porta entrambi, non c'è doppio conteggio.
    // Deliberatamente NON estratto in buildings.py/buildings.csv: nessun GE ha
    // mai Beni/BeniP/BeniS/BeniG nel CSV statico (dipendono dal livello
    // posseduto, non da BOOST_ERA) — si vedono solo qui, dopo l'import città.
    if (beniSp === 0) {
      const specialGoodsBonus = allBonuses.find((b) => b?.type === "special_goods");
      if (specialGoodsBonus) beniSp = Number(specialGoodsBonus.value ?? 0);
    }

    return {
      ...BuildingModel.createBaseBuilding(`ge-${gb.entityId}`, italianNames.get(gb.entityId) ?? gb.entityId),
      size, area,
      road: BuildingModel.getRoadForGreatBuildingSize(size), roadLvl: 1,
      pop, fel, general, gbg, sped, iq, fp, tr, beni, benip: beniP, benis: beniS, benisp: beniSp, benig: beniG, mon, mat, med,
      benib: benibGe, benispb: benispbGe,
      ...(reliquie && (reliquie.probabilita || reliquie.rara) ? { gbReliquie: reliquie } : {}),
      ...(riserve > 0 ? { gbRiserve: riserve } : {}),
      ...(critico.rame || critico.oro ? { gbCritico: critico } : {}),
      // Galassia blu: double_collection (Rame, città) / guild_raids_double_collection (Oro, IQ):
      // value = % di raddoppio, amount = edifici raccolti
      ...(() => {
        const r = allBonuses.find(b => b?.type === "double_collection"), o = allBonuses.find(b => b?.type === "guild_raids_double_collection");
        const x = (b: typeof r) => b && Number(b.value) ? { probabilita: Number(b.value), edifici: Number(b.amount ?? 0) } : undefined;
        const rame = x(r), oro = x(o);
        return rame || oro ? { gbRaccoltaDoppia: { ...(rame ? { rame } : {}), ...(oro ? { oro } : {}) } } : {};
      })(),
      // Trasportatore spaziale (diplomatic_gifts): value = %, amount = negoziazioni
      ...(() => { const p = allBonuses.find(b => b?.type === "diplomatic_gifts"); return p && p.value ? { gbRegaliDiplomatici: { probabilita: Number(p.value), negoziazioni: Number(p.amount ?? 0) } } : {}; })(),
      // Progetto della Vergine: missile_launch (Rame, 1ª ondata) / missile_launch_wave_2 (Oro, 2ª ondata):
      // value = % di uccidere metà delle unità nemiche, amount = battaglie
      ...(() => {
        const x = (tipo: string) => { const b = allBonuses.find(q => q?.type === tipo); return b && Number(b.value) ? { probabilita: Number(b.value), battaglie: Number(b.amount ?? 0) } : undefined; };
        const rame = x("missile_launch"), oro = x("missile_launch_wave_2");
        return rame || oro ? { gbMissili: { ...(rame ? { rame } : {}), ...(oro ? { oro } : {}) } } : {};
      })(),
      // Isola volante (mysterious_shards): amount = % di generare una Scheggia, value = % che sia rara
      ...(() => { const p = allBonuses.find(b => b?.type === "mysterious_shards"); return p && (p.value || p.amount) ? { gbSchegge: { probabilita: Number(p.amount ?? 0), rara: Number(p.value ?? 0) } } : {}; })(),
      // Voyager V1 (plunder_goods): value = beni casuali, amount = saccheggi
      ...(() => { const p = allBonuses.find(b => b?.type === "plunder_goods"); return p && p.value ? { gbSaccheggiaBeni: { beni: Number(p.value), volte: Number(p.amount ?? 0) } } : {}; })(),
      // Torre della tregua (aid_goods): value = beni casuali (1), amount = assistenze
      ...(() => { const p = allBonuses.find(b => b?.type === "aid_goods"); return p && p.value ? { gbBeniAiuti: { beni: Number(p.value), volte: Number(p.amount ?? 0) } } : {}; })(),
      // Kraken: first_strike (Rame, 1ª ondata) / second_strike (Oro, 2ª ondata):
      // value = % di uccidere un'unità nemica, amount = battaglie
      ...(() => {
        const x = (tipo: string) => { const b = allBonuses.find(q => q?.type === tipo); return b && Number(b.value) ? { probabilita: Number(b.value), battaglie: Number(b.amount ?? 0) } : undefined; };
        const rame = x("first_strike"), oro = x("second_strike");
        return rame || oro ? { gbColpo: { ...(rame ? { rame } : {}), ...(oro ? { oro } : {}) } } : {};
      })(),
      // Château Frontenac: quest_boost (Rame, missioni) / allies_quest_boost (Oro, Taverna Eroica): value = %
      ...(() => {
        const rame = Number(allBonuses.find(b => b?.type === "quest_boost")?.value ?? 0), oro = Number(allBonuses.find(b => b?.type === "allies_quest_boost")?.value ?? 0);
        return rame || oro ? { gbMissioni: { rame, oro } } : {};
      })(),
      // Castello di Himeji: spoils_of_war (Rame) / spoils_of_war_enhanced (Oro):
      // value = % di ricompensa casuale, amount = battaglie vinte nella città principale
      ...(() => {
        const x = (tipo: string) => { const b = allBonuses.find(q => q?.type === tipo); return b && Number(b.value) ? { probabilita: Number(b.value), battaglie: Number(b.amount ?? 0) } : undefined; };
        const rame = x("spoils_of_war"), oro = x("spoils_of_war_enhanced");
        return rame || oro ? { gbBottino: { ...(rame ? { rame } : {}), ...(oro ? { oro } : {}) } } : {};
      })(),
      // San Marco (money_boost) / Royal Albert Hall e Faro di Alessandria (supplies_boost), Rame:
      // value = % in più sulla quantità di base, amount = prime raccolte
      ...(() => {
        const x = (tipo: string) => { const b = allBonuses.find(q => q?.type === tipo); return b && Number(b.value) ? { percentuale: Number(b.value), raccolte: Number(b.amount ?? 0) } : undefined; };
        const monete = x("money_boost"), materiali = x("supplies_boost");
        return monete || materiali ? { gbBoostRaccolte: { ...(monete ? { monete } : {}), ...(materiali ? { materiali } : {}) } } : {};
      })(),
      // Nucleo I.A. (algorithmic_core): value = % di beni speciali in più, amount = raccolte
      ...(() => { const p = allBonuses.find(b => b?.type === "algorithmic_core"); return p && p.value ? { gbNucleoIA: { percentuale: Number(p.value), raccolte: Number(p.amount ?? 0) } } : {}; })(),
      // Museo di Atlantide (plunder_and_pillage): value = %, amount = moltiplicatore (2)
      ...(() => { const p = allBonuses.find(b => b?.type === "plunder_and_pillage"); return p && p.value ? { gbSaccheggio: { probabilita: Number(p.value), moltiplicatore: Number(p.amount ?? 0) } } : {}; })(),
      // Progetto Foresta Pluviale (aid_boost): progetti aiutando i GE altrui
      ...(() => { const v = Number(allBonuses.find(b => b?.type === "aid_boost")?.value ?? 0); return v ? { gbProgettiAiuti: v } : {}; })(),
      // Arc / Sifone: bonus di contributo Rame e Oro
      ...(() => {
        const c = { rame: Number(allBonuses.find(b => b?.type === "contribution_boost")?.value ?? 0), oro: Number(allBonuses.find(b => b?.type === "contribution_boost_gold")?.value ?? 0) };
        return c.rame || c.oro ? { gbContributo: c } : {};
      })(),
      // Deposito di sementi: mani amiche (Rame) e mani amiche migliorate (Oro)
      ...(() => {
        const m = { rame: Number(allBonuses.find(b => b?.type === "helping_hands")?.value ?? 0), oro: Number(allBonuses.find(b => b?.type === "helping_hands_boosted")?.value ?? 0) };
        return m.rame || m.oro ? { gbManiAmiche: m } : {};
      })(),
      // Torre di Galata (plunder_repel): value = % di respingere, amount = tentativi
      ...(() => { const r = allBonuses.find(b => b?.type === "plunder_repel"); return r && r.value ? { gbRespingi: { probabilita: Number(r.value), tentativi: Number(r.amount ?? 0) } } : {}; })(),
      // (colonne che vengono solo dal tier Oro: i +% di beni e beni speciali)
      ...(benibGe || benispbGe ? { gbColonneOro: [...(benibGe ? ["benib"] : []), ...(benispbGe ? ["benispb"] : [])] } : {}),
      cityEntityId: gb.entityId,
      hash,
      ...(moltiplicativi.length ? { gbMoltiplicativi: moltiplicativi } : {}),
      // tier attuale: Oro dal livello 101 per i GE che lo hanno, altrimenti Rame
      gbTier: (gb.tierMax ?? (GE_ORO.has(gb.entityId) ? "gold" : "copper")) === "gold" && gb.level >= 101 ? "oro" : "rame",
      isGreatBuilding: true,
      isInactive: false,
      isFallback: false,
      isMilitary: false,
      isGoods: false
    };
  }

  // ── Helper di navigazione per le strutture production (dinamiche) ──────────
  // La struttura production del JSON di gioco non è completamente tipizzabile
  // (products annidati di tipo "random"/"genericReward"/"unit"/"set"...), quindi
  // navighiamo con helper sicuri su Record<string, unknown>.
  private static asObj(v: unknown): Record<string, unknown> {
    return (v && typeof v === "object" && !Array.isArray(v)) ? v as Record<string, unknown> : {};
  }
  private static asArr(v: unknown): unknown[] {
    return Array.isArray(v) ? v : [];
  }
  private static num(v: unknown): number {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  private static str(v: unknown): string {
    return typeof v === "string" ? v : "";
  }
  /** Truthiness in stile Python: falsy = null/undefined, false, 0, "",
   *  lista vuota, oggetto senza chiavi. Serve a tradurre fedelmente gli `or`
   *  di buildings.py (es. `components.get(era, {}).get("chain") or ...`): `??`
   *  scarterebbe solo null/undefined e terrebbe {} / [] / 0, divergendo in
   *  silenzio dal gemello (divergenza latente allineata settembre 2026). */
  private static pyTruthy(v: unknown): boolean {
    if (v == null || v === false) return false;
    if (typeof v === "number") return v !== 0;
    if (typeof v === "string" || Array.isArray(v)) return v.length > 0;
    if (typeof v === "object") return Object.keys(v).length > 0;
    return true;
  }
  /** `a or b or ...` di Python: il primo valore truthy, altrimenti l'ultimo. */
  private static pyOr(...values: unknown[]): unknown {
    for (const v of values) if (BuildingModel.pyTruthy(v)) return v;
    return values[values.length - 1];
  }
  /** `components.get(era, {}).get("chain") or components.get("AllAge", {}).get("chain") or {}`
   *  del gemello Python: la catena dell'era, altrimenti quella AllAge. */
  private static chainFor(cityEntity: CityEntityDefinition, era: string): Record<string, unknown> {
    const comps = BuildingModel.asObj(cityEntity.components);
    return BuildingModel.asObj(BuildingModel.pyOr(
      BuildingModel.asObj(comps[era]).chain,
      BuildingModel.asObj(comps.AllAge).chain,
      {},
    ));
  }

  /** Tempo di produzione in secondi di un elemento di available_products (0 se manca):
   *  unico punto che converte i codici della beta (TEMPI_BETA). Sotto i 60 non è un
   *  tempo in secondi; codice sconosciuto = 24 ore, come nel gemello Python. Gli
   *  options[].time dei components sono sempre in secondi: non passano di qui. */
  private static secondi(cityEntity: CityEntityDefinition, prodotto: Record<string, unknown>): number {
    const t = BuildingModel.num(prodotto.production_time);
    if (t <= 0) return 0;
    if (t >= 60) return t;
    const perId = t === 1 ? TEMPI_BETA_CODICE_1.get(String(cityEntity.id ?? "")) : undefined;
    return perId ?? TEMPI_BETA.get(t) ?? 86400;
  }

  /** Restituisce le opzioni di produzione di un componente era (production.options). */
  private static prodOptions(cityEntity: CityEntityDefinition, eraKey: string): Record<string, unknown>[] {
    const era = BuildingModel.asObj(cityEntity.components?.[eraKey]);
    const prod = BuildingModel.asObj(era.production);
    return BuildingModel.asArr(prod.options).map(BuildingModel.asObj);
  }
  /** Sceglie, tra le opzioni di produzione, quella con il `time` più alto.
   *  Le produzioni FoE elencano più durate (es. 4h/8h/24h); il valore di
   *  riferimento del tool è quello della durata massima. Assume `options` non
   *  vuoto (i chiamanti lo garantiscono). */
  private static maxTimeOption(options: Record<string, unknown>[]): Record<string, unknown> {
    return options.reduce((a, b) => BuildingModel.num(b.time) > BuildingModel.num(a.time) ? b : a);
  }
  private static eraLookup(cityEntity: CityEntityDefinition, eraKey: string): Record<string, unknown> {
    const era = BuildingModel.asObj(cityEntity.components?.[eraKey]);
    return BuildingModel.asObj(BuildingModel.asObj(era.lookup).rewards);
  }

  /** Beni, BeniP, BeniS, BeniSp (produzione beni) e BeniB (boost % beni) per l'era data. */
  private static extractGoods(cityEntity: CityEntityDefinition, era: string): { beni: number; benip: number; benis: number; benisp: number; benispb: number; benib: number; parti: Array<[number, number, number, number]> } {
    const totals = { beni: 0, benip: 0, benis: 0, benisp: 0 };
    let found = false;
    const cols: Array<keyof typeof totals> = ["beni", "benip", "benis", "benisp"];
    // singole produzioni di beni (vedi EraStats.beniParti): all_goods_* = 5 beni diversi
    const parti: Array<[number, number, number, number]> = [];
    const parte = (col: keyof typeof totals, key: string, v: number, prob: number) => {
      const i = col === "beni" ? 0 : col === "benip" ? 1 : col === "benis" ? 2 : -1;
      if (i >= 0) parti.push([i, v, prob, key.startsWith("all_goods") ? 5 : 1]);
    };

    const addFromResources = (res: Record<string, unknown>, mult: number) => {
      for (const col of cols) {
        for (const key of GOODS_KEYS[col]) {
          const v = BuildingModel.num(res[key]);
          if (v) { totals[col] += goodsValue(key, v, era) * mult; found = true; parte(col, key, v, mult); }
        }
      }
    };

    // 1. components.{era}/AllAge.production.options (preferendo l'opzione 24h)
    const comps = BuildingModel.asObj(cityEntity.components);
    const eraKeysToTry = [era, "AllAge", ...Object.keys(comps).filter(k => k !== era && k !== "AllAge")];
    for (const eraKey of eraKeysToTry) {
      const options = BuildingModel.prodOptions(cityEntity, eraKey);
      const options24h = options.filter(o => BuildingModel.num(o.time) === 86400);
      const useOptions = options24h.length ? options24h : options;
      for (const option of useOptions) {
        for (const p of BuildingModel.asArr(option.products).map(BuildingModel.asObj)) {
          const res = BuildingModel.asObj(BuildingModel.asObj(p.playerResources).resources);
          addFromResources(res, 1);
          if (BuildingModel.str(p.type) === "random") {
            for (const entry of BuildingModel.asArr(p.products).map(BuildingModel.asObj)) {
              const prod = BuildingModel.asObj(entry.product);
              const drop = BuildingModel.num(entry.dropChance);
              const resR = BuildingModel.asObj(BuildingModel.asObj(prod.playerResources).resources);
              addFromResources(resR, drop);
            }
          }
        }
      }
      if (found) break;
    }

    // 2. ChainLinkAbility.bonusGiven.revenue (beni del giocatore)
    for (const ability of BuildingModel.asArr(cityEntity.abilities).map(BuildingModel.asObj)) {
      if (BuildingModel.str(ability.__class__) !== "ChainLinkAbility") continue;
      const revenue = BuildingModel.asObj(BuildingModel.asObj(ability.bonusGiven).revenue);
      for (const eraKey of [era, "AllAge"]) {
        const res = BuildingModel.asObj(BuildingModel.asObj(revenue[eraKey]).resources);
        let eraFound = false;
        for (const col of cols) {
          for (const key of GOODS_KEYS[col]) {
            const v = BuildingModel.num(res[key]);
            if (v) { totals[col] += goodsValue(key, v, era); found = true; eraFound = true; parte(col, key, v, 1); }
          }
        }
        if (eraFound) break;
      }
    }

    // 3. components.{era}.chain.config.bonuses[].productions
    const chainEra = BuildingModel.chainFor(cityEntity, era);
    const bonuses = BuildingModel.asArr(BuildingModel.asObj(chainEra.config).bonuses).map(BuildingModel.asObj);
    for (const bonus of bonuses) {
      for (const p of BuildingModel.asArr(bonus.productions).map(BuildingModel.asObj)) {
        const res = BuildingModel.asObj(BuildingModel.asObj(p.playerResources).resources);
        addFromResources(res, 1);
      }
    }

    // 3bis. entity_levels: era_goods (vecchio stile) solo se l'opzione 24h la
    // produce (via available_products). Traduzione fedele del blocco omonimo di
    // _extract_goods_stats in buildings.py: senza questo ramo, 13 edifici reali
    // (produttivi P_* di eventi storici, es. P_MultiAge_CarnivalBonus18)
    // mostravano beni = 0 in tab Città mentre il CSV (generato dal Python)
    // diceva correttamente 10 — divergenza trovata dal test di coerenza
    // TS↔Python sull'intero MainParser. NON gated su `found`, come nel Python.
    // ⚠️ Due formati per l'elemento di available_products (luglio 2026, vedi
    // buildings.py per i dettagli): "vecchio stile" con un prodotto singolo diretto
    // in `product` (oggetto con `resources`), e "nuovo stile" osservato su 44 Grandi
    // Edifici classici (Colosseo, Oracolo di Delfi, ecc.), dove il wrapper ha invece
    // `products` (lista di prodotti, ciascuno col proprio `product.resources`
    // annidato). Si raccolgono le risorse candidate da ENTRAMBI i formati — oggi
    // nessuno dei 44 GE produce beni-era da questo campo, ma senza questa estensione
    // un'eventuale futura opzione beni-era sotto il nuovo schema andrebbe persa
    // silenziosamente, esattamente come nel gemello Python.
    {
      const option24h = BuildingModel.asArr(cityEntity.available_products)
        .map(BuildingModel.asObj)
        .find(p => BuildingModel.secondi(cityEntity, p) === 86400);
      if (option24h) {
        const candidateResources: Record<string, unknown>[] = [];
        if ("product" in option24h) {
          candidateResources.push(BuildingModel.asObj(BuildingModel.asObj(option24h.product).resources));
        }
        for (const subProduct of BuildingModel.asArr(option24h.products).map(BuildingModel.asObj)) {
          candidateResources.push(BuildingModel.asObj(BuildingModel.asObj(subProduct.product).resources));
        }
        for (const optResources of candidateResources) {
          for (const resKey of ["era_goods", "random_good_of_age", "all_goods_of_age"]) {
            if (!(resKey in optResources)) continue;
            for (const lvl of BuildingModel.asArr(cityEntity.entity_levels).map(BuildingModel.asObj)) {
              if (BuildingModel.str(lvl.era) !== era) continue;
              for (const pv of BuildingModel.asArr(lvl.production_values).map(BuildingModel.asObj)) {
                if (BuildingModel.str(pv.type) === resKey) {
                  totals.beni += BuildingModel.num(pv.value);
                  found = true;
                  parte("beni", resKey, BuildingModel.num(pv.value), 1);
                }
              }
            }
          }
        }
      }
    }

    // 4. abilities AddResources* (all_goods_of_age del giocatore) se non trovato
    if (!found) {
      for (const ability of BuildingModel.asArr(cityEntity.abilities).map(BuildingModel.asObj)) {
        const cls = BuildingModel.str(ability.__class__);
        if (cls !== "AddResourcesWhenMotivatedAbility" && cls !== "AddResourcesAbility") continue;
        const addRes = BuildingModel.asObj(ability.additionalResources);
        for (const eraKey of [era, "AllAge"]) {
          const res = BuildingModel.asObj(BuildingModel.asObj(addRes[eraKey]).resources);
          let eraFound = false;
          for (const col of cols) {
            for (const key of GOODS_KEYS[col]) {
              const v = BuildingModel.num(res[key]);
              if (v) { totals[col] += goodsValue(key, v, era); found = true; eraFound = true; parte(col, key, v, 1); }
            }
          }
          if (eraFound) break;
        }
      }
    }

    // 4bis. RandomChestRewardAbility: beni con drop chance (valore atteso), se
    // ancora non trovato. Traduzione fedele del ramo omonimo di buildings.py
    // (id "goods#random#CurrentEra#N", chance in percentuale): nessun caso
    // divergente osservato nel test di coerenza, portato per fedeltà — le due
    // implementazioni devono restare gemelle riga per riga.
    if (!found) {
      outer:
      for (const ability of BuildingModel.asArr(cityEntity.abilities).map(BuildingModel.asObj)) {
        if (BuildingModel.str(ability.__class__) !== "RandomChestRewardAbility") continue;
        const rewards = BuildingModel.asObj(ability.rewards);
        for (const eraKey of [era, "AllAge"]) {
          const eraRewards = BuildingModel.asObj(rewards[eraKey]);
          if (!Object.keys(eraRewards).length) continue;
          for (const pr of BuildingModel.asArr(eraRewards.possible_rewards).map(BuildingModel.asObj)) {
            const rid = BuildingModel.str(BuildingModel.asObj(pr.reward).id);
            if (rid.startsWith("goods#random#CurrentEra#")) {
              const amount = parseInt(rid.split("#").pop() ?? "0", 10);
              if (Number.isFinite(amount)) {
                totals.beni += (BuildingModel.num(pr.drop_chance) / 100) * amount;
                found = true;
                parte("beni", "random_good_of_age", amount, BuildingModel.num(pr.drop_chance) / 100);
              }
            }
          }
          if (found) break outer;
        }
      }
    }

    // BeniB: boost goods_production (valore / 100). BeniSpB (agosto 2026):
    // boost special_goods_production, stesso formato — UNICO edificio noto:
    // W_MultiAge_SUM25E1 (+5%). Vedi buildings.py, commento gemello su
    // "special_goods_production" in _extract_goods_stats().
    let benib = 0;
    let benispb = 0;
    for (const eraKey of [era, "AllAge"]) {
      const boosts = BuildingModel.asArr(BuildingModel.asObj(BuildingModel.asObj(comps[eraKey]).boosts).boosts).map(BuildingModel.asObj);
      for (const boost of boosts) {
        const boostType = BuildingModel.str(boost.type);
        if (boostType === "goods_production") benib += BuildingModel.num(boost.value) / 100;
        else if (boostType === "special_goods_production") benispb += BuildingModel.num(boost.value) / 100;
      }
    }

    return { beni: totals.beni, benip: totals.benip, benis: totals.benis, benisp: totals.benisp, benispb, benib, parti };
  }

  /** PF (strategy_points boostabili), PFB (boost % FP), BeniG (beni di gilda). */
  private static extractProduction(cityEntity: CityEntityDefinition, era: string): { fp: number; fpb: number; benig: number } {
    const comps = BuildingModel.asObj(cityEntity.components);
    let pf = 0, benig = 0;
    let foundPf = false;

    // 1. Produzione: era/AllAge con fallback, opzione con time massimo se multiple
    const eraKeysToTry = [era, "AllAge", ...Object.keys(comps).filter(k => k !== era && k !== "AllAge")];
    for (const eraKey of eraKeysToTry) {
      const eraData = BuildingModel.asObj(comps[eraKey]);
      if (!Object.keys(eraData).length) continue;
      let options = BuildingModel.prodOptions(cityEntity, eraKey);
      if (options.length > 1) {
        const maxOpt = BuildingModel.maxTimeOption(options);
        options = [maxOpt];
      }
      for (const option of options) {
        for (const p of BuildingModel.asArr(option.products).map(BuildingModel.asObj)) {
          const sp = BuildingModel.asObj(BuildingModel.asObj(p.playerResources).resources).strategy_points;
          if (sp != null) { pf += BuildingModel.num(sp); foundPf = true; }
          // BeniG diretto in guildResources. Chiave normalmente "all_goods_of_age",
          // ma un piccolo numero di edifici (es. famiglia W_MultiAge_FALL21A10/11/12
          // "Golden Crops") usa invece "random_good_of_age" per lo stesso concetto —
          // stesso bug/fix gemello di buildings.py (_extract_production_stats),
          // scoperto luglio 2026 su FALL21A10 (BeniG mancante nonostante il gioco lo
          // mostri). "all_goods_of_age" resta il caso dominante, va provato per primo.
          const grRes = BuildingModel.asObj(p.guildResources).resources;
          const ag = BuildingModel.asObj(grRes).all_goods_of_age ?? BuildingModel.asObj(grRes).random_good_of_age;
          if (ag != null) benig += BuildingModel.num(ag);
          if (BuildingModel.str(p.type) === "random") {
            for (const entry of BuildingModel.asArr(p.products).map(BuildingModel.asObj)) {
              const prod = BuildingModel.asObj(entry.product);
              const drop = BuildingModel.num(entry.dropChance);
              const spR = BuildingModel.asObj(BuildingModel.asObj(prod.playerResources).resources).strategy_points;
              if (spR != null) { pf += BuildingModel.num(spR) * drop; foundPf = true; }
              const grResR = BuildingModel.asObj(prod.guildResources).resources;
              const agR = BuildingModel.asObj(grResR).all_goods_of_age ?? BuildingModel.asObj(grResR).random_good_of_age;
              if (agR != null) benig += BuildingModel.num(agR) * drop;
            }
          }
        }
      }
      if (foundPf || benig !== 0) break;
    }

    // 1b. Fallback entity_levels: ultimo slot di production_values (24h)
    if (!foundPf && benig === 0) {
      const lvl = BuildingModel.asArr(cityEntity.entity_levels).map(BuildingModel.asObj).find(l => BuildingModel.str(l.era) === era);
      if (lvl) {
        const pv = BuildingModel.asArr(lvl.production_values).map(BuildingModel.asObj);
        if (pv.length) {
          const last = pv[pv.length - 1];
          if (BuildingModel.str(last.type) === "strategy_points") { const v = BuildingModel.num(last.value); if (v) { pf = v; foundPf = true; } }
          else if (BuildingModel.str(last.type) === "all_goods_of_age") { const v = BuildingModel.num(last.value); if (v) benig = v; }
        }
      }
    }

    // 2-4. Abilities
    const chainEra = BuildingModel.chainFor(cityEntity, era);
    for (const ability of BuildingModel.asArr(cityEntity.abilities).map(BuildingModel.asObj)) {
      const cls = BuildingModel.str(ability.__class__);
      if (cls === "AddResourcesAbility" || cls === "AddResourcesToGuildTreasuryAbility" || cls === "AddResourcesWhenMotivatedAbility") {
        const addRes = BuildingModel.asObj(ability.additionalResources);
        for (const eraKey of [era, "AllAge"]) {
          const res = BuildingModel.asObj(BuildingModel.asObj(addRes[eraKey]).resources);
          if (BuildingModel.num(res.strategy_points)) { pf += BuildingModel.num(res.strategy_points); foundPf = true; break; }
        }
        if (cls === "AddResourcesToGuildTreasuryAbility" && benig === 0) {
          for (const eraKey of [era, "AllAge"]) {
            const eraRes = BuildingModel.asObj(BuildingModel.asObj(addRes[eraKey]).resources);
            // `or` come nel gemello Python: un all_goods_of_age a 0 lascia il posto a random_good_of_age.
            const ag = BuildingModel.pyOr(eraRes.all_goods_of_age, eraRes.random_good_of_age);
            if (BuildingModel.pyTruthy(ag)) { benig = BuildingModel.num(ag); break; }
          }
        }
      } else if (cls === "RandomChestRewardAbility") {
        const rewards = BuildingModel.asObj(ability.rewards);
        // `rewards.get(era) or rewards.get("AllAge") or (primo valore se rewards else {})` del gemello Python.
        const eraReward = BuildingModel.asObj(BuildingModel.pyOr(
          rewards[era],
          rewards.AllAge,
          Object.keys(rewards).length ? Object.values(rewards)[0] : {},
        ));
        for (const pr of BuildingModel.asArr(eraReward.possible_rewards).map(BuildingModel.asObj)) {
          const reward = BuildingModel.asObj(pr.reward);
          if (BuildingModel.str(reward.subType) === "strategy_points") {
            pf += BuildingModel.num(reward.amount) * BuildingModel.num(pr.drop_chance) / 100;
            foundPf = true;
          }
        }
      } else if (cls === "ChainLinkAbility") {
        const revenue = BuildingModel.asObj(BuildingModel.asObj(ability.bonusGiven).revenue);
        for (const eraKey of [era, "AllAge"]) {
          const res = BuildingModel.asObj(BuildingModel.asObj(revenue[eraKey]).resources);
          if (BuildingModel.num(res.strategy_points)) { pf += BuildingModel.num(res.strategy_points); foundPf = true; }
        }
      }
    }

    // 5. Chain bonuses productions
    for (const bonus of BuildingModel.asArr(BuildingModel.asObj(chainEra.config).bonuses).map(BuildingModel.asObj)) {
      for (const p of BuildingModel.asArr(bonus.productions).map(BuildingModel.asObj)) {
        const sp = BuildingModel.asObj(BuildingModel.asObj(p.playerResources).resources).strategy_points;
        if (sp != null) { pf += BuildingModel.num(sp); foundPf = true; }
        const grResChain = BuildingModel.asObj(p.guildResources).resources;
        const ag = BuildingModel.asObj(grResChain).all_goods_of_age ?? BuildingModel.asObj(grResChain).random_good_of_age;
        if (ag != null) benig += BuildingModel.num(ag);
      }
    }

    // 6. PFB: forge_points_production nei boost (/100)
    let fpb = 0;
    for (const eraKey of [era, "AllAge"]) {
      const boosts = BuildingModel.asArr(BuildingModel.asObj(BuildingModel.asObj(comps[eraKey]).boosts).boosts).map(BuildingModel.asObj);
      for (const boost of boosts) {
        if (BuildingModel.str(boost.type) === "forge_points_production") fpb += BuildingModel.num(boost.value) / 100;
      }
    }

    return { fp: foundPf ? pf : 0, fpb, benig };
  }

  /**
   * Bonus degli edifici "per adiacenza di set" (luglio 2026, es. Piazza Set,
   * Harvest Farm, Butterfly Sanctuary, Horror Circus, Cherry Garden…).
   * Traduzione fedele di _extract_set_adjacency_bonus() in buildings.py: non
   * vivono in available_products/entity_levels come per gli edifici normali —
   * sono dichiarati in abilities[].__class__ == "BonusOnSetAdjacencyAbility",
   * come una lista di bonuses[] (uno per livello di adiacenza raggiunto in
   * game, 1..N vicini dello stesso set), ciascuno con un revenue per era
   * (risorse) e/o un boost per era.
   *
   * Convenzione dell'app (come nel CSV): si sommano i bonus di TUTTI i
   * livelli, non solo l'ultimo — a differenza degli edifici a produzione
   * oraria dove si prende la sola opzione da 24h.
   *
   * Revenue: fp, beni/benip/benis, monete, materiali, medaglie. Boost
   * (novembre 2026): felicità qui; i boost militari li aggiunge extractEraStats
   * (setAdjacencyBoosts), insieme (10/11/2026) alle percentuali
   * coin_production/supply_production/medal_production (monb/matb/medb).
   */
  private static extractSetAdjacencyBonus(cityEntity: CityEntityDefinition, era: string): { beni: number; benip: number; benis: number; fp: number; mon: number; mat: number; med: number; fel: number } {
    let beni = 0, benip = 0, benis = 0, fp = 0, mon = 0, mat = 0, med = 0, fel = 0;
    for (const ability of BuildingModel.asArr(cityEntity.abilities).map(BuildingModel.asObj)) {
      if (BuildingModel.str(ability.__class__) !== "BonusOnSetAdjacencyAbility") continue;
      for (const bonus of BuildingModel.asArr(ability.bonuses).map(BuildingModel.asObj)) {
        const revenue = bonus.revenue;
        if (revenue && typeof revenue === "object" && !Array.isArray(revenue)) { // osservato anche come lista vuota []
          const revenueObj = BuildingModel.asObj(revenue);
          for (const eraKey of [era, "AllAge"]) {
            const res = BuildingModel.asObj(revenueObj[eraKey]);
            const resources = BuildingModel.asObj(res.resources);
            fp += BuildingModel.num(resources.strategy_points);
            mon += BuildingModel.num(resources.money);
            mat += BuildingModel.num(resources.supplies);
            med += BuildingModel.num(resources.medals);
            for (const key of GOODS_KEYS.beni) beni += BuildingModel.num(resources[key]);
            for (const key of GOODS_KEYS.benip) benip += BuildingModel.num(resources[key]);
            for (const key of GOODS_KEYS.benis) benis += BuildingModel.num(resources[key]);
          }
        }
        const b = BuildingModel.setBonusBoost(bonus, era);
        if (b && b.type === "happiness_amount" && b.value) fel += Number(b.value);
      }
    }
    return { beni, benip, benis, fp, mon, mat, med, fel };
  }

  /** Boost (per era) di un livello di bonus di set: quello dell'era, altrimenti
   *  AllAge (lista vuota [] = nessun boost). Gemello di _set_bonus_boost. */
  private static setBonusBoost(bonus: Record<string, unknown>, era: string): BoostHint | null {
    const boost = bonus.boost;
    if (!boost || typeof boost !== "object" || Array.isArray(boost)) return null;
    const bo = boost as Record<string, unknown>;
    const b = BuildingModel.pyOr(bo[era], bo.AllAge);
    return b && typeof b === "object" && !Array.isArray(b) ? b as BoostHint : null;
  }

  /** Boost militari & co. dei bonus di set (tutti i livelli). Gemello di _set_adjacency_boosts. */
  private static setAdjacencyBoosts(cityEntity: CityEntityDefinition, era: string): BoostHint[] {
    const out: BoostHint[] = [];
    for (const ability of BuildingModel.asArr(cityEntity.abilities).map(BuildingModel.asObj)) {
      if (BuildingModel.str(ability.__class__) !== "BonusOnSetAdjacencyAbility") continue;
      for (const bonus of BuildingModel.asArr(ability.bonuses).map(BuildingModel.asObj)) {
        const b = BuildingModel.setBonusBoost(bonus, era);
        if (b && b.value) out.push(b);
      }
    }
    return out;
  }

  /** Monete (mon) e materiali (mat) prodotti giornalmente per l'era data.
   *  Traduzione fedele di extract_mon_mat() in buildings.py (lo script che
   *  genera buildings.csv dal MainParser offline): qui la stessa identica
   *  logica viene applicata ai dati CityEntities del bookmarklet, così CSV e
   *  città importata restano coerenti per costruzione.
   *
   *  1. components (nuovo stile): opzioni non motivate, normalizzate a 24h.
   *     Gestisce type=resources e type=random con dropChance.
   *  2. entity_levels (vecchio stile), solo se la parte 1 non trova nulla:
   *     - ResidentialEntityLevel: produced_money/produced_supplies,
   *       normalizzati a 24h tramite production_time in available_products.
   *     - ProductionEntityLevel: production_values[-1] (slot 24h).
   *  2b. Edifici standard d'era (niente components né entity_levels, es.
   *     R_ModernEra_Residential1, P_IronAge_Butcher): l'opzione più lunga di
   *     available_products, normalizzata a 24h (settembre 2026).
   *  3. AddResourcesWhenMotivatedAbility: supplies/money aggiuntivi da
   *     additionalResources[era] (es. edifici culturali con Mat motivato). */
  private static extractMonMat(cityEntity: CityEntityDefinition, era: string): { mon: number; mat: number } {
    let mon = 0, mat = 0;
    const comps = BuildingModel.asObj(cityEntity.components);

    // 1. components (nuovo stile)
    for (const eraKey of [era, "AllAge"]) {
      const eraData = BuildingModel.asObj(comps[eraKey]);
      const lookup = BuildingModel.asObj(BuildingModel.asObj(eraData.lookup).rewards);
      let options = BuildingModel.prodOptions(cityEntity, eraKey).filter(o => !o.onlyWhenMotivated);
      if (options.length > 1) {
        options = [BuildingModel.maxTimeOption(options)];
      }
      for (const option of options) {
        const mult = 86400 / (BuildingModel.num(option.time) || 86400);
        for (const p of BuildingModel.asArr(option.products).map(BuildingModel.asObj)) {
          const res = BuildingModel.asObj(BuildingModel.asObj(p.playerResources).resources);
          mon += BuildingModel.num(res.money) * mult;
          mat += BuildingModel.num(res.supplies) * mult;
          if (BuildingModel.str(p.type) === "random") {
            for (const sub of BuildingModel.asArr(p.products).map(BuildingModel.asObj)) {
              const drop = BuildingModel.num(sub.dropChance);
              const prod = BuildingModel.asObj(sub.product);
              const sres = BuildingModel.asObj(BuildingModel.asObj(prod.playerResources).resources);
              mon += BuildingModel.num(sres.money) * drop * mult;
              mat += BuildingModel.num(sres.supplies) * drop * mult;
              // genericReward: risolvi il valore tramite lookup dell'era
              if (BuildingModel.str(prod.type) === "genericReward") {
                const rid = BuildingModel.str(BuildingModel.asObj(prod.reward).id);
                const resolved = BuildingModel.asObj(lookup[rid]);
                if (BuildingModel.str(resolved.subType) === "money") mon += BuildingModel.num(resolved.amount) * drop * mult;
                else if (BuildingModel.str(resolved.subType) === "supplies") mat += BuildingModel.num(resolved.amount) * drop * mult;
              }
            }
          }
        }
      }
      if (mon || mat) break;
    }

    // 2. entity_levels (vecchio stile), solo se la parte 1 non ha trovato nulla
    if (!mon && !mat) {
      const availableProducts = BuildingModel.asArr(cityEntity.available_products).map(BuildingModel.asObj);
      const prodTime = availableProducts.map(p => BuildingModel.secondi(cityEntity, p)).find(t => t > 0);
      const mult = 86400 / (prodTime ?? 86400);
      const lvl = BuildingModel.asArr(cityEntity.entity_levels).map(BuildingModel.asObj).find(l => BuildingModel.str(l.era) === era);
      if (lvl) {
        const cls = BuildingModel.str(lvl.__class__);
        if (cls === "ResidentialEntityLevel") {
          mon = BuildingModel.num(lvl.produced_money) * mult;
          mat = BuildingModel.num(lvl.produced_supplies) * mult;
        } else if (cls === "ProductionEntityLevel") {
          const pv = BuildingModel.asArr(lvl.production_values).map(BuildingModel.asObj);
          if (pv.length) {
            const last = pv[pv.length - 1];
            if (BuildingModel.str(last.type) === "money") mon = BuildingModel.num(last.value);
            else if (BuildingModel.str(last.type) === "supplies") mat = BuildingModel.num(last.value);
          }
        }
      }
    }

    // 2b. Edifici standard d'era (schema classico: nessun components né
    // entity_levels, es. residenziali R_<Era>_* e produzione P_<Era>_*): la
    // produzione sta direttamente in available_products, un'opzione per
    // durata. Si prende la più lunga, normalizzata a 24h — stesso criterio
    // dell'ultimo slot di ProductionEntityLevel e della normalizzazione di
    // ResidentialEntityLevel qui sopra. Prima restava 0 (bug corretto
    // settembre 2026, es. Macellaio Mat 790, Palazzina di periferia Mon 7320).
    // Gemello: passo 2b di extract_mon_mat() in buildings.py.
    const hasComponents = Object.keys(comps).length > 0;
    const hasEntityLevels = BuildingModel.asArr(cityEntity.entity_levels).length > 0;
    if (!mon && !mat && !hasComponents && !hasEntityLevels) {
      const timed = BuildingModel.asArr(cityEntity.available_products).map(BuildingModel.asObj)
        .filter(p => BuildingModel.secondi(cityEntity, p));
      if (timed.length) {
        const opt = timed.reduce((a, b) => BuildingModel.secondi(cityEntity, b) > BuildingModel.secondi(cityEntity, a) ? b : a);
        const res = BuildingModel.asObj(BuildingModel.asObj(opt.product).resources);
        const mult = 86400 / BuildingModel.secondi(cityEntity, opt);
        mon = BuildingModel.num(res.money) * mult;
        mat = BuildingModel.num(res.supplies) * mult;
      }
    }

    // 3. AddResourcesWhenMotivatedAbility: supplies/money aggiuntivi. Come nel
    // gemello Python (`if res: ... break`), ci si ferma alla PRIMA era con
    // risorse non vuote, anche se non contiene monete/materiali.
    for (const ability of BuildingModel.asArr(cityEntity.abilities).map(BuildingModel.asObj)) {
      if (BuildingModel.str(ability.__class__) !== "AddResourcesWhenMotivatedAbility") continue;
      const addRes = BuildingModel.asObj(ability.additionalResources);
      for (const eraKey of [era, "AllAge"]) {
        const res = BuildingModel.asObj(BuildingModel.asObj(addRes[eraKey]).resources);
        if (Object.keys(res).length > 0) {
          mon += BuildingModel.num(res.money);
          mat += BuildingModel.num(res.supplies);
          break;
        }
      }
    }

    return { mon, mat };
  }

  /** Medaglie (med) prodotte giornalmente per l'era data. Traduzione fedele
   *  di extract_medals() in buildings.py (colonna Med del CSV), stessa
   *  logica di extractMonMat con "medals" al posto di money/supplies:
   *  1. components: opzioni non motivate, normalizzate a 24h (resources e
   *     random con dropChance, genericReward risolti nel lookup dell'era);
   *  2. entity_levels ProductionEntityLevel: production_values[-1] (slot 24h);
   *  3. AddResourcesWhenMotivatedAbility: medaglie aggiuntive;
   *  4. RandomChestRewardAbility: valore atteso (drop_chance% × amount). */
  private static extractMedals(cityEntity: CityEntityDefinition, era: string): number {
    let med = 0;
    const comps = BuildingModel.asObj(cityEntity.components);

    // 1. components (nuovo stile)
    for (const eraKey of [era, "AllAge"]) {
      const eraData = BuildingModel.asObj(comps[eraKey]);
      const lookup = BuildingModel.asObj(BuildingModel.asObj(eraData.lookup).rewards);
      let options = BuildingModel.prodOptions(cityEntity, eraKey).filter(o => !o.onlyWhenMotivated);
      if (options.length > 1) options = [BuildingModel.maxTimeOption(options)];
      for (const option of options) {
        const mult = 86400 / (BuildingModel.num(option.time) || 86400);
        for (const p of BuildingModel.asArr(option.products).map(BuildingModel.asObj)) {
          med += BuildingModel.num(BuildingModel.asObj(BuildingModel.asObj(p.playerResources).resources).medals) * mult;
          if (BuildingModel.str(p.type) === "random") {
            for (const sub of BuildingModel.asArr(p.products).map(BuildingModel.asObj)) {
              const drop = BuildingModel.num(sub.dropChance);
              const prod = BuildingModel.asObj(sub.product);
              med += BuildingModel.num(BuildingModel.asObj(BuildingModel.asObj(prod.playerResources).resources).medals) * drop * mult;
              if (BuildingModel.str(prod.type) === "genericReward") {
                const resolved = BuildingModel.asObj(lookup[BuildingModel.str(BuildingModel.asObj(prod.reward).id)]);
                if (BuildingModel.str(resolved.subType) === "medals") med += BuildingModel.num(resolved.amount) * drop * mult;
              }
            }
          }
        }
      }
      if (med) break;
    }

    // 2. entity_levels (vecchio stile)
    if (!med) {
      const lvl = BuildingModel.asArr(cityEntity.entity_levels).map(BuildingModel.asObj).find(l => BuildingModel.str(l.era) === era);
      if (lvl && BuildingModel.str(lvl.__class__) === "ProductionEntityLevel") {
        const pv = BuildingModel.asArr(lvl.production_values).map(BuildingModel.asObj);
        const last = pv[pv.length - 1];
        if (last && BuildingModel.str(last.type) === "medals") med = BuildingModel.num(last.value);
      }
    }

    // 3. AddResourcesWhenMotivatedAbility (prima era con risorse non vuote)
    for (const ability of BuildingModel.asArr(cityEntity.abilities).map(BuildingModel.asObj)) {
      if (BuildingModel.str(ability.__class__) !== "AddResourcesWhenMotivatedAbility") continue;
      const addRes = BuildingModel.asObj(ability.additionalResources);
      for (const eraKey of [era, "AllAge"]) {
        const res = BuildingModel.asObj(BuildingModel.asObj(addRes[eraKey]).resources);
        if (Object.keys(res).length > 0) { med += BuildingModel.num(res.medals); break; }
      }
    }

    // 4. RandomChestRewardAbility: valore atteso da baule casuale
    for (const ability of BuildingModel.asArr(cityEntity.abilities).map(BuildingModel.asObj)) {
      if (BuildingModel.str(ability.__class__) !== "RandomChestRewardAbility") continue;
      const rewards = BuildingModel.asObj(ability.rewards);
      const eraRewards = [rewards[era], rewards.AllAge, Object.values(rewards)[0]]
        .map(BuildingModel.asObj).find(r => Object.keys(r).length > 0) ?? {};
      for (const pr of BuildingModel.asArr(eraRewards.possible_rewards).map(BuildingModel.asObj)) {
        const reward = BuildingModel.asObj(pr.reward);
        if (BuildingModel.str(reward.subType) === "medals") med += BuildingModel.num(reward.amount) * BuildingModel.num(pr.drop_chance) / 100;
      }
    }
    return med;
  }

  /** Numero di blueprint per un reward id (BP e BPNE unificati). `era` è
   *  l'era per cui si stanno estraendo le statistiche. */
  private static bpFromRewardId(rid: string, lookup: Record<string, unknown>, era: string): number {
    const rv = BuildingModel.asObj(lookup[rid]);
    const rtype = BuildingModel.str(rv.type);
    if (rtype === "blueprint") return BuildingModel.num(rv.amount);
    if (BP_BOX_AMOUNTS[rid] !== undefined) return BP_BOX_AMOUNTS[rid];
    if (rtype === "chest" && rid.includes("higher_age")) {
      // Il gioco genera questo reward id incorporando il codice dell'era
      // DEL COMPONENTE letto (es. "genb_higher_age_blueprints_chest_BronzeAge6"
      // in components.BronzeAge, "..._StellarAgeDiscovery6" nell'era
      // massima), quindi il codice da cercare è `era`, l'era estratta — mai
      // un codice fisso. Bug corretto settembre 2026: qui c'era FALLBACK_ERA
      // (l'era massima), che matchava solo all'era massima; a ogni altra era
      // i Vigneti autunnali (W_MultiAge_FALL23A9..A12) davano 0 BP in tab
      // Città/Inventario invece di 3/6/10/10. Gemello Python: BOOST_ERA in
      // _bp_from_reward_id() di buildings.py, che è sempre l'era estratta.
      // Escape dei metacaratteri regex: `era` è un codice era di dominio (mai
      // input utente), ma l'escape rende il match robusto anche se un futuro
      // codice era contenesse caratteri speciali, e in più zittisce il falso
      // positivo eslint (nessuna stringa non fidata entra nella regex).
      const escapedEra = era.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // eslint-disable-next-line security/detect-non-literal-regexp -- `era` e' sanitizzato sopra (escape dei metacaratteri), non input esterno.
      const m = rid.match(new RegExp(`${escapedEra}(\\d+)`));
      return m ? parseInt(m[1], 10) : 0;
    }
    return 0;
  }
  private static bpFromProducts(products: Record<string, unknown>[], lookup: Record<string, unknown>, era: string): number {
    let bp = 0;
    for (const p of products) {
      const ptype = BuildingModel.str(p.type);
      if (ptype === "genericReward") {
        bp += BuildingModel.bpFromRewardId(BuildingModel.str(BuildingModel.asObj(p.reward).id), lookup, era);
      } else if (ptype === "random") {
        for (const entry of BuildingModel.asArr(p.products).map(BuildingModel.asObj)) {
          const prod = BuildingModel.asObj(entry.product);
          // dropChance assente = 1.0, come entry.get("dropChance", 1.0) nel gemello Python.
          const chance = entry.dropChance != null ? BuildingModel.num(entry.dropChance) : 1.0;
          if (BuildingModel.str(prod.type) === "genericReward") {
            bp += BuildingModel.bpFromRewardId(BuildingModel.str(BuildingModel.asObj(prod.reward).id), lookup, era) * chance;
          }
        }
      }
    }
    return bp;
  }
  /** BP: blueprint prodotti (BP + BPNE unificati) per l'era data. */
  private static extractBlueprints(cityEntity: CityEntityDefinition, era: string): number {
    const lookup = BuildingModel.eraLookup(cityEntity, era);
    const options = BuildingModel.prodOptions(cityEntity, era);
    if (options.length) {
      const opt = BuildingModel.maxTimeOption(options);
      const bp = BuildingModel.bpFromProducts(BuildingModel.asArr(opt.products).map(BuildingModel.asObj), lookup, era);
      if (bp) return bp;
    }
    // Fallback entity_levels
    const lvl = BuildingModel.asArr(cityEntity.entity_levels).map(BuildingModel.asObj).find(l => BuildingModel.str(l.era) === era);
    if (lvl) {
      const bp = BuildingModel.num(lvl.produced_blueprints_when_motivated);
      if (bp) return bp;
    }
    return 0;
  }

  /** FUR: valore atteso di furfanti prodotti (fissi o pesati per dropChance). */
  private static extractRogues(cityEntity: CityEntityDefinition, era: string): number {
    for (const eraKey of [era, "AllAge"]) {
      const lookup = BuildingModel.eraLookup(cityEntity, eraKey);
      const options = BuildingModel.prodOptions(cityEntity, eraKey);
      if (!options.length) continue;
      const opt = BuildingModel.maxTimeOption(options);
      let fur = 0;
      for (const p of BuildingModel.asArr(opt.products).map(BuildingModel.asObj)) {
        if (BuildingModel.str(p.type) === "unit" && BuildingModel.str(p.unitTypeId) === "rogue") {
          fur += BuildingModel.num(p.amount);
        } else if (BuildingModel.str(p.type) === "random") {
          for (const entry of BuildingModel.asArr(p.products).map(BuildingModel.asObj)) {
            const prod = BuildingModel.asObj(entry.product);
            if (BuildingModel.str(prod.type) === "genericReward") {
              const rv = BuildingModel.asObj(lookup[BuildingModel.str(BuildingModel.asObj(prod.reward).id)]);
              // dropChance assente = 1.0, come entry.get("dropChance", 1.0) nel gemello Python.
              const chance = entry.dropChance != null ? BuildingModel.num(entry.dropChance) : 1.0;
              if (BuildingModel.str(rv.subType) === "rogue") fur += BuildingModel.num(rv.amount) * chance;
            }
          }
        }
      }
      if (fur) return fur;
    }
    return 0;
  }

  /** Mappa {unit_type: amount} per le unità NextEra nell'era precedente. */
  private static buildPrevNextEraKeys(cityEntity: CityEntityDefinition, prevEra: string): Record<string, number> {
    const prevLookup = BuildingModel.eraLookup(cityEntity, prevEra);
    const ne: Record<string, number> = {};
    for (const rid of Object.keys(prevLookup)) {
      const rv = BuildingModel.asObj(prevLookup[rid]);
      if (rid.includes("NextEra") && BuildingModel.str(rv.type) === "unit") {
        const parts = rid.split("#");
        if (parts.length >= 4) {
          const n = parseInt(parts[3], 10);
          if (Number.isFinite(n)) ne[parts[1]] = n;
        }
      }
    }
    return ne;
  }

  /** (TR, TRNE) da una lista di products. Traduzione di _extract_tr_trne_from_products. */
  private static trTrneFromProducts(products: Record<string, unknown>[], lookup: Record<string, unknown>, neByType: Record<string, number>): [number, number] {
    let tr = 0, trne = 0;
    const explicitNeTypes = new Set<string>();

    // Step 1: NextEra espliciti e chest
    for (const p of products) {
      const ptype = BuildingModel.str(p.type);
      if (ptype === "genericReward") {
        const rid = BuildingModel.str(BuildingModel.asObj(p.reward).id);
        if (rid.includes("NextEra")) {
          trne += BuildingModel.num(BuildingModel.asObj(lookup[rid]).amount);
          const parts = rid.split("#");
          if (parts.length >= 2) explicitNeTypes.add(parts[1]);
        } else if (rid.startsWith("genb_random_next_age_unit_chest")) {
          const m = rid.match(/chest(\d+)/); if (m) trne += parseInt(m[1], 10);
        } else if (rid.startsWith("genb_random_current_age_unit_chest")) {
          const m = rid.match(/chest(\d+)/); if (m) tr += parseInt(m[1], 10);
        } else if (/genb_random_unit_chest\d+$/.test(rid)) {
          const m = rid.match(/chest(\d+)/); if (m) tr += parseInt(m[1], 10);
        } else if (rid === "genb_random_unit_chest") {
          tr += 1;
        }
      } else if (ptype === "random") {
        for (const entry of BuildingModel.asArr(p.products).map(BuildingModel.asObj)) {
          const prod = BuildingModel.asObj(entry.product);
          if (BuildingModel.str(prod.type) !== "genericReward") continue;
          const rid = BuildingModel.str(BuildingModel.asObj(prod.reward).id);
          const chance = entry.dropChance != null ? BuildingModel.num(entry.dropChance) : 1.0;
          if (rid.includes("NextEra")) {
            trne += BuildingModel.num(BuildingModel.asObj(lookup[rid]).amount) * chance;
            const parts = rid.split("#");
            if (parts.length >= 2) explicitNeTypes.add(parts[1]);
          } else if (rid.startsWith("genb_random_next_age_unit_chest")) {
            const m = rid.match(/chest(\d+)/); if (m) trne += parseInt(m[1], 10) * chance;
          }
        }
      }
    }

    // Step 2: raccoglie tutte le entry CurrentEra per tipo
    const allCe: Record<string, Array<[number, number]>> = {};
    const pushCe = (type: string, amt: number, chance: number) => {
      (allCe[type] ??= []).push([amt, chance]);
    };
    for (const p of products) {
      const ptype = BuildingModel.str(p.type);
      if (ptype === "genericReward") {
        const rid = BuildingModel.str(BuildingModel.asObj(p.reward).id);
        if (rid.includes("CurrentEra")) {
          const parts = rid.split("#");
          if (parts.length >= 4) { const n = parseInt(parts[3], 10); if (Number.isFinite(n)) pushCe(parts[1], n, 1.0); }
        }
      } else if (ptype === "random") {
        for (const entry of BuildingModel.asArr(p.products).map(BuildingModel.asObj)) {
          const prod = BuildingModel.asObj(entry.product);
          if (BuildingModel.str(prod.type) !== "genericReward") continue;
          const rid = BuildingModel.str(BuildingModel.asObj(prod.reward).id);
          if (rid.includes("CurrentEra")) {
            const parts = rid.split("#");
            if (parts.length >= 4) { const n = parseInt(parts[3], 10); if (Number.isFinite(n)) pushCe(parts[1], n, entry.dropChance != null ? BuildingModel.num(entry.dropChance) : 1.0); }
          }
        }
      }
    }

    // Step 3: classifica ogni CE come TR o TRNE
    for (const unitType of Object.keys(allCe)) {
      const entries = allCe[unitType];
      if (explicitNeTypes.has(unitType)) {
        for (const [amt, chance] of entries) tr += amt * chance;
      } else if (neByType[unitType] === undefined) {
        for (const [amt, chance] of entries) tr += amt * chance;
      } else {
        // refNeAmt: quantita' NE dell'era di riferimento (neByType, derivato
        // da prevEra/era corrente in buildPrevNextEraKeys) — nome storico
        // "titanNeAmt" rinominato (agosto 2026): non e' specifico dell'era
        // Titano, il valore segue qualunque sia l'era di riferimento attuale.
        const refNeAmt = neByType[unitType];
        if (entries.length === 1) {
          const [amt, chance] = entries[0];
          trne += amt * chance;
        } else {
          for (const [amt, chance] of entries) {
            if (amt === refNeAmt) trne += amt * chance;
            else tr += amt * chance;
          }
        }
      }
    }

    return [tr, trne];
  }

  /** (TR, TRNE) per l'era data. prevEra = era immediatamente precedente.
   *
   * Correzione settembre 2026 (verificata in game dall'utente su Neo Voliera
   * Lv.1/2, Giardino del Sidro/Squisito, Giardini di vetro Iride/Ascesa,
   * Meridiana del Sole/Ascesa): quando `era` è l'ULTIMA era del gioco (id
   * massimo in AGES_BY_ID, oggi StellarAgeDiscovery), "truppe della prossima
   * era" non può esistere — il gioco fa collassare quella quota su truppe
   * dell'era corrente. trTrneFromProducts non ha modo di saperlo (si basa
   * solo sui reward CurrentEra/NextEra del building, non su quante ere
   * esistono ancora), quindi qui sommiamo trne dentro tr e azzeriamo trne
   * quando `era` è l'ultima. Confermato generale (non solo per i 2 edifici
   * inizialmente osservati): si applica anche quando trTrneFromProducts
   * aveva già trovato uno split non-zero.
   *
   * ⚠️ NON un gemello 1:1 col Python: extract_tr_trne in buildings.py NON
   * applica questo collasso. Questo metodo serve Città/Inventario, dove
   * `era` è la vera era del giocatore importato — a SAD il collasso riflette
   * il comportamento reale in game. buildings.py genera invece buildings.csv
   * (tab Database) una volta sola, sempre a BOOST_ERA = ultima era, e vuole
   * mostrare la classificazione STRUTTURALE dell'edificio (utile a chi non è
   * ancora a SAD e vuole sapere quali edifici danno truppe prossima era):
   * applicare lì lo stesso collasso cancellerebbe quell'informazione per
   * tutti gli utenti, non solo per chi è già all'ultima era (bug scoperto e
   * corretto lo stesso giorno). Divergenza intenzionale, documentata anche
   * nell'harness di confronto TS↔Python. Vedi DOCUMENTATION.md §13.3bis. */
  private static extractTrTrne(cityEntity: CityEntityDefinition, era: string, prevEra: string): [number, number] {
    const neByType = BuildingModel.buildPrevNextEraKeys(cityEntity, prevEra);
    const eraId = AGE_BY_CODE.get(era)?.id;
    const isLastEra = eraId !== undefined && AGES_BY_ID.size > 0 && eraId === AGES_BY_ID.size - 1;
    for (const eraKey of [era, "AllAge"]) {
      const lookup = BuildingModel.eraLookup(cityEntity, eraKey);
      const options = BuildingModel.prodOptions(cityEntity, eraKey);
      if (!options.length) continue;
      const opt = BuildingModel.maxTimeOption(options);
      let [tr, trne] = BuildingModel.trTrneFromProducts(BuildingModel.asArr(opt.products).map(BuildingModel.asObj), lookup, neByType);
      if (eraKey === era && isLastEra) {
        tr = tr + trne;
        trne = 0;
      }
      if (tr || trne) return [tr, trne];
    }
    // (27/12/2026) Edifici a catena (W_MultiAge_WILD23B2/C2/D2 nella beta): le truppe
    // stanno nei bonus della catena, letti solo se la produzione normale non ne dà.
    const comps = BuildingModel.asObj(cityEntity.components);
    const eraCatena = BuildingModel.pyTruthy(BuildingModel.asObj(comps[era]).chain) ? era : "AllAge";
    const daCatena = BuildingModel.asArr(BuildingModel.asObj(BuildingModel.chainFor(cityEntity, era).config).bonuses).map(BuildingModel.asObj)
      .flatMap(b => BuildingModel.asArr(b.productions).map(BuildingModel.asObj));
    if (daCatena.length) {
      const [tr, trne] = BuildingModel.trTrneFromProducts(daCatena, BuildingModel.eraLookup(cityEntity, eraCatena), neByType);
      if (tr || trne) return isLastEra ? [tr + trne, 0] : [tr, trne];
    }
    // Fallback: RandomUnitOfAgeWhenMotivatedAbility
    for (const ability of BuildingModel.asArr(cityEntity.abilities).map(BuildingModel.asObj)) {
      if (BuildingModel.str(ability.__class__) === "RandomUnitOfAgeWhenMotivatedAbility") {
        const amt = BuildingModel.num(ability.amount);
        if (amt) return [amt, 0];
      }
    }
    return [0, 0];
  }

  /** Frammenti estratti dall'id del reward (fragment#base_id#N o item intero). */
  private static fragmentsFromRewardId(rewardId: string, baseId: string): number {
    // eslint-disable-next-line security/detect-non-literal-regexp -- baseId e' gia' sanitizzato (replace esegue l'escape dei metacaratteri), non input esterno grezzo.
    const m = rewardId.match(new RegExp(`fragment#${baseId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}#(\\d+)`));
    if (m) return parseInt(m[1], 10);
    if (rewardId === baseId) return REQUIRED_FRAGMENTS[baseId] ?? 1;
    return 0;
  }
  /** Valore atteso di frammenti da una lista di products (doppio random incluso). */
  private static expectedFromProducts(products: Record<string, unknown>[], baseId: string): number {
    let total = 0;
    for (const p of products) {
      const ptype = BuildingModel.str(p.type);
      if (ptype === "genericReward") {
        total += BuildingModel.fragmentsFromRewardId(BuildingModel.str(BuildingModel.asObj(p.reward).id), baseId);
      } else if (ptype === "random") {
        for (const entry of BuildingModel.asArr(p.products).map(BuildingModel.asObj)) {
          const prod = BuildingModel.asObj(entry.product);
          if (BuildingModel.str(prod.type) === "genericReward") {
            const frag = BuildingModel.fragmentsFromRewardId(BuildingModel.str(BuildingModel.asObj(prod.reward).id), baseId);
            if (frag) total += frag * BuildingModel.num(entry.dropChance);
          } else if (BuildingModel.str(prod.type) === "random") {
            for (const subEntry of BuildingModel.asArr(prod.products).map(BuildingModel.asObj)) {
              const subProd = BuildingModel.asObj(subEntry.product);
              if (BuildingModel.str(subProd.type) === "genericReward") {
                const frag = BuildingModel.fragmentsFromRewardId(BuildingModel.str(BuildingModel.asObj(subProd.reward).id), baseId);
                if (frag) total += frag * BuildingModel.num(entry.dropChance) * BuildingModel.num(subEntry.dropChance);
              }
            }
          }
        }
      }
    }
    return total;
  }
  /** Valore atteso per una colonna reward (FSP/TPM/TPB/ADM/MOD/RIN/IMM). */
  private static extractReward(cityEntity: CityEntityDefinition, era: string, col: keyof typeof REWARD_IDS): number {
    const baseId = REWARD_IDS[col];
    // 1. Produzione standard (opzione con time massimo)
    for (const eraKey of [era, "AllAge"]) {
      const options = BuildingModel.prodOptions(cityEntity, eraKey);
      if (!options.length) continue;
      const opt = BuildingModel.maxTimeOption(options);
      const products = BuildingModel.asArr(opt.products).map(BuildingModel.asObj);
      if (products.length) {
        const total = BuildingModel.expectedFromProducts(products, baseId);
        if (total) return total;
      }
    }
    // 2. Chain bonuses productions
    const chainEra = BuildingModel.chainFor(cityEntity, era);
    for (const bonus of BuildingModel.asArr(BuildingModel.asObj(chainEra.config).bonuses).map(BuildingModel.asObj)) {
      const products = BuildingModel.asArr(bonus.productions).map(BuildingModel.asObj);
      if (products.length) {
        const total = BuildingModel.expectedFromProducts(products, baseId);
        if (total) return total;
      }
    }
    return 0;
  }

  /** Estrae le statistiche (pop, fel, bonus militari, IQ) di un CityEntity
   *  per una specifica era. Logica riutilizzata sia dai fallback sia
   *  dall'override per era corrente degli edifici CSV. */
  static extractEraStats(cityEntity: CityEntityDefinition, era: string): EraStats {
    // Popolazione — gemello di extract_population() in buildings.py: tre
    // fonti in ordine, vince la PRIMA che ha il dato (anche se vale 0, come
    // il `return` del Python; allineato settembre 2026 — prima un 0 esplicito
    // nei components faceva comunque scattare il fallback su entity_levels).
    let pop = 0;
    let popFound = false;
    // 1. components.{era}/AllAge.staticResources
    for (const eraKey of [era, "AllAge"]) {
      const p = cityEntity.components?.[eraKey]?.staticResources?.resources?.resources?.population;
      if (p != null) { pop = Number(p); popFound = true; break; }
    }
    // 2. entity_levels[era]: presenza della chiave, non truthiness (come `in` nel Python)
    if (!popFound) {
      const eraLevel = (cityEntity.entity_levels || []).find((l) =>
        l?.era === era && ("provided_population" in l || "required_population" in l));
      if (eraLevel) {
        pop = "provided_population" in eraLevel ? Number(eraLevel.provided_population ?? 0) : -Number(eraLevel.required_population ?? 0);
        popFound = true;
      }
    }
    // 3. Edifici standard d'era (schema classico, es. R_ModernEra_Residential1,
    // P_IronAge_Butcher: niente components né entity_levels): popolazione
    // fornita in staticResources.resources.population, popolazione richiesta
    // (col segno meno) in requirements.cost.resources.population. Prima
    // restava 0 (bug corretto settembre 2026: 332 righe del CSV senza Pop/Fel).
    if (!popFound) {
      const staticPop = BuildingModel.num(BuildingModel.asObj(BuildingModel.asObj(cityEntity.staticResources).resources).population);
      const requiredPop = BuildingModel.num(BuildingModel.asObj(BuildingModel.asObj(BuildingModel.asObj(cityEntity.requirements).cost).resources).population);
      if (staticPop) pop = staticPop;
      else if (requiredPop) pop = -requiredPop;
    }

    // Felicità — gemello di extract_happiness() in buildings.py, stessa regola
    // della popolazione (vince la prima fonte che ha il dato).
    let fel = 0;
    let felFound = false;
    for (const eraKey of [era, "AllAge"]) {
      const h = cityEntity.components?.[eraKey]?.happiness;
      if (h?.provided != null) { fel = Number(h.provided); felFound = true; break; }
    }
    if (!felFound) {
      const eraLevel = (cityEntity.entity_levels || []).find((l) => l?.era === era && l.provided_happiness != null);
      if (eraLevel) { fel = Number(eraLevel.provided_happiness); felFound = true; }
    }
    // 3. Edifici standard d'era: provided_happiness a livello radice
    // (culturali A_, decorazioni D_, alcune produzioni P_ — anche negativa).
    if (!felFound) {
      const rootFel = BuildingModel.num(cityEntity.provided_happiness);
      if (rootFel) fel = rootFel;
    }

    // Bonus
    const general: [number, number, number, number] = [0, 0, 0, 0];
    const gbg: [number, number, number, number] = [0, 0, 0, 0];
    const sped: [number, number, number, number] = [0, 0, 0, 0];
    const iq: [number, number, number, number] = [0, 0, 0, 0];
    let iqMonB = 0, iqMatB = 0, iqMon = 0, iqMat = 0;
    let monb = 0, matb = 0, medb = 0;
    let iqBeni = 0, iqTruppe = 0, iqAzioni = 0, iqCap = 0;

    const allBoosts: BoostHint[] = [];
    [era, "AllAge"].forEach(eraKey => {
      const b = cityEntity.components?.[eraKey]?.boosts?.boosts;
      if (Array.isArray(b)) allBoosts.push(...b);
    });
    (cityEntity.abilities || []).forEach((a) => {
      if (a?.__class__ === "ChainLinkAbility") {
        // Oggetto (per era) o lista, come nel gemello Python (`.values()` se
        // dict, altrimenti la lista così com'è).
        const bd: unknown = a?.bonusGiven?.boost;
        if (Array.isArray(bd)) allBoosts.push(...(bd as BoostHint[]));
        else if (bd && typeof bd === "object") allBoosts.push(...Object.values(bd as Record<string, BoostHint>));
      } else if (a?.__class__ === "BoostAbility") {
        (a.boostHints || []).forEach((h) => {
          // `era_map.get(era) or era_map.get("AllAge")` + `if boost and boost.get("value")` del gemello Python.
          const b = BuildingModel.pyOr(h?.boostHintEraMap?.[era], h?.boostHintEraMap?.AllAge) as BoostHint | undefined;
          if (BuildingModel.pyTruthy(b) && BuildingModel.pyTruthy(b?.value)) allBoosts.push(b as BoostHint);
        });
      }
    });
    // Boost dei bonus di set (tutti i livelli), come extract_boosts del gemello Python
    allBoosts.push(...BuildingModel.setAdjacencyBoosts(cityEntity, era));
    const chain = BuildingModel.chainFor(cityEntity, era);
    BuildingModel.asArr(BuildingModel.asObj(chain.config).bonuses).map(BuildingModel.asObj).forEach((bn) => {
      if (Array.isArray(bn.boosts)) allBoosts.push(...(bn.boosts as BoostHint[]));
    });

    allBoosts.forEach(boost => {
      const type = boost?.type, target = boost?.targetedFeature, val = Number(boost?.value ?? 0);
      if (!type || !target || val === 0) return;
      // Solo coppia (tipo, modalità) esatta, come BOOST_MAP.get((type, target))
      // nel gemello Python: una modalità sconosciuta viene ignorata. Prima
      // ripiegava su "all" e la contava nei bonus GENERALI (divergenza latente
      // allineata settembre 2026: sarebbe scattata alla prima nuova modalità
      // introdotta da Inno). hasOwn: mai chiavi ereditate dal prototipo.
      const byTarget = Object.hasOwn(BOOST_MAP, type) ? BOOST_MAP[type] : undefined;
      const cols = byTarget && Object.hasOwn(byTarget, target) ? byTarget[target] : undefined;
      if (cols) cols.forEach(col => {
        if (col === "GenAtk_A") general[0] += val; else if (col === "GenDef_A") general[1] += val; else if (col === "GenAtk_D") general[2] += val; else if (col === "GenDef_D") general[3] += val;
        else if (col === "CampiAtk_A") gbg[0] += val; else if (col === "CampiDef_A") gbg[1] += val; else if (col === "CampiAtk_D") gbg[2] += val; else if (col === "CampiDef_D") gbg[3] += val;
        else if (col === "SpedAtk_A") sped[0] += val; else if (col === "SpedDef_A") sped[1] += val; else if (col === "SpedAtk_D") sped[2] += val; else if (col === "SpedDef_D") sped[3] += val;
        else if (col === "IQAtk_A") iq[0] += val; else if (col === "IQDef_A") iq[1] += val; else if (col === "IQAtk_D") iq[2] += val; else if (col === "IQDef_D") iq[3] += val;
        else if (col === "IQmonB") iqMonB += val / 100; else if (col === "IQmatB") iqMatB += val / 100; else if (col === "IQmon") iqMon += val; else if (col === "IQmat") iqMat += val;
        else if (col === "IQBeni") iqBeni += val; else if (col === "IQTruppe") iqTruppe += val; else if (col === "IQAzioni") iqAzioni += val; else if (col === "IQCap") iqCap += val;
        else if (col === "MonB") monb += val / 100; else if (col === "MatB") matb += val / 100; else if (col === "MedB") medb += val / 100;
      });
    });

    const goods = BuildingModel.extractGoods(cityEntity, era);
    const prod = BuildingModel.extractProduction(cityEntity, era);
    const monMat = BuildingModel.extractMonMat(cityEntity, era);
    const bp = BuildingModel.extractBlueprints(cityEntity, era);
    const fur = BuildingModel.extractRogues(cityEntity, era);
    // Edifici "bonus per adiacenza di set" (L_*, es. Piazza/Harvest Farm/
    // Butterfly Sanctuary/Horror Circus): sommare il bonus di TUTTI i
    // livelli di adiacenza a Beni/BeniP/BeniS/FP già calcolati sopra (che
    // per questi edifici sono 0 perché non hanno available_products/
    // entity_levels normali). Vedi extractSetAdjacencyBonus().
    const adjBonus = BuildingModel.extractSetAdjacencyBonus(cityEntity, era);
    // Era precedente (per la classificazione TR vs TRNE): era con id
    // immediatamente inferiore. Se `era` non è in AGES o è la prima (id 0),
    // prevEra resta "" e buildPrevNextEraKeys non troverà nulla (ok).
    const eraId = AGE_BY_CODE.get(era)?.id ?? -1;
    const prevEra = eraId > 0 ? (AGES_BY_ID.get(eraId - 1)?.age ?? "") : "";
    const [tr, trne] = BuildingModel.extractTrTrne(cityEntity, era, prevEra);

    const stats: EraStats = {
      pop, fel: fel + adjBonus.fel, general, gbg, sped, iq, iqMonB, iqMatB, iqMon, iqMat, iqBeni, iqTruppe, iqAzioni, iqCap,
      bp, fp: prod.fp + adjBonus.fp, fpb: prod.fpb, med: BuildingModel.extractMedals(cityEntity, era) + adjBonus.med, fur, tr, trne,
      beni: goods.beni + adjBonus.beni, benip: goods.benip + adjBonus.benip, benis: goods.benis + adjBonus.benis, benisp: goods.benisp, benispb: goods.benispb, benib: goods.benib, benig: prod.benig,
      // (le parti valgono solo senza bonus di adiacenza: con quello il pannello usa il totale)
      ...(goods.parti.length && !adjBonus.beni && !adjBonus.benip && !adjBonus.benis ? { beniParti: goods.parti } : {}),
      mon: monMat.mon + adjBonus.mon, mat: monMat.mat + adjBonus.mat,
      monb: arrot6(monb), matb: arrot6(matb), medb: arrot6(medb),
      fsp: BuildingModel.extractReward(cityEntity, era, "fsp"),
      tpm: BuildingModel.extractReward(cityEntity, era, "tpm"),
      tpb: BuildingModel.extractReward(cityEntity, era, "tpb"),
      adm: BuildingModel.extractReward(cityEntity, era, "adm"),
      mod: BuildingModel.extractReward(cityEntity, era, "mod"),
      rin: BuildingModel.extractReward(cityEntity, era, "rin"),
      imm: BuildingModel.extractReward(cityEntity, era, "imm"),
    };
    // Override manuali (gemello di MANUAL_OVERRIDES in buildings.py), applicati
    // per ultimi come nel main() del Python. Vedi MANUAL_OVERRIDES.
    const overrides = MANUAL_OVERRIDES.get(String(cityEntity.id ?? ""));
    return overrides ? { ...stats, ...overrides } : stats;
  }

  /** Crea un Building da un CityEntity grezzo (Fallback).
   *  I bonus, popolazione e felicità vengono letti dall'era specificata
   *  (CURRENT_ERA per gli edifici della città importata). */
  static fromCityEntity(entityId: string, cityEntity: CityEntityDefinition, era: string, italianNames: Map<string, string>): Building {
    const displayName = cityEntity.name ?? italianNames.get(entityId) ?? entityId;
    const [width, length] = BuildingModel.getCityEntitySize(cityEntity);
    // Nel JSON del gioco x/y risultano invertiti rispetto alla convenzione usata in tabella.
    const size = `${length}x${width}`;
    const area = width * length;

    const stats = BuildingModel.extractEraStats(cityEntity, era || FALLBACK_ERA);

    // Colonne "di catalogo" che per gli edifici del CSV arrivano dal Python
    // (settembre 2026: prima i fallback le lasciavano vuote, quindi niente
    // badge limitato/NoRush/auto-aging e niente slot alleato). Gemelli, tutti
    // su components.AllAge: _calc_time() (limited.config.expireTime, in
    // giorni), extract_flags() (flags.flags, bitmask intero) ed
    // extract_ally_type() (ally.rooms[].allyType, un carattere per slot).
    const allAge = BuildingModel.asObj(BuildingModel.asObj(cityEntity.components).AllAge);
    const expireTime = BuildingModel.asObj(BuildingModel.asObj(allAge.limited).config).expireTime;
    const time = expireTime != null ? BuildingModel.num(expireTime) / 86400 : 0;
    const rawFlags = BuildingModel.asObj(allAge.flags).flags;
    const flags = rawFlags != null && Number.isFinite(Number(rawFlags)) ? Number(rawFlags) : undefined;
    const allyType = BuildingModel.asArr(BuildingModel.asObj(allAge.ally).rooms)
      .map((room) => ALLY_TYPE_CODE.get(BuildingModel.str(BuildingModel.asObj(room).allyType)) ?? "")
      .join("");

    return {
      ...BuildingModel.createBaseBuilding(`fallback-${entityId}`, displayName),
      size, area,
      road: BuildingModel.computeRoad(cityEntity), roadLvl: BuildingModel.requiredRoadLevel(cityEntity),
      time, allyType, ally: allyType.length,
      ...(flags !== undefined ? { flags } : {}),
      pop: stats.pop, fel: stats.fel,
      general: stats.general, gbg: stats.gbg, sped: stats.sped, iq: stats.iq,
      iqMonB: stats.iqMonB, iqMatB: stats.iqMatB, iqMon: stats.iqMon, iqMat: stats.iqMat,
      iqBeni: stats.iqBeni, iqTruppe: stats.iqTruppe, iqAzioni: stats.iqAzioni, iqCap: stats.iqCap,
      // Produzioni estratte da CityEntities per l'era corrente: ora abbiamo
      // davvero tutti i dati, quindi niente più "?" per questi edifici.
      bp: stats.bp, fp: stats.fp, fpb: stats.fpb, med: stats.med, fur: stats.fur, tr: stats.tr, trne: stats.trne,
      beni: stats.beni, benip: stats.benip, benis: stats.benis, benisp: stats.benisp, benispb: stats.benispb, benib: stats.benib, benig: stats.benig,
      mon: stats.mon, mat: stats.mat, monb: stats.monb, matb: stats.matb, medb: stats.medb,
      fsp: stats.fsp, tpm: stats.tpm, tpb: stats.tpb, adm: stats.adm, mod: stats.mod, rin: stats.rin, imm: stats.imm,
      cityEntityId: entityId,
      isGreatBuilding: isGreatBuildingId(entityId),
      // isInactive resta false DELIBERATAMENTE, senza chiamare
      // isInactiveBuildingId(entityId): questo factory crea fallback solo per
      // entità ASSENTI dal CSV, mentre gli edifici "inattivi" (W_*Decoration)
      // sono per definizione edifici normali del catalogo, censiti nel CSV con
      // le loro statistiche — quindi non passano mai di qui. Se un giorno Inno
      // producesse un W_*Decoration non ancora nel CSV, apparirebbe come
      // fallback normale (senza il colore viola "inattivo") finché il CSV non
      // viene aggiornato: degradazione accettabile, non un bug.
      isInactive: false,
      // isFallback resta false: i dati produzione sono completi (estratti da
      // CityEntities), quindi le celle non devono mostrare "?". isUnresolved
      // (badge UNKNOWN) era già gestito separatamente e qui non si applica.
      isFallback: false,
      isMilitary: isMilitaryBuildingId(entityId),
      isGoods: isGoodsFactoryId(entityId)
    };
  }
}
