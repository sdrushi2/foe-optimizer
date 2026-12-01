// Confronto fra la disposizione del gioco e quella nuova (mappa di sinistra e Variazioni), solo con gli ottimizzatori (28/11/2026, tolto da PlannerInsediamento.tsx)
import { BLOCK_SIZE, type Placement, blockKey, cellKey, parseBlockKey, parseCellKey, storageCell, type Baseline, type BuildingType, type EditMode } from "../../griglia";
import type { UiLang } from "../../../data/ui-strings";
import type { ConfigInsediamento } from "../../registro";
import { type DatiRiepilogo, accoppiaOstacoli, confrontaDisposizioni } from "../ConfrontoMappe";
import { ID_MUNICIPIO, ORE_RACCOLTA, nonCollegati, valutaOraDi } from "../../disposizione";
import { useMemo } from "react";


export interface DipendenzeConfronto {
  cfg: ConfigInsediamento;
  hasImportedCity: boolean;
  disposizioneCambiata: boolean;
  editMode: EditMode;
  buildUnlockedBlockSet: (e: Set<string>) => Set<string>;
  baseline: Baseline;
  BASE_BLOCK_ROWS: number;
  BASE_BLOCK_COLS: number;
  placements: Placement[];
  minUnlockedBlockRow: number;
  minUnlockedBlockCol: number;
  INITIAL_BUILDINGS: BuildingType[];
  uiLang: UiLang;
  obstacles: Set<string>;
  costiValuta: Record<string, number>;
}

export function useConfronto({ cfg, hasImportedCity, disposizioneCambiata, editMode, buildUnlockedBlockSet, baseline, BASE_BLOCK_ROWS, BASE_BLOCK_COLS, placements, minUnlockedBlockRow, minUnlockedBlockCol, INITIAL_BUILDINGS, uiLang, obstacles, costiValuta }: DipendenzeConfronto) {


  // (26/11/2026, solo Mughal) Confronto fra l'insediamento nel gioco (baseline = ultimo import,
  // a sinistra, sola lettura) e la disposizione nuova del planner (a destra): freccia, riepilogo
  // delle variazioni e bordi colorati su ciò che si toglie, si sposta o è nuovo. Solo dopo un
  // import, con modifiche e fuori dalle modalità espansione.
  const confronto = useMemo(() => {
    const opt = cfg.ottimizzatore;
    if (!opt || !hasImportedCity || !disposizioneCambiata || editMode !== "obstacle") return null;
    const bPos = Array.from(buildUnlockedBlockSet(baseline.expansions)).map(parseBlockKey);
    const bMinR = Math.min(...bPos.map((b) => b.row)), bMinC = Math.min(...bPos.map((b) => b.col));
    const bMaxR = Math.max(...bPos.map((b) => b.row)), bMaxC = Math.max(...bPos.map((b) => b.col));
    const righe = Math.max(BASE_BLOCK_ROWS, bMaxR - bMinR + 1) * BLOCK_SIZE;
    const colonne = Math.max(BASE_BLOCK_COLS, bMaxC - bMinC + 1) * BLOCK_SIZE;
    const sblocc = new Set(bPos.map((b) => blockKey(b.row, b.col)));
    const maschera = Array.from({ length: righe }, (_, r) => Array.from({ length: colonne }, (_, c) =>
      sblocc.has(blockKey(bMinR + Math.floor(r / BLOCK_SIZE), bMinC + Math.floor(c / BLOCK_SIZE)))));
    const prima = baseline.placements.map((p) => ({ p, r: p.row + bMinR * BLOCK_SIZE, c: p.col + bMinC * BLOCK_SIZE }));
    const dopo = placements.map((p) => ({ p, r: p.row + minUnlockedBlockRow * BLOCK_SIZE, c: p.col + minUnlockedBlockCol * BLOCK_SIZE }));
    const { statoPrima, statoDopo } = confrontaDisposizioni(prima, dopo);
    // riepilogo
    const conta = (l: Placement[]) => { const m = new Map<string, number>(); for (const p of l) m.set(p.buildingId, (m.get(p.buildingId) ?? 0) + 1); return m; };
    const cP = conta(baseline.placements), cD = conta(placements);
    const numeri = INITIAL_BUILDINGS
      .filter((b) => b.id !== opt.strada && (cD.get(b.id) ?? 0) !== (cP.get(b.id) ?? 0))
      .map((b) => ({ nome: b.nome[uiLang], diff: (cD.get(b.id) ?? 0) - (cP.get(b.id) ?? 0) }));
    const rupie5h = (l: Placement[]) => {
      const staccati = nonCollegati(l, opt);
      let tot = 0;
      for (const p of l) {
        if (!(opt.residenze.includes(p.buildingId) || opt.produttori.includes(p.buildingId)) || staccati.has(p)) continue;
        tot += valutaOraDi(INITIAL_BUILDINGS.find((b) => b.id === p.buildingId)) * ORE_RACCOLTA;
      }
      return tot;
    };
    let stradeSpostate = 0, daSpostare = 0, ambasciataSpostata = false;
    for (const [p, st] of statoDopo) {
      if (st !== "spostato") continue;
      if (p.buildingId === opt.strada) stradeSpostate++;
      else { daSpostare++; if (p.buildingId === ID_MUNICIPIO) ambasciataSpostata = true; }
    }
    // (28/11/2026, utente) ostacoli del gioco tolti nella disposizione nuova (chiavi nella mappa del
    // gioco): in verde a sinistra e contati nelle Variazioni
    const ostacoliTolti = new Set<string>();
    for (const k of baseline.obstacles) {
      const { row, col } = parseCellKey(k);
      const ora = cellKey(storageCell(row + (bMinR - minUnlockedBlockRow) * BLOCK_SIZE, col + (bMinC - minUnlockedBlockCol) * BLOCK_SIZE));
      if (!obstacles.has(ora)) ostacoliTolti.add(k);
    }
    const pezziTolti = [...accoppiaOstacoli(righe, colonne, (r, c) => ostacoliTolti.has(cellKey(storageCell(r, c)))).values()].filter((x) => x !== "coda").length;
    const riepilogo: DatiRiepilogo = {
      numeri, ostacoliTolti: pezziTolti,
      stradeNuove: opt.strada ? Math.max(0, (cD.get(opt.strada) ?? 0) - (cP.get(opt.strada) ?? 0)) : 0,
      stradeSpostate, daSpostare, ambasciataSpostata,
      popolazioneDopo: placements.reduce((s, p) => s + (INITIAL_BUILDINGS.find((b) => b.id === p.buildingId)?.pop ?? 0), 0),
      costoStrada: (opt.strada ? costiValuta[opt.strada] : undefined) ?? INITIAL_BUILDINGS.find((b) => b.id === opt.strada)?.currency?.cost ?? 0,
      rupiePrima: rupie5h(baseline.placements), rupieDopo: rupie5h(placements),
    };
    // (28/11/2026, utente) anche nella mappa del gioco gli edifici staccati dalla strada si vedono
    return { righe, colonne, maschera, statoPrima, statoDopo, riepilogo, staccatiPrima: nonCollegati(baseline.placements, opt), ostacoliTolti };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, hasImportedCity, disposizioneCambiata, editMode, baseline, placements, obstacles, minUnlockedBlockRow, minUnlockedBlockCol, uiLang, costiValuta]);

  return {
    confronto,
  };
}
