// Confronto fra la disposizione del gioco e quella nuova (mappa di sinistra e Variazioni), solo con gli ottimizzatori (28/11/2026, tolto da PlannerInsediamento.tsx)
import { BLOCK_SIZE, type Placement, blockKey, cellKey, parseBlockKey, parseCellKey, storageCell, type Baseline, type BuildingType, type EditMode } from "../../griglia";
import { type UiLang, t } from "../../../data/ui-strings";
import type { ConfigInsediamento } from "../../registro";
import { type DatiRiepilogo, accoppiaOstacoli, confrontaDisposizioni } from "../ConfrontoMappe";
import { ID_MUNICIPIO, nonCollegati, valuta5hDi } from "../../disposizione";
import { SUBITO } from "../../passi";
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
  expansions: Set<string>;
  /** Soluzione di Ottimizza diplomazia: fra gli edifici uguali si demolisce sempre uno staccato, se c'è. */
  salvaTutti: boolean;
  /** (23/12/2026, utente) Soluzione in due passi: cosa si costruisce subito, le case provvisorie (fra
   *  quelle) e il passo da mostrare: 1 = gioco → subito, 2 = subito → soluzione. */
  passi: { mostra: 1 | 2; subito: Placement[]; provvisorie: Set<Placement> } | null;
}

export function useConfronto({ cfg, hasImportedCity, disposizioneCambiata, editMode, buildUnlockedBlockSet, baseline, BASE_BLOCK_ROWS, BASE_BLOCK_COLS, placements, minUnlockedBlockRow, minUnlockedBlockCol, INITIAL_BUILDINGS, uiLang, obstacles, costiValuta, expansions, salvaTutti, passi }: DipendenzeConfronto) {

  // (26/11/2026, solo Mughal) Confronto fra l'insediamento nel gioco (baseline = ultimo import,
  // a sinistra, sola lettura) e la disposizione nuova del planner (a destra): freccia, riepilogo
  // delle variazioni e bordi colorati su ciò che si toglie, si sposta o è nuovo. Solo dopo un
  // import, con modifiche e fuori dalle modalità espansione.
  const confronto = useMemo(() => {
    const opt = cfg.ottimizzatore;
    if (!opt || !hasImportedCity || !disposizioneCambiata || editMode !== "obstacle") return null;
    const area = (espansioni: Set<string>) => {
      const pos = Array.from(buildUnlockedBlockSet(espansioni)).map(parseBlockKey);
      const minR = Math.min(...pos.map((b) => b.row)), minC = Math.min(...pos.map((b) => b.col));
      const righe = Math.max(BASE_BLOCK_ROWS, Math.max(...pos.map((b) => b.row)) - minR + 1) * BLOCK_SIZE;
      const colonne = Math.max(BASE_BLOCK_COLS, Math.max(...pos.map((b) => b.col)) - minC + 1) * BLOCK_SIZE;
      const sblocc = new Set(pos.map((b) => blockKey(b.row, b.col)));
      const maschera = Array.from({ length: righe }, (_, r) => Array.from({ length: colonne }, (_, c) =>
        sblocc.has(blockKey(minR + Math.floor(r / BLOCK_SIZE), minC + Math.floor(c / BLOCK_SIZE)))));
      return { minR, minC, righe, colonne, maschera };
    };
    // a sinistra il gioco (o, nel passo 2, quello che si è costruito subito), a destra la mappa nuova
    const daSubito = passi?.mostra === 2, primoPasso = passi?.mostra === 1 ? passi : null;
    const pPrima = daSubito ? passi.subito : baseline.placements, pDopo = primoPasso ? primoPasso.subito : placements;
    const aGioco = area(baseline.expansions), aOra = area(expansions), aPrima = daSubito ? aOra : aGioco;
    const { minR: bMinR, minC: bMinC, righe, colonne } = aGioco;
    const assolute = (l: Placement[], a: { minR: number; minC: number }) => l.map((p) => ({ p, r: p.row + a.minR * BLOCK_SIZE, c: p.col + a.minC * BLOCK_SIZE }));
    const fermiPrima = nonCollegati(pPrima, opt), fermiDopo = nonCollegati(pDopo, opt);
    const { statoPrima, statoDopo } = confrontaDisposizioni(assolute(pPrima, aPrima), assolute(pDopo, aOra), fermiPrima, fermiDopo, new Set(INITIAL_BUILDINGS.filter((b) => (b.tempo ?? 0) >= SUBITO).map((b) => b.id)), salvaTutti);
    // riepilogo
    const conta = (l: Placement[]) => { const m = new Map<string, number>(); for (const p of l) m.set(p.buildingId, (m.get(p.buildingId) ?? 0) + 1); return m; };
    const cP = conta(pPrima), cD = conta(pDopo);
    const numeri = INITIAL_BUILDINGS
      .filter((b) => b.id !== opt.strada && (cD.get(b.id) ?? 0) !== (cP.get(b.id) ?? 0))
      .map((b) => ({ id: b.id, breve: t(b.shortNameKey, uiLang) as string, nome: b.nome[uiLang], colore: b.fill, diff: (cD.get(b.id) ?? 0) - (cP.get(b.id) ?? 0) }));
    const rupie5h = (l: Placement[]) => valuta5hDi(l, opt, INITIAL_BUILDINGS);
    // finché si costruiscono, le case nuove lunghe non danno né popolazione né valuta
    const inCorso = (p: Placement) => { const b = INITIAL_BUILDINGS.find((x) => x.id === p.buildingId); return statoDopo.get(p) === "nuovo" && !!b && b.pop > 0 && (b.tempo ?? 0) >= SUBITO; };
    const attivi = primoPasso ? pDopo.filter((p) => !inCorso(p)) : pDopo;
    let stradeSpostate = 0, daSpostare = 0, ambasciataSpostata = false;
    for (const [p, st] of statoDopo) {
      if (st !== "spostato") continue;
      if (p.buildingId === opt.strada) stradeSpostate++;
      else { daSpostare++; if (p.buildingId === ID_MUNICIPIO) ambasciataSpostata = true; }
    }
    // (28/11/2026, utente) ostacoli del gioco tolti nella disposizione nuova (chiavi nella mappa del
    // gioco): in verde a sinistra e contati nelle Variazioni
    const ostacoliTolti = new Set<string>();
    if (!daSubito) for (const k of baseline.obstacles) {
      const { row, col } = parseCellKey(k);
      const ora = cellKey(storageCell(row + (bMinR - minUnlockedBlockRow) * BLOCK_SIZE, col + (bMinC - minUnlockedBlockCol) * BLOCK_SIZE));
      if (!obstacles.has(ora)) ostacoliTolti.add(k);
    }
    const pezziTolti = [...accoppiaOstacoli(righe, colonne, (r, c) => ostacoliTolti.has(cellKey(storageCell(r, c)))).values()].filter((x) => x !== "coda").length;
    const riepilogo: DatiRiepilogo = {
      numeri, ostacoliTolti: pezziTolti,
      stradeNuove: opt.strada ? Math.max(0, (cD.get(opt.strada) ?? 0) - (cP.get(opt.strada) ?? 0)) : 0,
      stradeSpostate, daSpostare, ambasciataSpostata,
      primoPasso: !!primoPasso, provvisorie: primoPasso?.provvisorie.size ?? 0,
      popolazioneDopo: attivi.reduce((s, p) => s + (INITIAL_BUILDINGS.find((b) => b.id === p.buildingId)?.pop ?? 0), 0),
      costoStrada: (opt.strada ? costiValuta[opt.strada] : undefined) ?? INITIAL_BUILDINGS.find((b) => b.id === opt.strada)?.currency?.cost ?? 0,
      rupiePrima: rupie5h(pPrima), rupieDopo: rupie5h(attivi),
    };
    // (28/11/2026, utente) anche nella mappa del gioco gli edifici staccati dalla strada si vedono
    return {
      sinistra: { righe: aPrima.righe, colonne: aPrima.colonne, maschera: aPrima.maschera, ostacoli: daSubito ? obstacles : baseline.obstacles, piazzamenti: pPrima, stato: statoPrima, staccati: fermiPrima, ostacoliTolti },
      // passo 1: la mappa di destra non è quella del planner (che tiene la soluzione finale)
      destra: primoPasso ? { righe: aOra.righe, colonne: aOra.colonne, maschera: aOra.maschera, ostacoli: obstacles, piazzamenti: pDopo, stato: statoDopo, staccati: fermiDopo, provvisorie: primoPasso.provvisorie } : null,
      statoDopo, riepilogo,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, hasImportedCity, disposizioneCambiata, editMode, baseline, placements, obstacles, minUnlockedBlockRow, minUnlockedBlockCol, uiLang, costiValuta, expansions, salvaTutti, passi]);

  return {
    confronto,
  };
}
