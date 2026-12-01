// Modifiche a mano della disposizione: − / + nella legenda, togli, trascina, sposta e scambia (28/11/2026, tolte da PlannerInsediamento.tsx)
import { type BuildingType, type Placement, cellKey, displayCell, displayToStorageCell, layoutStatus, storageCell } from "../../griglia";
import { type SolvedSnapshot, bestFreePlacement, nonCollegati } from "../../disposizione";
import { type Dispatch, type PointerEvent as ReactPointerEvent, type RefObject, type SetStateAction, useRef, useState } from "react";


export interface DipendenzeModificheMano {
  isSolving: boolean;
  buildings: BuildingType[];
  placements: Placement[];
  setBuildings: Dispatch<SetStateAction<BuildingType[]>>;
  setPlacements: Dispatch<SetStateAction<Placement[]>>;
  setStatus: Dispatch<SetStateAction<"idle" | "solving" | "success" | "interrupted">>;
  lastSolvedRef: RefObject<SolvedSnapshot>;
  canEditGrid: boolean;
  municipioArea: number;
  maxArea: number;
  autoMode: boolean;
  solve: (buildingsOverride?: BuildingType[]) => Promise<boolean>;
  MUNICIPIO: BuildingType;
  gridRows: number;
  gridCols: number;
  gridMask: boolean[][];
  obstacles: Set<string>;
  gridContainerRef: RefObject<HTMLDivElement | null>;
  mappaFissa: boolean;
  /** (30/11/2026) Strada e edifici senza strada dell'ottimizzatore: il + mette gli edifici che
   *  vogliono la strada dove toccano una strada collegata, se c'è posto. */
  opt?: { strada?: string; senzaStrada: string[] };
  minDisplayBlockRow: number;
  minDisplayBlockCol: number;
  minUnlockedBlockRow: number;
  minUnlockedBlockCol: number;
}

export function useModificheMano({ isSolving, buildings, placements, setBuildings, setPlacements, setStatus, lastSolvedRef, canEditGrid, municipioArea, maxArea, autoMode, solve, MUNICIPIO, gridRows, gridCols, gridMask, obstacles, gridContainerRef, mappaFissa, opt, minDisplayBlockRow, minDisplayBlockCol, minUnlockedBlockRow, minUnlockedBlockCol }: DipendenzeModificheMano) {
  const [draggedPlacement, setDraggedPlacement] = useState<Placement | null>(null);
  const [dragOffset, setDragOffset] = useState<{ row: number; col: number }>({ row: 0, col: 0 });
  const [dragTargetCell, setDragTargetCell] = useState<{ row: number; col: number } | null>(null);

  const suppressClickAfterDragRef = useRef(false);

  const updateCount = async (id: string, delta: number) => {
    if (isSolving) return;

    const targetBuilding = buildings.find((building) => building.id === id);
    if (!targetBuilding) return;
    if (delta < 0 && targetBuilding.count <= 0) return;

    const nextBuildings = buildings.map((building) =>
      building.id === id ? { ...building, count: Math.max(0, building.count + delta) } : building
    );

    // '−' gestito sempre qui, anche con la sola mappa del Municipio a schermo (es.
    // edifici contati ma non ancora piazzati): prima quel caso passava da
    // clearSolution (ora rimossa), che metteva "idle" anche quando i conteggi
    // tornavano coerenti (es. a zero) e abilitava Risolvi senza motivo.
    if (delta < 0) {
      const nextCount = nextBuildings.find((building) => building.id === id)!.count;
      const placedCount = placements.filter((placement) => placement.buildingId === id).length;
      // Toglie un placement solo se ce n'è davvero uno in eccesso: un '+' può aver
      // alzato il conteggio senza piazzare nulla (auto-piazzamento fallito), e in
      // quel caso il '-' deve solo assorbire il disallineamento, non rimuovere
      // un'istanza vera dell'import.
      let nextPlacements = placements;
      if (placedCount > nextCount) {
        // L'ULTIMA istanza, non la prima: il '+' accoda, quindi togliere la prima
        // rimuoverebbe a caso un'istanza dell'import invece dell'ultima aggiunta.
        // (findLastIndex non è disponibile con il target lib ES2020.)
        let placementIndex = -1;
        for (let i = placements.length - 1; i >= 0; i--) {
          if (placements[i].buildingId === id) { placementIndex = i; break; }
        }

        if (placementIndex >= 0) {
          nextPlacements = placements.filter((_, index) => index !== placementIndex);
        }
      }

      setBuildings(nextBuildings);
      if (nextPlacements !== placements) {
        setPlacements(nextPlacements);
      }

      // Ricalcolato su TUTTI gli edifici: un '+' fallito su un altro edificio
      // lascerebbe un disallineamento che questo ramo non vedrebbe mai
      // (placedCount/nextCount riguardano solo `id`).
      const nextStatus = layoutStatus(nextBuildings, nextPlacements);
      setStatus(nextStatus);
      // A differenza del ramo '+' sotto, qui NON serve che il layout sia
      // completo (nextStatus === "success"): nextPlacements è per costruzione
      // un sottoinsieme di placements, che erano già un layout valido (nessuna
      // sovrapposizione, tutto dentro l'area sbloccata). Un sottoinsieme di una
      // disposizione valida è sempre a sua volta valido — anche se ora manca
      // qualche edificio rispetto al conteggio corrente — quindi diventa
      // comunque la nuova ultima soluzione nota.
      lastSolvedRef.current = { buildings: nextBuildings.map((b) => ({ ...b })), placements: nextPlacements };
      return;
    }

    // Il guard è `canEditGrid` (validità del sistema di coordinate usato da
    // findAutoPlacement), NON l'esistenza di un layout già risolto: richiedere
    // quest'ultima impediva l'auto-piazzamento al primissimo '+' su griglia vuota.
    if (delta > 0 && canEditGrid && targetBuilding) {
      const autoPlacement = findAutoPlacement(targetBuilding);
      const nextTotalArea = nextBuildings.reduce((accumulator, building) => accumulator + building.width * building.height * building.count, 0) + municipioArea;

      setBuildings(nextBuildings);

      if (autoPlacement && nextTotalArea <= maxArea) {
        const nextPlacements = [...placements, autoPlacement];
        setPlacements(nextPlacements);
        const nextStatus = layoutStatus(nextBuildings, nextPlacements);
        setStatus(nextStatus);
        // Auto-piazzamento immediato (senza passare da solve()): se il layout
        // risultante è comunque una soluzione completa e valida (tutti gli
        // edifici piazzati, popolazione coperta), va trattato come un successo
        // del solver a tutti gli effetti — altrimenti un futuro Risolvi fallito
        // non avrebbe questo stato come punto di ripristino, pur essendo valido.
        if (nextStatus === "success") {
          lastSolvedRef.current = { buildings: nextBuildings.map((b) => ({ ...b })), placements: nextPlacements };
        }
      } else {
        setStatus("idle");
        // AUTO: l'auto-piazzamento immediato non ha trovato posto per il nuovo
        // edificio. Proviamo Risolvi su TUTTO lo stato (non solo l'ultimo
        // arrivato: può essere l'unico modo di far combaciare l'intera griglia).
        // Se anche Risolvi fallisce, togliamo esattamente l'edificio appena
        // aggiunto (l'unica cosa che sappiamo per certo essere "di troppo" in
        // questo tentativo) e ci fermiamo lì, senza altri retry a catena.
        if (autoMode) {
          // Nessun aggiustamento dopo la ricerca: se fallisce, solve() riporta
          // già da sé buildings+placements all'ultima disposizione valida (che
          // per costruzione non contiene l'edificio appena aggiunto). Il
          // decremento manuale che si faceva qui prima veniva applicato a uno
          // stato GIÀ ripristinato, sottraendo due volte — era la causa della
          // lista edifici che mostrava una soluzione "più vecchia" della mappa.
          await solve(nextBuildings);
        }
      }

      return;
    }

    // Solo difensivo: '+' fuori da 'obstacle' non è raggiungibile dalla UI (il
    // pulsante è disabilitato, vedi canAddAnother). Alza il conteggio senza
    // piazzare nulla e senza toccare la mappa — prima passava da clearSolution,
    // che avrebbe cancellato l'intera disposizione a schermo.
    setBuildings(nextBuildings);
    setStatus(layoutStatus(nextBuildings, placements));
  };

  const removePlacement = (row: number, col: number) => {
    if (!canEditGrid) return;

    const placement = placements.find(p => p.row === row && p.col === col);
    if (!placement || placement.buildingId === MUNICIPIO.id) return;

    // Stato successivo calcolato esplicitamente (invece di due setState
    // funzionali indipendenti): serve per poter valutare layoutStatus e
    // aggiornare lastSolvedRef in modo coerente, vedi sotto.
    const nextBuildings = buildings.map((building) =>
      building.id === placement.buildingId ? { ...building, count: Math.max(0, building.count - 1) } : building
    );
    const nextPlacements = placements.filter((p) => !(p.row === row && p.col === col));

    setBuildings(nextBuildings);
    setPlacements(nextPlacements);
    // Prima era un `setStatus("success")` fisso: sbagliato se i conteggi erano
    // già disallineati (es. un '+' che non era riuscito a piazzare nulla),
    // perché nascondeva il disallineamento disabilitando Risolvi.
    const nextStatus = layoutStatus(nextBuildings, nextPlacements);
    setStatus(nextStatus);
    if (nextStatus === "success") {
      lastSolvedRef.current = { buildings: nextBuildings.map((b) => ({ ...b })), placements: nextPlacements };
    }
  };

  const canSwapPlacements = (source: Placement | null, target: Placement) => {
    if (!source) return false;
    if (source.row === target.row && source.col === target.col) return false;
    return source.w === target.w && source.h === target.h;
  };

  const canMovePlacementTo = (source: Placement | null, targetRow: number, targetCol: number) => {
    if (!source) return false;
    if (targetRow === source.row && targetCol === source.col) return false;
    if (targetRow < 0 || targetCol < 0 || targetRow + source.h > gridRows || targetCol + source.w > gridCols) return false;

    for (let dr = 0; dr < source.h; dr++) {
      for (let dc = 0; dc < source.w; dc++) {
        const row = targetRow + dr;
        const col = targetCol + dc;
        if (!gridMask[row]?.[col]) return false;
        if (obstacles.has(cellKey(storageCell(row, col)))) return false;

        const blockedByPlacement = placements.some((placement) => {
          if (placement.row === source.row && placement.col === source.col) return false;
          return (
            row >= placement.row &&
            row < placement.row + placement.h &&
            col >= placement.col &&
            col < placement.col + placement.w
          );
        });
        if (blockedByPlacement) return false;
      }
    }

    return true;
  };

  const movePlacementTo = (source: Placement, targetRow: number, targetCol: number) => {
    if (!canMovePlacementTo(source, targetRow, targetCol)) return;

    const nextPlacements = placements.map((placement) =>
      placement.row === source.row && placement.col === source.col
        ? { ...placement, row: targetRow, col: targetCol }
        : placement
    );
    setPlacements(nextPlacements);
    // canMovePlacementTo ha già verificato che la destinazione sia dentro
    // l'area sbloccata, libera da ostacoli e da altri edifici: la disposizione
    // resta valida. Se copre tutti i conteggi, diventa la nuova "ultima
    // soluzione valida" — altrimenti uno spostamento manuale andrebbe perso al
    // primo Risolvi fallito, che ripristinerebbe una disposizione precedente.
    const nextStatus = layoutStatus(buildings, nextPlacements);
    setStatus(nextStatus);
    if (nextStatus === "success") {
      lastSolvedRef.current = { buildings: buildings.map((b) => ({ ...b })), placements: nextPlacements };
    }
  };

  const swapPlacements = (source: Placement, target: Placement) => {
    if (!canSwapPlacements(source, target)) return;

    const nextPlacements = placements.map((placement) => {
      if (placement.row === source.row && placement.col === source.col) {
        return { ...placement, row: target.row, col: target.col };
      }
      if (placement.row === target.row && placement.col === target.col) {
        return { ...placement, row: source.row, col: source.col };
      }
      return placement;
    });
    setPlacements(nextPlacements);
    // Uno scambio avviene solo tra edifici della STESSA dimensione (vedi
    // canSwapPlacements): le celle occupate sono identiche, la disposizione
    // resta valida. Stesso trattamento di movePlacementTo qui sopra.
    const nextStatus = layoutStatus(buildings, nextPlacements);
    setStatus(nextStatus);
    if (nextStatus === "success") {
      lastSolvedRef.current = { buildings: buildings.map((b) => ({ ...b })), placements: nextPlacements };
    }
  };

  const cellFromPointer = (clientX: number, clientY: number) => {
    const container = gridContainerRef.current;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    const col = Math.floor((relX / rect.width) * gridCols);
    const row = Math.floor((relY / rect.height) * gridRows);

    if (Number.isNaN(col) || Number.isNaN(row)) return null;
    return { row, col };
  };

  const computeTargetTopLeft = (source: Placement, clientX: number, clientY: number) => {
    const cell = cellFromPointer(clientX, clientY);
    if (!cell) return null;
    let row = cell.row - dragOffset.row;
    let col = cell.col - dragOffset.col;
    row = Math.max(0, Math.min(row, gridRows - source.h));
    col = Math.max(0, Math.min(col, gridCols - source.w));
    return { row, col };
  };

  const handlePlacementPointerDown = (event: ReactPointerEvent<HTMLDivElement>, placement: Placement) => {
    if (event.button !== 0) return;
    // In modalità aggiungi/rimuovi espansione la griglia serve solo per quello: spostare,
    // scambiare o rimuovere edifici va disabilitato per evitare click accidentali mentre
    // si sta sbloccando o richiudendo un'area.
    if (!canEditGrid || mappaFissa) return;

    const cell = cellFromPointer(event.clientX, event.clientY);
    if (!cell) return;

    const offset = {
      row: Math.max(0, Math.min(placement.h - 1, cell.row - placement.row)),
      col: Math.max(0, Math.min(placement.w - 1, cell.col - placement.col)),
    };

    setDraggedPlacement(placement);
    setDragOffset(offset);
    setDragTargetCell({ row: placement.row, col: placement.col });
    suppressClickAfterDragRef.current = false;

    try {
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  };

  const handlePlacementPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggedPlacement) return;
    const target = computeTargetTopLeft(draggedPlacement, event.clientX, event.clientY);
    if (target) setDragTargetCell(target);
    suppressClickAfterDragRef.current = true;
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggedPlacement) {
      setDragTargetCell(null);
      return;
    }

    const target = computeTargetTopLeft(draggedPlacement, event.clientX, event.clientY);
    if (target) {
      const overlapping = placements.find(
        (p) =>
          p !== draggedPlacement &&
          !(p.row === draggedPlacement.row && p.col === draggedPlacement.col) &&
          target.row < p.row + p.h &&
          target.row + draggedPlacement.h > p.row &&
          target.col < p.col + p.w &&
          target.col + draggedPlacement.w > p.col
      );

      if (overlapping && canSwapPlacements(draggedPlacement, overlapping)) {
        swapPlacements(draggedPlacement, overlapping);
      } else if (canMovePlacementTo(draggedPlacement, target.row, target.col)) {
        movePlacementTo(draggedPlacement, target.row, target.col);
      }
    }

    setDraggedPlacement(null);
    setDragTargetCell(null);
    window.setTimeout(() => {
      suppressClickAfterDragRef.current = false;
    }, 60);
  };

  // Gesto interrotto dal browser (pointercancel: gesto di sistema, rotazione
  // dello schermo...): il drag va ANNULLATO, non completato. Prima
  // onPointerCancel passava da finishDrag, che spostava comunque l'edificio
  // sull'ultima posizione calcolata dall'evento.
  const cancelDrag = () => {
    setDraggedPlacement(null);
    setDragTargetCell(null);
    window.setTimeout(() => {
      suppressClickAfterDragRef.current = false;
    }, 60);
  };

  const findAutoPlacement = (building: BuildingType): Placement | null => {
    // Chiamata solo con editMode 'obstacle', dove display e storage coincidono e
    // la conversione è a delta 0. Resta esplicita via storageCell così un futuro
    // chiamante fuori da quella modalità non reintroduca il disallineamento.
    const occupied = new Uint8Array(gridRows * gridCols);

    for (let row = 0; row < gridRows; row++) {
      for (let col = 0; col < gridCols; col++) {
        const index = row * gridCols + col;
        const storage = displayToStorageCell(
          displayCell(row, col),
          minDisplayBlockRow, minDisplayBlockCol,
          minUnlockedBlockRow, minUnlockedBlockCol,
        );
        if (!gridMask[row][col] || obstacles.has(cellKey(storage))) {
          occupied[index] = 1;
        }
      }
    }

    for (const placement of placements) {
      for (let dr = 0; dr < placement.h; dr++) {
        for (let dc = 0; dc < placement.w; dc++) {
          occupied[(placement.row + dr) * gridCols + placement.col + dc] = 1;
        }
      }
    }

    // Scelta della posizione con bestFreePlacement: la stessa regola usata per
    // ricollocare gli edifici di un'espansione rimossa (layoutAfterBlockRemoval).
    // Estratta da qui a settembre 2026 senza cambiarne il risultato: gridMask vale
    // false fuori griglia, quindi "vicino non sbloccato" copre già i vecchi
    // controlli espliciti sul bordo della griglia (verificato con un test
    // differenziale vecchio/nuovo).
    const usabile = (row: number, col: number) => !!gridMask[row]?.[col];
    const libera = (row: number, col: number) => !occupied[row * gridCols + col];
    // (30/11/2026, utente: Manifattura di sari tolta e rimessa, finita staccata dalla strada)
    // prima le posizioni che toccano una strada collegata all'Ambasciata; se non ce ne sono,
    // la regola di sempre (l'edificio si vedrà staccato)
    const vuoleStrada = !!opt?.strada && building.id !== opt.strada && !opt.senzaStrada.includes(building.id);
    const collegata = (row: number, col: number) => {
      const p: Placement = { buildingId: building.id, row, col, w: building.width, h: building.height };
      return !nonCollegati([...placements, p], opt).has(p);
    };
    const best = (vuoleStrada ? bestFreePlacement(building.width, building.height, gridRows, gridCols, usabile, libera, collegata) : null)
      ?? bestFreePlacement(building.width, building.height, gridRows, gridCols, usabile, libera);
    return best ? { buildingId: building.id, row: best.row, col: best.col, w: building.width, h: building.height } : null;
  };


  return {
    draggedPlacement,
    dragTargetCell,
    suppressClickAfterDragRef,
    updateCount,
    removePlacement,
    canSwapPlacements,
    canMovePlacementTo,
    handlePlacementPointerDown,
    handlePlacementPointerMove,
    finishDrag,
    cancelDrag,
  };
}
