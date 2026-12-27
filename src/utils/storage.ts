import * as pako from "pako";
import type { InventoryStore } from "../data/inventory";
import type { ImportedAlly } from "../data/allies";
import type { CityStore } from "../data/cityStore";

/** Città salvata (2.0: ex "profilo"; tipo, id del giocatore e mondo sono facoltativi, vedi
 *  data/citta.ts). `avatar` = URL dell'avatar del giocatore,
 *  copiato qui all'import per mostrarlo nell'elenco delle città senza aprire
 *  lo slot (compresso) della città. */
export type Profile = { id: string; name: string; tipo?: "mia" | "visitata"; playerId?: number; mondo?: string; avatar?: string;
  /** 2.0: città "ridotta" importata da un file JSON (data/cittaDaJson.ts). */
  origine?: "json";
  /** 27/11/2026: città da JSON importata COMPLETA (con inventario e alleati: data/esportaCitta.ts). */
  completa?: true;
  /** 2.005: nome scelto dall'utente (doppio clic sul selettore): i reimport non lo cambiano. */
  nomeUtente?: true };

// Versione del formato di storage. Incrementarla (key rotation) invalida
// automaticamente tutte le chiavi delle versioni precedenti: i dati vecchi
// non vengono più letti e vengono ripuliti da cleanupOrphanedKeys().
const STORAGE_FORMAT_VERSION = 2;
const V = `v${STORAGE_FORMAT_VERSION}`;
/** Suffisso di versione delle chiavi ("v2"): serve al backup (utils/backup.ts). */
export const VERSIONE_STORAGE = V;

/** Le due preferenze salvate fuori dal prefisso foe_ (nate così, restano così):
 *  il backup le aggiunge a mano (utils/backup.ts). */
export const TEMA_KEY = "foe2-tema";
export const POTENZA_PLANNER_KEY = "foe-planner-potenza";

/** Chiave globale con il suffisso di versione: SENZA il suffisso cleanupOrphanedKeys la
 *  cancella a ogni avvio (successo il 25/11/2026 alle chiavi del ponte e degli insediamenti). */
export function chiaveGlobale(...parti: string[]): string {
  return `foe_global_${parti.join("_")}_${V}`;
}

export const PROFILES_KEY = `foe_global_profiles_${V}`;
export const ACTIVE_PROFILE_KEY = `foe_global_active_profile_${V}`;
export const DEFENSE_KEY = `foe_global_defense_${V}`;
export const SPED_ENABLED_KEY = `foe_global_spedizioni_enabled_${V}`;
export const SPED_ATTACK_KEY = `foe_global_spedizioni_attack_${V}`;
export const SIGMA_KEY = `foe_global_sigma_enabled_${V}`;
/** (04/12/2026) Planner › "Cosa cambia con queste modifiche": interruttore Somma % (acceso di base). */
export const PLANNER_SOMME_KEY = `foe_global_planner_delta_somme_${V}`;
/** (04/12/2026) Massimizza › lucchetti sui beni delle ere passate: id delle ere bloccate (array JSON). */
export const MM_ERE_BLOCCATE_KEY = `foe_global_mm_ere_bloccate_${V}`;
/** (05/12/2026) Massimizza › gli altri parametri del pannello (Libera/Tieni/Aumenta, protezioni, interruttori,
 *  modifiche massime) in un oggetto JSON. */
export const MM_PARAMETRI_KEY = `foe_global_mm_parametri_${V}`;
/** (05/12/2026) Massimizza › uso dei TPS (per i PF, per i beni…). */
export const MM_USO_TPS_KEY = `foe_global_mm_uso_tps_${V}`;
/** (14/12/2026) Modifica & Massimizza › lucchetti sugli edifici della città (entityId, array JSON): MASSIMIZZA
 *  non li toglie e i pulsanti − sono spenti. */
export const MM_LUCCHETTI_KEY = `foe_global_mm_lucchetti_${V}`;
/** (18/11/2026) "Somma beni": Beni + BeniP + BeniS in un'unica colonna. */
export const SOMMA_BENI_KEY = `foe_global_somma_beni_${V}`;
/** (26/11/2026) Tabelle alleati › Visualizza: colonne % militari e Produzioni (di base mostrate). */
export const ALLEATI_MIL_KEY = `foe_global_alleati_col_mil_${V}`;
export const ALLEATI_PROD_KEY = `foe_global_alleati_col_prod_${V}`;
export const POP_COLUMN_KEY = `foe_global_show_pop_column_${V}`;
/** (10/11/2026) Tipo di efficienza della colonna EFF: mil | beni | pf | benig. */
export const TIPO_EFF_KEY = `foe_global_tipo_eff_${V}`;
export const FEL_COLUMN_KEY = `foe_global_show_fel_column_${V}`;
/** Città / Inventario: valori militari ed efficienza con i bonus moltiplicativi dei GE. */
export const BONUS_GE_KEY = `foe_global_gb_multipliers_in_table_${V}`;
export const IQ_PROD_COLUMNS_KEY = `foe_global_show_iq_prod_columns_${V}`;
export const PROD_COLUMNS_KEY = `foe_global_show_prod_columns_${V}`;
// 2.0: colonne Spedizioni della tabella edifici (Visualizza), separate dal peso.
export const SPED_COLUMNS_KEY = `foe_global_show_sped_columns_${V}`;
export const SHOW_CITY_MAP_KEY = `foe_global_show_city_map_${V}`;
// Lingua della GUI (etichette/tooltip statici, vedi data/ui-strings.ts).
// Diversa da gameLang: quella è rilevata dal payload importato, questa è una
// scelta esplicita dell'utente, indipendente dal profilo attivo.
export const UI_LANG_KEY = `foe_global_ui_lang_${V}`;

/** Slot di dati per profilo. `resources` (ottobre 2026) = magazzino risorse
 *  importato dalla bacchetta v6; assente per i profili importati prima.
 *  `insediamento` (29/11/2026) = l'insediamento della città (data/insediamentoCitta.ts). */
export type ProfileSlot = "city" | "inventory" | "allies" | "resources" | "insediamento";
export const PROFILE_SLOTS: readonly ProfileSlot[] = ["city", "inventory", "allies", "resources", "insediamento"];

export function profileStorageKey(profileId: string, slot: ProfileSlot): string {
  return `foe_p_${profileId}_${slot}_${V}`;
}

/** Città e versione di una chiave di profileStorageKey; null per le altre chiavi. */
export function cittaDellaChiave(key: string): { id: string; versione: string } | null {
  if (!key.startsWith("foe_p_")) return null;
  const parti = key.slice("foe_p_".length).split("_");
  const versione = parti.pop() ?? "", slot = parti.pop();
  return parti.length > 0 && PROFILE_SLOTS.some(s => s === slot) ? { id: parti.join("_"), versione } : null;
}

/** Limite del localStorage per sito in Chrome, in caratteri (chiavi + valori):
 *  5 MiB = 5.242.880, misurato dall'utente il 19/11/2026 (1,54 M usati + 3,7 M liberi). */
export const LIMITE_STORAGE = 5_242_880;

/** Spazio occupato nel localStorage (caratteri di chiavi e valori): totale e per
 *  città (somma dei suoi slot). Per la barra in fondo al selettore delle città. */
export function occupazioneStorage(): { totale: number; perCitta: Map<string, number> } {
  const perCitta = new Map<string, number>();
  let totale = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k === null) continue;
      const n = k.length + (localStorage.getItem(k)?.length ?? 0);
      totale += n;
      const c = cittaDellaChiave(k);
      if (c) perCitta.set(c.id, (perCitta.get(c.id) ?? 0) + n);
    }
  } catch { /* storage non disponibile */ }
  return { totale, perCitta };
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const len = bytes.byteLength;
  // `i` è vincolato da `i < len` nel for: sempre in range.
  for (let i = 0; i < len; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

function isCompressedKey(key: string): boolean {
  return key.startsWith("foe_p_");
}

/**
 * Tetto alla dimensione DECOMPRESSA di un blob profilo.
 *
 * ⚠️ Difesa contro le "bombe di decompressione": i blob `foe_p_*` sono
 * gzip+base64 e possono arrivare da un file di import condiviso da terzi (vedi
 * mergeImportedProfiles). Il gzip raggiunge facilmente rapporti di 700:1 —
 * misurato: 253 KB nel file di import producevano 200 MB in memoria. Peggio, il
 * blob viene PERSISTITO: senza limite l'esplosione si ripeteva a ogni
 * caricamento successivo, rendendo l'app inutilizzabile finché l'utente non
 * svuotava lo storage a mano.
 *
 * 32 MB è abbondante per una città reale (i dati veri stanno in poche centinaia
 * di KB decompressi) e blocca comunque qualunque bomba pratica.
 */
const MAX_DECOMPRESSED_BYTES = 32 * 1024 * 1024;

/**
 * L'input viene spinto nel decompressore a FETTE, controllando l'output dopo
 * ognuna: è ciò che rende il limite efficace in memoria e non solo formale.
 * Con un unico `push` di tutto il buffer, pako decomprime comunque l'intero
 * contenuto prima che il controllo possa scattare (misurato: 400 MB allocati
 * lo stesso). A fette da 16 KB l'interruzione avviene in ~70ms senza crescita
 * di heap misurabile.
 */
const INFLATE_SLICE_BYTES = 16 * 1024;

function inflateWithLimit(bytes: Uint8Array): string {
  const inflator = new pako.Inflate();
  const chunks: Uint8Array[] = [];
  let total = 0;
  // `Inflate` (a differenza della funzione pako.inflate) emette Uint8Array:
  // il limite è quindi in BYTE, e la conversione a stringa avviene alla fine,
  // una volta sola, solo se il totale è rientrato nel tetto.
  inflator.onData = (chunk: Uint8Array) => {
    chunks.push(chunk);
    total += chunk.length;
  };

  for (let offset = 0; offset < bytes.length; offset += INFLATE_SLICE_BYTES) {
    const end = Math.min(offset + INFLATE_SLICE_BYTES, bytes.length);
    inflator.push(bytes.subarray(offset, end), end >= bytes.length);
    if (total > MAX_DECOMPRESSED_BYTES) {
      throw new Error("DECOMPRESSED_TOO_LARGE");
    }
    if (inflator.err) throw new Error("INFLATE_ERROR");
  }
  if (inflator.err) throw new Error("INFLATE_ERROR");

  const merged = new Uint8Array(total);
  let position = 0;
  for (const chunk of chunks) {
    merged.set(chunk, position);
    position += chunk.length;
  }
  return new TextDecoder().decode(merged);
}

export function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    if (isCompressedKey(key)) {
      const binary = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
      return JSON.parse(inflateWithLimit(binary)) as T;
    }
    return JSON.parse(raw) as T;
  } catch (err) {
    // Diagnostica in inglese (non testo per l'utente): senza questo log, un
    // blob rifiutato perché troppo grande sarebbe indistinguibile da un
    // profilo semplicemente vuoto.
    if (err instanceof Error && err.message === "DECOMPRESSED_TOO_LARGE") {
      console.warn(`[FOE] refused to decompress "${key}": exceeds ${MAX_DECOMPRESSED_BYTES} bytes (possible decompression bomb)`);
    }
    return fallback;
  }
}

export function writeStoredJson(key: string, value: unknown): boolean {
  try {
    const json = JSON.stringify(value);
    if (isCompressedKey(key)) {
      const compressed = pako.deflate(json);
      localStorage.setItem(key, uint8ToBase64(compressed));
    } else {
      localStorage.setItem(key, json);
    }
    return true;
  } catch (err) {
    // Non rilanciamo (il chiamante non sempre può gestirlo), ma logghiamo e
    // restituiamo false: tipicamente QuotaExceededError quando il localStorage
    // è pieno. I chiamanti che devono reagire a un salvataggio fallito (es.
    // mergeImportedProfiles con failedKeys) controllano il valore di ritorno;
    // gli altri possono ignorarlo. Senza il log, un salvataggio fallito
    // sarebbe del tutto invisibile in debug.
    // Messaggio in inglese: diagnostica interna, non testo per l'utente.
    console.warn(`[FOE] writeStoredJson failed for key "${key}":`, err);
    return false;
  }
}

/** Scrive un valore semplice (preferenze). Con la memoria piena o bloccata non interrompe chi la
 *  chiama: la scelta vale fino alla ricarica (27/12/2026). */
export function scriviStorage(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* resta solo per questa sessione */ }
}

export function clearStoredJson(key: string) {
  try {
    localStorage.removeItem(key);
  } catch { /* ignorato: pulizia best-effort */ }
}

export function reviveMap<V>(entries: unknown): Map<string, V> {
  return new Map<string, V>(Array.isArray(entries) ? entries as Array<[string, V]> : []);
}

export function reviveSet(values: unknown): Set<string> {
  return new Set<string>(Array.isArray(values) ? values as string[] : []);
}

export function initCityStore(profileId: string): CityStore | null {
  return readStoredJson<CityStore | null>(profileStorageKey(profileId, "city"), null);
}

export function initInventoryStore(profileId: string): InventoryStore | null {
  return readStoredJson<InventoryStore | null>(profileStorageKey(profileId, "inventory"), null);
}

export function initAlliesStore(profileId: string): ImportedAlly[] {
  return readStoredJson<ImportedAlly[]>(profileStorageKey(profileId, "allies"), []);
}

/**
 * Verifica se nel localStorage sono presenti dati di versioni precedenti dell'app.
 * Utile per avvisare l'utente prima di una pulizia automatica distruttiva.
 */
export function isStorageOutdated(): boolean {
  if (STORAGE_FORMAT_VERSION <= 1) return false;
  // Controlla se esiste la chiave profili di una qualsiasi versione precedente
  for (let v = 1; v < STORAGE_FORMAT_VERSION; v++) {
    if (localStorage.getItem(`foe_global_profiles_v${v}`) !== null) return true;
  }
  return false;
}

/**
 * Chiavi globali RITIRATE: erano scritte da versioni precedenti dell'app con il
 * suffisso della versione di storage CORRENTE, quindi cleanupOrphanedKeys() le
 * considererebbe valide e le lascerebbe lì per sempre. Vanno quindi rimosse
 * esplicitamente, una volta sola, al primo avvio dopo l'aggiornamento.
 *
 * - hide_no_rush / hide_era_mutable (agosto 2026): i due filtri "nascondi 🚫" e
 *   "nascondi ^" non sono più persistenti. Ripartono spenti a ogni caricamento:
 *   sono filtri che RIMUOVONO righe dalla tabella, e ritrovarli attivi da una
 *   sessione precedente faceva sembrare mancanti degli edifici che invece
 *   c'erano — vedi la loro dichiarazione in App.tsx.
 */
const RETIRED_GLOBAL_KEYS = [
  `foe_global_hide_no_rush_${V}`,
  `foe_global_hide_era_mutable_${V}`,
  // Soglia di vendita del consigliere alleati: rimossa (ottobre 2026).
  `foe_global_ally_advisor_mode_${V}`,
  // Pannello matrice separato: unificato nel consigliere (ottobre 2026).
  `foe_global_ally_matrix_open_${V}`,
];

/** L'elenco delle città salvato. `integro` false = manca, non si legge o ha voci non valide. */
function leggiElenco(): { citta: Profile[]; integro: boolean } {
  const letto = readStoredJson<unknown>(PROFILES_KEY, null);
  if (!Array.isArray(letto)) return { citta: [], integro: false };
  const citta = (letto as Array<Partial<Profile> | null>).filter((p): p is Profile => !!p && typeof p.id === "string" && typeof p.name === "string");
  return { citta, integro: citta.length === letto.length };
}

/** L'elenco delle città salvato, null se manca o è rovinato (chi lo cambia usa allora il suo). */
export function elencoSalvato(): Profile[] | null {
  const { citta, integro } = leggiElenco();
  return integro ? citta : null;
}

/** (27/12/2026) Elenco delle città mancante o rovinato, ma con i dati ancora presenti: lo si
 *  ricostruisce dalle chiavi. Nome, mondo e avatar stavano solo lì: `nome` dà quello provvisorio
 *  (n = posizione). Prima l'elenco valeva come vuoto e la pulizia cancellava tutte le città. */
export function recuperaElenco(nome: (n: number) => string): void {
  const { citta, integro } = leggiElenco();
  if (integro) return;
  const ids = new Set<string>();
  for (let i = 0; i < localStorage.length; i++) {
    const c = cittaDellaChiave(localStorage.key(i) ?? "");
    if (c && c.versione === V && !citta.some(p => p.id === c.id)) ids.add(c.id);
  }
  if (ids.size === 0 && localStorage.getItem(PROFILES_KEY) === null) return;   // prima visita
  for (const id of [...ids].sort()) citta.push({ id, name: nome(citta.length + 1) });
  console.warn(`[FOE] city list missing or damaged: rebuilt, ${ids.size} cities recovered`);
  writeStoredJson(PROFILES_KEY, citta);
}

export function cleanupOrphanedKeys() {
  const { citta, integro } = leggiElenco();
  const validProfileKeys = new Set<string>();
  citta.forEach(p => {
    for (const slot of PROFILE_SLOTS) validProfileKeys.add(profileStorageKey(p.id, slot));
  });

  const toRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith("foe_")) continue;

    // Ritirate: hanno il suffisso della versione corrente ma non sono più usate
    // dall'app, quindi il controllo generico qui sotto le terrebbe in vita.
    if (RETIRED_GLOBAL_KEYS.includes(key)) {
      toRemove.push(key);
      continue;
    }

    // Proclama come "globale valida" solo se appartiene alla versione corrente
    const isGlobalCurrentVersion = key.startsWith("foe_global_") && key.endsWith(`_${V}`);
    const isValidProfileCurrentVersion = key.startsWith("foe_p_")
      // senza un elenco affidabile non si sa quali città siano orfane: non si toccano
      && (validProfileKeys.has(key) || (!integro && cittaDellaChiave(key)?.versione === V));

    if (!isGlobalCurrentVersion && !isValidProfileCurrentVersion) {
      toRemove.push(key);
    }
  }
  toRemove.forEach(k => localStorage.removeItem(k));
  if (toRemove.length > 0) {
    console.info(`[FOE] localStorage cleanup: removed ${toRemove.length} orphaned or previous-version keys`, toRemove);
  }
}

export function loadProfiles(): Profile[] {
  return leggiElenco().citta;
}

export function getActiveProfileId(profiles: Profile[]): string {
  if (profiles.length === 0) return "";
  const saved = localStorage.getItem(ACTIVE_PROFILE_KEY);
  if (saved && profiles.find(p => p.id === saved)) return saved;
  // `profiles.length === 0` gestito dal return anticipato sopra.
  return profiles[0]!.id;
}

