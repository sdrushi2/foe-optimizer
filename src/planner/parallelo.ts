// ─────────────────────────────────────────────────────────────────────────────
//  planner/parallelo.ts — L'ottimizzatore in un Web Worker (ottobre 2026)
//
//  Stessa interfaccia di runCompletion / scegliGirandola, ma il lavoro gira
//  in un worker (lavoratore.ts), uno per chiamata: gli scenari del Planner
//  vanno davvero in parallelo (un core ciascuno) invece di dividersi il
//  thread della pagina. I callback restano nella pagina:
//   - le funzioni di comando (shouldStop, shouldFinishSearch, isPaused,
//     shouldStopFill) sono lette qui ogni FLAG_MS e mandate al worker solo
//     quando cambiano ("flag"); la ricerca le legge dal worker;
//   - onFrame / onPaused / onSearchActive / onFillActive
//     arrivano come messaggi;
//   - waitResume: il worker chiede ("attendi"), la pagina risponde
//     ("riprendi") con la disposizione modificata a mano (o null).
//   - adotta (squadra di ricerca): letta qui ogni FLAG_MS; una disposizione
//     da adottare va al worker col messaggio "adotta".
//  Mappe e insiemi passano col clone strutturato.
// ─────────────────────────────────────────────────────────────────────────────

import type { CompletionOptions } from "./completion";
import type { PlannerFrame, PlannerProblem } from "./engine";
import { scegliGirandolaCon, type BaseGirandola, type VotoGirandola } from "./girandola";
import type { AvvioCompletion, AvvioNuclei, AvvioValuta } from "./lavoratore";
import type { Nucleo } from "./dueCorsie";
import Lavoratore from "./lavoratore?worker&inline";

/** Ogni quanto si rileggono i comandi della pagina (pausa, stop, COMPLETA…). */
const FLAG_MS = 25;

type Flag = { stop: boolean; finish: boolean; paused: boolean; stopFill: boolean; /** pausa in proporzione al lavoro (potenza CPU) */ riposo: number };

function avvia<T>(
  messaggio: AvvioCompletion | AvvioValuta | AvvioNuclei,
  leggiFlag: () => Flag,
  gestisci: (m: { tipo: string; [k: string]: unknown }, w: Worker) => void,
  adotta?: () => unknown,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const w = new Lavoratore();
    let ultimo = JSON.stringify(messaggio.flag);
    const timer = setInterval(() => {
      const f = leggiFlag(), s = JSON.stringify(f);
      if (s !== ultimo) { ultimo = s; w.postMessage({ tipo: "flag", flag: f }); }
      const a = adotta?.();
      if (a) w.postMessage({ tipo: "adotta", stato: a });
    }, FLAG_MS);
    const chiudi = () => { clearInterval(timer); w.terminate(); };
    w.onmessage = (e: MessageEvent) => {
      const m = e.data as { tipo: string; [k: string]: unknown };
      if (m.tipo === "fine") { chiudi(); resolve(m.r as T); return; }
      if (m.tipo === "errore") { chiudi(); reject(new Error(String(m.msg))); return; }
      gestisci(m, w);
    };
    w.onerror = (e: ErrorEvent) => { chiudi(); reject(new Error(e.message || "errore nel worker dell'ottimizzatore")); };
    w.onmessageerror = () => { chiudi(); reject(new Error("messaggio del worker non leggibile")); };
    w.postMessage(messaggio);
  });
}

/** runCompletion in un worker (stessa interfaccia). */
export function runCompletionParallela(problem: PlannerProblem, opts: CompletionOptions): Promise<PlannerFrame> {
  const leggiFlag = (): Flag => ({
    stop: opts.shouldStop(), finish: opts.shouldFinishSearch?.() ?? false,
    paused: (opts.isPaused ?? opts.attendiInPausa)?.() ?? false, stopFill: opts.shouldStopFill?.() ?? false,
    riposo: opts.riposo?.() ?? 0,
  });
  const messaggio: AvvioCompletion = {
    tipo: "completion", problem,
    opts: {
      delayMs: opts.delayMs, initial: opts.initial, geometry: opts.geometry,
      ...(opts.limiteValutate !== undefined ? { limiteValutate: opts.limiteValutate } : {}),
      ...(opts.fissi ? { fissi: opts.fissi } : {}),
      ...(opts.girandola ? { girandola: opts.girandola } : {}),
      ...(opts.soloRicerca ? { soloRicerca: opts.soloRicerca } : {}),
      ...(opts.riprendiDa ? { riprendiDa: opts.riprendiDa } : {}),
      ...(opts.seme !== undefined ? { seme: opts.seme } : {}),
      ...(opts.stradeFisse ? { stradeFisse: opts.stradeFisse } : {}),
      ...(opts.rami ? { rami: true } : {}),
      ...(opts.posizioniSenzaStrada ? { posizioniSenzaStrada: opts.posizioniSenzaStrada } : {}),
    },
    ha: {
      attendiInPausa: !!opts.attendiInPausa, adotta: !!opts.adotta,
      finish: !!opts.shouldFinishSearch, stopFill: !!opts.shouldStopFill, paused: !!opts.isPaused, wait: !!opts.waitResume,
      onPaused: !!opts.onPaused, onSearchActive: !!opts.onSearchActive, onFillActive: !!opts.onFillActive,
    },
    flag: leggiFlag(),
  };
  return avvia<PlannerFrame>(messaggio, leggiFlag, (m, w) => {
    if (m.tipo === "frame") opts.onFrame(m.f as PlannerFrame);
    else if (m.tipo === "pausa") opts.onPaused?.(m.p as boolean);
    else if (m.tipo === "ricerca") opts.onSearchActive?.(m.a as boolean);
    else if (m.tipo === "riempimento") opts.onFillActive?.(m.a as boolean);
    else if (m.tipo === "attendi") {
      const p = opts.waitResume ? opts.waitResume() : Promise.resolve(null);
      // (un errore nella ripresa non deve lasciare il worker fermo in pausa per sempre)
      void p.catch((e: unknown) => { console.error("[Planner] ripresa dalla pausa:", e); return null; })
        .then(stato => w.postMessage({ tipo: "riprendi", stato }));
    }
  }, opts.adotta);
}

/** nucleiDueCorsie (o, con `pettine`, retePettine) in un worker: stessi
 *  risultati, ma la pagina non resta bloccata (21/11/2026). */
export function nucleiParallela(problem: PlannerProblem, base: { placements: ReadonlyMap<string, { x: number; y: number }>; roads: ReadonlySet<string> },
  opz: { fissi?: readonly string[]; max: number; raccordo?: { eastMidY: number }; bracci?: ReadonlyArray<readonly string[]>; pettine?: boolean }): Promise<Nucleo[]> {
  const leggiFlag = (): Flag => ({ stop: false, finish: false, paused: false, stopFill: false, riposo: 0 });
  const messaggio: AvvioNuclei = {
    tipo: "nuclei", problem, pettine: !!opz.pettine, base: { placements: base.placements, roads: base.roads },
    fissi: opz.fissi ?? [], max: opz.max, ...(opz.raccordo ? { raccordo: { eastMidY: opz.raccordo.eastMidY } } : {}),
    ...(opz.bracci ? { bracci: opz.bracci } : {}), flag: leggiFlag(),
  };
  return avvia<Nucleo[]>(messaggio, leggiFlag, () => {});
}

/** scegliGirandola con le prove divise fra `lavoratori` worker (17/11/2026):
 *  ogni prova è indipendente e deterministica, quindi le basi scelte sono le
 *  stesse della versione su un worker solo, in meno tempo. Le prove vanno ai
 *  worker a giro (la i-esima al worker i mod k); i fotogrammi arrivano solo dal
 *  primo, così la mappa non salta da una prova all'altra. */
export function scegliGirandolaParallela(problem: PlannerProblem, opts: {
  shouldStop: () => boolean; valutazioni?: number; onFrame?: (f: PlannerFrame) => void;
  /** Pausa del Planner: le prove restano ferme finché è vera. */
  attendiInPausa?: () => boolean;
  /** Worker da usare insieme (default 1). */
  lavoratori?: number;
}): Promise<BaseGirandola[]> {
  const leggiFlag = (): Flag => ({ stop: opts.shouldStop(), finish: false, paused: opts.attendiInPausa?.() ?? false, stopFill: false, riposo: 0 });
  const valuta = async (prove: ReadonlyArray<readonly [number, number, boolean]>, n: number): Promise<Array<VotoGirandola | null>> => {
    const k = Math.max(1, Math.min(Math.floor(opts.lavoratori ?? 1), prove.length));
    const gruppi: number[][] = Array.from({ length: k }, () => []);
    prove.forEach((_, i) => gruppi[i % k]!.push(i));
    const voti: Array<VotoGirandola | null> = prove.map(() => null);
    await Promise.all(gruppi.map(async (indici, w) => {
      const messaggio: AvvioValuta = { tipo: "valuta", problem, prove: indici.map(i => [...prove[i]!] as [number, number, boolean]), n, frame: w === 0, flag: leggiFlag() };
      const r = await avvia<Array<VotoGirandola | null>>(messaggio, leggiFlag, m => { if (m.tipo === "frame") opts.onFrame?.(m.f as PlannerFrame); });
      indici.forEach((i, j) => { voti[i] = r[j] ?? null; });
    }));
    return voti;
  };
  return scegliGirandolaCon(problem, valuta, opts);
}
