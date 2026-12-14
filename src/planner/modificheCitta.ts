// ─────────────────────────────────────────────────────────────────────────────
//  planner/modificheCitta.ts — "Modifica città" prima di ottimizzare
//
//  L'utente toglie edifici della città e ne aggiunge altri (dall'inventario o
//  dal database) PRIMA di avviare il Planner: "se togliessi questo GE e due
//  edifici e mettessi questi 5 dell'inventario, come verrebbe la città?".
//  Le modifiche sono TEMPORANEE (vivono nel Planner aperto; Reset le azzera)
//  e non toccano il profilo. Il Planner lavora su `applicaModifiche(città)`:
//  gli edifici tolti spariscono, quelli aggiunti diventano CityMapBuilding
//  con mapEntityId "nuovo:<uid>" e nessuna posizione (la sceglie il Planner;
//  "Configurazione attuale" li salta e li piazza la ricerca).
// ─────────────────────────────────────────────────────────────────────────────

import type { AlleatoMilitare, RigaMilitare } from "../utils/militariCitta";
import type { Building } from "../data/buildings";
import type { IngressoProduzione, Produzione } from "../utils/produzioneCitta";
import type { CityMapBuilding } from "../data/cityMap";

/** Edificio che si può aggiungere (una riga dell'inventario o un livello del database). */
export interface CandidatoPlanner {
  entityId: string;
  name: string;
  w: number;
  h: number;
  /** Livello di strada richiesto (0, 1, 2). */
  roadLevel: number;
  isGreatBuilding: boolean;
  isMilitary: boolean;
  /** Livello nella catena di upgrade (1 = base), se l'edificio ne ha una. */
  level?: number;
  /** Inventario: copie disponibili. */
  qty?: number;
  /** (02/12/2026) Massimizza produzioni: cosa consuma UNA copia, come risorse condivise
   *  ("b:<edificio in inventario>", "k:<kit>"); vedi `CandidatiPlanner.scorte`. */
  consumo?: Readonly<Record<string, number>>;
  /** Si fabbrica o si migliora con i kit (badge KIT). */
  daKit?: boolean;
  /** (07/12/2026, utente) Come il badge della tab Inventario: fabbricato (KIT) o già in inventario e
   *  migliorato (INV + KIT), con i kit usati, l'edificio di partenza e le scelte del kit di selezione. */
  kit?: InfoKit;
}

interface InfoKit { badge: "FAB" | "INV_UPGRADED"; kitsUsed: string[]; sourceId?: string; sourceLv?: number; choices?: string[] }
/** Dati del riquadro "Kit necessari" della tab Inventario (null = chiudi). */
/** (08/12/2026) Puzzle "Produce frammenti di:" nelle liste del Planner (App mostra il riquadro). */
export interface InfoFrammenti { produce: (id: string) => boolean; mostra: (id: string, x: number, y: number) => void; nascondi: () => void }
export type MostraKit = (v: ({ x: number; y: number } & Omit<InfoKit, "badge">) | null) => void;

/** Famiglia del database: un edificio con tutti i suoi livelli (catena di upgrade). */
export interface FamigliaPlanner {
  key: string;
  name: string;
  /** In ordine di livello; un solo elemento se l'edificio non ha livelli. */
  livelli: CandidatoPlanner[];
  isGreatBuilding: boolean;
}

/** Fonti degli edifici aggiungibili (preparate da App.tsx). */
export interface CandidatiPlanner {
  inventario: CandidatoPlanner[];
  database: FamigliaPlanner[];
  /** Efficienza per entityId (ordinamento della colonna "In città"). */
  efficienza: ReadonlyMap<string, number>;
  /** (11/11/2026) Valori di un edificio per la tabella delle differenze: in città
   *  all'era della copia, dall'inventario all'era della riga, dal database all'era
   *  del giocatore se nota (altrimenti quelli del catalogo, all'era massima). */
  valori?: (entityId: string, fonte: FonteValori, era?: string) => ValoriEdificio | null;
  /** Alleati ospitati per mapEntityId (gli edifici tolti li perdono). */
  alleati?: ReadonlyMap<string, number>;
  /** Il giocatore è all'era massima del catalogo (i valori del database sono giusti)? */
  eraMassima?: boolean;
  /** (02/12/2026) Massimizza produzioni: righe dell'inventario divise per era delle copie. */
  inventarioEre?: readonly CandidatoEra[];
  /** Era del giocatore (codice, es. "SpaceAgeTitan"): segna le copie di un'era inferiore. */
  eraGiocatore?: string;
  /** Popolazione libera della città oggi (Massimizza produzioni: Applica spento se va sotto zero). */
  popolazioneLibera?: number;
  /** Scorte delle risorse di `consumo` (edifici in inventario e kit): usare un kit per un
   *  edificio lo toglie a tutti gli altri che ne hanno bisogno. */
  scorte?: Readonly<Record<string, number>>;
  /** (03/12/2026) Massimizza produzioni › TPS: la produzione PF e beni del pannello Produzione
   *  della tab Città, oggi e con le modifiche (stesse regole, utils/produzioneCitta.ts). */
  produzioneOggi?: Produzione;
  produzioneConModifiche?: (m: Modifiche, valori: NonNullable<CandidatiPlanner["valori"]>) => Produzione;
  /** Ingresso di quei totali (per MASSIMIZZA TUTTO, che li ricalcola migliaia di volte in un worker)
   *  e copie scollegate dalla strada (mapEntityId: non producono). */
  ingressoProduzione?: IngressoProduzione;
  copieScollegate?: ReadonlySet<string>;
  /** (04/12/2026) Modifica & Massimizza › Campi: i Valori militari della tab Città oggi e con le
   *  modifiche (utils/militariCitta.ts), con gli alleati messi nelle stanze nuove e quelli persi. */
  militariOggi?: readonly RigaMilitare[];
  militariConModifiche?: (m: Modifiche, valori: NonNullable<CandidatiPlanner["valori"]>) => { righe: RigaMilitare[]; azioni: number; entrano: string[]; escono: string[] };
  /** Azioni IQ in più della città oggi (per la tabella e per proteggerle in MASSIMIZZA). */
  azioniIqOggi?: number;
  /** Alleati posseduti (per MASSIMIZZA: i militari si rimescolano nelle stanze) e stanze militari di oggi. */
  alleatiMilitari?: readonly AlleatoMilitare[];
  stanzeMilitariOggi?: number;
  /** (05/12/2026, utente) kit Immagazzina edificio in inventario (servono per togliere senza vendere). */
  kitImmagazzina?: number;
  /** (07/12/2026, utente) Apre il riquadro dei kit della tab Inventario (badge KIT delle righe). */
  mostraKit?: MostraKit;
  /** (08/12/2026, utente) edifici che producono frammenti: icona del puzzle e riquadro come in Città */
  frammenti?: InfoFrammenti;
  /** (05/12/2026) Di quale città si tratta (giocatore e mondo): per i checkpoint di MASSIMIZZA. */
  identita?: { playerId: number | null; nome: string; mondo?: string };
}

/** Riga dell'inventario a una certa era: `c.qty` = copie di quell'era; `era` assente =
 *  copie senza era nota (o costruibili dai kit), valori della riga dell'inventario. */
export interface CandidatoEra { key: string; c: CandidatoPlanner; era?: string }

type FonteValori = "citta" | "inv" | "db";
/** eraMassima: valori del catalogo (era massima), quelli all'era del giocatore non ci sono. */
export interface ValoriEdificio { b: Building; eraMassima?: boolean }

/** Colonne della tabella delle differenze (stesso ordine della tabella degli edifici). */
const CAMPI_DELTA = [
  "area", "road", "pop", "fel",
  "general0", "general1", "general2", "general3", "gbg0", "gbg1", "gbg2", "gbg3",
  "sped0", "sped1", "sped2", "sped3", "iq0", "iq1", "iq2", "iq3",
  "iqMon", "iqMonB", "iqMat", "iqMatB", "iqBeni", "iqTruppe", "iqAzioni", "iqCap",
  "mon", "monb", "mat", "matb", "fp", "fpb", "med", "medb",
  "beni", "benib", "benip", "benis", "benisp", "benispb", "benig", "fur", "tr", "trne",
  "bp", "fsp", "tpm", "tpb", "adm", "mod", "rin", "imm",
] as const;
export type CampoDelta = typeof CAMPI_DELTA[number];
/** Campi in percentuale (boost: frazioni, 0,05 = 5%). */
export const CAMPI_PERCENTUALI: ReadonlySet<CampoDelta> = new Set(["iqMonB", "iqMatB", "monb", "matb", "fpb", "medb", "benib", "benispb"]);

export const valoreCampo = (b: Building, k: CampoDelta): number => {
  const m = /^(general|gbg|sped|iq)(\d)$/.exec(k);
  if (m) return b[m[1] as "general" | "gbg" | "sped" | "iq"][Number(m[2])] ?? 0;
  return Number((b as unknown as Record<string, unknown>)[k]) || 0;
};

/** Differenze delle modifiche: aggiunti − tolti, colonna per colonna (area dalle celle vere). */
export function deltaModifiche(citta: readonly CityMapBuilding[], m: Modifiche, valori: NonNullable<CandidatiPlanner["valori"]>) {
  const delta = Object.fromEntries(CAMPI_DELTA.map(k => [k, 0])) as Record<CampoDelta, number>;
  let senzaDati = 0, eraMassima = 0;
  const somma = (v: ValoriEdificio | null, w: number, h: number, segno: 1 | -1) => {
    delta.area += segno * w * h;
    if (!v) { senzaDati++; return; }
    if (v.eraMassima) eraMassima++;
    for (const k of CAMPI_DELTA) if (k !== "area") delta[k] += segno * valoreCampo(v.b, k);
  };
  for (const b of citta) if (m.tolti.has(b.mapEntityId)) somma(valori(b.entityId, "citta", b.era), b.w, b.h, -1);
  for (const a of m.aggiunti) somma(valori(a.c.entityId, a.fonte, a.era), a.c.w, a.c.h, 1);
  return { delta, senzaDati, eraMassima };
}

/** `era`: copia dell'inventario di quell'era (Massimizza produzioni), assente = valori della riga. */
export interface Aggiunto { uid: string; c: CandidatoPlanner; fonte: "inv" | "db"; era?: string; /** riga di Massimizza produzioni */ riga?: string }

export interface Modifiche {
  /** mapEntityId degli edifici della città tolti. */
  tolti: ReadonlySet<string>;
  aggiunti: readonly Aggiunto[];
  /** (07/12/2026, utente) Spazi vuoti da riservare: il Planner li dispone come edifici esistenti
   *  delle misure esatte (niente rotazione), con o senza strada; nessun valore, niente export. */
  spazi?: readonly SpazioVuoto[];
  /** (14/12/2026, utente) mapEntityId dei tolti e uid degli aggiunti venuti da una soluzione di MASSIMIZZA:
   *  tutto il resto è fatto a mano e resta fisso nelle ricerche successive. */
  ricerca?: ReadonlySet<string>;
}

interface SpazioVuoto { uid: string; w: number; h: number; strada: boolean }

export const NESSUNA_MODIFICA: Modifiche = { tolti: new Set(), aggiunti: [] };

/** Prefisso dell'id degli edifici aggiunti. */
const PREFISSO_NUOVO = "nuovo:";
/** L'edificio (o blocco di catena) è stato aggiunto con "Modifica città"? */
export const eNuovo = (id: string) => id.includes(PREFISSO_NUOVO);
/** (07/12/2026) Spazio vuoto riservato (è anche "nuovo": niente posto di partenza). */
const PREFISSO_SPAZIO = PREFISSO_NUOVO + "spazio:";
export const eSpazio = (id: string) => id.includes(PREFISSO_SPAZIO);
/** Modifiche vere (tolti e aggiunti), senza gli spazi vuoti: Massimizza e Ripristina città li lasciano stare. */
export const contaCambi = (m: Modifiche) => m.tolti.size + m.aggiunti.length;
/** (14/12/2026) Modifiche fatte a mano (senza quelle venute da una soluzione di MASSIMIZZA). */
export const contaAMano = (m: Modifiche) => [...m.tolti].filter(id => !m.ricerca?.has(id)).length + m.aggiunti.filter(a => !m.ricerca?.has(a.uid)).length;
/** Celle degli spazi vuoti. */
export const celleSpazi = (m: Modifiche) => (m.spazi ?? []).reduce((s, x) => s + x.w * x.h, 0);

export const contaModifiche = (m: Modifiche) => m.tolti.size + m.aggiunti.length + (m.spazi?.length ?? 0);

/** Città su cui lavora il Planner: tolti fuori, aggiunti dentro (senza posizione). */
export function applicaModifiche(citta: readonly CityMapBuilding[], m: Modifiche): readonly CityMapBuilding[] {
  if (!contaModifiche(m)) return citta;
  return [
    ...citta.filter(b => !m.tolti.has(b.mapEntityId)),
    ...m.aggiunti.map((a): CityMapBuilding => ({
      entityId: a.c.entityId, mapEntityId: PREFISSO_NUOVO + a.uid, name: a.c.name,
      x: 0, y: 0, w: a.c.w, h: a.c.h, type: "planner_new",
      isGreatBuilding: a.c.isGreatBuilding, isMilitary: a.c.isMilitary, isNeedlessRoad: false,
      isInactive: false, isSuppliesProducer: false, roadLevel: a.c.roadLevel, ...(a.era ? { era: a.era } : {}),
    })),
    // (07/12/2026) spazi vuoti: un "edificio" senza valori, un tipo per misura e strada
    ...(m.spazi ?? []).map((x): CityMapBuilding => ({
      entityId: `spazio_vuoto_${x.w}x${x.h}_${x.strada ? 1 : 0}`, mapEntityId: PREFISSO_SPAZIO + x.uid, name: `${x.w}×${x.h}`,
      x: 0, y: 0, w: x.w, h: x.h, type: "planner_new",
      isGreatBuilding: false, isMilitary: false, isNeedlessRoad: false,
      isInactive: false, isSuppliesProducer: false, roadLevel: x.strada ? 1 : 0,
    })),
  ];
}

/** Dimensioni dal campo `size` del catalogo: "lunghezza x larghezza" (h × w). */
export function dimensioniDaSize(size: string): { w: number; h: number } | null {
  const [h, w] = size.toLowerCase().split("x").map(s => parseInt(s, 10));
  return h && w ? { w, h } : null;
}

/** Nome di famiglia: senza il suffisso del livello ("… - Liv. 8", "… Lv. 3"). */
export const senzaLivello = (nome: string) => nome.replace(/\s*[-–]?\s*\b(Liv|Lv|Lvl|Level|Livello)\.?\s*\d+\s*$/i, "").trim() || nome;

/** Celle: sbloccate, occupate dagli edifici (municipio compreso) e libere per le strade. */
export function riepilogoCelle(citta: readonly CityMapBuilding[], celleSbloccate: number) {
  let edifici = 0, strade = 0;
  for (const b of citta) {
    if (b.type === "street") strade += b.w * b.h;
    else edifici += b.w * b.h;
  }
  return { sbloccate: celleSbloccate, edifici, stradeAttuali: strade, libere: celleSbloccate - edifici };
}
