import type { Scadenza } from "../utils/scadenze";
import type { Building } from "./buildings";
import type { CityMapEntry, UnlockedArea } from "./bookmarklet";
import type { CityMapBuilding, CityMapBounds } from "./cityMap";
import type { EraStats, GreatBuilding } from "../models/BuildingModel";

/**
 * Forma serializzata dei dati città salvati nel localStorage del profilo.
 *
 * Tutti i campi Map<K, V> sono serializzati come Array<[K, V]> per
 * compatibilità con JSON; i Set sono serializzati come Array<T>.
 * Il restore avviene tramite reviveMap / reviveSet in App.tsx.
 *
 * Nota architetturale: questa interfaccia importa tipi di dominio
 * (EraStats, GreatBuilding) da models/ per mantenere i tipi vicini
 * alla loro logica di estrazione (BuildingModel.extractEraStats e
 * BuildingModel.fromGreatBuilding). È una dipendenza data/ → models/
 * documentata: il file cityStore.ts è un descrittore di forma
 * persistente, non un processore di dati, quindi la violazione della
 * convenzione "data/ non dipende da models/" è localizzata e accettabile.
 *
 * ⚠️ CONTRATTO DI EVOLUZIONE (stesso schema di CityMapBuilding in cityMap.ts):
 *  - la SCRITTURA è verificata strutturalmente: il letterale in
 *    handleImportCityMap (App.tsx) usa `satisfies CityStore` — un campo
 *    dimenticato non compila. Mantenere quel `satisfies` quando si aggiunge
 *    un campo qui.
 *  - AGGIUNGERE un campo è sicuro per i profili vecchi: il reader
 *    (loadProfileData/useState initializer) fa revive con default per ogni
 *    campo, quindi un campo assente diventa Map/Set vuoto o default — mai un
 *    crash. RINOMINARE o cambiare il tipo di un campo invece li rompe:
 *    valutare STORAGE_FORMAT_VERSION (storage.ts, invariante #8).
 */
export interface CityStore {
  /** entityId → numero di istanze in città (id grezzo dal payload, come da CityMapData) */
  cityEntityIds:           Array<[string, number]>;
  /** entityId → numero di istanze non connesse a strade */
  cityEntityDisconnected:  Array<[string, number]>;
  /** (09/11/2026) Istanze scollegate dalla strada: [chiave sulla mappa, entityId, livello/era].
   *  Servono per sapere a che era sono le copie scollegate (pannello Produzione) e se un
   *  alleato è ospitato in un edificio scollegato. Assente nei profili importati prima. */
  istanzeScollegate?:      Array<[string, string, number]>;
  /** (31/12/2026) Scadenza delle copie limitate / ascese: [chiave sulla mappa, entityId, data in
   *  secondi, edificio a tempo di prima]. Data 0 = già scaduta e trasformata (vedi utils/scadenze.ts).
   *  Assente nelle città importate prima e nelle copie senza data. */
  scadenze?:               Scadenza[];
  /** entityId → numero di strade inutili collegate */
  cityEntityNeedlessCount: Array<[string, number]>;
  /** Dati per la mappa visuale della città */
  cityMapBuildings:        CityMapBuilding[];
  /** Bounding box della mappa (null se la mappa è vuota) */
  cityMapBounds:           CityMapBounds | null;
  /** Celle occupate (formato "x,y") */
  cityMapGrid:             string[];
  /** Celle sbloccate dalle UnlockedAreas (formato "x,y") */
  cityMapUnlockedCells:    string[];
  /**
   * Aree sbloccate ORIGINALI (rettangoli x/y/width?/length?), grezze dal
   * payload — DISTINTE da cityMapUnlockedCells (che sono le stesse aree già
   * espanse in singole celle, usate per il rendering della mappa). Questo
   * campo esiste SOLO per l'export JSON della mappa (CityMapView), che vuole
   * mostrare i rettangoli originali del gioco invece di migliaia di celle
   * sciolte. Opzionale: assente nei profili importati prima di luglio 2026,
   * quando questo campo è stato introdotto — l'export JSON gestisce
   * l'assenza mostrando un array vuoto, non un crash. */
  cityMapUnlockedAreas?:   UnlockedArea[];
  /** Grandi Edifici presenti in città (entityId → GB) */
  greatBuildingsJson:      Array<[string, GreatBuilding]>;
  /** Edifici in città che matchano il CSV */
  matchedJson:             Array<[string, CityMapEntry]>;
  /** Edifici in città NON nel CSV (candidate per fallback) */
  unmatchedJson:           Array<[string, CityMapEntry]>;
  /** Edifici fallback costruiti dai CityEntities non nel CSV */
  fallbackBuildings:       Array<[string, Building]>;
  /** Era corrente del giocatore (estratta dal municipio, es. "ModernEra") */
  currentEra:              string;
  /**
   * Statistiche reali (att/dif, IQ) per era corrente, estratte da
   * CityEntities. Chiave: entityId grezzo dal payload (combacia con il
   * cityEntityId dei Building del CSV, stessa fonte MainParser, stesso case).
   */
  eraStats:                Array<[string, EraStats]>;
  /**
   * Livello minimo in città per ogni entityId (id grezzo dal payload).
   * "level" corrisponde all'era dell'edificio (0=StoneAge ... 22=SpaceAgeSpaceHub).
   */
  entityLevels:            Array<[string, number]>;
  /**
   * Lista completa di tutti i livelli presenti in città per ogni entityId
   * (id grezzo dal payload). Usata nel tooltip "edificio obsoleto" per mostrare
   * quante copie sono indietro di quante ere, invece del solo valore minimo.
   * Es. entityLevelsList["W_MultiAge_foo"] = [18, 19, 21] → una copia era 18,
   * una era 19, una era 21 (= corrente SpaceHub).
   */
  entityLevelsList:        Array<[string, number[]]>;
  /**
   * Per ogni entityId (id grezzo dal payload), le statistiche di produzione
   * raggruppate per era. Usata nel riepilogo "Produzioni e Statistiche" per
   * calcolare i totali esatti quando le copie di un edificio sono in ere diverse.
   * Struttura: [entityId, [[eraAge, count, EraStats], ...]]
   */
  entityInstanceEraStats:  Array<[string, Array<[string, number, EraStats]>]>;
  /**
   * Nomi originali dal gioco (CityEntities.name). Chiave: entityId grezzo
   * dal payload (combacia con il cityEntityId dei Building del CSV, stessa
   * fonte MainParser). Usati per mostrare i nomi nella lingua del client
   * del giocatore.
   */
  gameNames:               Array<[string, string]>;
  /** Lingua rilevata dal gioco (dal nome del municipio). Default "it" se il
   *  rilevamento non riesce. */
  gameLang:                "it" | "en";
  /**
   * Edifici in città che possono essere declassati all'Era del Bronzo
   * conservando invariate tutte le statistiche militari (att/def) ma con
   * una popolazione significativamente minore (negativa in entrambe le ere).
   * Struttura: [entityId, { popCurr, popBronze, statsBronze: EraStats }].
   */
  declassableBuildings:    Array<[string, { popCurr: number; popBronze: number; statsBronze: EraStats }]>;
  /** Versione del bookmarklet usato per l'ultimo import (campo `_v` del payload).
   *  Assente nei profili importati prima dell'introduzione del versionamento. */
  bookmarkletVersion?:     number;
  /** Livello del Castello del giocatore (bacchetta v8, Castle.curLevel); assente
   *  nei profili importati prima, nelle città visitate e con l'helper senza dati. */
  castleLevel?:            number;
  /** (07/12/2026) edifici del pacchetto scartati perché fuori dalla città (colonia della Scoperta
   *  Stellare che FoE Helper mescola alla città): entityId, copie, nome dal gioco, per il Debug */
  fuoriCitta?:             Array<[string, number, string?]>;
  /** URL dell'avatar del giocatore sul CDN di FoE (es. "https://foeit.innogamescdn.com/assets/shared/avatars/portrait_359-xxx.jpg").
   *  Assente nei profili importati con bookmarklet precedenti alla versione che cattura ExtPlayerAvatar. */
  portraitUrl?:            string;
}
