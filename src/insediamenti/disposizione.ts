// ─────────────────────────────────────────────────────────────────────────────
//  insediamenti/disposizione.ts — funzioni pure sulle disposizioni (28/11/2026)
//
//  Tolte da ui/PlannerInsediamento.tsx (passo 3 della riorganizzazione): spostamenti dei
//  piazzamenti, ripristino dopo un blocco richiuso, edifici staccati dalla strada, valuta
//  all'ora. Niente React: si possono provare anche in node.
// ─────────────────────────────────────────────────────────────────────────────

import { BLOCK_SIZE, ID_MUNICIPIO, blockKey, cellKey, parseBlockKey, parseCellKey, storageCell, type BuildingType, type Placement } from "./griglia";

export { ID_MUNICIPIO } from "./griglia";

/** Disposizione edifici + piazzamenti usata come punto di ripristino (vedi
 *  lastSolvedRef nel componente). */
export type SolvedSnapshot = { buildings: BuildingType[]; placements: Placement[] };

/** Trasla dei piazzamenti (coordinate StorageCell) quando cambia il blocco
 *  sbloccato minimo, cioè l'ancora dello spazio storage: stessa traslazione che
 *  addExpansion/removeExpansion applicano a placements, ostacoli e registro import. */
export function shiftPlacements(list: Placement[], rowDelta: number, colDelta: number): Placement[] {
  if (rowDelta === 0 && colDelta === 0) return list;
  return list.map((placement) => ({ ...placement, row: placement.row + rowDelta, col: placement.col + colDelta }));
}

/** Toglie da una disposizione i piazzamenti su celle diventate inutilizzabili
 *  (blocco richiuso, nuovo ostacolo), scalando i conteggi dei rispettivi edifici:
 *  il risultato resta una disposizione valida e coerente (stesso principio del
 *  ramo '−' di updateCount: un sottoinsieme di una disposizione valida è valido).
 *  Restituisce null se tra i piazzamenti persi c'è il Municipio, che non si può
 *  togliere: in quel caso il chiamante ripiega sullo stato corrente. */
export function withoutLostPlacements(snapshot: SolvedSnapshot, isLost: (placement: Placement) => boolean): SolvedSnapshot | null {
  const lost = snapshot.placements.filter(isLost);
  if (lost.length === 0) return snapshot;
  if (lost.some((placement) => placement.buildingId === ID_MUNICIPIO)) return null;
  const lostCounts = new Map<string, number>();
  for (const placement of lost) {
    lostCounts.set(placement.buildingId, (lostCounts.get(placement.buildingId) ?? 0) + 1);
  }
  return {
    buildings: snapshot.buildings.map((building) => ({
      ...building,
      count: Math.max(0, building.count - (lostCounts.get(building.id) ?? 0)),
    })),
    placements: snapshot.placements.filter((placement) => !isLost(placement)),
  };
}

/** Miglior posizione libera per un edificio width×height, con la regola
 *  dell'auto-piazzamento del '+': il maggior numero di celle a contatto col bordo
 *  dell'area sbloccata, a parità la prima in ordine riga/colonna.
 *  `isUsable(row, col)`: cella sbloccata — deve restituire false anche fuori
 *  griglia, perché è così che si riconoscono le celle di bordo.
 *  `isFree(row, col)`: né ostacolo né edificio (chiamata solo su celle usabili). */
export function bestFreePlacement(
  width: number,
  height: number,
  rows: number,
  cols: number,
  isUsable: (row: number, col: number) => boolean,
  isFree: (row: number, col: number) => boolean,
  /** (30/11/2026) Facoltativo: solo le posizioni che soddisfano anche questo (es. collegate alla strada). */
  accetta?: (row: number, col: number) => boolean,
): { row: number; col: number } | null {
  let best: { row: number; col: number } | null = null;
  let bestScore = -1;
  for (let row = 0; row <= rows - height; row++) {
    for (let col = 0; col <= cols - width; col++) {
      let fits = true;
      let edgeTouches = 0;
      for (let dr = 0; dr < height && fits; dr++) {
        for (let dc = 0; dc < width; dc++) {
          const r = row + dr;
          const c = col + dc;
          if (!isUsable(r, c) || !isFree(r, c)) {
            fits = false;
            break;
          }
          if (!isUsable(r - 1, c) || !isUsable(r + 1, c) || !isUsable(r, c - 1) || !isUsable(r, c + 1)) {
            edgeTouches++;
          }
        }
      }
      // `>` stretto: a parità di punteggio resta la prima trovata in ordine
      // riga/colonna, come faceva l'ordinamento stabile dell'auto-piazzamento.
      if (fits && edgeTouches > bestScore && (!accetta || accetta(row, col))) {
        best = { row, col };
        bestScore = edgeTouches;
      }
    }
  }
  return best;
}

/** Disposizione dopo la chiusura di un blocco (removeExpansion). Gli edifici che
 *  toccavano il blocco vengono spostati nella miglior posizione libera della
 *  griglia rimasta (bestFreePlacement), uno alla volta nell'ordine della lista;
 *  quelli che non trovano posto escono dalla mappa col conteggio invariato
 *  (Risolvi li ridispone). Tutti gli altri restano dove sono.
 *  Coordinate in ingresso: spazio storage PRIMA della rimozione; in uscita:
 *  spazio storage DOPO (traslato di rowDelta/colDelta).
 *  Prima removeExpansion passava da clearSolution, che svuotava l'INTERA mappa
 *  (tranne il Municipio) appena un solo edificio toccava il blocco richiuso — bug
 *  segnalato dall'utente a settembre 2026. */
export function layoutAfterBlockRemoval(params: {
  placements: Placement[];
  obstacles: Set<string>;
  removedRowStart: number;
  removedColStart: number;
  nextUnlockedBlocks: Set<string>;
  nextMinRow: number;
  nextMinCol: number;
  rowDelta: number;
  colDelta: number;
}): { placements: Placement[]; displaced: number; unplaced: number } {
  const { placements, obstacles, removedRowStart, removedColStart, nextUnlockedBlocks, nextMinRow, nextMinCol, rowDelta, colDelta } = params;
  const touchesRemovedBlock = placements.map((placement) => (
    placement.row < removedRowStart + BLOCK_SIZE &&
    placement.row + placement.h > removedRowStart &&
    placement.col < removedColStart + BLOCK_SIZE &&
    placement.col + placement.w > removedColStart
  ));
  const shifted = shiftPlacements(placements, rowDelta, colDelta);
  const displaced = touchesRemovedBlock.filter(Boolean).length;
  if (displaced === 0) return { placements: shifted, displaced: 0, unplaced: 0 };

  const blocks = Array.from(nextUnlockedBlocks).map(parseBlockKey);
  const rows = (Math.max(...blocks.map((block) => block.row)) - nextMinRow + 1) * BLOCK_SIZE;
  const cols = (Math.max(...blocks.map((block) => block.col)) - nextMinCol + 1) * BLOCK_SIZE;
  const isUsable = (row: number, col: number) =>
    row >= 0 && col >= 0 && row < rows && col < cols &&
    nextUnlockedBlocks.has(blockKey(nextMinRow + Math.floor(row / BLOCK_SIZE), nextMinCol + Math.floor(col / BLOCK_SIZE)));

  const taken = new Set<string>();
  const take = (placement: Placement) => {
    for (let dr = 0; dr < placement.h; dr++) {
      for (let dc = 0; dc < placement.w; dc++) {
        taken.add(cellKey(storageCell(placement.row + dr, placement.col + dc)));
      }
    }
  };
  obstacles.forEach((obstacleKey) => {
    const { row, col } = parseCellKey(obstacleKey);
    taken.add(cellKey(storageCell(row + rowDelta, col + colDelta)));
  });
  // Prima TUTTI gli edifici che restano, poi i ricollocamenti: uno spostato non
  // deve finire sopra un edificio che viene dopo di lui nella lista.
  shifted.forEach((placement, index) => {
    if (!touchesRemovedBlock[index]) take(placement);
  });

  let unplaced = 0;
  const result: Placement[] = [];
  shifted.forEach((placement, index) => {
    if (!touchesRemovedBlock[index]) {
      result.push(placement);
      return;
    }
    const spot = bestFreePlacement(placement.w, placement.h, rows, cols, isUsable, (row, col) => !taken.has(cellKey(storageCell(row, col))));
    if (!spot) {
      unplaced++;
      return;
    }
    const moved = { ...placement, row: spot.row, col: spot.col };
    take(moved);
    result.push(moved);
  });
  return { placements: result, displaced, unplaced };
}

/** (27/11/2026) Rupie all'ora di un edificio collegato. Le residenze hanno un solo tempo; i
 *  produttori della diplomazia ne hanno sei: si conta quello da 5 ore (`ORE_RACCOLTA`), lo stesso
 *  ritmo della colonna Produzione dei tentativi ("/5h"). */
export const ORE_RACCOLTA = 5;
export function valutaOraDi(b: { currency?: { prod?: Array<[number, number]> } } | undefined): number {
  const prod = b?.currency?.prod;
  if (!prod?.length) return 0;
  const p = prod.find(([, sec]) => sec === ORE_RACCOLTA * 3600) ?? prod[0]!;
  return p[0] / (p[1] / 3600);
}

/** Edifici che vorrebbero la strada e non toccano una strada collegata all'Ambasciata (strade
 *  collegate = raggiungibili da quelle attaccate all'Ambasciata). (28/11/2026) Con le caselle in un
 *  insieme di numeri: prima ogni edificio scorreva tutte le strade collegate, chiavi testuali
 *  comprese. */
/** (12/12/2026) Valuta prodotta ogni 5 ore da una disposizione: residenze e produttori collegati
 *  (come il riquadro Variazioni e la pillola della valuta). */
export function valuta5hDi(l: Placement[], opt: { residenze: string[]; produttori: string[]; strada?: string; senzaStrada: string[] },
  edifici: ReadonlyArray<{ id: string; currency?: { prod?: Array<[number, number]> } }>): number {
  const staccati = nonCollegati(l, opt);
  let tot = 0;
  for (const p of l) {
    if (!(opt.residenze.includes(p.buildingId) || opt.produttori.includes(p.buildingId)) || staccati.has(p)) continue;
    tot += valutaOraDi(edifici.find((b) => b.id === p.buildingId)) * ORE_RACCOLTA;
  }
  return tot;
}

export function nonCollegati(placements: Placement[], opt: { strada?: string; senzaStrada: string[] } | undefined): Set<Placement> {
  const out = new Set<Placement>();
  // (30/11/2026) senza strade (Polinesia) niente da collegare
  if (!opt?.strada) return out;
  const amb = placements.find((p) => p.buildingId === ID_MUNICIPIO);
  if (!amb) return out;
  // chiave numerica di una casella (anche appena fuori dalla mappa: i bordi degli edifici)
  const k = (r: number, c: number) => (r + 1024) * 4096 + c + 1024;
  /** Caselle di lato a un rettangolo (gli angoli no). */
  const bordo = (p: Placement) => {
    const out: Array<[number, number]> = [];
    for (let j = 0; j < p.w; j++) out.push([p.row - 1, p.col + j], [p.row + p.h, p.col + j]);
    for (let i = 0; i < p.h; i++) out.push([p.row + i, p.col - 1], [p.row + i, p.col + p.w]);
    return out;
  };
  const strade = new Set(placements.filter((p) => p.buildingId === opt.strada).map((p) => k(p.row, p.col)));
  const collegate = new Set<number>();
  const coda: Array<[number, number]> = [];
  for (const [r, c] of bordo(amb)) if (strade.has(k(r, c)) && !collegate.has(k(r, c))) { collegate.add(k(r, c)); coda.push([r, c]); }
  while (coda.length) {
    const [r, c] = coda.pop()!;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const x = k(r + dr, c + dc);
      if (strade.has(x) && !collegate.has(x)) { collegate.add(x); coda.push([r + dr, c + dc]); }
    }
  }
  for (const p of placements) {
    if (p.buildingId === ID_MUNICIPIO || p.buildingId === opt.strada || opt.senzaStrada.includes(p.buildingId)) continue;
    if (!bordo(p).some(([r, c]) => collegate.has(k(r, c)))) out.add(p);
  }
  return out;
}
