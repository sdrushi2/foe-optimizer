// ─────────────────────────────────────────────────────────────────────────────
//  planner/PlannerView.tsx — Modulo Planner della tab Città (SPERIMENTALE)
//
//  Sempre incluso nel tool (il flag di build SHOW_PLANNER è stato tolto il 19 ottobre 2026).
//  Fino a sei scenari (raccordo est a 3, 4 e 5 celle, Girandola, Girandola 2,
//  Configurazione attuale), eliminabili col cestino, calcolati in parallelo
//  nei Web Worker (FoE City Builder fase 1, poi ricerca degli edifici con
//  strada e riempimento). Ottimizza / Pausa / Smussa / COMPLETA / Reset
//  valgono per tutti; l'utente sceglie la disposizione che preferisce.
// ─────────────────────────────────────────────────────────────────────────────

import { ageName } from "../data/ages";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLavoroAperto } from "../utils/lavoroAperto";
import { modificheRicordate, ricordaModifiche } from "./modificheRicordate";
import type { CityMapBuilding } from "../data/cityMap";
import { buildPlannerProblem, eMilitare, GE_RIFORNIMENTO_MILITARE, runPlaceholderPlanner, tipiMilitari, toccaStradaZona, type PlannerBuilding, type PlannerFrame, type PlannerProblem } from "./engine";
import { runBuilder, type BuilderVariant } from "./builder";
import type { CompletionOptions, StatoManuale } from "./completion";
import { nucleiParallela, runCompletionParallela, scegliGirandolaParallela } from "./parallelo";
import { calcolaRoadEff, calcolaStradeVuote, contaAngoli, DEBUG_PLANNER } from "./roadEff";
import { smussaBordi } from "./smussa";
import { baseCentrale, type BaseGirandola } from "./girandola";
import { anelliStaccati, espandiCatene, raggruppaCatene, ricomponiCatene, SET_DI_EDIFICI, strumentiCatene, type Raggruppamento } from "./catene";
import { coloreEdificioMappa, renderCityMapPng, MAP_COLOR_STREET2, type RiepilogoPng } from "../components/cityMapPng";
import { t, type UiLang } from "../data/ui-strings";
import { localDateStamp, prefissoFile } from "../utils/format";
import { POTENZA_PLANNER_KEY } from "../utils/storage";
import { esportaCittaJson, scaricaJson, type CittaJson, type MetaExport } from "../data/cityMapJson";
import { ChartColumn, Clapperboard, Cpu, Map as MapIcon, Pause, Pencil, Play, RotateCcw, SkipForward, Sparkles, TrendingUp, Undo2, type LucideIcon } from "lucide-react";
import type { RibbonGroup, RibbonItem } from "../ui/Ribbon";
import { cittaDaEditor } from "./editorPonte";
import VideoTutorial from "./VideoTutorial";
import ModificaCitta from "./ModificaCitta";
import MassimizzaProduzioni, { STATO_MASSIMIZZA_INIZIALE, type StatoMassimizza } from "./MassimizzaProduzioni";
import { eraInferiore, popolazioneDopo } from "./massimizza";
import { applicaModifiche, celleSpazi, contaCambi, contaModifiche, eNuovo, eSpazio, NESSUNA_MODIFICA, type CandidatiPlanner, type Modifiche } from "./modificheCitta";
import { celleBlocchi, richiedeDueCorsie, verificaDueCorsie, type Nucleo } from "./dueCorsie";
import { senzaStradeIsolate } from "../data/stradeCollegate";

interface Props {
  cityMapBuildings: readonly CityMapBuilding[];
  cityMapUnlockedCells: ReadonlySet<string>;
  /** Edifici aggiungibili con "Modifica città" (inventario, database). */
  candidati: CandidatiPlanner;
  uiLang: UiLang;
  /** 2.0: città da un JSON importato dal nastro (sorgente "Importa JSON"):
   *  se presente sostituisce la città selezionata. Non salvata. */
  esterna?: CittaEsterna | null;
  /** 27/11/2026: nome della città per i file scaricati (<città>-planner-<disposizione>-<data>) e per l'editor. */
  nomePerFile?: string;
  /** 2.0: i comandi del Planner stanno nel nastro: il Planner consegna qui i
   *  suoi gruppi (Ricerca, Disposizione, Città, Processore, Aiuto) a ogni
   *  cambio di stato, e [] quando si smonta. */
  onNastro?: (gruppi: RibbonGroup[]) => void;
  /** 2.0: tipi militari collegati alla strada nella città vera (almeno una
   *  copia collegata): valore iniziale degli interruttori dei militari. */
  militariCollegatiIniziali?: ReadonlySet<string>;
  /** Istanze (mapEntityId) che richiedono strada ma in città sono scollegate:
   *  interruttori "Edifici scollegati in città" (09/11/2026, utente), di default
   *  restano senza strada anche nella nuova disposizione. */
  scollegatiIniziali?: ReadonlySet<string>;
  /** (03/12/2026, utente) Città visitata: inventario sconosciuto, il pulsante resta "Modifica"
   *  e Modifica città non ha il pannello TPS / MASSIMIZZA PF & BENI. */
  visitata?: boolean;
  /** (04/12/2026, utente) chiave della città per ricordare le modifiche di "Modifica città" quando
   *  si cambia scheda (il Planner si smonta); cambia se la città viene reimportata. */
  chiaveModifiche?: string;
  /** 2.0: mappa della città (la stessa della scheda Città, mostrata da App
   *  sopra il Planner): pulsante "Mappa" nel gruppo Città del nastro. */
  mappa?: { attiva: boolean; cambia: () => void };
}

/** Scenari: raccordo 3/4 celle e girandola. Partono tutti in parallelo;
 *  l'utente può eliminare quelli che non gli servono. (Gli scenari
 *  "compattati" sono stati tolti: si compatta a mano con "Sposta tutto".) */
type VName = "r3" | "r4" | "r5" | "gir" | "gir2" | "att";
const VARIANTI: VName[] = ["r3", "r4", "r5", "gir", "gir2", "att"];
const tutte = <T,>(v: T): Record<VName, T> => ({ r3: v, r4: v, r5: v, gir: v, gir2: v, att: v });
/** Scenario: base del builder (v) oppure "Girandola" (v = null, raccordo 0:
 *  municipio e quattro bracci, vedi girandola.ts). */
interface Scenario {
  id: VName; v: BuilderVariant | null; raccordo: 0 | 3 | 4 | 5; /** girandola: 0 = migliore posizione, 1 = seconda */ gir?: 0 | 1;
  /** "Configurazione attuale": la ricerca parte dalla città così com'è (vedi statoAttuale). */
  attuale?: true;
  /** Raccordi: partenza del builder SENZA margine vietato dal bordo (Passo 7),
   *  se diversa da `v`. All'avvio si confrontano le due con una breve ricerca
   *  e si tiene la migliore (Stralis 150 → 133 strade; Filanush senza margine
   *  lascerebbe fuori edifici con strada). */
  alt?: BuilderVariant;
}
/** Disposizioni della breve ricerca che sceglie la partenza (con o senza margine dal bordo). */
const VALUTATE_SCELTA_MARGINE = 800;
/** Squadra di ricerca (ottobre 2026): ogni scenario fa girare più ricerche con
 *  semi diversi, ognuna nel suo worker. La ricerca locale si blocca presto in
 *  un minimo locale e il risultato dipende molto dal seme (Avito r4 a 15.000
 *  disposizioni: da 166 a 171 strade secondo il seme), quindi più semi in
 *  parallelo valgono più di tante prove su un solo seme. La ricerca
 *  "principale" (seme 12345, quella mostrata, che si mette in pausa e si
 *  completa) adotta la disposizione di un'aiutante appena questa è migliore.
 *  Semi per scenario: core disponibili / scenari, fra 1 e SEMI_MAX; quando
 *  si elimina uno scenario i suoi core passano agli altri (nuove aiutanti). */
const SEMI = [12345, 5, 99, 2024];
/** Entità della strada a due corsie (2×2) quando la città non ne ha ancora una piazzata. */
const STRADA_2X2_DEFAULT = "S_ProgressiveEra_CarStreet1";
const SEMI_MAX = 8;
const seme = (i: number) => SEMI[i] ?? 7919 * i + 13;
/** Potenza della CPU scelta nella toolbar (richiesta dell'utente):
 *  MAX = ricerche ≈ core (100%); MED ≈ metà dei core (~50%); MIN = una
 *  ricerca per scenario (com'era prima della squadra, ~25% con le pause).
 *  Se gli scenari sono più delle ricerche ammesse, le ricerche fanno pause
 *  regolari (dopo ogni fetta di lavoro, lunghe in proporzione) per restare al livello scelto. */
type Potenza = "min" | "med" | "max";
// MED a 0,35 e non 0,5 (prova dell'utente, 16 core): con 8 ricerche il Task
// Manager segnava 75-80%, non 50%. Oltre alle ricerche lavorano i thread del
// browser per ogni worker (raccolta della memoria, molto attiva nella ricerca
// locale che crea mappe e insiemi a ogni tentativo): con 6 ricerche si sta
// attorno al 50% reale. MIN (una ricerca per scenario) era già giusto.
const QUOTA: Record<Potenza, number> = { min: 0.25, med: 0.35, max: 1 };
const CHIAVE_POTENZA = POTENZA_PLANNER_KEY;
const leggiPotenza = (): Potenza => {
  // default MED (richiesta dell'utente); la scelta salvata ha la precedenza
  try { const v = localStorage.getItem(CHIAVE_POTENZA); return v === "min" || v === "med" || v === "max" ? v : "med"; } catch { return "med"; }
};
/** Ricerche per scenario e pausa (in proporzione al tempo di lavoro), dati scenari attivi e potenza. */
function carico(scenari: number, p: Potenza): { semi: number; riposo: number } {
  const core = coreDisponibili(), n = Math.max(1, scenari);
  // MAX come prima (per difetto, mai pause); MED per eccesso e poi pause, così
  // il carico resta vicino al 50% anche quando core/scenari non è intero
  const quota = (core * QUOTA[p]) / n;
  const semi = p === "min" ? 1 : Math.max(1, Math.min(SEMI_MAX, p === "max" ? Math.floor(quota) : Math.ceil(quota)));
  if (p === "max") return { semi, riposo: 0 }; // MAX: mai pause, come prima
  const lavoro = Math.min(1, (core * QUOTA[p]) / (n * semi)); // frazione di tempo al lavoro di ogni ricerca
  return { semi, riposo: lavoro >= 1 ? 0 : (1 - lavoro) / lavoro }; // pausa = lavoro × riposo
}
/** Core del processore (navigator.hardwareConcurrency, 4 se non noto). */
const coreDisponibili = () => (typeof navigator !== "undefined" && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4);
const CELL = 10; // px per cella (il canvas è poi scalato alla larghezza disponibile)
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Velocità fissa: massima (nessuna pausa tra i fotogrammi). */
const delayMs = 0;

/** Specchio vietato dalle catene: il blocco si sposta rigido (gli anelli
 *  restano dal lato giusto, il gioco non li accetta specchiati), ma la sua
 *  zona di strada (l'inizio) finirebbe dal lato opposto della strada
 *  specchiata e la catena resterebbe scollegata. Vietato sull'asse in cui
 *  l'inizio non è centrato nel blocco: catene orizzontali → specchio
 *  orizzontale, verticali → verticale, entrambe → entrambi. */
function specchioVietato(problem: PlannerProblem): { h: boolean; v: boolean } {
  const no = { h: false, v: false };
  for (const b of problem.buildings) {
    if (!b.zonaStrada || b.roadLevel <= 0) continue;
    for (const z of b.zonaStrada2 ? [b.zonaStrada, b.zonaStrada2] : [b.zonaStrada]) {
      if (z.x !== b.w - z.x - z.w) no.h = true;
      if (z.y !== b.h - z.y - z.h) no.v = true;
    }
  }
  return no;
}

function scollegati(frame: PlannerFrame, problem: PlannerProblem, byId: Map<string, PlannerBuilding>): Set<string> {
  const k = (x: number, y: number) => `${x},${y}`;
  const per = (x: number, y: number, w: number, h: number) => {
    const out: string[] = [];
    for (let dx = 0; dx < w; dx++) out.push(k(x + dx, y - 1), k(x + dx, y + h));
    for (let dy = 0; dy < h; dy++) out.push(k(x - 1, y + dy), k(x + w, y + dy));
    return out;
  };
  const th = problem.buildings.find(b => b.isTownhall);
  const pth = th && frame.placements.get(th.id);
  const coll = new Set<string>();
  const coda = th && pth ? per(pth.x, pth.y, th.w, th.h).filter(c => frame.roads.has(c)) : [];
  for (const c of coda) coll.add(c);
  while (coda.length) {
    const [x, y] = coda.pop()!.split(",").map(Number) as [number, number];
    for (const n of [k(x + 1, y), k(x - 1, y), k(x, y + 1), k(x, y - 1)]) if (frame.roads.has(n) && !coll.has(n)) { coll.add(n); coda.push(n); }
  }
  const out = new Set<string>();
  for (const [id, p] of frame.placements) {
    const b = byId.get(id);
    // (blocchi di catena: conta solo l'inizio, vedi toccaStradaZona)
    if (b && !b.isTownhall && b.roadLevel > 0 && !toccaStradaZona(b, p.x, p.y, (x, y) => coll.has(k(x, y)))) out.add(id);
  }
  return out;
}

/** Mappa di uno scenario (solo visualizzazione: le modifiche a mano si fanno
 *  nell'editor esterno, pulsante "✏ Modifica"). */
function MapCanvas({ frame, problem, byId, ge, pausa, evidenzia, stradeVuote, due }: { frame: PlannerFrame | null; problem: PlannerProblem; byId: Map<string, PlannerBuilding>; ge: ReadonlySet<string>; pausa?: boolean; evidenzia?: ReadonlySet<string>; stradeVuote?: readonly string[]; due?: readonly string[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const width = (problem.maxX - problem.minX + 1) * CELL;
  const height = (problem.maxY - problem.minY + 1) * CELL;
  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !Number.isFinite(width)) return;
    const px = (x: number) => (x - problem.minX) * CELL;
    const py = (y: number) => (y - problem.minY) * CELL;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#1e293b";
    for (const k of problem.cells) {
      const [x, y] = k.split(",").map(Number) as [number, number];
      ctx.fillRect(px(x), py(y), CELL - 1, CELL - 1);
    }
    if (!frame) return;
    // strade tutte col colore della vista MAPPA (niente più giallo per le nuove)
    ctx.fillStyle = coloreEdificioMappa({ isStreet: true });
    for (const k of frame.roads) {
      const [x, y] = k.split(",").map(Number) as [number, number];
      ctx.fillRect(px(x), py(y), CELL - 1, CELL - 1);
    }
    // strade a due corsie: un blocco 2×2 unico, più scuro
    if (due?.length) {
      ctx.fillStyle = MAP_COLOR_STREET2;
      for (const k of due) {
        const [x, y] = k.split(",").map(Number) as [number, number];
        if (!frame.roads.has(k)) continue;
        ctx.fillRect(px(x), py(y), 2 * CELL - 1, 2 * CELL - 1);
      }
    }
    for (const [id, p] of frame.placements) {
      const b = byId.get(id);
      if (!b) continue;
      // Palette della vista MAPPA (unica fonte: coloreEdificioMappa), senza la
      // zebra dei collegati senza bisogno.
      // (scollegati lasciati senza strada: il colore della strada che richiedono in città, come nel PNG)
      // (07/12/2026, utente) spazio vuoto riservato: solo il bordo, verde con strada, blu senza
      if (eSpazio(id)) {
        ctx.strokeStyle = (b.roadLevelVero ?? b.roadLevel) > 0 ? "#22c55e" : "#3b82f6";
        ctx.lineWidth = 2;
        ctx.strokeRect(px(p.x) + 2, py(p.y) + 2, b.w * CELL - 5, b.h * CELL - 5);
        continue;
      }
      ctx.fillStyle = coloreEdificioMappa({ ...b, roadLevel: b.roadLevelVero ?? b.roadLevel, isGreatBuilding: ge.has(id) });
      ctx.fillRect(px(p.x) + 1, py(p.y) + 1, b.w * CELL - 3, b.h * CELL - 3);
      // aggiunto con "Modifica città": bordo bianco
      if (eNuovo(id)) { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.strokeRect(px(p.x) + 2, py(p.y) + 2, b.w * CELL - 5, b.h * CELL - 5); }
    }
    if (evidenzia?.size) {
      // Edifici problematici, road_eff > 0 (bordo giallo tratteggiato).
      ctx.save();
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 2]);
      for (const id of evidenzia) {
        const p = frame.placements.get(id), b = byId.get(id);
        if (p && b) ctx.strokeRect(px(p.x) + 1, py(p.y) + 1, b.w * CELL - 3, b.h * CELL - 3);
      }
      ctx.restore();
    }
    if (stradeVuote?.length) {
      // Strade vuote, con un lato libero (bordo rosso tratteggiato).
      ctx.save();
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 2;
      ctx.setLineDash([2, 2]);
      for (const k of stradeVuote) {
        const [x, y] = k.split(",").map(Number) as [number, number];
        ctx.strokeRect(px(x) + 0.5, py(y) + 0.5, CELL - 2, CELL - 2);
      }
      ctx.restore();
    }
    if (frame.probe) {
      ctx.strokeStyle = "#f472b6";
      ctx.lineWidth = 2;
      ctx.strokeRect(px(frame.probe.x), py(frame.probe.y), frame.probe.w * CELL - 1, frame.probe.h * CELL - 1);
    }
    if (pausa) {
      // In pausa: bordo rosso sugli edifici con strada non collegati.
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 2;
      for (const id of scollegati(frame, problem, byId)) {
        const p = frame.placements.get(id)!, b = byId.get(id)!;
        ctx.strokeRect(px(p.x) + 1, py(p.y) + 1, b.w * CELL - 3, b.h * CELL - 3);
      }
    }
  }, [frame, problem, byId, ge, width, height, pausa, evidenzia, stradeVuote, due]);
  return (
    <canvas ref={canvasRef} className="block h-auto w-full"
      width={Number.isFinite(width) ? width : 0} height={Number.isFinite(height) ? height : 0} />
  );
}

/** Città esterna importata da un JSON (export JSON del pannello MAPPA, vecchio
 *  o nuovo formato, o payload del bookmarklet), per provare il Planner sulle
 *  città che mandano gli utenti. Non viene salvata da nessuna parte. */
export interface CittaEsterna extends CittaJson { nome: string }

/** Istanza del Planner che ha mandato per ultima i suoi gruppi al nastro
 *  (18/11/2026, segnalazione dell'utente): importando con la bacchetta la
 *  città di un altro giocatore dalla scheda Planner, il Planner vecchio si
 *  smonta e quello nuovo si monta subito dopo; Preact 11 esegue la pulizia
 *  del vecchio in ritardo, DOPO che il nuovo ha mandato i suoi gruppi, e il
 *  nastro restava con la sola "Sorgente". Ora un Planner che si smonta
 *  svuota il nastro solo se i gruppi mostrati sono ancora i suoi. */
let proprietarioNastro: object | null = null;

export default function PlannerView({ cityMapBuildings: cittaProfilo, cityMapUnlockedCells: celleProfilo, candidati, uiLang, esterna: esternaProp, nomePerFile, onNastro, militariCollegatiIniziali, scollegatiIniziali, mappa, visitata, chiaveModifiche }: Props) {
  // 2.0: la città da JSON arriva dal nastro (App), non più da un pulsante qui.
  const esterna = esternaProp ?? null;
  /** Città vera (profilo o JSON esterno) e modifiche temporanee ("Modifica città"):
   *  il Planner lavora sulla città modificata. */
  // (11/12/2026, utente) senza le strade isolate (non collegate al municipio): nel gioco è come
  // se non ci fossero, e la "Configurazione attuale" non deve disporre edifici attorno a loro
  const cittaVera: readonly CityMapBuilding[] = useMemo(() => senzaStradeIsolate(esterna?.buildings ?? cittaProfilo), [esterna, cittaProfilo]);
  const [modifiche, setModifiche] = useState<Modifiche>(() => (chiaveModifiche && modificheRicordate(chiaveModifiche)) || NESSUNA_MODIFICA);
  // (04/12/2026, utente) le modifiche restano cambiando scheda: si tolgono solo con "Ripristina città"
  useEffect(() => {
    if (chiaveModifiche) ricordaModifiche(chiaveModifiche, contaModifiche(modifiche) ? modifiche : null);
  }, [chiaveModifiche, modifiche]);
  const [pannelloModifica, setPannelloModifica] = useState(false);
  /** (02/12/2026) "Massimizza produzioni": pannello alternativo a Modifica città, con le sue scelte
   *  (restano chiudendo il pannello; "Applica" le copia in Modifica città). */
  const [pannelloMassimizza, setPannelloMassimizza] = useState(false);
  const [statoMassimizza, setStatoMassimizza] = useState<StatoMassimizza>(STATO_MASSIMIZZA_INIZIALE);
  const cityMapBuildings = useMemo(() => applicaModifiche(cittaVera, modifiche), [cittaVera, modifiche]);
  /** Entità militari da collegare comunque alla strada con Alcatraz / Nave
   *  (interruttori nel riquadro informativo; di default nessuna). */
  const [militariCollegati, setMilitariCollegati] = useState<ReadonlySet<string>>(() => new Set(militariCollegatiIniziali ?? []));
  /** Edifici scollegati in città (per tipo, entityId) che l'utente vuole collegare
   *  nella nuova disposizione; gli altri scollegati restano senza strada. */
  const [scollegatiDaCollegare, setScollegatiDaCollegare] = useState<ReadonlySet<string>>(() => new Set());
  // Edifici a catena (catene.ts): ogni inizio con i suoi anelli diventa UN
  // blocco rettangolare che il Planner sposta intero; tutti gli anelli
  // collegati (regola dell'utente). `catene.blocchi` serve a riscomporre i
  // blocchi negli edifici originali (PNG).
  // Con la città da JSON le celle del profilo non servono (e non devono far
  // ricalcolare il problema: il ricalcolo azzera gli scenari).
  const celle = esterna ? esterna.cells : celleProfilo;
  // Scollegati in città (solo città del profilo: il JSON non lo dice), per tipo; i
  // militari con Alcatraz / Nave hanno già i loro interruttori.
  const haRifornimento = cityMapBuildings.some(b => GE_RIFORNIMENTO_MILITARE.includes(b.entityId));
  const scollegatiTipi = useMemo(() => {
    const m = new Map<string, { entityId: string; name: string; n: number; roadLevel: number }>();
    if (esterna || !scollegatiIniziali?.size) return [];
    for (const b of cityMapBuildings) {
      if (!scollegatiIniziali.has(b.mapEntityId) || (haRifornimento && eMilitare(b))) continue;
      const x = m.get(b.entityId);
      if (x) x.n++; else m.set(b.entityId, { entityId: b.entityId, name: b.name, n: 1, roadLevel: b.roadLevel ?? 1 });
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [esterna, scollegatiIniziali, cityMapBuildings, haRifornimento]);
  const senzaStrada = useMemo(() => new Set(esterna ? [] : cityMapBuildings
    .filter(b => scollegatiIniziali?.has(b.mapEntityId) && !(haRifornimento && eMilitare(b)) && !scollegatiDaCollegare.has(b.entityId))
    .map(b => b.mapEntityId)), [esterna, cityMapBuildings, scollegatiIniziali, haRifornimento, scollegatiDaCollegare]);
  /** Problema prima del raggruppamento delle catene. */
  const problemaBase = useMemo(() => {
    if (!esterna) return buildPlannerProblem(cityMapBuildings, celle, militariCollegati, senzaStrada);
    // L'export JSON non ha le posizioni delle strade, solo il loro numero.
    // (11/12/2026) le strade isolate non contano nemmeno fra quelle della città di partenza
    const celleStrada = (l: readonly CityMapBuilding[]) => l.reduce((t, x) => t + (x.type === "street" ? x.w * x.h : 0), 0);
    return { ...buildPlannerProblem(cityMapBuildings, celle, militariCollegati), originalRoadCells: Math.max(0, esterna.strade - (celleStrada(esterna.buildings) - celleStrada(cittaVera))) };
  }, [esterna, cityMapBuildings, celle, militariCollegati, senzaStrada, cittaVera]);
  /** Anelli di catena staccati in città (21/11/2026, richiesta dell'utente):
   *  avviso con un interruttore per tipo di anello; acceso (default, regola
   *  "tutti gli anelli collegati") = il Planner li attacca, spento = restano
   *  edifici sciolti, come in città (`liberi` di raggruppaCatene). */
  const staccati = useMemo(() => {
    const pos = new Map<string, { x: number; y: number }>();
    for (const b of cityMapBuildings) if (b.type !== "street" && !eNuovo(b.mapEntityId)) pos.set(b.mapEntityId, { x: b.x, y: b.y });
    return anelliStaccati(problemaBase, pos);
  }, [problemaBase, cityMapBuildings]);
  const [staccatiLasciati, setStaccatiLasciati] = useState<ReadonlySet<string>>(() => new Set());
  const staccatiTipi = useMemo(() => {
    const m = new Map<string, { entityId: string; name: string; n: number }>();
    for (const b of staccati) { const x = m.get(b.entityId); if (x) x.n++; else m.set(b.entityId, { entityId: b.entityId, name: b.name, n: 1 }); }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [staccati]);
  const catene = useMemo(() => {
    const liberi = new Set(staccati.filter(b => staccatiLasciati.has(b.entityId)).map(b => b.id));
    return raggruppaCatene(problemaBase, undefined, liberi.size ? liberi : undefined);
  }, [problemaBase, staccati, staccatiLasciati]);
  const militariTipi = useMemo(() => tipiMilitari(cityMapBuildings), [cityMapBuildings]);
  const problem = catene.problem;
  /** Scenario "Configurazione attuale" (richiesta dell'utente): strade ed
   *  edifici con strada (catene e militari scelti compresi) dove sono ora in
   *  città. Una catena entra solo se i suoi pezzi sono montati come il blocco
   *  del Planner (stessa distribuzione degli anelli), altrimenti la ripiazza la
   *  ricerca. null se la città non ha strade (es. export JSON senza strade). */
  const statoAttuale = useMemo((): { placements: Map<string, { x: number; y: number }>; roads: Set<string>; blocchi: string[]; rag: Raggruppamento } | null => {
    const roads = new Set<string>(), blocchi: string[] = [];
    const pos = new Map<string, { x: number; y: number }>();
    for (const b of cityMapBuildings) {
      // (gli edifici aggiunti con "Modifica città" non hanno posizione: li piazza la ricerca)
      if (b.type !== "street") { if (!eNuovo(b.mapEntityId)) pos.set(b.mapEntityId, { x: b.x, y: b.y }); continue; }
      if (b.w === 2 && b.h === 2) blocchi.push(`${b.x},${b.y}`);
      for (let i = 0; i < b.w; i++) for (let j = 0; j < b.h; j++) roads.add(`${b.x + i},${b.y + j}`);
    }
    if (!roads.size) return null;
    // catene come sono montate nella città (anche con numeri di anelli diversi:
    // lo scenario ha allora un problema suo); anelli staccati: li piazza la ricerca
    const rc = ricomponiCatene(catene, pos, true);
    const placements = new Map<string, { x: number; y: number }>();
    for (const b of rc.rag.problem.buildings) {
      if ((!b.isTownhall && b.roadLevel <= 0) || eNuovo(b.id)) continue;
      const q = rc.placements.get(b.id);
      if (q) { placements.set(b.id, q); continue; }
      if (rc.voci.has(b.id)) continue;
      const bl = rc.rag.blocchi.get(b.id);
      if (!bl) { placements.set(b.id, { x: b.origX, y: b.origY }); continue; }
      const m0 = bl.membri[0]!, p0 = pos.get(m0.id);
      if (!p0) continue;
      const x0 = p0.x - m0.dx, y0 = p0.y - m0.dy;
      if (bl.membri.every(m => { const p = pos.get(m.id); return p && p.x - m.dx === x0 && p.y - m.dy === y0; })) placements.set(b.id, { x: x0, y: y0 });
    }
    return { placements, roads, blocchi, rag: rc.rag };
  }, [cityMapBuildings, catene]);
  const [frames, setFrames] = useState<Record<VName, PlannerFrame | null>>(tutte(null));
  const [running, setRunning] = useState(false);
  useLavoroAperto("planner", running || contaModifiche(modifiche) > 0 || Object.values(frames).some(Boolean));
  const stopRef = useRef(false);
  /** Blocchi 2×2 a due corsie (angolo in alto a sinistra) di ogni scenario: fissi per la corsa. */
  const dueRef = useRef<Record<VName, string[]>>(tutte([]));
  /** Ricerche per scenario (squadra di ricerca, vedi SEMI). */
  const semiRef = useRef(1);
  /** Potenza della CPU (MIN/MED/MAX, salvata nel browser) e pausa per fetta delle ricerche. */
  const [potenza, setPotenzaS] = useState<Potenza>(leggiPotenza);
  const potenzaRef = useRef<Potenza>(potenza);
  const riposoRef = useRef(0);
  /** Per scenario in ricerca: aggiunge aiutanti fino a semiRef (core liberati da uno scenario eliminato). */
  const rinforziRef = useRef<Partial<Record<VName, () => void>>>({});
  const finishRef = useRef(false); // "COMPLETA": chiude la ricerca degli edifici con strada (entrambe le mappe)
  const [searching, setSearching] = useState<Record<VName, boolean>>(tutte(false));
  /** Fase preparatoria di ogni scenario (21/11/2026, richiesta dell'utente):
   *  messaggio sotto il nome finché non arriva il primo fotogramma della
   *  ricerca, così si capisce che lo scenario lavora e non è bloccato. */
  type Fase = { k: "plannerPhaseTwoLane" | "plannerPhaseTownhall" } | { k: "plannerPhaseStart"; n: number };
  const [fasi, setFasi] = useState<Record<VName, Fase | null>>(tutte(null));
  const fasiRef = useRef<Record<VName, Fase | null>>(tutte(null));
  const impostaFase = (id: VName, f: Fase | null) => {
    if (!f && !fasiRef.current[id]) return;
    fasiRef.current = { ...fasiRef.current, [id]: f };
    setFasi(fasiRef.current);
  };
  const azzeraFasi = () => { fasiRef.current = tutte(null); setFasi(fasiRef.current); };
  /** Fase C (dopo COMPLETA): rifinitura continua degli edifici senza strada, fino a FERMA. */
  const stopFillRef = useRef(false);
  const [filling, setFilling] = useState<Record<VName, boolean>>(tutte(false));
  /** Scenari calcolati dal builder (undefined = non calcolati, null = città non adatta). */
  const [outcome, setOutcome] = useState<Scenario[] | null | undefined>(undefined);
  /** Scenari eliminati dall'utente (cestino): la loro corsa si ferma. */
  const [eliminati, setEliminati] = useState<Set<VName>>(new Set());
  const eliminatiRef = useRef<Set<VName>>(new Set());
  /** Ultimo avanzamento della ricerca per mappa (resta visibile anche dopo). */
  const [ricerca, setRicerca] = useState<Record<VName, NonNullable<PlannerFrame["search"]> | null>>(tutte(null));
  /** Ripiego quando il City Builder non si applica: una sola mappa col motore segnaposto. */
  const [soloFrame, setSoloFrame] = useState<PlannerFrame | null>(null);
  /** Pausa ("Ferma" → "Riprendi"): la ricerca attende e le mappe in pausa sono modificabili a mano. */
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [inPausa, setInPausa] = useState<Record<VName, boolean>>(tutte(false));
  const inPausaRef = useRef<Record<VName, boolean>>(tutte(false));
  inPausaRef.current = inPausa;
  /** Risolutori delle attese di ripresa, per mappa. */
  const resumeRef = useRef<Partial<Record<VName, (s: StatoManuale | null) => void>>>({});
  /** Mappe modificate a mano durante la pausa. */
  const modRef = useRef<Record<VName, boolean>>(tutte(false));
  /** "Annulla modifiche manuali" (richiesta dell'utente): ultimo fotogramma
   *  prodotto dall'ottimizzatore o dallo smussatore, per mappa; `smussato`
   *  dice se viene dallo smussatore (conta come modifica per la ripresa). */
  const autoRef = useRef<Record<VName, { f: PlannerFrame; smussato: boolean } | null>>(tutte(null));
  /** "Annulla completamento": stato di ogni mappa a COMPLETA e richiesta di annullamento (vedi completa()). */
  const primaRef = useRef<Record<VName, { f: PlannerFrame; valutate: number } | null>>(tutte(null));
  const annullaRef = useRef<Record<VName, boolean>>(tutte(false));
  /** Mappe con modifiche a mano dopo l'ultimo fotogramma automatico. */
  const [manuali, setManuali] = useState<Record<VName, boolean>>(tutte(false));
  const framesRef = useRef(frames);
  framesRef.current = frames;
  /** Generazione della corsa: i fotogrammi di una corsa annullata (Reset) vengono ignorati. */
  const genRef = useRef(0);
  // Catene di uno scenario (ricomponiCatene): rimontate nell'editor (anelli
  // spostati da una catena all'altra, catene con più o meno anelli) o come
  // nella città ("Configurazione attuale"). Per scenario, valide finché non
  // riparte la ricerca; con un problema diverso da `problem` la ricerca dello
  // scenario riparte col suo (rifaiRef).
  const scenRef = useRef<Partial<Record<VName, { gen: number; rag: Raggruppamento }>>>({});
  const ragDi = (n?: VName): Raggruppamento => {
    const r = n ? scenRef.current[n] : undefined;
    return r && r.gen === genRef.current ? r.rag : catene;
  };
  const problemDi = (n?: VName) => ragDi(n).problem;
  const byIdCache = useRef(new WeakMap<PlannerProblem, Map<string, PlannerBuilding>>());
  const byIdDi = (n?: VName): Map<string, PlannerBuilding> => {
    const p = problemDi(n);
    if (p === problem) return byId;
    let m = byIdCache.current.get(p);
    if (!m) { m = new Map(p.buildings.map(b => [b.id, b])); byIdCache.current.set(p, m); }
    return m;
  };
  /** Scenario da far ripartire col suo problema dalla disposizione modificata (applicaDaEditor). */
  const rifaiRef = useRef<Partial<Record<VName, StatoManuale>>>({});
  /** Reti a pettine già calcolate (per posizione del municipio) del problema attuale. */
  const pettineRef = useRef<{ problem: unknown; mappa: Map<string, Promise<Nucleo[]>> }>({ problem: null, mappa: new Map() });
  // Città cambiata (re-import nello stesso profilo): si ferma la corsa in atto
  // e si riparte da zero, così non restano mappe o ricerche della città vecchia.
  const primoProblem = useRef(true);
  useEffect(() => {
    setOutcome(undefined);
    if (primoProblem.current) { primoProblem.current = false; return; }
    stopRef.current = true;
    genRef.current++;
    pausedRef.current = false;
    setPaused(false);
    for (const r of Object.values(resumeRef.current)) r?.(null);
    resumeRef.current = {};
    setCompletando(false);
    setSearching(tutte(false));
    setFilling(tutte(false));
    setInPausa(tutte(false));
    framesRef.current = tutte(null);
    setFrames(tutte(null)); setSoloFrame(null); setRicerca(tutte(null)); azzeraFasi();
    autoRef.current = tutte(null); setManuali(tutte(false));
    primaRef.current = tutte(null); annullaRef.current = tutte(false);
  }, [problem]);
  useEffect(() => () => { stopRef.current = true; for (const r of Object.values(resumeRef.current)) r?.(null); }, []);

  const byId = useMemo(() => new Map(problem.buildings.map(b => [b.id, b])), [problem]);
  /** Edifici militari della città (senza strada se c'è Alcatraz / Nave da guerra stellare). */
  const militari = useMemo(() => problem.buildings.filter(b => b.isMilitary).length, [problem]);
  /** Edifici dei vecchi set a bonus di adiacenza (non gestiti: evidenziati in "Statistiche attuali"). */
  const edificiSet = useMemo(() => problem.buildings.filter(b => SET_DI_EDIFICI.has(b.entityId)), [problem]);
  const [videoAperto, setVideoAperto] = useState(false);
  /** Grandi Edifici (colorati in rosso come nella mappa). */
  const grandiEdifici = useMemo(() => new Set(cityMapBuildings.filter(b => b.isGreatBuilding).map(b => b.mapEntityId)), [cityMapBuildings]);

  /** Riprende tutte le mappe in pausa, passando le disposizioni modificate a mano. */
  const riprendi = () => {
    pausedRef.current = false;
    setPaused(false);
    for (const v of VARIANTI) {
      const res = resumeRef.current[v];
      if (!res) continue;
      delete resumeRef.current[v];
      const f = framesRef.current[v];
      if (modRef.current[v] && f?.due) dueRef.current = { ...dueRef.current, [v]: [...f.due] };
      res(modRef.current[v] && f ? { placements: f.placements, roads: f.roads, ...(f.due ? { blocchi: f.due } : {}) } : null);
      modRef.current[v] = false;
    }
    setManuali(tutte(false));
  };
  /** Ripristina, sulle mappe modificate a mano, l'ultimo stato trovato
   *  dall'ottimizzatore o dallo smussatore. */
  const annullaManuali = () => {
    for (const v of VARIANTI) {
      const a = autoRef.current[v];
      if (!manuali[v] || !a) continue;
      framesRef.current = { ...framesRef.current, [v]: a.f };
      setFrames(prev => ({ ...prev, [v]: a.f }));
      if (a.f.due) dueRef.current = { ...dueRef.current, [v]: [...a.f.due] };
      modRef.current[v] = a.smussato;
    }
    setManuali(tutte(false));
  };
  const pausa = () => { pausedRef.current = true; setPaused(true); };

  /** "Smussa i bordi" (idea dell'utente, solo in pausa): sulle mappe in pausa
   *  si spostano/scambiano gli edifici con strada per ridurre gli angoli di 90°
   *  del contorno, finché l'utente non lo ferma. Il risultato conta come
   *  modifica a mano: Riprendi o COMPLETA ripartono da lì. */
  const [smussando, setSmussando] = useState(false);
  /** Fase 3 avviata (COMPLETA premuto): il suo pulsante diventa Pausa/Riprendi. */
  const [completando, setCompletando] = useState(false);
  const stopSmussaRef = useRef(false);
  const smussa = async () => {
    stopSmussaRef.current = false;
    setSmussando(true);
    const gen = genRef.current;
    // Tutte le mappe ancora in ricerca devono essere ferme in pausa (ognuna ci
    // arriva al suo passo successivo): si aspetta fino a 3 s, così nessuna
    // resta esclusa e nessuna sovrascrive la mappa che si sta smussando.
    const inRicerca = visibili.filter(sc => searching[sc.id]);
    for (let t = 0; t < 60 && inRicerca.some(sc => !inPausaRef.current[sc.id]); t++) await sleep(50);
    await Promise.all(visibili.filter(sc => inPausaRef.current[sc.id] && framesRef.current[sc.id]).map(async sc => {
      const f0 = framesRef.current[sc.id]!;
      // (21/11/2026) anelli spostabili fra catene dello stesso tipo: se la
      // migliore cambia le catene, lo scenario passa al nuovo raggruppamento
      // (come al ritorno dall'editor) e alla fine la sua ricerca riparte col
      // problema nuovo
      const rag0 = ragDi(sc.id);
      let fUltimo: PlannerFrame | null = null;
      await smussaBordi(rag0.problem, f0, {
        fissi: new Set(sc.v?.fissi ?? []),
        catene: strumentiCatene(rag0),
        onCatene: r => {
          if (gen !== genRef.current) return;
          scenRef.current = { ...scenRef.current, [sc.id]: { gen: genRef.current, rag: (r as Raggruppamento | null) ?? rag0 } };
        },
        shouldStop: () => stopSmussaRef.current || stopRef.current || gen !== genRef.current || eliminatiRef.current.has(sc.id),
        onFrame: f => {
          if (gen !== genRef.current) return;
          // (Smussa non tocca le strade: i blocchi a due corsie restano quelli di
          // partenza. Senza `due` la mappa ricadeva sul nucleo iniziale dello
          // scenario e, se il 2×2 era stato spostato, lo mostrava come 4 strade
          // a una corsia — segnalazione dell'utente)
          const nf: PlannerFrame = { ...f, lastPath: [], done: false, ...(f0.due ? { due: f0.due } : {}) };
          framesRef.current = { ...framesRef.current, [sc.id]: nf };
          setFrames(prev => ({ ...prev, [sc.id]: nf }));
          modRef.current[sc.id] = true;
          autoRef.current[sc.id] = { f: nf, smussato: true };
          setManuali(m => (m[sc.id] ? { ...m, [sc.id]: false } : m));
          fUltimo = nf;
        },
      });
      const f1 = fUltimo as PlannerFrame | null;
      if (gen !== genRef.current || !f1 || ragDi(sc.id).problem === rag0.problem) return;
      // catene cambiate: problema nuovo per lo scenario, come al ritorno dall'editor
      autoRef.current[sc.id] = null;
      primaRef.current[sc.id] = null;
      const res = resumeRef.current[sc.id];
      if (res) {
        delete resumeRef.current[sc.id];
        dueRef.current = { ...dueRef.current, [sc.id]: [...(f1.due ?? [])] };
        rifaiRef.current[sc.id] = { placements: f1.placements, roads: f1.roads, ...(f1.due ? { blocchi: f1.due } : {}) };
        res(null);
      }
    }));
    setSmussando(false);
  };

  /** "Sposta l'intera città" (richiesta dell'utente, solo in pausa): edifici,
   *  municipio e strade traslati in blocco di (dx, dy); conta come modifica a
   *  mano. Null se qualche cella uscirebbe dall'area sbloccata. */
  const traslato = (f: PlannerFrame, dx: number, dy: number, n: VName): PlannerFrame | null => {
    const byId = byIdDi(n);
    const sp = (k: string) => { const i = k.indexOf(","); return `${Number(k.slice(0, i)) + dx},${Number(k.slice(i + 1)) + dy}`; };
    const pl = new Map<string, { x: number; y: number }>();
    for (const [id, p] of f.placements) {
      const b = byId.get(id);
      if (!b) continue;
      for (let i = 0; i < b.w; i++) for (let j = 0; j < b.h; j++) if (!problem.cells.has(`${p.x + dx + i},${p.y + dy + j}`)) return null;
      pl.set(id, { x: p.x + dx, y: p.y + dy });
    }
    const rd = new Set<string>();
    for (const k of f.roads) { const n = sp(k); if (!problem.cells.has(n)) return null; rd.add(n); }
    const due = f.due?.map(sp); // blocchi a due corsie traslati
    return { ...f, placements: pl, roads: rd, lastPath: [], probe: null, ...(due ? { due } : {}) };
  };
  /** Città specchiata (richiesta dell'utente, solo in pausa): ribaltata in
   *  orizzontale ("h") o in verticale ("v") attorno al rettangolo che
   *  contiene edifici e strade; i contatti fra edifici e strade restano
   *  gli stessi. Null se qualche cella uscirebbe dall'area sbloccata. */
  const specchioCatene = useMemo(() => specchioVietato(problem), [problem]);
  const specchioDi = (n: VName) => (problemDi(n) === problem ? specchioCatene : specchioVietato(problemDi(n)));
  const specchiato = (f: PlannerFrame, asse: "h" | "v", n: VName): PlannerFrame | null => {
    if (specchioDi(n)[asse]) return null;
    const byId = byIdDi(n);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [id, p] of f.placements) { const b = byId.get(id); if (!b) continue; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + b.w - 1); y1 = Math.max(y1, p.y + b.h - 1); }
    for (const k of f.roads) { const i = k.indexOf(","), x = Number(k.slice(0, i)), y = Number(k.slice(i + 1)); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    if (x0 > x1) return null;
    const mx = (x: number, w: number) => (asse === "h" ? x0 + x1 - x - w + 1 : x), my = (y: number, h: number) => (asse === "v" ? y0 + y1 - y - h + 1 : y);
    const sp = (k: string) => { const i = k.indexOf(","); return `${mx(Number(k.slice(0, i)), 1)},${my(Number(k.slice(i + 1)), 1)}`; };
    const pl = new Map<string, { x: number; y: number }>();
    for (const [id, p] of f.placements) {
      const b = byId.get(id);
      if (!b) continue;
      const q = { x: mx(p.x, b.w), y: my(p.y, b.h) };
      for (let i = 0; i < b.w; i++) for (let j = 0; j < b.h; j++) if (!problem.cells.has(`${q.x + i},${q.y + j}`)) return null;
      pl.set(id, q);
    }
    const rd = new Set<string>();
    for (const k of f.roads) { const n = sp(k); if (!problem.cells.has(n)) return null; rd.add(n); }
    // blocchi a due corsie: angolo in alto a sinistra del 2×2 specchiato
    const due = f.due?.map(k => { const i = k.indexOf(","); return `${mx(Number(k.slice(0, i)), 2)},${my(Number(k.slice(i + 1)), 2)}`; });
    return { ...f, placements: pl, roads: rd, lastPath: [], probe: null, ...(due ? { due } : {}) };
  };
  const applicaManuale = (v: VName, nf: PlannerFrame | null) => {
    if (!nf) return;
    framesRef.current = { ...framesRef.current, [v]: nf };
    setFrames(prev => ({ ...prev, [v]: nf }));
    modRef.current[v] = true;
    setManuali(m => (m[v] ? m : { ...m, [v]: true }));
  };
  const spostaTutto = (v: VName, dx: number, dy: number) => {
    const f = framesRef.current[v];
    applicaManuale(v, f ? traslato(f, dx, dy, v) : null);
  };
  /** "Annulla completamento" (richiesta dell'utente): disposizione e
   *  disposizioni valutate di ogni mappa quando si è premuto COMPLETA; con
   *  `annullaRef` la corsa in completamento si ferma e ne riparte una che
   *  riprende la ricerca (in pausa) da quella disposizione. */
  const completa = () => {
    for (const sc of visibili) {
      const f = framesRef.current[sc.id];
      primaRef.current[sc.id] = f && searching[sc.id] ? { f, valutate: ricerca[sc.id]?.valutate ?? 0 } : null;
    }
    finishRef.current = true;
    setCompletando(true);
    riprendi();
  };
  const annullaCompletamento = () => {
    for (const sc of visibili) if (primaRef.current[sc.id]) annullaRef.current[sc.id] = true;
    finishRef.current = false;
    setCompletando(false);
    pausedRef.current = true;
    setPaused(true);
    // le corse ferme in pausa nel completamento ripartono e vedono l'annullamento
    for (const v of VARIANTI) {
      const res = resumeRef.current[v];
      if (res && annullaRef.current[v]) { delete resumeRef.current[v]; res(null); }
    }
  };
  /** Anima le tappe del builder per una variante, poi completamento + ricerca. */
  const eseguiVariante = async (sc: Scenario) => {
    const { id } = sc;
    let v = sc.v;
    const gen = genRef.current;
    /** (27/12/2026) corsa superata da un Reset o da un'altra Ottimizza: `stopRef` torna falso con la corsa
     *  nuova, e quella vecchia (ferma ad aspettare un worker) ripartiva di nascosto. */
    const superata = () => gen !== genRef.current;
    const fermato = () => stopRef.current || superata() || eliminatiRef.current.has(id);
    const setF = (f0: PlannerFrame) => {
      if (gen !== genRef.current || annullaRef.current[id] || rifaiRef.current[id]) return;
      const f: PlannerFrame = f0.due ? f0 : { ...f0, due: dueRef.current[id] };
      framesRef.current = { ...framesRef.current, [id]: f };
      setFrames(prev => ({ ...prev, [id]: f }));
      autoRef.current[id] = { f, smussato: false };
      setManuali(m => (m[id] ? { ...m, [id]: false } : m));
      if (f.search) setRicerca(prev => ({ ...prev, [id]: f.search! }));
      if (f.search && fasiRef.current[id]) impostaFase(id, null); // la ricerca è partita
    };
    const opzioni = {
      delayMs, onFrame: setF, shouldStop: () => fermato() || annullaRef.current[id] || !!rifaiRef.current[id],
      riposo: () => riposoRef.current,
      shouldFinishSearch: () => finishRef.current,
      onSearchActive: (a: boolean) => { if (!superata()) setSearching(s => ({ ...s, [id]: a })); },
      shouldStopFill: () => stopFillRef.current,
      onFillActive: (a: boolean) => { if (!superata()) setFilling(s => ({ ...s, [id]: a })); },
      isPaused: () => pausedRef.current,
      waitResume: () => new Promise<StatoManuale | null>(res => {
        // ripresa già avvenuta, oppure "Annulla completamento": quel pulsante mette
        // in pausa, e un riempimento che arriva ora alla pausa restava fermo per
        // sempre (la corsa non finiva, non ripartiva la ricerca: completati ancora
        // visibili e Smussa spento — segnalazione dell'utente)
        if (fermato() || !pausedRef.current || annullaRef.current[id] || rifaiRef.current[id]) { res(null); return; }
        resumeRef.current[id] = res;
      }),
      onPaused: (p: boolean) => { if (superata()) return; inPausaRef.current = { ...inPausaRef.current, [id]: p }; setInPausa(s => ({ ...s, [id]: p })); },
    };
    /** Ricerca + completamento; se il completamento viene annullato si
     *  riparte (ricerca in pausa) dalla disposizione di prima di COMPLETA. */
    const corri = async (args0: Pick<CompletionOptions, "initial" | "geometry" | "fissi" | "girandola" | "stradeFisse" | "rami" | "posizioniSenzaStrada">, partenza?: StatoManuale) => {
      let args = args0;
      let riprendiDa: { stato: StatoManuale; valutate: number } | undefined = partenza ? { stato: partenza, valutate: 0 } : undefined;
      for (;;) {
        // problema dello scenario (catene rimontate nell'editor: può cambiare fra un giro e l'altro)
        const prob = problemDi(id);
        const ids = new Set(prob.buildings.map(b => b.id));
        const argsP = prob === problem ? args : {
          ...args, ...(args.fissi ? { fissi: args.fissi.filter(x => ids.has(x)) } : {}),
          ...(args.posizioniSenzaStrada ? { posizioniSenzaStrada: args.posizioniSenzaStrada.filter(([x]) => ids.has(x)) } : {}),
        };
        // ── Squadra di ricerca (vedi SEMI): aiutanti con altri semi, solo
        // ricerca. Si fermano a COMPLETA, a Ferma (pausa) e a fine corsa; alla
        // ripresa ripartono dalla disposizione della principale (con le
        // eventuali modifiche a mano). La principale adotta la migliore.
        let principale: PlannerFrame | null = null;
        const aiuti: Array<{ f: PlannerFrame | null; inviato: PlannerFrame | null; i: number; vivo: boolean }> = [];
        let corsa = 0, chiusa = false, passate = 0;
        const basta = () => chiusa || fermato() || annullaRef.current[id] || !!rifaiRef.current[id] || finishRef.current || gen !== genRef.current;
        const avviaAiutante = (i: number, g: number, da?: StatoManuale) => {
          const a: (typeof aiuti)[number] = { f: null, inviato: null, i, vivo: true };
          aiuti.push(a);
          runCompletionParallela(prob, {
            ...argsP, delayMs: 0, soloRicerca: true, seme: seme(i),
            onFrame: f => { if (g === corsa) a.f = f; },
            // (potenza abbassata: le aiutanti oltre il numero ammesso si fermano)
            shouldStop: () => basta() || pausedRef.current || g !== corsa || i >= semiRef.current,
            riposo: () => riposoRef.current,
            ...(da ? { riprendiDa: { stato: da, valutate: 0 } } : {}),
          }).catch(() => {}).finally(() => { a.vivo = false; }); // un aiutante che fallisce non ferma lo scenario
        };
        const lanciaAiuti = (da?: StatoManuale) => {
          const g = ++corsa;
          for (const a of aiuti) passate += a.f?.search?.valutate ?? 0; // disposizioni delle corse precedenti
          aiuti.length = 0;
          for (let i = 1; i < semiRef.current; i++) avviaAiutante(i, g, da);
        };
        // core liberati (scenario eliminato, potenza alzata): altre aiutanti dalla disposizione attuale
        const rinforza = rinforziRef.current[id] = () => {
          if (basta() || pausedRef.current) return;
          const f = principale, da = f ? { placements: f.placements, roads: f.roads, ...(f.due ? { blocchi: f.due } : {}) } : undefined;
          for (let i = 1; i < semiRef.current; i++) if (!aiuti.some(a => a.vivo && a.i === i)) avviaAiutante(i, corsa, da);
        };
        /** Voto di una disposizione mostrata: fuori → deficit → strade → buchi. */
        const voto = (f: PlannerFrame) => [f.search?.esclusi ?? 99, f.search?.deficit ?? 0, f.roads.size, f.search?.buchi ?? 0];
        const meglio = (a: PlannerFrame, b: PlannerFrame) => {
          const [x, y] = [voto(a), voto(b)];
          for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i]! < y[i]!;
          return false;
        };
        const adotta = (): StatoManuale | null => {
          if (!principale?.search || basta() || pausedRef.current) return null;
          let mig: (typeof aiuti)[number] | null = null;
          for (const a of aiuti) {
            const f = a.f;
            if (!f?.search || f === a.inviato || (f.search.scollegate ?? 0) > 0) continue;
            if (meglio(f, mig?.f ?? principale)) mig = a;
          }
          if (!mig?.f) return null;
          mig.inviato = mig.f;
          // (con i blocchi a due corsie dell'aiutante: può averli spostati; senza,
          // la principale teneva i suoi e il 2×2 si vedeva come 4 strade semplici)
          return { placements: mig.f.placements, roads: mig.f.roads, ...(mig.f.due ? { blocchi: mig.f.due } : {}) };
        };
        const somma = (f: PlannerFrame): PlannerFrame => {
          principale = f;
          if (!f.search || !aiuti.length) return f;
          // disposizioni provate da tutta la squadra
          let n = f.search.valutate + passate;
          for (const a of aiuti) n += a.f?.search?.valutate ?? 0;
          return { ...f, search: { ...f.search, valutate: n } };
        };
        if (semiRef.current > 1) lanciaAiuti(riprendiDa?.stato);
        try {
          // in un Web Worker (parallelo.ts): ogni ricerca su un core suo
          await runCompletionParallela(prob, {
            ...opzioni, ...argsP, ...(riprendiDa ? { riprendiDa } : {}),
            onFrame: f => setF(somma(f)),
            adotta,
            waitResume: () => opzioni.waitResume().then(s => {
              const f = principale;
              if (!basta() && semiRef.current > 1) lanciaAiuti(s ?? (f ? { placements: f.placements, roads: f.roads, ...(f.due ? { blocchi: f.due } : {}) } : undefined));
              return s;
            }),
          });
        } finally {
          chiusa = true;
          if (rinforziRef.current[id] === rinforza) delete rinforziRef.current[id];
        }
        if (superata()) return; // i comandi in attesa sono della corsa nuova
        // catene rimontate nell'editor con un altro numero di anelli: si riparte
        // (in pausa) col problema nuovo dalla disposizione modificata
        const rifai = rifaiRef.current[id];
        if (rifai) {
          delete rifaiRef.current[id];
          if (fermato() || gen !== genRef.current) break;
          riprendiDa = { stato: rifai, valutate: (principale as PlannerFrame | null)?.search?.valutate ?? 0 };
          // (21/11/2026, bug su Dorotea: tutte le code su un serpente solo) la
          // partenza dello scenario aveva le voci di catena del problema vecchio:
          // la ricerca parametrica, tornando alla partenza, cercava edifici che
          // non esistono più e il worker si fermava con un errore (scenario
          // bloccato, Smussa senza effetto). Ora la partenza è la disposizione
          // dell'editor, col problema nuovo.
          args = { ...args, initial: { placements: rifai.placements, roads: rifai.roads } };
          continue;
        }
        const prima = primaRef.current[id];
        if (!annullaRef.current[id] || !prima || fermato() || gen !== genRef.current) break;
        annullaRef.current[id] = false;
        primaRef.current[id] = null;
        modRef.current[id] = false;
        setFilling(s => ({ ...s, [id]: false }));
        setF({ ...prima.f, done: false });
        riprendiDa = { stato: { placements: prima.f.placements, roads: prima.f.roads, ...(prima.f.due ? { blocchi: prima.f.due } : {}) }, valutate: prima.valutate };
      }
      annullaRef.current[id] = false;
    };
    /** Partenze alternative (margine dal bordo, nuclei a due corsie): breve
     *  ricerca su ognuna, in parallelo nei worker, e si tiene la migliore:
     *  meno edifici con strada fuori, poi meno deficit di spazio, poi meno
     *  strade (a parità la prima). */
    /** Edifici a due corsie che una partenza lascia fuori (non piazzati). */
    const dueFuori = (pl: ReadonlyMap<string, unknown>) => problem.buildings.filter(b => richiedeDueCorsie(b) && !pl.has(b.id)).length;
    /** (04/12/2026, utente) la preparazione (scelta del municipio, partenze) si ferma con la pausa della
     *  ricerca, non con quella del completamento: lì si fermano solo i riempimenti, e lo scenario
     *  si mette in pausa quando ci arriva. */
    const pausaPreparazione = () => pausedRef.current && !finishRef.current;
    const scegliPartenza = async (cand: Array<Pick<CompletionOptions, "initial" | "geometry" | "fissi" | "girandola" | "stradeFisse">>): Promise<number> => {
      if (cand.length < 2) return 0;
      impostaFase(id, { k: "plannerPhaseStart", n: cand.length });
      const ris = await Promise.all(cand.map(c => runCompletionParallela(problem, {
        ...c, delayMs: 0, onFrame: () => {}, shouldStop: fermato, limiteValutate: VALUTATE_SCELTA_MARGINE, soloRicerca: true, riposo: () => riposoRef.current,
        attendiInPausa: pausaPreparazione,
      })));
      // (19/11/2026, rebelmartin) Prima gli edifici a due corsie che la partenza
      // lascia fuori: la ricerca breve non lo vede (li prova come edifici normali,
      // attaccati a strade a una corsia) e premiava la rete a pettine, che in 800
      // prove esclude meno edifici ma ha il doppio delle strade.
      const voto = (f: PlannerFrame, i: number) => [dueFuori(cand[i]!.initial!.placements), f.search?.esclusi ?? 99, f.search?.deficit ?? 0, f.roads.size];
      let mig = 0;
      ris.forEach((f, i) => { const [a, b] = [voto(f, i), voto(ris[mig]!, mig)]; if ((a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]! || a[3]! - b[3]!) < 0) mig = i; });
      return mig;
    };
    /** Rete a pettine (dueCorsie.ts) quando i nuclei non bastano: qualche
     *  edificio a due corsie resterebbe fuori. Dipende solo dalla posizione del
     *  municipio: calcolata una volta per posizione (r3/r4/r5 la condividono). */
    /** Nuclei a due corsie (dueCorsie.ts) calcolati in un worker (21/11/2026: nella
     *  pagina la bloccavano per secondi); nessun worker senza edifici a due corsie. */
    const nucleiDi = async (base: { placements: ReadonlyMap<string, { x: number; y: number }>; roads: ReadonlySet<string> }, fissi: readonly string[], raccordo?: { eastMidY: number }, bracci?: ReadonlyArray<readonly string[]>): Promise<Nucleo[]> =>
      problem.buildings.some(richiedeDueCorsie)
        ? (impostaFase(id, { k: "plannerPhaseTwoLane" }), nucleiParallela(problem, base, { fissi, max: 3, ...(raccordo ? { raccordo } : {}), ...(bracci ? { bracci } : {}) }))
        : [];
    const pettineSeServe = async (nuclei: Nucleo[], base: { placements: ReadonlyMap<string, { x: number; y: number }>; roads: ReadonlySet<string> }): Promise<Nucleo[]> => {
      if (fermato() || !problem.buildings.some(richiedeDueCorsie)) return [];
      if (nuclei.length && Math.min(...nuclei.map(n => n.fuori)) === 0) return [];
      const th = problem.buildings.find(b => b.isTownhall);
      const p = th ? base.placements.get(th.id) : undefined;
      if (!p) return [];
      if (pettineRef.current.problem !== problem) pettineRef.current = { problem, mappa: new Map() };
      const k = `${p.x},${p.y}`;
      let r = pettineRef.current.mappa.get(k);
      // (la promessa in cache: gli scenari che partono insieme la condividono)
      if (!r) {
        const mappa = pettineRef.current.mappa;
        r = nucleiParallela(problem, base, { max: 2, pettine: true });
        mappa.set(k, r);
        r.catch(() => mappa.delete(k)); // (un errore non resta in cache)
      }
      return r;
    };
    const conNucleo = (n: Nucleo | undefined) => {
      dueRef.current = { ...dueRef.current, [id]: n ? n.blocchi : [] };
    };
    if (sc.attuale) {
      // Configurazione attuale: la città com'è è la base (anche della ricerca
      // parametrica) e la disposizione da cui riparte la ricerca locale, come
      // dopo una modifica nell'editor. Verticale "fuori mappa" (stradaVX a
      // sinistra di tutto): nessun edificio è nella parte ovest intoccabile.
      const st = statoAttuale;
      const th = problem.buildings.find(b => b.isTownhall);
      if (!st || !th) return;
      if (st.rag !== catene) scenRef.current = { ...scenRef.current, [id]: { gen, rag: st.rag } };
      const pa = st.rag.problem;
      dueRef.current = { ...dueRef.current, [id]: st.blocchi };
      setF({ placements: new Map(st.placements), roads: new Set(st.roads), probe: null, lastPath: [], placed: st.placements.size, unplaced: [], iterations: 0, done: false });
      const due = pa.buildings.filter(b => richiedeDueCorsie(b) && st.placements.has(b.id)).map(b => b.id);
      await corri({
        initial: { placements: st.placements, roads: st.roads },
        geometry: { stradaVX: problem.minX - 1, eastMidY: th.origY + Math.floor(th.h / 2) },
        fissi: due, ...(st.blocchi.length ? { stradeFisse: celleBlocchi(st.blocchi) } : {}),
        // la città com'è non ha la verticale del builder: la ricerca deve poter aprire rami nuovi
        rami: true,
        // e gli edifici senza strada restano dove sono, se il posto è ancora libero
        posizioniSenzaStrada: pa.buildings.filter(b => !b.isTownhall && b.roadLevel <= 0 && !eNuovo(b.id)).map(b => [b.id, { x: b.origX, y: b.origY }] as const),
      }, st);
      if (!superata()) setSearching(s => ({ ...s, [id]: false }));
      return;
    }
    if (!v) {
      // Girandola: scelta della posizione del municipio (brevi ricerche), poi
      // ricerca e completamento come gli altri scenari.
      const vuoto = (): PlannerFrame => ({ placements: new Map(), roads: new Set(), probe: null, lastPath: [], placed: 0, unplaced: [], iterations: 0, done: false });
      // Prima girandola: municipio al centro, parte subito. Seconda: la
      // posizione migliore delle prove brevi (diversa dal centro).
      let base: BaseGirandola | null | undefined;
      if (sc.gir !== 1) base = baseCentrale(problem);
      else {
        setF(vuoto());
        // Le prove si vedono subito (municipio, bracci e la loro breve ricerca),
        // senza le statistiche della ricerca (ripartono a ogni posizione).
        impostaFase(id, { k: "plannerPhaseTownhall" });
        const centro = baseCentrale(problem);
        const scelte = await scegliGirandolaParallela(problem, {
          shouldStop: fermato, attendiInPausa: pausaPreparazione,
          // (17/11/2026, utente) Le prove sono divise fra più worker, anche oltre
          // la potenza scelta: per quei pochi secondi lo scenario non ha ancora
          // aiutanti al lavoro. Metà dei core, al massimo 8; con MAX almeno le
          // ricerche che gli spettano. Stesse basi scelte, in meno tempo.
          lavoratori: Math.max(semiRef.current, Math.min(8, Math.floor(coreDisponibili() / 2))),
          onFrame: f => setF({ ...f, search: undefined, done: false }),
        });
        base = scelte.find(b => !centro || b.tx !== centro.tx || b.ty !== centro.ty || b.specchio !== centro.specchio);
      }
      if (!base || fermato()) return;
      // Strade a due corsie: nuclei candidati attorno al municipio (dueCorsie.ts),
      // più la rete a pettine se i nuclei lasciano fuori edifici a due corsie
      // (con i bracci: anche 1-4 bracci a due corsie, vedi nucleiDueCorsie)
      const nuclei0 = await nucleiDi(base, [], undefined, base.bracci);
      const nuclei = [...nuclei0, ...await pettineSeServe(nuclei0, base)];
      if (fermato()) return;
      const opz = (n?: Nucleo) => ({
        initial: n ? { placements: n.placements, roads: n.roads } : { placements: base.placements, roads: base.roads },
        geometry: n?.geometry ?? base.geometry, fissi: n ? n.fissi : [],
        // (la rete a pettine non usa i bracci della girandola)
        ...(n?.geometry ? {} : { girandola: { bracci: base.bracci } }),
        ...(n ? { stradeFisse: celleBlocchi(n.blocchi) } : {}),
        // (21/11/2026) finché un edificio con strada resta fuori la ricerca può
        // aprire rami nuovi (vicinato "prolungamento", come nella Configurazione
        // attuale): nelle città grandi la girandola non riusciva a farli entrare
        // (rebelmartin: 43 fuori dopo 20000 disposizioni, ora 0). Le città dove
        // entrano tutti restano identiche.
        rami: true,
      });
      let nucleo: Nucleo | undefined;
      if (nuclei.length) {
        setF({ placements: base.placements, roads: base.roads, probe: null, lastPath: [], placed: base.placements.size, unplaced: [], iterations: 0, done: false });
        nucleo = nuclei[await scegliPartenza(nuclei.map(n => opz(n)))];
        if (fermato()) return;
      }
      conNucleo(nucleo);
      await corri(opz(nucleo));
      if (!superata()) setSearching(s => ({ ...s, [id]: false }));
      return;
    }
    // Partenze candidate: con o senza margine vietato dal bordo (sc.alt) e,
    // se la città ha edifici a due corsie, i nuclei di ognuna (dueCorsie.ts).
    const fine = (b: BuilderVariant) => b.stages[b.stages.length - 1]!;
    const candidati: Array<{ b: BuilderVariant; n?: Nucleo }> = [];
    for (const b of sc.alt ? [v, sc.alt] : [v]) {
      const nuclei0 = await nucleiDi(fine(b), b.fissi, b.geometry);
      const nuclei = [...nuclei0, ...(b === v ? await pettineSeServe(nuclei0, fine(b)) : [])];
      if (fermato()) return;
      if (nuclei.length) for (const n of nuclei) candidati.push({ b, n }); else candidati.push({ b });
    }
    const opzB = (c: { b: BuilderVariant; n?: Nucleo }) => ({
      initial: c.n ? { placements: c.n.placements, roads: c.n.roads } : { placements: fine(c.b).placements, roads: fine(c.b).roads },
      geometry: c.n?.geometry ?? c.b.geometry, fissi: c.n ? c.n.fissi : c.b.fissi,
      ...(c.n ? { stradeFisse: celleBlocchi(c.n.blocchi) } : {}),
    });
    let scelto = candidati[0]!;
    if (candidati.length > 1) {
      setF({ ...fine(v), probe: null, lastPath: [], placed: fine(v).placements.size, unplaced: [], iterations: 0, done: false });
      scelto = candidati[await scegliPartenza(candidati.map(opzB))]!;
      if (fermato()) return;
      v = scelto.b;
    }
    conNucleo(scelto.n);
    let prev: BuilderVariant["stages"][number] | null = null;
    // (con la rete a pettine le fasi del builder non servono: si parte dalla rete)
    if (!scelto.n?.geometry) for (const [i, s] of v.stages.entries()) {
      if (fermato()) return;
      const nuovi = [...s.placements.keys()].filter(id => !prev?.placements.has(id));
      const nb = nuovi.length === 1 ? byId.get(nuovi[0]!) : undefined;
      const np = nb ? s.placements.get(nb.id)! : null;
      setF({
        placements: s.placements, roads: s.roads,
        probe: nb && np ? { x: np.x, y: np.y, w: nb.w, h: nb.h } : null,
        lastPath: [],
        placed: s.placements.size, unplaced: [], iterations: i, done: false,
      });
      prev = s;
      await sleep(0);
    }
    if ((!prev && !scelto.n?.geometry) || fermato()) return;
    if (scelto.n) {
      setF({ placements: scelto.n.placements, roads: scelto.n.roads, probe: null, lastPath: [], placed: scelto.n.placements.size, unplaced: [], iterations: v.stages.length, done: false });
      await sleep(0);
    }
    const o = opzB(scelto);
    await corri({ ...o, initial: { placements: new Map(o.initial.placements), roads: new Set(o.initial.roads) } });
    if (!superata()) setSearching(s => ({ ...s, [id]: false }));
  };

  /** (04/12/2026, bug dell'utente) numero della corsa: solo l'ultima rimette `running` a falso. */
  const corsaRef = useRef(0);
  const start = async () => {
    const miaCorsa = ++corsaRef.current;
    const genCorsa = ++genRef.current;
    stopRef.current = false;
    finishRef.current = false;
    setCompletando(false);
    stopFillRef.current = false;
    pausedRef.current = false;
    setPaused(false);
    setRicerca(tutte(null)); azzeraFasi();
    autoRef.current = tutte(null); setManuali(tutte(false));
    primaRef.current = tutte(null); annullaRef.current = tutte(false);
    setRunning(true);
    // (04/12/2026, bug dell'utente) uno scenario in errore (worker interrotto) faceva fallire
    // Promise.all: la corsa non finiva mai e il nastro restava bloccato (tutto spento, anche Reset).
    // Ora gli altri scenari vanno avanti e alla fine `running` torna comunque falso.
    try {
    let out = outcome;
    if (out === undefined) {
      await sleep(30); // lascia disegnare lo stato "in esecuzione" (il builder è sincrono)
      if (genCorsa !== genRef.current) return; // città cambiata nel frattempo
      const os = runBuilder(problem);
      // stessa costruzione senza le distanze dal bordo vietate (Passo 7): se la
      // partenza cambia, all'avvio dello scenario si sceglie la migliore
      const osL = os ? runBuilder(problem, { margineLibero: true }) : null;
      const firma = (b: BuilderVariant) => { const f = b.stages[b.stages.length - 1]!; return JSON.stringify([[...f.placements].sort((p, q) => (p[0] < q[0] ? -1 : 1)), [...f.roads].sort()]); };
      const lista: Scenario[] = (os?.variants ?? []).map(v => {
        const alt = osL?.variants.find(t => t.name === v.name);
        return { id: v.name, v, raccordo: v.name === "r3" ? 3 : v.name === "r4" ? 4 : 5, ...(alt && firma(alt) !== firma(v) ? { alt } : {}) };
      });
      // Scenario "Girandola" (municipio con quattro bracci), sempre in più.
      // Due girandole (richiesta dell'utente), ognuna con la sua ricerca
      // lunga: municipio al centro; municipio nella posizione migliore delle
      // prove brevi.
      if (problem.buildings.some(b => b.isTownhall)) lista.push({ id: "gir", v: null, raccordo: 0, gir: 0 }, { id: "gir2", v: null, raccordo: 0, gir: 1 });
      if (statoAttuale && problem.buildings.some(b => b.isTownhall)) lista.push({ id: "att", v: null, raccordo: 0, attuale: true });
      out = lista.length ? lista : null;
      setOutcome(out);
    }
    eliminatiRef.current = new Set();
    setEliminati(new Set());
    dueRef.current = tutte([]);
    if (out) {
      const c = carico(out.length, potenzaRef.current);
      semiRef.current = c.semi; riposoRef.current = c.riposo;
      // Tutti gli scenari procedono in parallelo (si alternano a ogni pausa).
      // (a fine corsa nessun messaggio di fase resta acceso)
      const esiti = await Promise.allSettled(out.map(sc => eseguiVariante(sc).finally(() => { if (genCorsa === genRef.current) impostaFase(sc.id, null); })));
      esiti.forEach((e, i) => {
        if (e.status !== "rejected") return;
        const id = out![i]!.id;
        console.error(`[Planner] scenario ${id} interrotto da un errore:`, e.reason);
        if (genCorsa !== genRef.current) return;
        setSearching(s => ({ ...s, [id]: false })); setFilling(s => ({ ...s, [id]: false })); setInPausa(s => ({ ...s, [id]: false }));
      });
    } else if (!stopRef.current) {
      await runPlaceholderPlanner(problem, { delayMs, onFrame: setSoloFrame, shouldStop: () => stopRef.current });
    }
    } catch (e) {
      console.error("[Planner] corsa interrotta da un errore:", e);
    } finally {
      if (miaCorsa === corsaRef.current) setRunning(false);
    }
  };
  /** Reset: interrompe anche una corsa in pausa. */
  const reset = () => {
    // (04/12/2026) corsa "in stallo" (niente ricerca, riempimento né Smussa ma ancora in corsa):
    // si chiude qui, senza aspettare scenari che potrebbero non finire mai
    if (running && !anySearching && !anyFilling && !smussando) { corsaRef.current++; setRunning(false); }
    setCompletando(false);
    stopSmussaRef.current = true;
    stopRef.current = true;
    genRef.current++;
    riprendi();
    setSearching(tutte(false));
    setFilling(tutte(false));
    setInPausa(tutte(false));
    framesRef.current = tutte(null);
    setFrames(tutte(null)); setSoloFrame(null); setRicerca(tutte(null)); azzeraFasi();
    autoRef.current = tutte(null); setManuali(tutte(false));
    primaRef.current = tutte(null); annullaRef.current = tutte(false);
    // come alla prima apertura: niente riquadri degli scenari (si ricalcolano a
    // Ottimizza) e scenari eliminati di nuovo disponibili
    setOutcome(undefined);
    eliminatiRef.current = new Set(); setEliminati(new Set());
    dueRef.current = tutte([]);
    // (04/12/2026, utente) le modifiche di "Modifica città" restano: si tolgono solo con "Ripristina città"
  };
  /** Scenari visibili (calcolati e non eliminati). */
  const visibili = (outcome ?? []).filter(sc => !eliminati.has(sc.id));
  const anySearching = visibili.some(sc => searching[sc.id]);
  const anyFilling = visibili.some(sc => filling[sc.id]);
  // (30/11/2026, utente su Discord) Ricerche concluse da sole (limite di
  // disposizioni o nessun miglioramento possibile): gli scenari passano al
  // riempimento senza COMPLETA. Il nastro restava con Pausa, Smussa, Completa
  // e Reset spenti (completando falso e nessuna ricerca attiva): ora si
  // comporta come dopo COMPLETA, con Completa che diventa la Pausa del riempimento.
  // (04/12/2026, bug dell'utente) non in pausa: dopo "Annulla completamento" (che mette in pausa) gli
  // scenari che riempivano senza una disposizione di prima (ricerca già conclusa da sola) continuano a
  // riempire mentre gli altri ripartono; l'effetto riaccendeva il completamento e Ottimizza restava
  // spento (Pausa grigia) senza modo di far ripartire la ricerca.
  useEffect(() => {
    if (running && !paused && !completando && !anySearching && anyFilling) setCompletando(true);
  }, [running, paused, completando, anySearching, anyFilling]);
  /** Potenza della CPU: ricalcola ricerche e pause; si applica subito alla corsa in atto. */
  const setPotenza = (p: Potenza) => {
    setPotenzaS(p);
    potenzaRef.current = p;
    try { localStorage.setItem(CHIAVE_POTENZA, p); } catch { /* storage non disponibile */ }
    const attivi = (outcome ?? []).filter(sc => !eliminatiRef.current.has(sc.id)).length;
    if (!attivi) return;
    const c = carico(attivi, p);
    semiRef.current = c.semi; riposoRef.current = c.riposo;
    for (const f of Object.values(rinforziRef.current)) f?.();
  };
  /** Cestino: ferma ed elimina uno scenario (resta almeno uno). */
  const elimina = (id: VName) => {
    eliminatiRef.current = new Set([...eliminatiRef.current, id]);
    setEliminati(new Set(eliminatiRef.current));
    const res = resumeRef.current[id];
    if (res) { delete resumeRef.current[id]; res(null); }
    setSearching(s => ({ ...s, [id]: false }));
    setFilling(s => ({ ...s, [id]: false }));
    setInPausa(s => ({ ...s, [id]: false }));
    // i core dello scenario eliminato passano agli altri ancora in ricerca
    const restano = (outcome ?? []).filter(sc => !eliminatiRef.current.has(sc.id)).length;
    if (restano > 0) {
      const c = carico(restano, potenzaRef.current);
      semiRef.current = c.semi; riposoRef.current = c.riposo;
      for (const f of Object.values(rinforziRef.current)) f?.();
    }
  };

  /** Riga di stato di una mappa: edifici CON STRADA piazzati (verde = tutti,
   *  rosso = ne mancano), strade attuali/della città di partenza (verde = meno della città di partenza, rosso = di più)
   *  e disposizioni provate dalla ricerca. */
  /** Valori derivati di un fotogramma (revisione del 16/11/2026): calcolati una
   *  volta per fotogramma e non a ogni render per tutti gli scenari. I
   *  fotogrammi non vengono mai modificati sul posto (ogni aggiornamento ne crea
   *  uno nuovo), quindi il fotogramma stesso fa da chiave; con oggetti stabili
   *  MapCanvas ridisegna solo la mappa che è cambiata. `mosse` (frecce di
   *  "Sposta tutto" e specchi possibili) si calcola solo quando serve, in pausa. */
  type Derivati = {
    pn: PlannerProblem; eff: ReturnType<typeof calcolaRoadEff>; vuote: ReturnType<typeof calcolaStradeVuote>;
    evidenzia: ReadonlySet<string>; angoli: number;
    mosse?: { sposta: Record<string, boolean>; specchio: { h: boolean; v: boolean } };
  };
  const derivatiRef = useRef(new WeakMap<PlannerFrame, Derivati>());
  const derivati = (f: PlannerFrame, pn: PlannerProblem): Derivati => {
    let d = derivatiRef.current.get(f);
    if (!d || d.pn !== pn) {
      const eff = calcolaRoadEff(pn.buildings, f.placements, f.roads);
      d = { pn, eff, vuote: calcolaStradeVuote(pn.buildings, f.placements, f.roads, pn.cells),
        evidenzia: new Set(eff.voci.map(v => v.id)), angoli: contaAngoli(pn, f.placements, f.roads) };
      derivatiRef.current.set(f, d);
    }
    return d;
  };
  const mosseDi = (f: PlannerFrame, n: VName) => {
    const d = derivati(f, problemDi(n));
    d.mosse ??= {
      sposta: Object.fromEntries(([[-1, 0], [0, -1], [0, 1], [1, 0]] as const).map(([dx, dy]) => [`${dx},${dy}`, !!traslato(f, dx, dy, n)])),
      specchio: { h: !!specchiato(f, "h", n), v: !!specchiato(f, "v", n) },
    };
    return d.mosse;
  };
  const conStradaP = useMemo(() => problem.buildings.filter(b => !b.isTownhall && b.roadLevel > 0), [problem]);
  const senzaStradaP = useMemo(() => problem.buildings.filter(b => !b.isTownhall && b.roadLevel === 0), [problem]);
  /** Pannello degli edifici non ancora piazzati (19/11/2026, utente): al passaggio
   *  del mouse sul conteggio rosso "Con strada" / "Senza strada". Fotografia al
   *  momento del passaggio; posizione fissa per non essere tagliato dalle schede. */
  const [mancanti, setMancanti] = useState<{ x: number; y: number; sopra: number; titolo: string; voci: Array<{ name: string; w: number; h: number; n: number }> } | null>(null);
  const conteggio = (piazzati: number, tutti: readonly PlannerBuilding[], f: PlannerFrame, titolo: string) => {
    const ok = piazzati >= tutti.length;
    // (anche il verde chiude il pannello: se durante la ricerca il numero diventa
    //  verde sotto il mouse, l'elemento resta lo stesso e il pannello non resta appeso)
    if (ok) return <b className="text-emerald-400" onMouseLeave={() => setMancanti(null)}>{piazzati}/{tutti.length}</b>;
    const apri = (e: { currentTarget: EventTarget }) => {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      // raggruppati per nome e dimensioni (lato lungo prima), poi per area decrescente
      const m = new Map<string, { name: string; w: number; h: number; n: number }>();
      for (const b of tutti) {
        if (f.placements.has(b.id)) continue;
        const w = Math.max(b.w, b.h), h = Math.min(b.w, b.h), k = `${b.name}|${w}|${h}`;
        const v = m.get(k);
        if (v) v.n++; else m.set(k, { name: b.name, w, h, n: 1 });
      }
      const voci = [...m.values()].sort((a, b) => b.w * b.h - a.w * a.h || a.name.localeCompare(b.name));
      setMancanti({ x: r.left, y: r.bottom, sopra: r.top, titolo, voci });
    };
    return (
      <b className="cursor-help text-red-400 underline decoration-dotted underline-offset-2"
        onMouseEnter={apri} onMouseLeave={() => setMancanti(null)}>{piazzati}/{tutti.length}</b>
    );
  };
  const stats = (f: PlannerFrame | null, valutate?: number, n?: VName) => {
    if (!f) return null;
    // (scenario con le catene rimontate: le sue voci)
    const pn = problemDi(n);
    const conStrada = pn === problem ? conStradaP : pn.buildings.filter(b => !b.isTownhall && b.roadLevel > 0);
    const senzaStrada = pn === problem ? senzaStradaP : pn.buildings.filter(b => !b.isTownhall && b.roadLevel === 0);
    const piazzati = conStrada.filter(b => f.placements.has(b.id)).length;
    const piazzatiSenza = senzaStrada.filter(b => f.placements.has(b.id)).length;
    return (
    <span className="text-slate-400">
      {t("plannerStatsPlaced", uiLang)} {conteggio(piazzati, conStrada, f, t("plannerMissingWithRoad", uiLang))}
      {" · "}{t("plannerStatsNoRoad", uiLang)} {conteggio(piazzatiSenza, senzaStrada, f, t("plannerMissingNoRoad", uiLang))}
      {" · "}{t("plannerStatsRoads", uiLang)} <b className={f.roads.size < problem.originalRoadCells ? "text-emerald-400" : f.roads.size > problem.originalRoadCells ? "text-red-400" : "text-slate-100"}>{f.roads.size}/{problem.originalRoadCells}</b>
      {" · "}<span title={t("plannerStatsCornersTitle", uiLang)}>{t("plannerStatsCorners", uiLang)} <b className="text-slate-100">{derivati(f, pn).angoli}</b></span>
      {valutate !== undefined && <>{" · "}{valutate.toLocaleString(uiLang === "en" ? "en-US" : "it-IT")} {t("plannerStatsLayouts", uiLang)}</>}
    </span>
    );
  };

  /** Edifici (catene riscomposte) e strade di una soluzione, come cityMapBuildings. */
  const edificiFrame = (f: PlannerFrame, n?: VName): CityMapBuilding[] => {
    const edifici: CityMapBuilding[] = [];
    const posizioni = espandiCatene(f.placements, ragDi(n).blocchi);
    for (const b of cityMapBuildings) {
      if (b.type === "street") continue;
      const p = posizioni.get(b.mapEntityId);
      if (p) edifici.push({ ...b, x: p.x, y: p.y });
    }
    // strade a due corsie: un blocco 2×2 (tipo di strada 2×2 della città) per
    // ogni blocco del nucleo; tutte le altre strade a una corsia (tipo 1×1)
    const s1 = cityMapBuildings.find(b => b.type === "street" && b.w === 1 && b.h === 1);
    // (se la città non ha ancora strade a due corsie piazzate: la Strada asfaltata del gioco)
    const s2 = cityMapBuildings.find(b => b.type === "street" && b.w === 2 && b.h === 2)
      ?? { entityId: STRADA_2X2_DEFAULT, name: t("plannerTwoLaneRoad", uiLang) };
    const blocchi = (f.due ?? (n ? dueRef.current[n] : [])).filter(k => celleBlocchi([k]).every(c => f.roads.has(c)));
    const in2 = new Set(celleBlocchi(blocchi));
    for (const k of blocchi) {
      const [x, y] = k.split(",").map(Number) as [number, number];
      edifici.push({
        entityId: s2.entityId, mapEntityId: `planner-road2-${k}`, name: s2.name, x, y, w: 2, h: 2, type: "street",
        isGreatBuilding: false, isMilitary: false, isNeedlessRoad: false, isInactive: false, isSuppliesProducer: false, roadLevel: 0,
      });
    }
    for (const k of f.roads) {
      if (in2.has(k)) continue;
      const [x, y] = k.split(",").map(Number) as [number, number];
      edifici.push({
        entityId: s1?.entityId ?? "street", mapEntityId: `planner-road-${k}`, name: s1?.name ?? "", x, y, w: 1, h: 1, type: "street",
        isGreatBuilding: false, isMilitary: false, isNeedlessRoad: false, isInactive: false, isSuppliesProducer: false, roadLevel: 0,
      });
    }
    return edifici;
  };
  /** Terreno sbloccato come strisce orizzontali di celle contigue (UnlockedAreas). */
  const areeProblema = () => {
    const aree: Array<{ x: number; y: number; width: number; length: number }> = [];
    const pts = [...problem.cells].map(k => k.split(",").map(Number) as [number, number]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    for (const [x, y] of pts) {
      const u = aree[aree.length - 1];
      if (u && u.y === y && u.x + u.width === x) u.width++;
      else aree.push({ x, y, width: 1, length: 1 });
    }
    return aree;
  };
  const nomeFile = (n: VName, ext: string) => {
    const sc = outcome?.find(x => x.id === n);
    const disposizione = sc?.attuale ? "attuale" : sc && !sc.raccordo ? `girandola${sc.gir ? "2" : ""}` : `raccordo${sc?.raccordo ?? 3}`;
    return `${prefissoFile(nomePerFile)}-planner-${disposizione}-${localDateStamp()}.${ext}`;
  };
  /** Intestazione degli export: la città selezionata (undefined = quella impostata da App) o,
   *  per una città da JSON, giocatore, era, avatar e mondo del file. */
  const metaExport = (): MetaExport | undefined => esterna ? {
    ...(esterna.giocatore ? { player: { id: esterna.giocatore.id, name: esterna.giocatore.nome } } : {}),
    ...(esterna.giocatore?.era ? { currentEra: esterna.giocatore.era } : {}),
    ...(esterna.avatar ? { avatar: esterna.avatar } : {}),
    ...(esterna.mondo ? { mondo: esterna.mondo } : {}),
  } : undefined;
  /** Scarica la soluzione come JSON (stesso formato dell'export del pannello MAPPA).
   *  (07/12/2026, utente) gli spazi vuoti non si esportano: servono solo al Planner */
  const scaricaJsonFrame = (f: PlannerFrame, n: VName) => scaricaJson(esportaCittaJson(edificiFrame(f, n).filter(b => !eSpazio(b.mapEntityId)), areeProblema(), undefined, metaExport()), nomeFile(n, "json"));
  /** Scarica la mappa come PNG, con lo stesso disegno dell'export del pannello MAPPA (renderCityMapPng). */
  /** Riquadro delle modifiche per il PNG (Planner ed editor): undefined se la
   *  città non è modificata ("Modifica città"). */
  const riepilogoPng = (): RiepilogoPng | undefined => {
    const voci = (l: Array<{ name: string; w: number; h: number; eraPng?: string; nota?: string }>) => {
      const m = new Map<string, { v: (typeof l)[number]; n: number }>();
      for (const v of l) { const k = `${v.name}|${v.w}x${v.h}|${v.eraPng ?? ""}|${v.nota ?? ""}`; const e = m.get(k); if (e) e.n++; else m.set(k, { v, n: 1 }); }
      return [...m.values()].sort((a, b) => a.v.name.localeCompare(b.v.name))
        .map(({ v, n }) => ({ testo: `${n > 1 ? `${n}× ` : ""}${v.name}  (${v.w}×${v.h})`, ...(v.eraPng ? { era: v.eraPng } : {}), ...(v.nota ? { nota: v.nota } : {}) }));
    };
    // (08/12/2026, utente) accanto al nome l'era della copia quando non è quella del giocatore (in città e
    // in inventario ci possono essere copie di ere diverse) e "Database" per gli edifici dal Database;
    // "Inventario" non si scrive più (è il caso normale)
    const eraDiversa = (era?: string) => (era && eraInferiore(era, candidati.eraGiocatore) ? ageName(era, uiLang) : "");
    const tolti = cittaVera.filter(b => modifiche.tolti.has(b.mapEntityId)).map(b => ({ ...b, eraPng: eraDiversa(b.era) }));
    const celle = (l: Array<{ w: number; h: number }>) => l.reduce((t, b) => t + b.w * b.h, 0);
    const aggiunti = modifiche.aggiunti.map(a => ({ ...a.c, eraPng: eraDiversa(a.era), nota: a.fonte === "db" ? t("plannerEditFromDatabase", uiLang) as string : "" }));
    return contaCambi(modifiche) ? {
      titolo: t("plannerPngChangesTitle", uiLang),
      tolti: { titolo: t("plannerPngRemovedTitle", uiLang, tolti.length, celle(tolti)), voci: voci(tolti) },
      aggiunti: { titolo: t("plannerPngAddedTitle", uiLang, aggiunti.length, celle(aggiunti)), voci: voci(aggiunti) },
      // (la nota sul bordo bianco solo se ci sono edifici aggiunti)
      ...(aggiunti.length ? { nota: t("plannerPngChangesNote", uiLang) } : {}),
    } : undefined;
  };
  const scaricaPng = (f: PlannerFrame, n: VName) => {
    // (07/12/2026, utente) nel PNG lo spazio vuoto resta vuoto
    const edifici = edificiFrame(f, n).filter(b => !eSpazio(b.mapEntityId));
    const aree = areeProblema();
    try {
      const canvas = document.createElement("canvas");
      // "Modifica città": edifici aggiunti col bordo bianco e riquadro delle modifiche (riepilogoPng)
      renderCityMapPng(canvas, edifici.map(b => (eNuovo(b.mapEntityId) ? { ...b, nuovo: true } : b)), aree, 2, t("legendTownHall", uiLang), riepilogoPng());
      const link = document.createElement("a");
      link.download = nomeFile(n, "png");
      link.href = canvas.toDataURL("image/png");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("[FOE] Planner PNG export failed:", err);
    }
  };

  // ── Editor esterno (public/editor.html): canale bidirezionale con postMessage ──
  // "✏ Modifica" apre l'editor in una nuova scheda; l'editor risponde
  // {tipo:"pronto"} e riceve {tipo:"carica"} con la soluzione (formato
  // dell'export JSON + colori della vista MAPPA); "Applica al Planner"
  // rimanda {tipo:"applica"}, il Planner controlla e risponde {tipo:"esito"}.
  // Le modifiche a mano nel Planner (trascina, tasto destro, clic sulle
  // strade) sono state tolte: si modifica solo nell'editor.
  /** Scenario modificabile: in pausa (come le vecchie modifiche a mano) o a corsa finita. */
  const modificabile = (n: VName) => !!frames[n] && !eliminati.has(n) && (!running || (inPausa[n] && paused && !smussando));
  const titoloScenario = (n: VName) => {
    const sc = outcome?.find(x => x.id === n);
    if (sc?.attuale) return t("plannerScenarioCurrent", uiLang);
    return sc?.raccordo ? t("plannerScenarioConnector", uiLang, sc.raccordo) : t(sc?.gir ? "plannerScenarioPinwheel2" : "plannerScenarioPinwheel", uiLang);
  };
  /** Finestre dell'editor aperte: scenario, token dell'apertura, generazione
   *  della corsa all'invio e id del JSON → id degli edifici della città. */
  type InfoEditor = { n: VName; token: number; gen: number; idMap: Map<string, string> };
  const editorRef = useRef(new Map<Window, InfoEditor>());
  const tokenRef = useRef(0);
  const apriEditor = (n: VName) => {
    const w = window.open("/editor.html", `foe-editor-${n}`);
    if (!w) { alert(t("plannerPopupBlocked", uiLang)); return; }
    for (const x of [...editorRef.current.keys()]) if (x.closed) editorRef.current.delete(x);
    // Editor già aperto su questo scenario: se ha modifiche non applicate chiede conferma prima di ricaricarsi e,
    // con "Resta", deve ancora poter applicare. Il token cambia solo quando riceve di nuovo la città (inviaAEditor).
    if (!editorRef.current.has(w)) editorRef.current.set(w, { n, token: 0, gen: genRef.current, idMap: new Map() });
    w.focus();
  };
  const inviaAEditor = (w: Window, e: InfoEditor) => {
    const f = framesRef.current[e.n];
    if (!f) return;
    const edifici = edificiFrame(f, e.n);
    e.token = ++tokenRef.current;
    e.idMap = new Map();
    e.gen = genRef.current;
    const json = esportaCittaJson(edifici, areeProblema(), e.idMap, metaExport());
    const perId = new Map(edifici.map(b => [b.mapEntityId, b]));
    const colori: Record<string, string> = {};
    for (const [jid, mid] of e.idMap) {
      const b = perId.get(mid);
      if (b) colori[jid] = coloreEdificioMappa({
        ...b, isTownhall: b.type === "main_building", isStreet: b.type === "street",
        isGreatBuilding: b.isGreatBuilding || grandiEdifici.has(mid), roadLevel: (() => { const pb = byIdDi(e.n).get(mid); return pb ? pb.roadLevelVero ?? pb.roadLevel : b.roadLevel; })(),
      });
    }
    // edifici aggiunti con "Modifica città" (id del JSON) e riquadro delle modifiche, per il PNG dell'editor
    const nuovi = [...e.idMap].filter(([, mid]) => eNuovo(mid) && !eSpazio(mid)).map(([jid]) => jid);
    // (07/12/2026, utente) spazi vuoti: nell'editor solo il bordo (verde con strada, blu senza), nel PNG niente
    const vuoti = Object.fromEntries([...e.idMap].filter(([, mid]) => eSpazio(mid)).map(([jid, mid]) => [jid, (perId.get(mid)?.roadLevel ?? 0) > 0]));
    w.postMessage({ tipo: "carica", token: e.token, titolo: titoloScenario(e.n), nome: nomePerFile, json, colori, nomeMunicipio: t("legendTownHall", uiLang), lang: uiLang, nuovi, vuoti, riepilogo: riepilogoPng() }, location.origin);
  };
  /** Applica la città rimandata dall'editor; restituisce gli errori (vuoto = applicata). */
  const applicaDaEditor = (e: InfoEditor, dati: unknown): string[] => {
    if (e.gen !== genRef.current) return [t("plannerEditorRestarted", uiLang)];
    if (!modificabile(e.n)) return [t("plannerEditorPauseFirst", uiLang)];
    const f = framesRef.current[e.n]!;
    const rag = ragDi(e.n);
    const r = cittaDaEditor(dati, { raggruppamento: rag, idMap: e.idMap, frame: f, soloSenzaStrada: filling[e.n], lang: uiLang });
    if (r.errori.length) return r.errori;
    // Strade a due corsie: i blocchi 2×2 si possono spostare, aggiungere o
    // togliere (alla ripresa diventano le nuove strade fisse della ricerca),
    // purché allineati e collegati al municipio, con gli edifici a due corsie
    // accanto a un blocco collegato (verificaDueCorsie).
    const err2 = verificaDueCorsie(r.raggruppamento.problem, r.placements, r.blocchi, uiLang);
    if (err2.length) return err2;
    const { placements: pl, roads } = r;
    if (r.raggruppamento !== rag) scenRef.current = { ...scenRef.current, [e.n]: { gen: genRef.current, rag: r.raggruppamento } };
    applicaManuale(e.n, { ...f, placements: pl, roads, due: r.blocchi, lastPath: [], probe: null, placed: pl.size });
    if (r.raggruppamento.problem !== rag.problem) {
      // Catene con un altro numero di anelli: problema nuovo per lo scenario.
      // Le disposizioni salvate (Annulla modifiche / completamento) hanno le
      // voci vecchie; la ricerca in pausa riparte (in pausa) col problema nuovo.
      autoRef.current[e.n] = null;
      primaRef.current[e.n] = null;
      const res = resumeRef.current[e.n];
      if (res) {
        delete resumeRef.current[e.n];
        dueRef.current = { ...dueRef.current, [e.n]: [...r.blocchi] };
        rifaiRef.current[e.n] = { placements: pl, roads, blocchi: r.blocchi };
        res(null);
      }
    }
    return [];
  };
  const onMessageRef = useRef<(ev: MessageEvent) => void>(() => {});
  onMessageRef.current = (ev: MessageEvent) => {
    if (ev.origin !== location.origin) return;
    const w = ev.source as Window | null;
    const e = w ? editorRef.current.get(w) : undefined;
    if (!w || !e) return;
    const m = (ev.data ?? {}) as { tipo?: string; token?: number; json?: unknown };
    if (m.tipo === "pronto") inviaAEditor(w, e);
    else if (m.tipo === "applica" && m.token === e.token) {
      const errori = applicaDaEditor(e, m.json);
      w.postMessage({ tipo: "esito", token: e.token, ok: !errori.length, msg: errori.length ? errori.join("\n") : t("plannerAppliedTo", uiLang, titoloScenario(e.n)) }, location.origin);
    }
  };
  useEffect(() => {
    const h = (ev: MessageEvent) => onMessageRef.current(ev);
    window.addEventListener("message", h);
    return () => window.removeEventListener("message", h);
  }, []);

  // ── Nastro (2.0) ─────────────────────────────────────────────────────────
  // I gruppi si ricostruiscono quando cambia lo stato che mostrano (firma);
  // i click passano da azioniRef, così chiamano sempre le funzioni correnti.
  const azioniRef = useRef({ start, riprendi, pausa, smussa, completa, annullaCompletamento, annullaManuali, reset });
  azioniRef.current = { start, riprendi, pausa, smussa, completa, annullaCompletamento, annullaManuali, reset };
  const puoAnnullaCompl = completando && visibili.some(sc => primaRef.current[sc.id]);
  const puoAnnullaMan = (paused || !running) && !smussando && visibili.some(sc => manuali[sc.id]);
  const nModifiche = contaModifiche(modifiche);
  // (03/12/2026, utente) Modifica città: con la popolazione libera sotto zero gli edifici non si
  // possono posizionare, quindi Ottimizza resta spento (come Applica di Massimizza produzioni)
  const popInsufficiente = useMemo(() => !esterna && nModifiche > 0 && !!candidati.valori && candidati.popolazioneLibera !== undefined
    && popolazioneDopo(cittaVera, modifiche, candidati.valori, candidati.popolazioneLibera, b => b.isInactive || !!scollegatiIniziali?.has(b.mapEntityId)) < 0,
  [esterna, nModifiche, candidati, cittaVera, modifiche, scollegatiIniziali]);
  // "Statistiche attuali" (gruppo del nastro, in fondo): la città com'è ora.
  // Stessi conteggi delle righe degli scenari ("Con strada x/N", "Senza
  // strada x/N"): edifici del problema, municipio escluso, militari che
  // Alcatraz / Nave rendono senza strada già tra i "senza strada".
  const statistiche = useMemo(() => {
    let aCatena = 0;
    for (const bl of catene.blocchi.values()) aCatena += bl.membri.length;
    // forma degli edifici con strada (w = larghezza sulla mappa, h = altezza)
    let quadrati = 0, orizzontali = 0, verticali = 0;
    for (const b of conStradaP) { if (b.w === b.h) quadrati++; else if (b.w > b.h) orizzontali++; else verticali++; }
    return { conStrada: conStradaP.length, quadrati, orizzontali, verticali, senzaStrada: senzaStradaP.length, strade: problem.originalRoadCells, aCatena, set: edificiSet.length };
  }, [conStradaP, senzaStradaP, catene, problem, edificiSet]);
  const nomiSet = [...new Set(edificiSet.map(b => b.name))].sort().join(", ");
  const titoloCpu = (() => {
    // diagnostica: quanti core vede il browser, ricerche e pause calcolate
    const n = Math.max(1, visibili.length), c = carico(n, potenza), core = coreDisponibili();
    const lavoro = 1 / (1 + c.riposo);
    return t("plannerCpuTitle", uiLang, core, n, c.semi, Math.round(lavoro * 100), Math.round((100 * n * c.semi * lavoro) / core));
  })();
  /** (04/12/2026, bug dell'utente) scenari ancora nella preparazione (es. Girandola 2 che sceglie la
   *  posizione del municipio: può durare a lungo). COMPLETA premuto prima che finisse lasciava il
   *  nastro tutto spento (niente ricerca né riempimento da mettere in pausa) finché non finiva. */
  const preparando = visibili.some(sc => !!fasi[sc.id]);
  /** In corsa ma senza niente che cerca, riempie o smussa (al più scenari in preparazione): Reset resta usabile. */
  const stallo = running && !paused && !smussando && !anySearching && !anyFilling && visibili.length > 0;
  const firmaNastro = [running, paused, stallo, preparando, completando, anySearching, anyFilling, smussando, puoAnnullaCompl, puoAnnullaMan,
    !!esterna, !!visitata, nModifiche, popInsufficiente, pannelloModifica, pannelloMassimizza, videoAperto, potenza, titoloCpu, uiLang,
    mappa?.attiva ?? "-", statistiche.conStrada, statistiche.quadrati, statistiche.orizzontali, statistiche.verticali, statistiche.senzaStrada, statistiche.strade, statistiche.aCatena, statistiche.set, nomiSet].join("|");
  const mappaRef = useRef(mappa);
  mappaRef.current = mappa;
  const onNastroRef = useRef(onNastro);
  onNastroRef.current = onNastro;
  const io = useRef({}).current;
  useEffect(() => {
    const a = () => azioniRef.current;
    const L = (k: Parameters<typeof t>[0]) => t(k, uiLang) as string;
    const bloccato = running && !paused;
    const b = (id: string, icon: LucideIcon, label: string, onClick: () => void, extra: Partial<Extract<RibbonItem, { kind: "button" }>> = {}): RibbonItem =>
      ({ kind: "button", id, icon, label, onClick, ...extra });
    const ottimizza = !running ? b("ottimizza", Play, L("r2PlOptimize"), () => void a().start(), popInsufficiente ? { disabled: true, title: `${L("mxPop")}: ${L("mxPopNota").toLowerCase()}` } : {})
      : paused && !completando ? b("ottimizza", Play, L("r2PlOptimize"), () => a().riprendi(), { disabled: smussando, title: L("plannerResumeTitle") })
      : b("ottimizza", Pause, L("r2PlPause"), () => a().pausa(), { disabled: completando || !anySearching, title: L("plannerPauseTitle"), active: true });
    const smussaB = smussando ? b("smussa", Pause, L("r2PlPause"), () => { stopSmussaRef.current = true; }, { active: true })
      : b("smussa", Sparkles, L("r2PlSmooth"), () => void a().smussa(), { disabled: !paused || completando || !anySearching, title: L("plannerSmoothTitle") });
    const completaB = !completando ? b("completa", SkipForward, L("r2PlComplete"), () => a().completa(), { disabled: !paused || !anySearching || smussando, title: L("plannerCompleteTitle") })
      : paused ? b("completa", Play, L("r2PlComplete"), () => a().riprendi(), { title: L("plannerFillResumeTitle") })
      : b("completa", Pause, L("r2PlPause"), () => a().pausa(), { disabled: !anyFilling && !preparando, title: L("plannerFillPauseTitle"), active: true });
    const disposizione: RibbonItem[] = [smussaB, completaB];
    if (puoAnnullaCompl) disposizione.push(b("annullaCompl", Undo2, L("r2PlUndoComplete"), () => a().annullaCompletamento(), { title: L("plannerUndoCompleteTitle") }));
    if (puoAnnullaMan) disposizione.push(b("annullaMan", Undo2, L("r2PlUndoManual"), () => a().annullaManuali(), { title: L("plannerUndoManualTitle") }));
    // (04/12/2026, bug dell'utente) in corsa ma senza niente che cerca, riempie o costruisce la
    // partenza: Reset resta usabile, per uscire da uno stato bloccato
    disposizione.push(b("reset", RotateCcw, L("r2PlReset"), () => a().reset(), { disabled: bloccato && !stallo }));
    const gruppi: RibbonGroup[] = [
      { id: "pl-ricerca", label: L("r2GrpSearch"), icon: Play, priority: 3, rows: [[ottimizza]] },
      { id: "pl-disposizione", label: L("r2GrpLayout"), icon: Sparkles, priority: 2, rows: [disposizione] },
    ];
    // 2.0: Mappa anche con la città da JSON (Modifica solo con la città selezionata)
    if (mappa || !esterna) gruppi.push({ id: "pl-citta", label: L("r2GrpCity"), icon: MapIcon, priority: 1, rows: [[
      ...(mappa ? [b("mappa", MapIcon, L("r2Map"), () => mappaRef.current?.cambia(), { active: mappa.attiva })] : []),
      ...(!esterna ? [b("modifica", Pencil, L(visitata ? "r2PlEditCity" : "r2PlEditMax"), () => { setPannelloModifica(v => !v); setPannelloMassimizza(false); },
        // (04/12/2026, utente) con modifiche in città il pulsante è verde (niente numero)
        { active: pannelloModifica || nModifiche > 0, success: nModifiche > 0, disabled: bloccato, title: L(bloccato ? "plannerEditCityLocked" : "plannerEditCityTitle") }),
      // (04/12/2026, utente) Incrementa lavora sull'inventario: non nelle città visitate
      ...(visitata ? [] : [b("massimizza", TrendingUp, L("r2PlMaximize"), () => { setPannelloMassimizza(v => !v); setPannelloModifica(false); },
        { active: pannelloMassimizza, title: L("r2PlMaximizeTitle") })])] : []),
    ]] });
    gruppi.push(
      { id: "pl-cpu", label: L("r2GrpCpu"), icon: Cpu, rows: [[{ kind: "custom", id: "cpu", render: () => (
        <span className="inline-flex overflow-hidden rounded-md border border-slate-700" role="group" aria-label={L("plannerCpuGroup")} title={titoloCpu}>
          {(["min", "med", "max"] as const).map(p => (
            <button key={p} type="button" aria-pressed={potenza === p} onClick={() => setPotenza(p)}
              className={`px-2 py-1 text-[11px] font-bold ${potenza === p ? "bg-sky-700 text-white" : "text-slate-300 hover:bg-slate-800"}`}>{p.toUpperCase()}</button>
          ))}
        </span>
      ) }]] },
      { id: "pl-aiuto", label: L("r2GrpHelp"), icon: Clapperboard, rows: [[b("video", Clapperboard, L("r2PlVideo"), () => setVideoAperto(v => !v), { title: L("plannerVideoTitle"), active: videoAperto })]] },
      { id: "pl-statistiche", label: L("r2GrpCurrentStats"), icon: ChartColumn, rows: [[{ kind: "custom", id: "statistiche", render: () => {
        const voce = (etichetta: string, valore: number, avviso?: string, dettaglio?: string) => (
          <span className={`flex items-center justify-between gap-2 whitespace-nowrap ${avviso ? "rounded border border-amber-500/70 bg-amber-950/60 px-1 text-amber-200" : ""} ${dettaglio !== undefined ? "border-l border-sky-700/70 pl-2" : ""}`} title={avviso ?? dettaglio}>
            <span className={avviso ? "" : "text-slate-400"}>{etichetta}</span>
            <span className={`font-mono font-semibold ${avviso ? "" : "text-slate-100"}`}>{valore.toLocaleString(uiLang === "it" ? "it-IT" : "en-US")}</span>
          </span>
        );
        return (
          <div className="grid grid-flow-col grid-rows-3 gap-x-4 gap-y-[3px] text-[11px] leading-[22px]">
            {voce(L("r2StWithRoad"), statistiche.conStrada)}
            {voce(L("r2StNoRoad"), statistiche.senzaStrada)}
            {voce(L("r2StRoads"), statistiche.strade)}
            {/* dettaglio di "Con strada": forma degli edifici */}
            {voce(L("r2StSquare"), statistiche.quadrati, undefined, L("r2StShapeTitle"))}
            {voce(L("r2StHoriz"), statistiche.orizzontali, undefined, L("r2StShapeTitle"))}
            {voce(L("r2StVert"), statistiche.verticali, undefined, L("r2StShapeTitle"))}
            {voce(L("r2StChains"), statistiche.aCatena)}
            {voce(L("r2StSets"), statistiche.set, statistiche.set > 0 ? `${L("plannerSetsTitle")} ${t("plannerSetsBody", uiLang, statistiche.set)} ${L("plannerSetsList")} ${nomiSet}.` : undefined)}
          </div>
        );
      } }]] },
    );
    proprietarioNastro = io;
    onNastroRef.current?.(gruppi);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmaNastro]);
  useEffect(() => () => { if (proprietarioNastro === io) { proprietarioNastro = null; onNastroRef.current?.([]); } }, [io]);

  return (
    // 2.0: niente più riquadro viola: comandi e statistiche sono nel nastro.
    <div className="mb-3 text-[13px] text-slate-300">
      {/* 2.0: niente più "City builder: calcolo in corso…" dopo Ottimizza (richiesta utente). */}
      {outcome === null && (
        <div className="flex flex-wrap items-center gap-2 px-3 pt-2">
          <span className="text-red-300">{t("plannerUnsuitable", uiLang)}</span>
        </div>
      )}
      {videoAperto && <div className="px-3 pt-2"><VideoTutorial uiLang={uiLang} /></div>}
      {problem.geRifornimento.length > 0 && militari > 0 && (
        // Militari da collegare comunque alla strada (solo con Alcatraz / Nave,
        // gli unici casi in cui si può scegliere): sempre visibile, senza
        // spiegazione; valore iniziale = come sono collegati ora in città.
        <div className="mx-3 mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-[12px]">
          <span className="font-semibold text-slate-300">{t("r2PlMilitaryRoad", uiLang)}</span>
              {militariTipi.map(m => {
            const on = militariCollegati.has(m.entityId);
            return (
              <label key={m.entityId} className={`flex items-center gap-1.5 ${running && !paused ? "opacity-50" : "cursor-pointer"}`}
                title={t(running && !paused ? "plannerSwitchLocked" : on ? "plannerSwitchOn" : "plannerSwitchOff", uiLang)}>
                <button type="button" role="switch" aria-checked={on} disabled={running && !paused}
                  onClick={() => setMilitariCollegati(prev => { const n = new Set(prev); if (n.has(m.entityId)) n.delete(m.entityId); else n.add(m.entityId); return n; })}
                  className={`relative h-4 w-7 rounded-full transition-colors ${on ? "bg-emerald-500" : "bg-slate-600"}`}>
                  <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${on ? "left-3.5" : "left-0.5"}`} />
                </button>
                <span>{m.name}{m.n > 1 ? ` ×${m.n}` : ""}{m.roadLevel >= 2 ? t("plannerTwoLaneTag", uiLang) : ""}</span>
              </label>
            );
          })}
        </div>
      )}
      {scollegatiTipi.length > 0 && (
        // Edifici che richiedono strada ma in città sono scollegati (scelta tattica
        // del giocatore): acceso = collegarli nella nuova disposizione, spento = lasciarli
        // senza strada; di default spenti, come sono ora in città.
        <div className="mx-3 mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-[12px]">
          <span className="font-semibold text-slate-300" title={t("r2PlDisconnectedTitle", uiLang)}>{t("r2PlDisconnected", uiLang)}</span>
          {scollegatiTipi.map(m => {
            const on = scollegatiDaCollegare.has(m.entityId);
            return (
              <label key={m.entityId} className={`flex items-center gap-1.5 ${running && !paused ? "opacity-50" : "cursor-pointer"}`}
                title={t(running && !paused ? "plannerSwitchLocked" : on ? "plannerSwitchOn" : "plannerSwitchOff", uiLang)}>
                <button type="button" role="switch" aria-checked={on} disabled={running && !paused}
                  onClick={() => setScollegatiDaCollegare(prev => { const n = new Set(prev); if (n.has(m.entityId)) n.delete(m.entityId); else n.add(m.entityId); return n; })}
                  className={`relative h-4 w-7 rounded-full transition-colors ${on ? "bg-emerald-500" : "bg-slate-600"}`}>
                  <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${on ? "left-3.5" : "left-0.5"}`} />
                </button>
                <span>{m.name}{m.n > 1 ? ` ×${m.n}` : ""}{m.roadLevel >= 2 ? t("plannerTwoLaneTag", uiLang) : ""}</span>
              </label>
            );
          })}
        </div>
      )}
      {staccatiTipi.length > 0 && (
        // Anelli di catena staccati in città: acceso (default) = il Planner li
        // attacca alla loro catena, spento = restano staccati come in città.
        <div className="mx-3 mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded border border-amber-700/60 bg-slate-950 px-3 py-1.5 text-[12px]">
          <span className="font-semibold text-amber-300" title={t("r2PlDetachedLinksTitle", uiLang)}>{t("r2PlDetachedLinks", uiLang)}</span>
          {staccatiTipi.map(m => {
            const on = !staccatiLasciati.has(m.entityId);
            return (
              <label key={m.entityId} className={`flex items-center gap-1.5 ${running && !paused ? "opacity-50" : "cursor-pointer"}`}
                title={t(running && !paused ? "plannerSwitchLocked" : on ? "plannerLinkAttach" : "plannerLinkDetached", uiLang)}>
                <button type="button" role="switch" aria-checked={on} disabled={running && !paused}
                  onClick={() => setStaccatiLasciati(prev => { const n = new Set(prev); if (n.has(m.entityId)) n.delete(m.entityId); else n.add(m.entityId); return n; })}
                  className={`relative h-4 w-7 rounded-full transition-colors ${on ? "bg-emerald-500" : "bg-slate-600"}`}>
                  <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${on ? "left-3.5" : "left-0.5"}`} />
                </button>
                <span>{m.name}{m.n > 1 ? ` ×${m.n}` : ""}</span>
              </label>
            );
          })}
        </div>
      )}
      {/* (07/12/2026, utente) gli interruttori (militari, scollegati, anelli staccati) stanno prima
          dei pannelli Modifica & Massimizza e Incrementa, all'inizio della pagina */}
      {pannelloModifica && !esterna && (
        <ModificaCitta citta={cittaVera} cittaModificata={cityMapBuildings} modifiche={modifiche} setModifiche={setModifiche}
          candidati={candidati} celleSbloccate={problem.cells.size} scollegati={scollegatiIniziali} bloccato={running && !paused} inCorsa={running}
          onChiudi={() => setPannelloModifica(false)} visitata={visitata} uiLang={uiLang} />
      )}
      {pannelloMassimizza && !esterna && !visitata && (
        <MassimizzaProduzioni citta={cittaVera} candidati={candidati} celleSbloccate={problem.cells.size - celleSpazi(modifiche)}
          stato={statoMassimizza} setStato={setStatoMassimizza} scollegati={scollegatiIniziali} daCollegare={scollegatiDaCollegare}
          bloccato={running && !paused} inCorsa={running}
          onApplica={m => { setModifiche({ ...m, ...(modifiche.spazi?.length ? { spazi: modifiche.spazi } : {}) }); setPannelloMassimizza(false); setPannelloModifica(true); }}
          onChiudi={() => setPannelloMassimizza(false)} uiLang={uiLang} />
      )}
      {mancanti && (
        <div className="fixed-tooltip max-w-sm border border-red-700/60"
          style={(() => {
            // sotto il numero; sopra se in basso non c'è spazio (altezza stimata)
            const alto = 40 + 18 * mancanti.voci.length;
            const sotto = mancanti.y + 6 + alto <= window.innerHeight || mancanti.sopra < alto + 6;
            return { left: Math.max(4, Math.min(mancanti.x, window.innerWidth - 390)),
              top: sotto ? mancanti.y + 6 : mancanti.sopra - 6 - alto };
          })()}>
          <div className="mb-1 font-semibold text-red-300">{mancanti.titolo}</div>
          <table className="text-[12px]">
            <tbody>
              {mancanti.voci.map(v => (
                <tr key={`${v.name}|${v.w}|${v.h}`}>
                  <td className="pr-3 text-slate-200">{v.name}</td>
                  <td className="pr-2 text-right tabular-nums text-slate-300">{v.w}×{v.h}</td>
                  <td className="text-right tabular-nums text-slate-400">{v.n > 1 ? `×${v.n}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="p-3">
          {outcome === null ? (
            <div>
              <div className="mb-1 text-[12px]">{stats(soloFrame)}</div>
              <div className="overflow-hidden rounded border border-slate-800"><MapCanvas frame={soloFrame} problem={problem} byId={byId} ge={grandiEdifici} /></div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {/* Sempre tre colonne (2.0, richiesta utente; prima due): mappe più
                  piccole, tutti gli scenari affiancati. */}
              {visibili.map(sc => {
                const n = sc.id;
                const f = frames[n];
                // Bordi tratteggiati (gialli = problematici, rossi = strade vuote):
                // sempre visibili; l'elenco sotto la mappa solo con DEBUG_PLANNER.
                const pn = problemDi(n), bn = byIdDi(n);
                const der = f ? derivati(f, pn) : null;
                const eff = der?.eff ?? null, vuote = der?.vuote ?? null;
                return (
                  <div key={n} className="min-w-0 rounded border border-slate-800 p-2">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <b className="text-fuchsia-300">{titoloScenario(n)}</b>
                      <span className="text-[12px]">{stats(f, ricerca[n]?.valutate, n)}</span>
                    </div>
                    {/* Riga dei pulsanti (sotto il titolo e le statistiche) */}
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      {fasi[n] && (
                        // fase preparatoria: lampeggia morbidamente (fermo in pausa)
                        <span className={`flex items-center gap-1.5 text-[12px] text-amber-300 ${paused ? "" : "planner-fase"}`} title={t("plannerPhaseTitle", uiLang)}>
                          <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
                          {fasi[n]!.k === "plannerPhaseStart" ? t("plannerPhaseStart", uiLang, fasi[n]!.n) : t(fasi[n]!.k, uiLang)}
                        </span>
                      )}
                      {f && inPausa[n] && paused && !smussando && (
                        <span className="flex items-center gap-0.5 text-[12px] text-slate-400" title={t("plannerMoveAllTitle", uiLang)}>
                          {([["←", -1, 0], ["↑", 0, -1], ["↓", 0, 1], ["→", 1, 0]] as const).map(([fr, dx, dy]) => (
                            <button key={fr} type="button" disabled={!mosseDi(f, n).sposta[`${dx},${dy}`]} onClick={() => spostaTutto(n, dx, dy)}
                              className="rounded border border-sky-600 px-1.5 font-bold text-sky-300 hover:bg-sky-950 disabled:opacity-30">{fr}</button>
                          ))}
                        </span>
                      )}
                      {f && inPausa[n] && paused && !smussando && (
                        <span className="flex items-center gap-0.5 text-[12px] text-slate-400" title={t("plannerMirrorTitle", uiLang)}>
                          {t("plannerMirror", uiLang)}
                          {([["⇋", "h", "plannerMirrorH"], ["⇵", "v", "plannerMirrorV"]] as const).map(([fr, asse, tit]) => (
                            <button key={asse} type="button" title={specchioDi(n)[asse] ? t("plannerMirrorChain", uiLang) : t(tit, uiLang)} disabled={!mosseDi(f, n).specchio[asse]} onClick={() => applicaManuale(n, specchiato(f, asse, n))}
                              className="rounded border border-sky-600 px-1.5 font-bold text-sky-300 hover:bg-sky-950 disabled:opacity-30">{fr}</button>
                          ))}
                        </span>
                      )}
                      <button type="button" disabled={!modificabile(n)} onClick={() => apriEditor(n)}
                        title={t(modificabile(n) ? "plannerEditTitle" : "plannerEditLockedTitle", uiLang)}
                        className="ml-auto rounded border border-sky-600 px-2 py-0.5 text-[12px] font-bold text-sky-300 hover:bg-sky-950 disabled:opacity-40">
                        {t("plannerEdit", uiLang)}
                      </button>
                      <button type="button" disabled={!f} onClick={() => f && scaricaPng(f, n)}
                        className="rounded border border-emerald-600 px-2 py-0.5 text-[12px] font-bold text-emerald-300 hover:bg-emerald-950 disabled:opacity-40">
                        ⬇ PNG
                      </button>
                      <button type="button" disabled={!f} onClick={() => f && scaricaJsonFrame(f, n)}
                        title={t("plannerJsonTitle", uiLang)}
                        className="rounded border border-emerald-600 px-2 py-0.5 text-[12px] font-bold text-emerald-300 hover:bg-emerald-950 disabled:opacity-40">
                        ⬇ JSON
                      </button>
                      <button type="button" disabled={visibili.length <= 1} onClick={() => elimina(n)}
                        title={t("plannerDeleteTitle", uiLang)}
                        className="rounded border border-red-700 px-2 py-0.5 text-[12px] text-red-300 hover:bg-red-950 disabled:opacity-40">🗑</button>
                    </div>
                    <div className={`overflow-hidden rounded border ${inPausa[n] ? "border-sky-500" : "border-slate-800"}`}>
                      <MapCanvas frame={f} problem={pn} byId={bn} ge={grandiEdifici} pausa={inPausa[n] && paused} due={f?.due ?? dueRef.current[n]}
                        evidenzia={der?.evidenzia} stradeVuote={vuote ?? undefined} />
                    </div>
                    {DEBUG_PLANNER && eff && (
                      // DEBUG_PLANNER (roadEff.ts): edifici con road_eff > 0 = celle di strada toccate − lato corto.
                      <div className="mt-1 rounded border border-yellow-700/60 bg-yellow-950/20 px-2 py-1 text-[11px] text-yellow-100">
                        <div className="font-bold text-yellow-300">
                          DEBUG road_eff · num_road_eff_pos <span className="text-white">{eff.num}</span> · sum_road_eff_pos <span className="text-white">{eff.sum}</span>
                          {" · "}<span className="text-red-300">strade_vuote <span className="text-white">{vuote?.length ?? 0}</span></span>
                        </div>
                        {eff.voci.length > 0 && (
                          <div className="mt-0.5 max-h-32 overflow-y-auto">
                            {eff.voci.map(v => (
                              <div key={v.id}>+{v.eff} · {v.name} {v.w}×{v.h} · {v.strade} celle di strada (lato corto {Math.min(v.w, v.h)})</div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
      </div>
    </div>
  );
}
