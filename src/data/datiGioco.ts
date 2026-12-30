// ─────────────────────────────────────────────────────────────────────────────
//  data/datiGioco.ts — Dati di gioco scaricati all'avvio (FoE Optimizer 2.0)
//
//  Nella 1.x i dati (buildings.csv, kit.json…) erano dentro il bundle
//  (import `?raw`, build single-file). Nella 2.0 sono file veri in
//  public/data/, pubblicati così come sono: aggiornare un CSV non tocca il
//  codice e il browser riscarica solo il file cambiato.
//
//  Avvio (main.tsx): `caricaDatiGioco()` legge /data/manifest.json (generato
//  dalla build, con l'hash di ogni file) e scarica i file con `?v=<hash>`,
//  così la cache HTTP e il service worker non servono mai un file vecchio.
//  SOLO DOPO main.tsx importa (import dinamico) il resto dell'app: i moduli
//  che analizzano i dati al caricamento (ages.ts, uniqueBuildings.ts,
//  catene.ts, App.tsx) leggono `datiGioco()` in modo sincrono, come prima
//  leggevano l'import `?raw`.
//
//  Regola: nessun modulo importato STATICAMENTE da main.tsx deve dipendere
//  (anche indirettamente) da questi dati, altrimenti verrebbe eseguito prima
//  del caricamento e `datiGioco()` lancerebbe un errore.
// ─────────────────────────────────────────────────────────────────────────────

import type { FILE_AVVIO } from "./fileAvvio";

type FileDati = typeof FILE_AVVIO[number];

export interface DatiGioco {
  ages: string;
  buildings: string;
  allies: string;
  events: string;
  unique: string;
  /** kit.json già analizzato (forma: KitDataRaw di inventoryOptimizer.ts). */
  kit: unknown;
  /** catene.json già analizzato (forma: vedi planner/catene.ts). */
  catene: unknown;
  /** pergamene.csv: pergamene per arrivare a ogni livello degli alleati (data/pergameneAdvisor.ts). */
  pergamene: string;
  /** (07/12/2026) limiti.json già analizzato: copie massime in città per famiglia (data/limitiCitta.ts). */
  limiti: unknown;
}

/** /data/manifest.json: hash (corto) del contenuto di ogni file. */
interface Manifest { versione: string; file: Partial<Record<FileDati, string>> }

let dati: DatiGioco | null = null;
/** Manifest letto all'avvio: serve anche ai file scaricati solo quando servono. */
let manifestAvvio: { file?: Partial<Record<string, string>> } = {};
let extra: Promise<string> | null = null;

/** buildings_extra.csv (2.0): edifici fuori catalogo (militari, fabbriche di
 *  beni, municipi, strade, porti...), stesse colonne di buildings.csv.
 *  Scaricato SOLO quando serve (Importa JSON del Planner), una volta sola;
 *  stringa vuota se manca o non si scarica (si usa solo il catalogo). */
export function caricaBuildingsExtra(): Promise<string> {
  if (!extra) {
    const h = manifestAvvio.file?.["buildings_extra.csv"];
    extra = scarica(h ? `/data/buildings_extra.csv?v=${h}` : "/data/buildings_extra.csv")
      .then(r => r.text()).catch(() => { extra = null; return ""; });
  }
  return extra;
}

const ere = new Map<number, Promise<string>>();
/** Database per era (20/11/2026): buildings.csv dell'era `id` (Età del Bronzo = 1
 *  … era prima della più recente; la più recente è buildings.csv), da
 *  ere/buildings_<id>.csv. Scaricato SOLO quando si sceglie l'era nel Database,
 *  una volta sola; stringa vuota se manca o non si scarica. */
export function caricaBuildingsEra(id: number): Promise<string> {
  let p = ere.get(id);
  if (!p) {
    const f = `ere/buildings_${id}.csv`, h = manifestAvvio.file?.[f];
    p = scarica(h ? `/data/${f}?v=${h}` : `/data/${f}`)
      .then(r => r.text())
      .catch(() => { ere.delete(id); return ""; });
    ere.set(id, p);
  }
  return p;
}

let ge: Promise<unknown> | null = null;
/** ge.json (Prestige, novembre 2026): Grandi Edifici con tier e bonus
 *  (RECUPERO DATI/ge.py). Scaricato SOLO quando si apre Catalogo › Grandi
 *  Edifici, una volta sola; null se manca o non si scarica. */
export function caricaGe(): Promise<unknown> {
  if (!ge) {
    const h = manifestAvvio.file?.["ge.json"];
    ge = scarica(h ? `/data/ge.json?v=${h}` : "/data/ge.json")
      .then(r => r.json() as Promise<unknown>).catch(() => { ge = null; return null; });
  }
  return ge;
}

/** Valori di un GE livello per livello (RECUPERO DATI/wiki_ge.py, dalla wiki
 *  ufficiale): riga i = livello i+1, una colonna per bonus (nomi delle icone
 *  della wiki, es. "strategy_points", "att_def_boost_attacker"), bonus non
 *  attivo = 0. */
export interface LivelliGe { versione: number; scaricato: string; colonne: string[]; righe: number[][] }
const livelliGe = new Map<string, Promise<LivelliGe | null>>();
/** Scarica i valori livello per livello di UN GE (pochi KB), solo quando
 *  serve (dettaglio del GE nel catalogo), una volta sola per GE; null se
 *  manca o non si scarica (si riprova alla prossima richiesta). */
export function caricaLivelliGe(id: string): Promise<LivelliGe | null> {
  let p = livelliGe.get(id);
  if (!p) {
    const f = `ge-livelli/${id}.json`, h = manifestAvvio.file?.[f];
    p = scarica(h ? `/data/${f}?v=${h}` : `/data/${f}`)
      .then(r => r.json() as Promise<LivelliGe>)
      .catch(() => { livelliGe.delete(id); return null; });
    livelliGe.set(id, p);
  }
  return p;
}

/** Costi di SBLOCCO dei livelli di un GE (RECUPERO DATI/sblocchi_ge.py): riga i =
 *  livello i+1 (costo per sbloccare quel livello); colonne fra set_rame, set_oro,
 *  monete, materiali, medaglie, beni (beni = ognuno dei beni). */
export interface SblocchiGe { colonne: string[]; righe: number[][] }
/** ge-livelli/_costi_sblocco.json: solo le tabelle diverse (molti GE costano uguale) e,
 *  per ogni GE, l'indice della sua. I costi sono a fasce: [101, 92, 46] = 92 al livello
 *  101, poi 46 in più a livello fino alla fascia dopo; senza scatto restano uguali. */
type FasciaSblocco = [dal: number, costo: number, scatto?: number];
interface FileSblocchi { tabelle: { livelli: number; costi: Record<string, FasciaSblocco[]> }[]; edifici: Record<string, number> }
let fileSblocchi: Promise<FileSblocchi | null> | null = null;
/** Costi di sblocco di UN GE (scarica il file una volta sola); null se manca. */
export function caricaSblocchiGe(id: string): Promise<SblocchiGe | null> {
  if (!fileSblocchi) {
    const f = "ge-livelli/_costi_sblocco.json", h = manifestAvvio.file?.[f];
    fileSblocchi = scarica(h ? `/data/${f}?v=${h}` : `/data/${f}`)
      .then(r => r.json() as Promise<FileSblocchi>)
      .catch(() => { fileSblocchi = null; return null; });
  }
  return fileSblocchi.then(d => {
    const t = d?.tabelle[d.edifici[id] ?? -1];
    if (!t) return null;
    const colonne = Object.keys(t.costi);
    const costi = colonne.map(c => t.costi[c]!.flatMap(([dal, costo, scatto = 0], i, fasce) =>
      Array.from({ length: (fasce[i + 1]?.[0] ?? t.livelli + 1) - dal }, (_, k) => costo + scatto * k)));
    return { colonne, righe: Array.from({ length: t.livelli }, (_, l) => costi.map(c => c[l]!)) };
  });
}

/** Livelli del Castello (RECUPERO DATI/castello.py, CastleSystemLevels del
 *  MainParser): punti, PF e beni al giorno (beni = era del giocatore, beniPrec =
 *  era precedente) e bonus permanenti già cumulati. */
export interface LivelloCastello { livello: number; punti: number; pf: number; beni: number; beniPrec: number; bonus: Record<string, number> }
let fileCastello: Promise<LivelloCastello[] | null> | null = null;
/** Scarica i livelli del Castello (una volta sola); null se manca. */
export function caricaCastello(): Promise<LivelloCastello[] | null> {
  if (!fileCastello) {
    const f = "castello.json", h = manifestAvvio.file?.[f];
    fileCastello = scarica(h ? `/data/${f}?v=${h}` : `/data/${f}`)
      .then(r => r.json() as Promise<{ livelli?: LivelloCastello[] }>)
      .then(d => (Array.isArray(d.livelli) ? d.livelli : null))
      .catch(() => { fileCastello = null; return null; });
  }
  return fileCastello;
}

let fileInsediamenti: Promise<unknown> | null = null;
/** insediamenti.json (28/11/2026, RECUPERO DATI/insediamenti.py): edifici di tutti gli
 *  insediamenti culturali dai CityEntities del gioco. Scaricato SOLO quando si apre il
 *  planner degli insediamenti, una volta sola; lancia se manca (il planner non parte). */
export function caricaInsediamenti(): Promise<unknown> {
  if (!fileInsediamenti) {
    const f = "insediamenti.json", h = manifestAvvio.file?.[f];
    fileInsediamenti = scarica(h ? `/data/${f}?v=${h}` : `/data/${f}`)
      .then(r => r.json() as Promise<unknown>)
      .catch((e: unknown) => { fileInsediamenti = null; throw e; });
  }
  return fileInsediamenti;
}

/** Dati caricati. Lancia un errore se chiamata prima di `caricaDatiGioco()`. */
export function datiGioco(): DatiGioco {
  if (!dati) throw new Error("datiGioco(): dati non ancora caricati (vedi main.tsx)");
  return dati;
}

async function scarica(url: string, init?: RequestInit): Promise<Response> {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  // Una pagina HTML al posto dei dati (es. accesso a una rete Wi-Fi): senza controllo un CSV
  // così dava un Database vuoto senza avviso.
  if (r.headers.get("content-type")?.includes("text/html")) throw new Error(`${url}: HTML`);
  return r;
}

/** Scarica tutti i file di dati (in parallelo). Una sola volta all'avvio. */
export async function caricaDatiGioco(): Promise<void> {
  if (dati) return;
  // Il manifest va sempre chiesto alla rete (no-cache = rivalida): è lui a
  // dire quale versione di ogni file usare. Offline ci pensa il service worker.
  // (I file sono già in arrivo: index.html li precarica con lo stesso ?v=, vedi
  // datiPlugin in vite.config.ts.)
  let manifest: Manifest = { versione: "", file: {} };
  try {
    manifest = await (await scarica("/data/manifest.json", { cache: "no-cache" })).json() as Manifest;
  } catch { /* senza manifest (non dovrebbe succedere): file senza versione */ }
  manifestAvvio = manifest;
  const url = (f: FileDati) => {
    const h = manifest.file?.[f];
    return h ? `/data/${f}?v=${h}` : `/data/${f}`;
  };
  const testo = async (f: FileDati) => (await scarica(url(f))).text();
  const json = async (f: FileDati) => (await scarica(url(f))).json() as Promise<unknown>;
  const [ages, buildings, allies, events, unique, kit, catene, pergamene, limiti] = await Promise.all([
    testo("ages.csv"), testo("buildings.csv"), testo("allies.csv"), testo("events.csv"), testo("unique.csv"),
    json("kit.json"), json("catene.json"), testo("pergamene.csv"), json("limiti.json"),
  ]);
  dati = { ages, buildings, allies, events, unique, kit, catene, pergamene, limiti };
}
