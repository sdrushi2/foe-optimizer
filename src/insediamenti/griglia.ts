// ─────────────────────────────────────────────────────────────────────────────
//  Griglia degli insediamenti (tipi, costanti, funzioni pure; era data/piratiBuildings.ts fino al
//  28/11/2026): blocchi, coordinate, espansioni, comuni a tutti. Contiene ancora gli edifici dei
//  Pirati, che passeranno nel loro file del catalogo.
//
//  Portato 1:1 (agosto 2026) dal tool standalone "foe-pirati" (D:\FOE\pirati),
//  dove era già validato. Contiene solo dati/logica pura, senza React/Preact:
//  il componente vero e proprio (state, solver, JSX) vive in
//  insediamenti/ui/PlannerInsediamento.tsx.
// ─────────────────────────────────────────────────────────────────────────────

import type { UiKey, UiLang } from "../data/ui-strings";

export type BuildingType = {
  id: string;
  /** (28/11/2026) Nome completo nelle due lingue, dal gioco (insediamenti.json, vedi
   *  catalogo.ts): mostrato nella legenda e nelle tabelle. */
  nome: Record<UiLang, string>;
  /** Chiave i18n per l'etichetta breve mostrata dentro la cella della
   *  griglia (spazio minimo): scelta a mano per lingua, non derivata
   *  automaticamente dal nome completo (name.split(" ")[0] in inglese
   *  poteva dare parole poco riconoscibili, es. "Long" invece di "Pier"). */
  shortNameKey: UiKey;
  width: number;
  height: number;
  /** Colore di riempimento e di bordo, in esadecimale: unica fonte di verità per il
   * colore dell'edificio, applicato via style inline per il render a schermo
   * (buildingColorStyle). */
  fill: string;
  stroke: string;
  icon: string;
  count: number;
  pop: number;
  /** Id reale dell'edificio in game (CityEntities), usato per riconoscerlo durante l'import. */
  cityentityId?: string;
  /** (25/11/2026) Diplomazia data dall'edificio (staticResources.diplomacy), per la legenda. */
  diplomacy?: number;
  /** (05/12/2026) Secondi di costruzione (dal gioco) e se per costruirlo serve la strada: gli
   *  ottimizzatori della diplomazia costruiscono prima i più rapidi (vedi useOttimizzatori). */
  tempo?: number;
  chiedeStrada?: boolean;
  /** (25/11/2026) Valuta dell'insediamento (Pirati: dobloni, Mughal: rupie): prezzo in valuta
   *  (requirements.cost) e/o produzioni possibili [quantità, secondi] (available_products). */
  currency?: { cost?: number; prod?: Array<[quantita: number, secondi: number]> };
};

/** ⚠️ Solo style inline, MAI una classe Tailwind arbitrary-value (`bg-[${fill}]`):
 * Tailwind v4 scansiona il sorgente staticamente, quindi una classe costruita a
 * runtime non genera alcun CSS e gli edifici restano senza colore. */
export function buildingColorStyle(building: Pick<BuildingType, "fill" | "stroke">) {
  return { backgroundColor: building.fill, borderColor: building.stroke };
}

export type Placement = {
  buildingId: string;
  row: number;
  col: number;
  w: number;
  h: number;
};

export type EditMode = "obstacle" | "add-expansion" | "remove-expansion";

// Snapshot dello stato "di partenza" a cui torna il Reset: è lo stato iniziale vuoto
// finché non viene fatto un import, dopodiché diventa lo stato subito dopo l'import
// (così il Reset non cancella i dati importati, ma annulla solo le modifiche manuali
// fatte dopo — piazzamenti spostati, edifici aggiunti a mano, ecc.).
export type Baseline = {
  buildings: BuildingType[];
  placements: Placement[];
  obstacles: Set<string>;
  expansions: Set<string>;
  importedExpansions: Set<string>;
  importedObstacleCells: Set<string>;
};

// Niente `export`: usato solo dentro questo modulo (DIRECTIONS, parseBlockKey).
// I consumatori esterni ricevono il tipo per inferenza dal ritorno di
// parseBlockKey, senza doverlo importare.
type BlockPosition = {
  row: number;
  col: number;
};

// Due spazi di coordinate cella, numericamente simili ma NON intercambiabili:
//   - StorageCell: in cui sono salvati obstacles/placements/importedObstacleCells,
//     ancorata a (minUnlockedBlockRow, minUnlockedBlockCol).
//   - DisplayCell: la griglia disegnata, ancorata a (minDisplayBlockRow/Col), che
//     in editMode 'add-expansion' si estende oltre l'area sbloccata.
// Le ancore differiscono SOLO in quella modalità. Il brand `__space` rende lo
// scambio un errore di compilazione invece di un bug silenzioso.
export type StorageCell = { row: number; col: number; readonly __space: "storage" };
export type DisplayCell = { row: number; col: number; readonly __space: "display" };

export function storageCell(row: number, col: number): StorageCell {
  return { row, col, __space: "storage" };
}

export function displayCell(row: number, col: number): DisplayCell {
  return { row, col, __space: "display" };
}

export const BLOCK_SIZE = 4;
export const BASE_BLOCK_ROWS = 2;
export const BASE_BLOCK_COLS = 3;
/** Dimensione ideale (in px) del lato di ogni cella del planner, usata per
 * calcolare la larghezza della griglia in base al numero di celle (vedi il
 * calcolo di gridWrapperSize in PlannerInsediamento.tsx): 690px / 12 colonne della griglia
 * base (5 blocchi sbloccati di default, BASE_BLOCK_COLS+1 * BLOCK_SIZE). */
export const CELL_SIZE_PX = 57.5;
// I 5 blocchi aperti all'inizio nell'insediamento dei Pirati (25/11/2026: esportata per
// insediamenti/registro.ts, che ne fa la configurazione dei Pirati; i Mughal hanno la loro).
export const BASE_UNLOCKED_BLOCK_KEYS = ["0:3", "0:4", "1:2", "1:3", "1:4"];
export const ALLOWED_BLOCK_KEYS = [
  "0:3", "0:4", "0:5",
  "1:2", "1:3", "1:4", "1:5", "1:6",
  "2:0", "2:1", "2:2", "2:3", "2:4", "2:5", "2:6",
  "3:0", "3:1", "3:2", "3:3", "3:4", "3:5", "3:6",
  "4:0", "4:1", "4:2", "4:3", "4:4", "4:5",
];
export const DIRECTIONS: BlockPosition[] = [
  { row: -1, col: 0 },
  { row: 1, col: 0 },
  { row: 0, col: -1 },
  { row: 0, col: 1 },
];

export const SMALL_CUTOFF = 100000;
export const BIG_THRESHOLD = 6;
// Tetto di tempo complessivo: SMALL_CUTOFF da solo non basta (vale solo dopo aver
// piazzato tutti i pezzi grandi) e una configurazione fitta può girare per minuti.
// Oltre il limite la ricerca si ferma da sola, con messaggio dedicato (timedOutRef).
export const SOLVE_TIME_LIMIT_MS = 150_000; // 2.5 minuti

/** Id del municipio fra i piazzamenti (in ogni insediamento: Palazzo dei Pirati, Ambasciata...). */
export const ID_MUNICIPIO = "municipio";


export function blockKey(row: number, col: number) {
  return `${row}:${col}`;
}

// `obstacles`/`placements`/`importedObstacleCells` sono sempre salvati in
// StorageCell: cellKey/parseCellKey lavorano esplicitamente in quello spazio,
// così un tentativo di passare una DisplayCell qui (senza prima convertirla)
// è un errore di tipo a compile-time invece che un disallineamento silenzioso.
export function cellKey(cell: StorageCell) {
  // Separatore ',' (non '-'): row/col possono essere negativi (celle importate fuori
  // dall'area sbloccata di base, prima della traslazione locale) e '-' come separatore
  // collide con il segno meno, corrompendo il parsing (es. "9--4" -> split('-') produce
  // ['9','','4'], e col diventava Number('') = 0 invece di -4).
  return `${cell.row},${cell.col}`;
}

// Helper condiviso per il pattern "chiave stringa a due numeri separati da un
// carattere fisso" (block key "row:col", cell key "row,col"). Le chiavi sono
// sempre generate da blockKey()/cellKey() qui sotto (mai da input esterno),
// quindi il formato a 2 componenti è un'invariante interna del modulo, non
// un'ipotesi su dati non fidati — da qui i due `?? 0` sono solo per placare
// noUncheckedIndexedAccess (uno split su una stringa nostra a formato fisso
// produce sempre 2 elementi numerici validi), non una vera gestione errori.
export function parseNumberPair(key: string, separator: string): [number, number] {
  const [a, b] = key.split(separator).map(Number);
  return [a ?? 0, b ?? 0];
}

export function parseBlockKey(key: string): BlockPosition {
  const [row, col] = parseNumberPair(key, ":");
  return { row, col };
}

export function parseCellKey(key: string): StorageCell {
  const [row, col] = parseNumberPair(key, ",");
  return storageCell(row, col);
}

// Conversione tra i due spazi (vedi StorageCell/DisplayCell): delta zero fuori da
// editMode 'add-expansion', dove invece le due ancore differiscono.
export function displayToStorageCell(
  cell: DisplayCell,
  minDisplayBlockRow: number, minDisplayBlockCol: number,
  minUnlockedBlockRow: number, minUnlockedBlockCol: number,
): StorageCell {
  return storageCell(
    cell.row + (minDisplayBlockRow - minUnlockedBlockRow) * BLOCK_SIZE,
    cell.col + (minDisplayBlockCol - minUnlockedBlockCol) * BLOCK_SIZE,
  );
}

export function storageToDisplayCell(
  cell: StorageCell,
  minDisplayBlockRow: number, minDisplayBlockCol: number,
  minUnlockedBlockRow: number, minUnlockedBlockCol: number,
): DisplayCell {
  return displayCell(
    cell.row + (minUnlockedBlockRow - minDisplayBlockRow) * BLOCK_SIZE,
    cell.col + (minUnlockedBlockCol - minDisplayBlockCol) * BLOCK_SIZE,
  );
}

/** 'success' solo se ogni edificio ha esattamente tante istanze piazzate quanto
 * il suo conteggio E la popolazione richiesta è coperta: un '+' può alzare il
 * conteggio senza riuscire a piazzare nulla (auto-piazzamento fallito), e in
 * quel caso Risolvi deve restare abilitato per sistemare il disallineamento. */
export function layoutStatus(buildings: BuildingType[], placements: Placement[]): "success" | "idle" {
  const placed = new Map<string, number>();
  for (const placement of placements) {
    if (placement.buildingId === ID_MUNICIPIO) continue;
    placed.set(placement.buildingId, (placed.get(placement.buildingId) ?? 0) + 1);
  }

  let popProvided = 0;
  let popRequired = 0;
  for (const building of buildings) {
    if ((placed.get(building.id) ?? 0) !== building.count) return "idle";
    if (building.pop > 0) popProvided += building.pop * building.count;
    else popRequired += Math.abs(building.pop) * building.count;
  }

  return popRequired <= popProvided ? "success" : "idle";
}

export function buildUnlockedBlockSet(expansions: Set<string>, base: readonly string[] = BASE_UNLOCKED_BLOCK_KEYS) {
  const unlocked = new Set<string>(base);
  expansions.forEach((key) => unlocked.add(key));
  return unlocked;
}

export function isRemovableExpansion(expansions: Set<string>, targetKey: string, base: readonly string[] = BASE_UNLOCKED_BLOCK_KEYS) {
  if (!expansions.has(targetKey)) return false;

  const remaining = new Set(expansions);
  remaining.delete(targetKey);

  const unlocked = buildUnlockedBlockSet(remaining, base);
  const visited = new Set<string>(base);
  const queue = [...base];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const { row, col } = parseBlockKey(current);

    for (const direction of DIRECTIONS) {
      const nextKey = blockKey(row + direction.row, col + direction.col);
      if (unlocked.has(nextKey) && !visited.has(nextKey)) {
        visited.add(nextKey);
        queue.push(nextKey);
      }
    }
  }

  return Array.from(remaining).every((key) => visited.has(key));
}
