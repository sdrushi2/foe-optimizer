// Griglia del planner: dimensioni, blocchi sbloccati, maschera, espansioni + / − e ostacoli (28/11/2026, tolta da PlannerInsediamento.tsx)
import { BLOCK_SIZE, DIRECTIONS, type Placement, blockKey, cellKey, parseBlockKey, parseCellKey, storageCell, type BuildingType, type EditMode } from "../../griglia";
import { layoutAfterBlockRemoval, shiftPlacements } from "../../disposizione";
import { type UiLang, t } from "../../../data/ui-strings";
import { type Dispatch, type SetStateAction, useEffect, useMemo, useRef, useState } from "react";


export interface DipendenzeGriglia {
  buildUnlockedBlockSet: (e: Set<string>) => Set<string>;
  expansions: Set<string>;
  ALLOWED_BLOCK_KEYS: string[];
  editMode: EditMode;
  BASE_BLOCK_ROWS: number;
  BASE_BLOCK_COLS: number;
  ALLOWED_BLOCK_SET: Set<string>;
  placements: Placement[];
  MUNICIPIO: BuildingType;
  importedExpansions: Set<string>;
  isRemovableExpansion: (e: Set<string>, k: string) => boolean;
  setObstacles: Dispatch<SetStateAction<Set<string>>>;
  hasImportedCity: boolean;
  obstacles: Set<string>;
  setPlacements: Dispatch<SetStateAction<Placement[]>>;
  importedObstacleCells: Set<string>;
  setImportedObstacleCells: Dispatch<SetStateAction<Set<string>>>;
  setExpansions: Dispatch<SetStateAction<Set<string>>>;
  setEditMode: Dispatch<SetStateAction<EditMode>>;
  setImportMessage: Dispatch<SetStateAction<{ kind: "success" | "error"; text: string; } | null>>;
  uiLang: UiLang;
}

export function useGriglia({ buildUnlockedBlockSet, expansions, ALLOWED_BLOCK_KEYS, editMode, BASE_BLOCK_ROWS, BASE_BLOCK_COLS, ALLOWED_BLOCK_SET, placements, MUNICIPIO, importedExpansions, isRemovableExpansion, setObstacles, hasImportedCity, obstacles, setPlacements, importedObstacleCells, setImportedObstacleCells, setExpansions, setEditMode, setImportMessage, uiLang }: DipendenzeGriglia) {
  // Misurato via ResizeObserver perché il solo CSS non basta: con max-width +
  // max-height + aspect-ratio il browser clampa solo l'altezza e deforma le celle
  // invece di ricalcolare la larghezza. Con le dimensioni reali del wrapper
  // calcoliamo esplicitamente il lato che rispetta entrambi i vincoli.
  const gridWrapperRef = useRef<HTMLDivElement | null>(null);
  const [gridWrapperSize, setGridWrapperSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const el = gridWrapperRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      // ⚠️ Ignora misurazioni 0×0: ResizeObserver.observe() invoca il
      // callback SUBITO con le dimensioni correnti al momento della
      // chiamata — se il wrapper è dentro un antenato "hidden" (App.tsx
      // nasconde questo componente con display:none sulle tab diverse da
      // "pirati", vedi il div che avvolge <PlannerInsediamento>) al primo mount,
      // quella prima invocazione riporta 0×0. Senza questo guard,
      // gridWrapperSize passava da null a {0,0}, disattivando il fallback
      // CSS (attivo solo quando gridWrapperSize === null, vedi sotto) e
      // facendo collassare il planner a dimensione zero — bug segnalato
      // dall'utente su mobile: aprendo la tab Pirati in verticale il
      // planner non appariva affatto. Un vero resize successivo (rotazione
      // schermo, o — dopo il fix qui sotto — semplicemente il layout che si
      // stabilizza) sostituisce comunque questa misurazione con una reale.
      if (width === 0 || height === 0) return;
      setGridWrapperSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const unlockedBlocks = useMemo(() => buildUnlockedBlockSet(expansions), [expansions, buildUnlockedBlockSet]);
  const unlockedBlockPositions = useMemo(() => Array.from(unlockedBlocks).map(parseBlockKey), [unlockedBlocks]);

  const candidateExpansionBlocks = useMemo(() => {
    return ALLOWED_BLOCK_KEYS.map(parseBlockKey).filter(({ row, col }) => {
      const key = blockKey(row, col);
      if (unlockedBlocks.has(key)) return false;
      return DIRECTIONS.some((direction) => unlockedBlocks.has(blockKey(row + direction.row, col + direction.col)));
    });
  }, [unlockedBlocks, ALLOWED_BLOCK_KEYS]);

  const displayBlockPositions = editMode === "add-expansion"
    ? [...unlockedBlockPositions, ...candidateExpansionBlocks]
    : unlockedBlockPositions;

  const minUnlockedBlockRow = Math.min(...unlockedBlockPositions.map((block) => block.row));
  const minUnlockedBlockCol = Math.min(...unlockedBlockPositions.map((block) => block.col));
  const minDisplayBlockRow = Math.min(...displayBlockPositions.map((block) => block.row));
  const minDisplayBlockCol = Math.min(...displayBlockPositions.map((block) => block.col));
  const maxDisplayBlockRow = Math.max(...displayBlockPositions.map((block) => block.row));
  const maxDisplayBlockCol = Math.max(...displayBlockPositions.map((block) => block.col));

  const displayBlockRows = Math.max(BASE_BLOCK_ROWS, maxDisplayBlockRow - minDisplayBlockRow + 1);
  const displayBlockCols = Math.max(BASE_BLOCK_COLS, maxDisplayBlockCol - minDisplayBlockCol + 1);

  const gridRows = displayBlockRows * BLOCK_SIZE;
  const gridCols = displayBlockCols * BLOCK_SIZE;

  const gridMask = useMemo(
    () =>
      Array.from({ length: gridRows }, (_, row) =>
        Array.from({ length: gridCols }, (_, col) =>
          unlockedBlocks.has(blockKey(minDisplayBlockRow + Math.floor(row / BLOCK_SIZE), minDisplayBlockCol + Math.floor(col / BLOCK_SIZE)))
        )
      ),
    [gridRows, gridCols, minDisplayBlockRow, minDisplayBlockCol, unlockedBlocks]
  );

  const canAddExpansion = (blockRow: number, blockCol: number) => {
    const key = blockKey(blockRow, blockCol);
    if (!ALLOWED_BLOCK_SET.has(key)) return false;
    if (unlockedBlocks.has(key)) return false;

    // Un'espansione e sbloccabile se tocca lateralmente una qualsiasi area gia posseduta.
    // Questo vale in tutte e 4 le direzioni, non solo destra/basso.
    return DIRECTIONS.some((direction) => unlockedBlocks.has(blockKey(blockRow + direction.row, blockCol + direction.col)));
  };

  // Blocchi (chiavi assolute) coperti dal Municipio nella sua posizione attuale.
  // Un'espansione che lo contiene non è rimovibile: il Municipio non si toglie
  // dalla mappa né si sposta da solo (a differenza degli altri edifici, vedi
  // layoutAfterBlockRemoval), e prima restava disegnato sopra un'area non più
  // sbloccata (bug corretto settembre 2026).
  const municipioBlockKeys = useMemo(() => {
    const keys = new Set<string>();
    const municipio = placements.find((placement) => placement.buildingId === MUNICIPIO.id);
    if (!municipio) return keys;
    for (let dr = 0; dr < municipio.h; dr++) {
      for (let dc = 0; dc < municipio.w; dc++) {
        keys.add(blockKey(
          minUnlockedBlockRow + Math.floor((municipio.row + dr) / BLOCK_SIZE),
          minUnlockedBlockCol + Math.floor((municipio.col + dc) / BLOCK_SIZE),
        ));
      }
    }
    return keys;
  }, [placements, minUnlockedBlockRow, minUnlockedBlockCol, MUNICIPIO.id]);

  const removableExpansionKeys = useMemo(() => {
    const removable = new Set<string>();
    expansions.forEach((key) => {
      // Le espansioni importate riflettono lo stato reale della città in game: non
      // devono essere rimovibili dal tool, altrimenti si andrebbe fuori sincro.
      if (importedExpansions.has(key)) return;
      if (municipioBlockKeys.has(key)) return;
      if (isRemovableExpansion(expansions, key)) {
        removable.add(key);
      }
    });
    return removable;
  }, [expansions, importedExpansions, municipioBlockKeys, isRemovableExpansion]);

  const nonRemovableExpansionKeys = useMemo(() => {
    const blocked = new Set<string>();
    expansions.forEach((key) => {
      if (!removableExpansionKeys.has(key)) blocked.add(key);
    });
    return blocked;
  }, [expansions, removableExpansionKeys]);

  // Gating unico per ogni interazione che legge/scrive obstacles o placements in
  // coordinate storage: fuori da 'obstacle' le due ancore differiscono (vedi
  // StorageCell/DisplayCell) e quelle coordinate non sono valide. Centralizzato
  // apposta: sparso per i vari punti di interazione era facile dimenticarlo.
  const canEditGrid = editMode === "obstacle";

  // Gli ostacoli rappresentano gli Impediment reali della città, popolati
  // dall'import: dopo un import ha senso poterli solo rimuovere (mai
  // aggiungerne di "finti" a mano, andrebbero fuori sincro con la città
  // vera). Prima di un import invece non c'è nessun dato reale da
  // rispettare, quindi l'utente può marcare/smarcare liberamente celle
  // come ostacolo per pianificare a mano (vedi toggleObstacle sotto).
  const removeObstacle = (row: number, col: number) => {
    if (!canEditGrid || !gridMask[row]?.[col]) return;

    setObstacles((previous) => {
      const key = cellKey(storageCell(row, col));
      if (!previous.has(key)) return previous;
      const next = new Set(previous);
      next.delete(key);
      return next;
    });
  };

  // (28/11/2026) Rimette un ostacolo del gioco tolto (le sue caselle, se libere da edifici).
  const rimettiOstacolo = (celle: Array<{ row: number; col: number }>, mappa = placements) => {
    if (!canEditGrid) return;
    const chiavi = celle.map(({ row, col }) => storageCell(row, col));
    const coperta = (s: { row: number; col: number }) => mappa.some((p) =>
      s.row >= p.row && s.row < p.row + p.h && s.col >= p.col && s.col < p.col + p.w);
    if (chiavi.some(coperta)) return;
    setObstacles((previous) => {
      const next = new Set(previous);
      for (const s of chiavi) next.add(cellKey(s));
      return next;
    });
  };

  // Solo nello stato di default (nessun import): aggiunge o rimuove un
  // ostacolo su una cella libera, per permettere di pianificare a mano prima
  // di importare l'insediamento reale. Una cella occupata da un edificio già
  // piazzato (incluso il Municipio) non può diventare ostacolo.
  /** `prima`: chiamata solo se la casella si può segnare; può cambiare la mappa e dare quella nuova. */
  const toggleObstacle = (row: number, col: number, prima?: () => Placement[] | undefined) => {
    if (!canEditGrid || hasImportedCity || !gridMask[row]?.[col]) return;

    const storage = storageCell(row, col);
    const coversCell = (placement: Placement) => (
      storage.row >= placement.row &&
      storage.row < placement.row + placement.h &&
      storage.col >= placement.col &&
      storage.col < placement.col + placement.w
    );
    if (placements.some(coversCell) || prima?.()?.some(coversCell)) return;

    const key = cellKey(storage);
    setObstacles((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const addExpansion = (blockRow: number, blockCol: number) => {
    if (!canAddExpansion(blockRow, blockCol)) return;

    const nextExpansions = new Set(expansions);
    nextExpansions.add(blockKey(blockRow, blockCol));
    const nextUnlockedBlocks = buildUnlockedBlockSet(nextExpansions);
    const nextUnlockedPositions = Array.from(nextUnlockedBlocks).map(parseBlockKey);
    const nextMinRow = Math.min(...nextUnlockedPositions.map((block) => block.row));
    const nextMinCol = Math.min(...nextUnlockedPositions.map((block) => block.col));
    const rowDelta = (minUnlockedBlockRow - nextMinRow) * BLOCK_SIZE;
    const colDelta = (minUnlockedBlockCol - nextMinCol) * BLOCK_SIZE;

    if (rowDelta !== 0 || colDelta !== 0) {
      setPlacements((previous) => shiftPlacements(previous, rowDelta, colDelta));
    }
    // Ripristina gli ostacoli importati per il blocco appena sbloccato (nel caso fossero
    // stati ripuliti da una precedente removeExpansion su questo stesso blocco), poi
    // applica lo shift di coordinate se il blocco minimo sbloccato è cambiato.
    setObstacles((previous) => {
      const merged = new Set(previous);
      for (let subRow = 0; subRow < BLOCK_SIZE; subRow++) {
        for (let subCol = 0; subCol < BLOCK_SIZE; subCol++) {
          const storageRow = (blockRow - minUnlockedBlockRow) * BLOCK_SIZE + subRow;
          const storageCol = (blockCol - minUnlockedBlockCol) * BLOCK_SIZE + subCol;
          const key = cellKey(storageCell(storageRow, storageCol));
          if (importedObstacleCells.has(key)) merged.add(key);
        }
      }
      if (rowDelta === 0 && colDelta === 0) return merged;
      const shifted = new Set<string>();
      merged.forEach((key) => {
        const { row, col } = parseCellKey(key);
        shifted.add(cellKey(storageCell(row + rowDelta, col + colDelta)));
      });
      return shifted;
    });
    // Il registro permanente è nello stesso sistema di coordinate locali di `obstacles`:
    // va shiftato allo stesso modo, altrimenti l'anteprima nei blocchi candidati andrebbe
    // fuori sincro dopo che il blocco minimo sbloccato cambia.
    if (rowDelta !== 0 || colDelta !== 0) {
      setImportedObstacleCells((previous) => {
        const shifted = new Set<string>();
        previous.forEach((key) => {
          const { row, col } = parseCellKey(key);
          shifted.add(cellKey(storageCell(row + rowDelta, col + colDelta)));
        });
        return shifted;
      });
    }

    setExpansions(nextExpansions);
    // Si resta in "Aggiungi" per sbloccarne altre: si esce a mano dal pulsante del nastro. Da soli solo
    // quando non c'è più niente da sbloccare, perché lì il pulsante si spegne e non si potrebbe più uscire.
    const restano = ALLOWED_BLOCK_KEYS.map(parseBlockKey).some(({ row, col }) =>
      !nextUnlockedBlocks.has(blockKey(row, col)) &&
      DIRECTIONS.some((direction) => nextUnlockedBlocks.has(blockKey(row + direction.row, col + direction.col))));
    if (!restano) setEditMode("obstacle");
  };

  /** `da`: la mappa da cui togliere l'espansione, se non è quella mostrata (vedi `tornaAllaPartenza` in useOttimizzatori). */
  const removeExpansion = (blockRow: number, blockCol: number, da: { placements: Placement[]; obstacles: Set<string> } = { placements, obstacles }) => {
    const key = blockKey(blockRow, blockCol);
    if (!removableExpansionKeys.has(key)) return;

    const removedRowStart = (blockRow - minUnlockedBlockRow) * BLOCK_SIZE;
    const removedRowEnd = removedRowStart + BLOCK_SIZE;
    const removedColStart = (blockCol - minUnlockedBlockCol) * BLOCK_SIZE;
    const removedColEnd = removedColStart + BLOCK_SIZE;
    const isCellInRemovedBlock = (row: number, col: number) =>
      row >= removedRowStart && row < removedRowEnd && col >= removedColStart && col < removedColEnd;

    const nextExpansions = new Set(expansions);
    nextExpansions.delete(key);
    const nextUnlockedBlocks = buildUnlockedBlockSet(nextExpansions);
    const nextUnlockedPositions = Array.from(nextUnlockedBlocks).map(parseBlockKey);
    const nextMinRow = Math.min(...nextUnlockedPositions.map((block) => block.row));
    const nextMinCol = Math.min(...nextUnlockedPositions.map((block) => block.col));
    const rowDelta = (minUnlockedBlockRow - nextMinRow) * BLOCK_SIZE;
    const colDelta = (minUnlockedBlockCol - nextMinCol) * BLOCK_SIZE;

    // Solo gli edifici che toccano il blocco richiuso si spostano (in uno spazio
    // libero, o fuori dalla mappa se non c'è posto): vedi layoutAfterBlockRemoval.
    // Mai il Municipio: il blocco che lo contiene non è rimovibile (municipioBlockKeys).
    const { placements: nextPlacements, displaced, unplaced } = layoutAfterBlockRemoval({
      placements: da.placements,
      obstacles: da.obstacles,
      removedRowStart,
      removedColStart,
      nextUnlockedBlocks,
      nextMinRow,
      nextMinCol,
      rowDelta,
      colDelta,
    });

    setExpansions(nextExpansions);
    setObstacles((previous) => {
      // Le celle del blocco richiuso tornano esattamente agli ostacoli dell'import
      // (registro importedObstacleCells): via quelli aggiunti a mano, di nuovo presenti
      // quelli importati eventualmente rimossi a mano. Gli ostacoli fuori dal blocco
      // (es. anteprime in altri blocchi candidati) restano intatti. Simmetrico ad
      // addExpansion, che alla riapertura ripristina gli stessi ostacoli importati:
      // aggiungere e poi rimuovere la stessa espansione riporta `obstacles` identico a
      // prima (bug corretto settembre 2026: prima venivano cancellati anche gli
      // ostacoli importati, che la baseline contiene, e Undo restava abilitato senza
      // alcuna differenza visibile).
      const next = new Set<string>();
      previous.forEach((obstacleKey) => {
        const { row, col } = parseCellKey(obstacleKey);
        if (!isCellInRemovedBlock(row, col)) next.add(obstacleKey);
      });
      importedObstacleCells.forEach((obstacleKey) => {
        const { row, col } = parseCellKey(obstacleKey);
        if (isCellInRemovedBlock(row, col)) next.add(obstacleKey);
      });
      if (rowDelta === 0 && colDelta === 0) return next;
      const shifted = new Set<string>();
      next.forEach((obstacleKey) => {
        const { row, col } = parseCellKey(obstacleKey);
        shifted.add(cellKey(storageCell(row + rowDelta, col + colDelta)));
      });
      return shifted;
    });
    if (displaced > 0 || rowDelta !== 0 || colDelta !== 0) {
      setPlacements(nextPlacements);
    }
    if (rowDelta !== 0 || colDelta !== 0) {
      // Il registro permanente non va mai ripulito dal blocco rimosso (deve restare
      // disponibile per l'anteprima), ma va comunque shiftato insieme al resto quando
      // cambia il blocco minimo sbloccato, per restare nello stesso sistema di coordinate.
      setImportedObstacleCells((previous) => {
        const shifted = new Set<string>();
        previous.forEach((obstacleKey) => {
          const { row, col } = parseCellKey(obstacleKey);
          shifted.add(cellKey(storageCell(row + rowDelta, col + colDelta)));
        });
        return shifted;
      });
    }
    if (displaced > 0) {
      // il messaggio spiega perché un edificio si è spostato o è sparito dalla mappa
      setImportMessage(
        unplaced > 0
          ? { kind: "error", text: t("piratiExpansionRemovedUnplaced", uiLang, unplaced) }
          : { kind: "success", text: t("piratiExpansionRemovedRelocated", uiLang, displaced) }
      );
    }
    // Come in addExpansion: si resta in "Rimuovi" finché c'è qualcosa da richiudere (stesse regole di
    // removableExpansionKeys; i blocchi dell'Ambasciata non cambiano, perché lei non si sposta).
    const restano = Array.from(nextExpansions).some((k) =>
      !importedExpansions.has(k) && !municipioBlockKeys.has(k) && isRemovableExpansion(nextExpansions, k));
    if (!restano) setEditMode("obstacle");
  };

  return {
    gridWrapperRef,
    gridWrapperSize,
    unlockedBlocks,
    candidateExpansionBlocks,
    minUnlockedBlockRow,
    minUnlockedBlockCol,
    minDisplayBlockRow,
    minDisplayBlockCol,
    gridRows,
    gridCols,
    gridMask,
    municipioBlockKeys,
    removableExpansionKeys,
    nonRemovableExpansionKeys,
    canEditGrid,
    removeObstacle,
    rimettiOstacolo,
    toggleObstacle,
    addExpansion,
    removeExpansion,
  };
}
