// Griglia del planner (mappa di destra): celle, ostacoli, edifici, espansioni, trascinamento (28/11/2026, tolta da PlannerInsediamento.tsx)
import { BLOCK_SIZE, type BuildingType, CELL_SIZE_PX, type EditMode, type Placement, blockKey, buildingColorStyle, cellKey, displayCell, displayToStorageCell, parseBlockKey, storageCell, storageToDisplayCell } from "../../griglia";
import { type StatoConfronto, accoppiaOstacoli } from "../ConfrontoMappe";
import type { PointerEvent, RefObject } from "react";
import { type UiLang, t } from "../../../data/ui-strings";
import { cx } from "../comuni";

export interface PropsMappaPlanner {
  ALLOWED_BLOCK_SET: Set<string>;
  MUNICIPIO: BuildingType;
  addExpansion: (blockRow: number, blockCol: number) => void;
  buildings: BuildingType[];
  canEditGrid: boolean;
  canMovePlacementTo: (source: Placement | null, targetRow: number, targetCol: number) => boolean;
  canSwapPlacements: (source: Placement | null, target: Placement) => boolean;
  cancelDrag: () => void;
  candidateExpansionBlocks: { row: number; col: number; }[];
  statoConfronto: Map<Placement, StatoConfronto> | null;
  dragTargetCell: { row: number; col: number; } | null;
  draggedPlacement: Placement | null;
  editMode: EditMode;
  finishDrag: (event: PointerEvent<HTMLDivElement>) => void;
  gridCols: number;
  gridContainerRef: RefObject<HTMLDivElement | null>;
  gridMask: boolean[][];
  gridRows: number;
  gridWrapperRef: RefObject<HTMLDivElement | null>;
  gridWrapperSize: { width: number; height: number; } | null;
  handlePlacementPointerDown: (event: PointerEvent<HTMLDivElement>, placement: Placement) => void;
  handlePlacementPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
  hasImportedCity: boolean;
  importedExpansions: Set<string>;
  importedObstacleCells: Set<string>;
  isSolving: boolean;
  mappaFissa: boolean;
  minDisplayBlockCol: number;
  minDisplayBlockRow: number;
  minUnlockedBlockCol: number;
  minUnlockedBlockRow: number;
  municipioBlockKeys: Set<string>;
  nonRemovableExpansionKeys: Set<string>;
  obstacles: Set<string>;
  placements: Placement[];
  removableExpansionKeys: Set<string>;
  removeExpansion: (blockRow: number, blockCol: number) => void;
  removeObstacle: (row: number, col: number) => void;
  removePlacement: (row: number, col: number) => void;
  rimettiOstacolo: (celle: Array<{ row: number; col: number; }>) => void;
  scollegati: Set<Placement>;
  suppressClickAfterDragRef: RefObject<boolean>;
  toggleObstacle: (row: number, col: number) => void;
  uiLang: UiLang;
  unlockedBlocks: Set<string>;
}

export default function MappaPlanner({ ALLOWED_BLOCK_SET, MUNICIPIO, addExpansion, buildings, canEditGrid, canMovePlacementTo, canSwapPlacements, cancelDrag, candidateExpansionBlocks, statoConfronto, dragTargetCell, draggedPlacement, editMode, finishDrag, gridCols, gridContainerRef, gridMask, gridRows, gridWrapperRef, gridWrapperSize, handlePlacementPointerDown, handlePlacementPointerMove, hasImportedCity, importedExpansions, importedObstacleCells, isSolving, mappaFissa, minDisplayBlockCol, minDisplayBlockRow, minUnlockedBlockCol, minUnlockedBlockRow, municipioBlockKeys, nonRemovableExpansionKeys, obstacles, placements, removableExpansionKeys, removeExpansion, removeObstacle, removePlacement, rimettiOstacolo, scollegati, suppressClickAfterDragRef, toggleObstacle, uiLang, unlockedBlocks }: PropsMappaPlanner) {
  // (28/11/2026) ostacoli disegnati a coppie (2×1 / 1×2, come nel gioco), in coordinate display
  const chiaveOstacolo = (r: number, c: number) =>
    cellKey(displayToStorageCell(displayCell(r, c), minDisplayBlockRow, minDisplayBlockCol, minUnlockedBlockRow, minUnlockedBlockCol));
  const coppieOstacoli = accoppiaOstacoli(gridRows, gridCols, (r, c) => !!gridMask[r]?.[c] && obstacles.has(chiaveOstacolo(r, c)));
  // ostacoli del gioco tolti (nel registro dell'import, non più fra gli ostacoli): tratteggiati,
  // un clic li rimette
  const coppieTolti = accoppiaOstacoli(gridRows, gridCols, (r, c) => !!gridMask[r]?.[c] &&
    !obstacles.has(chiaveOstacolo(r, c)) && importedObstacleCells.has(chiaveOstacolo(r, c)));

  return (
    <>
      <div ref={gridWrapperRef} className="flex items-start justify-center w-full sm:flex-1 sm:min-h-0">
        <div
          ref={gridContainerRef}
          className="grid gap-1 bg-slate-900 p-2 rounded border border-slate-800 relative select-none"
          style={{
            gridTemplateRows: `repeat(${gridRows}, minmax(0, 1fr))`,
            gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
            // Dimensione di cella costante (~57.5px). La griglia cresce in pixel
            // con le espansioni finché c'è spazio nel wrapper, poi le celle si
            // rimpiccioliscono in entrambe le dimensioni per stare sempre
            // interamente visibile (comportamento del tool standalone).
            // gridWrapperSize.height è un vincolo REALE: App.tsx propaga
            // min-h-0/overflow-hidden da <main> fino a qui SOLO sulla tab
            // Pirati, quindi niente dipendenza circolare.
            // ⚠️ maxHeight esplicito, oltre a width: gridRows/gridCols cambiano
            // ISTANTANEAMENTE al render (es. entrando in editMode
            // 'add-expansion', che include subito i candidateExpansionBlocks
            // in gridRows/gridCols), ma gridWrapperSize arriva un frame dopo
            // dal ResizeObserver (asincrono). In quel frame di transizione
            // width era ancora calcolata sul rapporto aspectRatio vecchio,
            // e il box - pur "matematicamente" corretto a regime - poteva
            // eccedere gridWrapperSize.height per un istante, facendo
            // traboccare il planner fuori dallo spazio visibile invece di
            // rimpicciolirsi. maxHeight clampa il caso limite indipendentemente
            // dal timing del resize observer.
            ...(gridWrapperSize
              ? {
                  width: Math.min(
                    CELL_SIZE_PX * gridCols,
                    gridWrapperSize.width,
                    gridWrapperSize.height * (gridCols / gridRows)
                  ),
                  maxHeight: gridWrapperSize.height,
                }
              : { maxWidth: `${CELL_SIZE_PX * gridCols}px`, width: "100%" }),
            aspectRatio: `${gridCols} / ${gridRows}`,
            touchAction: draggedPlacement ? "none" : "auto",
          }}
          onPointerMove={(event) => {
            if (!draggedPlacement) return;
            event.preventDefault();
            handlePlacementPointerMove(event);
          }}
          onPointerUp={(event) => {
            if (!draggedPlacement) return;
            finishDrag(event);
          }}
          onPointerCancel={() => {
            if (!draggedPlacement) return;
            cancelDrag();
          }}
        >
          {Array.from({ length: gridRows }, (_, row) =>
            Array.from({ length: gridCols }, (_, col) => {
              const isValid = gridMask[row][col];
              // Le celle ostacolo sono salvate in coordinate storage (relative al
              // blocco sbloccato minimo); row/col qui sono invece display (relative
              // alla griglia visualizzata, che in modalità aggiungi-espansione può
              // estendersi oltre l'area sbloccata). Vanno riconvertite prima del lookup.
              const obstacleStorage = displayToStorageCell(
                displayCell(row, col),
                minDisplayBlockRow, minDisplayBlockCol,
                minUnlockedBlockRow, minUnlockedBlockCol,
              );
              const isObstacle = isValid && obstacles.has(cellKey(obstacleStorage));

              const blockRow = minDisplayBlockRow + Math.floor(row / BLOCK_SIZE);
              const blockCol = minDisplayBlockCol + Math.floor(col / BLOCK_SIZE);
              const currentBlockKey = blockKey(blockRow, blockCol);
              const isPotentialExpansionArea = ALLOWED_BLOCK_SET.has(currentBlockKey) && !unlockedBlocks.has(currentBlockKey);
              const isAddCandidate = candidateExpansionBlocks.some((block) => block.row === blockRow && block.col === blockCol);
              const isRemovable = removableExpansionKeys.has(currentBlockKey);
              // Le espansioni importate non vanno evidenziate in "Rimuovi EXP": sono
              // irremovibili per definizione, non serve segnalarle come un vincolo —
              // restano visivamente uguali all'area sbloccata normale.
              const isBlockedExpansion = nonRemovableExpansionKeys.has(currentBlockKey) && !importedExpansions.has(currentBlockKey);

              // Prima di un import, si può marcare/smarcare liberamente una cella
              // libera come ostacolo (pianificazione a mano); dopo un import gli
              // ostacoli rappresentano dati reali e si possono solo rimuovere.
              // canEditGrid (non solo editMode): durante una ricerca le celle non
              // devono sembrare cliccabili (cursore/hover/tooltip), visto che il
              // click viene comunque ignorato — stessa coerenza già applicata a
              // +/−/× (settembre 2026).
              const canAddObstacleHere = isValid && !isObstacle && canEditGrid && !hasImportedCity;
              // ostacolo a coppie: la seconda casella non si disegna, la prima le copre tutte e due
              const ruoloOstacolo = isObstacle ? coppieOstacoli.get(`${row},${col}`) : undefined;
              if (ruoloOstacolo === "coda") return null;
              const compagna = ruoloOstacolo === "destra" ? { row, col: col + 1 } : ruoloOstacolo === "sotto" ? { row: row + 1, col } : null;
              // (28/11/2026, utente) con le due mappe affiancate gli ostacoli non si toccano:
              // si tolgono / rimettono solo sulla mappa singola
              const ostacoloModificabile = canEditGrid && !statoConfronto;
              const ruoloTolto = coppieTolti.get(`${row},${col}`);
              if (ruoloTolto === "coda") return null;
              if (ruoloTolto) {
                const celle = [{ row, col }, ...(ruoloTolto === "destra" ? [{ row, col: col + 1 }] : ruoloTolto === "sotto" ? [{ row: row + 1, col }] : [])];
                return (
                  <div key={`${row},${col}`}
                    title={ostacoloModificabile ? t("piratiCellRestoreObstacleTitle", uiLang) : undefined}
                    style={{ gridRow: `${row + 1} / span ${ruoloTolto === "sotto" ? 2 : 1}`, gridColumn: `${col + 1} / span ${ruoloTolto === "destra" ? 2 : 1}` }}
                    onClick={() => { if (ostacoloModificabile && !suppressClickAfterDragRef.current) rimettiOstacolo(celle); }}
                    className={cx("flex items-center justify-center rounded-sm border border-dashed border-red-500/50 bg-slate-900/50 text-red-400/40",
                      ostacoloModificabile ? "cursor-pointer hover:bg-red-950/40 hover:text-red-300/70" : "pointer-events-none")}>
                    ↺
                  </div>
                );
              }

              return (
                <div
                  key={`${row},${col}`}
                  title={
                    isObstacle && ostacoloModificabile
                      ? t("piratiCellRemoveObstacleTitle", uiLang)
                      : canAddObstacleHere
                        ? t("piratiCellAddObstacleTitle", uiLang)
                        : undefined
                  }
                  style={{
                    gridRow: `${row + 1} / span ${ruoloOstacolo === "sotto" ? 2 : 1}`,
                    gridColumn: `${col + 1} / span ${ruoloOstacolo === "destra" ? 2 : 1}`,
                  }}
                  onClick={() => {
                    if (suppressClickAfterDragRef.current) return;
                    if (!isValid) return;
                    if (isObstacle && !ostacoloModificabile) return;
                    // Prima di un import: toggle libero (aggiunge/rimuove). Dopo un
                    // import: solo rimozione (removeObstacle applica già il gating
                    // canEditGrid al suo interno e non fa nulla se non è un ostacolo).
                    // un ostacolo a coppie si toglie tutto insieme
                    for (const cella of [{ row, col }, ...(compagna ? [compagna] : [])]) {
                      if (!hasImportedCity) toggleObstacle(cella.row, cella.col);
                      else removeObstacle(cella.row, cella.col);
                    }
                  }}
                  className={cx(
                    // Niente transition-colors: la key di questa cella è
                    // `${row},${col}` in coordinate DISPLAY, che si spostano
                    // quando si entra/esce da 'add-expansion' (la griglia si
                    // ridimensiona, minDisplayBlockRow/Col cambiano). React
                    // non sa che una cella "è la stessa" tra un render e
                    // l'altro in quel caso, quindi un'animazione di colore
                    // qui appariva applicata alla cella sbagliata per un
                    // istante — un lampo rosso "ostacolo senza X" che si
                    // spostava durante il resize. Cambio di colore istantaneo,
                    // nessuna transizione da animare erroneamente.
                    "rounded-sm border flex items-center justify-center",
                    isValid
                      ? isObstacle
                        // Dopo un import gli ostacoli si possono solo rimuovere: solo le
                        // celle già ostacolo restano cliccabili in modalità 'obstacle'
                        // (e fuori da una ricerca, vedi canEditGrid).
                        // Prima di un import restano cliccabili per lo stesso motivo
                        // (rimuovere il toggle appena aggiunto).
                        // (28/11/2026, utente) ❌ piccola come nella mappa del confronto
                        ? ostacoloModificabile
                          ? "text-[10px] bg-red-950/50 border-red-500/50 cursor-pointer hover:bg-red-900/60 hover:brightness-110 hover:ring-2 hover:ring-white/40"
                          : "text-[10px] bg-red-950/50 border-red-500/50 pointer-events-none"
                        : canAddObstacleHere
                          ? "bg-slate-900/50 border-slate-700/40 cursor-pointer hover:bg-red-950/40 hover:border-red-500/40 hover:ring-2 hover:ring-white/40"
                          : "bg-slate-900/50 border-slate-700/40 pointer-events-none"
                      : editMode === "add-expansion" && isAddCandidate
                        ? "bg-emerald-500/8 border-emerald-500/15"
                        : editMode === "remove-expansion" && isRemovable
                          ? "bg-rose-500/8 border-rose-500/15"
                          : editMode === "remove-expansion" && isBlockedExpansion
                            ? "bg-amber-500/8 border-amber-500/15"
                            // L'area "potenzialmente sbloccabile" (sfondo tenue) ha senso
                            // Evidenziata solo in "Aggiungi EXP": fuori da lì la griglia
                            // coincide con l'area sbloccata, e una cella non valida va resa
                            // invisibile invece che sembrare "quasi sbloccata".
                            : editMode === "add-expansion" && isPotentialExpansionArea
                              ? "bg-slate-900/30 border-slate-700/20"
                              : "bg-transparent border-transparent pointer-events-none"
                  )}
                >
                  {isValid && !isObstacle && <div className="w-1 h-1 bg-slate-600/25 rounded-full"></div>}
                  {isObstacle && "❌"}
                </div>
              );
            })
          )}

          {placements.map((placement) => {
            const building =
              placement.buildingId === MUNICIPIO.id
                ? MUNICIPIO
                : buildings.find((candidate) => candidate.id === placement.buildingId)!;
            const isMunicipio = placement.buildingId === MUNICIPIO.id;
            const renderCell = storageToDisplayCell(
              storageCell(placement.row, placement.col),
              minDisplayBlockRow, minDisplayBlockCol,
              minUnlockedBlockRow, minUnlockedBlockCol,
            );
            const renderRow = renderCell.row;
            const renderCol = renderCell.col;
            const isThisBeingDragged =
              draggedPlacement &&
              draggedPlacement.row === placement.row &&
              draggedPlacement.col === placement.col;
            const canSwapHere = !!draggedPlacement && !isThisBeingDragged && canSwapPlacements(draggedPlacement, placement);
            const uniqueKey = `${placement.buildingId}-${placement.row}-${placement.col}`;
            const staccato = scollegati.has(placement);
            return (
              <div
                key={uniqueKey}
                onPointerDown={(event) => handlePlacementPointerDown(event, placement)}
                title={!canEditGrid || mappaFissa ? undefined : isMunicipio ? t("piratiMoveTownhallTitle", uiLang) : t("piratiMoveOrSwapTitle", uiLang)}
                className={cx(
                  // 'group' abilita group-hover sulla X di rimozione qui sotto: va
                  // sul contenitore (non su un elemento con pointer-events-none)
                  // perché è l'hover su QUESTO div a doverla far comparire.
                  "group relative flex flex-col items-center justify-center z-10 select-none",
                  // (28/11/2026, utente) bordo di 1 px e niente ombra, come le caselle degli ostacoli:
                  // con border-2 + shadow-lg i bordi sembravano spessi e sfocati (antialiasing)
                  // (28/11/2026) niente effetto hover dove gli edifici non si toccano (Mughal)
                  "rounded border", !mappaFissa && "hover:brightness-110 hover:ring-1 hover:ring-white/30",
                  // canEditGrid e non solo editMode: durante una ricerca il
                  // trascinamento è comunque ignorato, quindi niente cursore "sposta".
                  canEditGrid ? (mappaFissa ? "cursor-default" : "cursor-move touch-none") : "cursor-default pointer-events-none",
                  canSwapHere && "ring-2 ring-amber-300 brightness-110",
                  isThisBeingDragged && "opacity-30",
                  // non collegato alla strada: tratteggiato e spento (28/11/2026, utente: basta questo,
                  // niente bordo rosso né tooltip, anche per i diplomatici staccati dall'ottimizzatore)
                  staccato && "!border-dashed saturate-50 opacity-70",
                  // confronto con l'attuale: bianco = nuovo (28/11/2026: niente bordo sugli spostati,
                  // l'ottimizzatore sposta quasi tutto; il numero resta nelle Variazioni)
                  statoConfronto?.get(placement) === "nuovo" && "outline outline-[3px] outline-white",
                )}
                style={{
                  gridRow: `${renderRow + 1} / span ${placement.h}`,
                  gridColumn: `${renderCol + 1} / span ${placement.w}`,
                  padding: "2px",
                  ...buildingColorStyle(building),
                }}
              >
                {/* senza icona (strade Mughal: un solo tipo) la casella resta vuota, solo il colore */}
                {building.icon && <span className="text-xl md:text-2xl drop-shadow-md pointer-events-none">{building.icon}</span>}
                {building.icon && (
                  <span className="text-[8px] md:text-[10px] font-black text-black/60 uppercase tracking-tighter text-center px-1 overflow-hidden whitespace-nowrap pointer-events-none">
                    {t(building.shortNameKey, uiLang)}
                  </span>
                )}
                {/* Il corpo dell'edificio serve solo a trascinare (sposta/scambia):
                    l'eliminazione passa esclusivamente da questa X, visibile solo in
                    hover, per evitare rimozioni accidentali con un click distratto.
                    !isSolving: removePlacement ha già il guard su canEditGrid (che
                    include !isSolving) e quindi il click sarebbe comunque no-op, ma
                    senza nascondere la X qui il pulsante restava visibile e cliccabile
                    durante una ricerca in corso — stesso problema di UX del pulsante
                    '-' sui conteggi, corretto per coerenza.
                    ⚠️ pointer-events-none finché non è visibile: Tailwind v4 avvolge
                    group-hover in @media (hover:hover), quindi su touch opacity-0 non
                    diventava mai opacity-100 ma il pulsante restava toccabile — un
                    tap sull'angolo in alto a destra eliminava l'edificio senza che
                    si vedesse nulla (bug corretto settembre 2026). Ora su touch la X
                    non c'è: si elimina col '−' della lista edifici. */}
                {!isMunicipio && !mappaFissa && editMode === "obstacle" && !isSolving && (
                  <button
                    type="button"
                    title={t("piratiDeleteBuildingTitle", uiLang)}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (suppressClickAfterDragRef.current) return;
                      removePlacement(placement.row, placement.col);
                    }}
                    className="absolute -top-2 -right-2 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 border border-red-300/60 text-white text-xs font-bold leading-none opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto hover:bg-red-500 hover:scale-110 transition-all shadow-md cursor-pointer touch-none"
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}

          {draggedPlacement && dragTargetCell && (() => {
            const target = dragTargetCell;
            const building = draggedPlacement.buildingId === MUNICIPIO.id
              ? MUNICIPIO
              : buildings.find((b) => b.id === draggedPlacement.buildingId);
            if (!building) return null;

            const overlapping = placements.find(
              (p) =>
                !(p.row === draggedPlacement.row && p.col === draggedPlacement.col) &&
                target.row < p.row + p.h &&
                target.row + draggedPlacement.h > p.row &&
                target.col < p.col + p.w &&
                target.col + draggedPlacement.w > p.col
            );

            const canMove = canMovePlacementTo(draggedPlacement, target.row, target.col);
            const canSwap = overlapping ? canSwapPlacements(draggedPlacement, overlapping) : false;
            const isValidDrop = canMove || canSwap;

            return (
              <div
                className={cx(
                  "pointer-events-none z-20 flex flex-col items-center justify-center rounded-md border-2 shadow-2xl",
                  isValidDrop ? "ring-2 ring-amber-300" : "ring-2 ring-red-400 opacity-80"
                )}
                style={{
                  gridRow: `${target.row + 1} / span ${draggedPlacement.h}`,
                  gridColumn: `${target.col + 1} / span ${draggedPlacement.w}`,
                  padding: "2px",
                  ...buildingColorStyle(building),
                }}
              >
                {building.icon && <span className="text-xl md:text-2xl drop-shadow-md">{building.icon}</span>}
                {building.icon && (
                  <span className="text-[8px] md:text-[10px] font-black text-black/60 uppercase tracking-tighter text-center px-1 overflow-hidden whitespace-nowrap">
                    {t(building.shortNameKey, uiLang)}
                  </span>
                )}
              </div>
            );
          })()}

          {editMode === "add-expansion" &&
            candidateExpansionBlocks.map((block) => {
              // Ostacoli dell'import che ricadono in questo blocco candidato, in
              // coordinate locali al blocco (0..3). Si usa importedObstacleCells e
              // non `obstacles`: l'anteprima deve restare corretta anche su un
              // blocco richiuso, i cui ostacoli vivi sono già stati ripuliti.
              const blockObstacleCells: { subRow: number; subCol: number }[] = [];
              for (let subRow = 0; subRow < BLOCK_SIZE; subRow++) {
                for (let subCol = 0; subCol < BLOCK_SIZE; subCol++) {
                  const storageRow = (block.row - minUnlockedBlockRow) * BLOCK_SIZE + subRow;
                  const storageCol = (block.col - minUnlockedBlockCol) * BLOCK_SIZE + subCol;
                  if (importedObstacleCells.has(cellKey(storageCell(storageRow, storageCol)))) {
                    blockObstacleCells.push({ subRow, subCol });
                  }
                }
              }

              return (
                <button
                  key={`add-${blockKey(block.row, block.col)}`}
                  onClick={() => addExpansion(block.row, block.col)}
                  className="z-20 rounded-lg border-2 border-dashed border-emerald-400/70 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20 transition-all grid text-[11px] font-bold"
                  style={{
                    gridRow: `${(block.row - minDisplayBlockRow) * BLOCK_SIZE + 1} / span ${BLOCK_SIZE}`,
                    gridColumn: `${(block.col - minDisplayBlockCol) * BLOCK_SIZE + 1} / span ${BLOCK_SIZE}`,
                    gridTemplateRows: `repeat(${BLOCK_SIZE}, 1fr)`,
                    gridTemplateColumns: `repeat(${BLOCK_SIZE}, 1fr)`,
                  }}
                >
                  {blockObstacleCells.length === 0 ? (
                    <span
                      style={{
                        gridRow: `1 / span ${BLOCK_SIZE}`,
                        gridColumn: `1 / span ${BLOCK_SIZE}`,
                      }}
                      className="flex items-center justify-center"
                    >
                      {t("piratiExpansionAdd4x4", uiLang)}
                    </span>
                  ) : (
                    (() => {
                      // (28/11/2026) anche qui l'ostacolo 2×1 / 1×2 è un pezzo solo
                      const celle = new Set(blockObstacleCells.map(({ subRow, subCol }) => `${subRow},${subCol}`));
                      const ruoli = accoppiaOstacoli(BLOCK_SIZE, BLOCK_SIZE, (r, c) => celle.has(`${r},${c}`), BLOCK_SIZE);
                      return blockObstacleCells.map(({ subRow, subCol }) => {
                        const ruolo = ruoli.get(`${subRow},${subCol}`);
                        if (ruolo === "coda") return null;
                        return (
                          <span
                            key={`${subRow}-${subCol}`}
                            title={t("piratiExpansionObstacleTitle", uiLang)}
                            style={{ gridRow: `${subRow + 1} / span ${ruolo === "sotto" ? 2 : 1}`, gridColumn: `${subCol + 1} / span ${ruolo === "destra" ? 2 : 1}` }}
                            className="flex items-center justify-center rounded-sm border border-red-500/40 bg-red-950/30 opacity-70 text-sm"
                          >
                            ❌
                          </span>
                        );
                      });
                    })()
                  )}
                </button>
              );
            })}

          {editMode === "remove-expansion" &&
            Array.from(removableExpansionKeys).map((key) => {
              const block = parseBlockKey(key);
              return (
                <button
                  key={`remove-${key}`}
                  onClick={() => removeExpansion(block.row, block.col)}
                  className="z-20 rounded-lg border-2 border-dashed border-rose-400/70 bg-rose-500/12 text-rose-200 hover:bg-rose-500/20 transition-all flex items-center justify-center text-[11px] font-bold"
                  style={{
                    gridRow: `${(block.row - minDisplayBlockRow) * BLOCK_SIZE + 1} / span ${BLOCK_SIZE}`,
                    gridColumn: `${(block.col - minDisplayBlockCol) * BLOCK_SIZE + 1} / span ${BLOCK_SIZE}`,
                  }}
                >
                  {t("piratiExpansionRemoveLabel", uiLang)}
                </button>
              );
            })}

          {editMode === "remove-expansion" &&
            Array.from(nonRemovableExpansionKeys)
              .filter((key) => !importedExpansions.has(key))
              .map((key) => {
              const block = parseBlockKey(key);
              // Due motivi possibili, due spiegazioni: il blocco contiene il
              // Municipio (vedi municipioBlockKeys), oppure toglierlo isolerebbe
              // altre espansioni. Niente pointer-events-none (c'era prima): con
              // quello il tooltip non compariva mai; il div non ha azioni, e sotto
              // di lui in questa modalità non c'è nulla di cliccabile.
              return (
                <div
                  key={`locked-remove-${key}`}
                  title={t(municipioBlockKeys.has(key) ? "piratiExpansionLockedTownhallTitle" : "piratiExpansionLockedTitle", uiLang)}
                  className="z-20 rounded-lg border-2 border-dashed border-amber-400/50 bg-amber-500/10 text-amber-200/80 flex items-center justify-center text-[10px] font-semibold cursor-not-allowed"
                  style={{
                    gridRow: `${(block.row - minDisplayBlockRow) * BLOCK_SIZE + 1} / span ${BLOCK_SIZE}`,
                    gridColumn: `${(block.col - minDisplayBlockCol) * BLOCK_SIZE + 1} / span ${BLOCK_SIZE}`,
                  }}
                >
                  {t("piratiExpansionLockedLabel", uiLang)}
                </div>
              );
            })}
        </div>
      </div>
    </>
  );
}
