// Risolvi dei Pirati (piazzamento automatico): spostato così com'è da PlannerInsediamento.tsx il 28/11/2026, da riscrivere in due motori (dobloni e diplomazia) come per i Mughal
import { BIG_THRESHOLD, type BuildingType, type Placement, SMALL_CUTOFF, SOLVE_TIME_LIMIT_MS, cellKey, layoutStatus, storageCell } from "../../griglia";
import type { SolvedSnapshot } from "../../disposizione";
import { type UiLang, t } from "../../../data/ui-strings";
import { type Dispatch, type RefObject, type SetStateAction, useCallback, useRef, useState } from "react";
import { yieldToEventLoop } from "../comuni";


export interface DipendenzeRisolvi {
  isSolving: boolean;
  setIsSolving: Dispatch<SetStateAction<boolean>>;
  setStatus: Dispatch<SetStateAction<"idle" | "solving" | "success" | "interrupted">>;
  lastSolvedRef: RefObject<SolvedSnapshot>;
  setBuildings: Dispatch<SetStateAction<BuildingType[]>>;
  setPlacements: Dispatch<SetStateAction<Placement[]>>;
  gridRows: number;
  gridCols: number;
  buildings: BuildingType[];
  placements: Placement[];
  MUNICIPIO: BuildingType;
  MUNICIPIO_INITIAL_PLACEMENT: Placement;
  gridMask: boolean[][];
  obstacles: Set<string>;
  setStats: Dispatch<SetStateAction<{ steps: number; time: number; } | null>>;
  setImportMessage: Dispatch<SetStateAction<{ kind: "success" | "error"; text: string; } | null>>;
  uiLang: UiLang;
}

export function useRisolvi({ isSolving, setIsSolving, setStatus, lastSolvedRef, setBuildings, setPlacements, gridRows, gridCols, buildings, placements, MUNICIPIO, MUNICIPIO_INITIAL_PLACEMENT, gridMask, obstacles, setStats, setImportMessage, uiLang }: DipendenzeRisolvi) {
  const stopSolvingRef = useRef(false);
  // true quando la ricerca si è fermata da sola per aver superato il tempo
  // massimo (vedi SOLVE_TIME_LIMIT_MS), non perché l'utente ha premuto Stop:
  // serve a distinguere i due casi nel messaggio mostrato all'utente.
  const timedOutRef = useRef(false);

  const [displaySteps, setDisplaySteps] = useState(0);

  // `buildingsOverride`: usato da AUTO in updateCount, che chiama solve() nello
  // stesso tick di un setBuildings(nextBuildings) — React non ha ancora applicato
  // quell'update, quindi la `buildings` catturata da questa closure sarebbe
  // ancora quella VECCHIA (senza l'edificio appena aggiunto). Passare
  // esplicitamente lo stato che il chiamante già conosce evita di risolvere sui
  // dati sbagliati invece di aspettare un re-render.
  const solve = useCallback(async (buildingsOverride?: BuildingType[]): Promise<boolean> => {
    if (isSolving) {
      // Questa chiamata è in realtà lo "Stop": stesso pulsante di Risolvi, che
      // durante una ricerca significa "fermati". Non è un fallimento.
      stopSolvingRef.current = true;
      return true;
    }

    setIsSolving(true);
    setStatus("solving");
    // `placements` NON va svuotato qui: la ricerca lavora su variabili locali, e
    // azzerarlo cancellerebbe la disposizione attuale anche quando poi non se ne
    // trova una migliore o si interrompe. Solo un successo la sostituisce.
    stopSolvingRef.current = false;
    timedOutRef.current = false;
    setDisplaySteps(0);

    // Riporta buildings+placements all'ultima disposizione valida nota (vedi
    // lastSolvedRef) e restituisce lo stato che le corrisponde: layoutStatus, MAI
    // "success" fisso. lastSolvedRef può contenere di proposito una disposizione
    // incompleta (ramo '−' di updateCount, piazzamenti persi con un blocco
    // richiuso o un nuovo ostacolo): marcata "success", Risolvi restava
    // disabilitato con edifici contati ma non piazzati (bug corretto settembre 2026).
    const restoreLastSolved = () => {
      const snapshot = lastSolvedRef.current;
      setBuildings(snapshot.buildings.map((b) => ({ ...b })));
      setPlacements(snapshot.placements.map((p) => ({ ...p })));
      return layoutStatus(snapshot.buildings, snapshot.placements);
    };

    // try/catch/finally: senza questo, QUALUNQUE eccezione lanciata durante la
    // ricerca (es. il RangeError da superamento del limite di 2^24 elementi di
    // un Set, vedi FAILED_STATES_CAP) lasciava isSolving a true per sempre —
    // il tool restava bloccato sul pulsante "Stop" e l'unica via d'uscita era
    // ricaricare la pagina. Ora l'uscita è garantita in ogni caso.
    try {

      const startTime = performance.now();
      let steps = 0;
      // Intervallo minimo tra due cessioni del controllo all'event loop: ~20
      // aggiornamenti al secondo del contatore passi, abbastanza fluidi per
      // l'utente e abbastanza radi da non frammentare il lavoro della CPU.
      const YIELD_INTERVAL_MS = 50;
      let lastYieldTime = startTime;

      const cellCount = gridRows * gridCols;
      const sourceBuildings = buildingsOverride ?? buildings;

      // Municipio da tenere fermo nel primo tentativo: la sua posizione ATTUALE
      // (import, trascinamento, soluzione precedente). Prima era sempre la
      // posizione di default MUNICIPIO_INITIAL_PLACEMENT: Risolvi provava per
      // prima cosa a riportarci il Municipio importato o spostato a mano, e dopo
      // un'espansione a sinistra quella posizione (coordinate storage fisse,
      // mai traslate) cadeva su un blocco non sbloccato, quindi il tentativo
      // falliva sempre subito e il Municipio veniva spostato (bug corretto
      // settembre 2026). Il fallback non scatta mai in pratica: placements
      // contiene sempre il Municipio.
      const pinnedMunicipio: Placement =
        placements.find((placement) => placement.buildingId === MUNICIPIO.id) ?? MUNICIPIO_INITIAL_PLACEMENT;

      // true se l'ULTIMO tentativo eseguito si è fermato almeno una volta per aver
      // superato SMALL_CUTOFF (tentativi nella fase "solo piccoli") invece che per
      // aver davvero esaurito le alternative: un fallimento finale in quel caso è
      // un possibile FALSO NEGATIVO. Conta solo l'ultimo tentativo perché, quando
      // la ricerca fallisce, l'ultimo è sempre quello col Municipio libero, il cui
      // spazio di ricerca contiene tutto quello del tentativo col Municipio fermo:
      // se lui fallisce senza toccare il cutoff il problema è davvero insolubile,
      // anche se il primo tentativo il cutoff l'aveva toccato (prima un unico flag
      // condiviso mostrava in quel caso "potrebbe comunque esisterne una").
      let lastRunHitSmallCutoff = false;

      // ⚠️ V8 impone un tetto fisso di 2^24 (16.777.216) elementi per Set: oltre,
      // .add() lancia RangeError e la ricerca crasha lasciando il tool bloccato su
      // "Stop". Un caso reale è arrivato a 15,75M passi, cioè a un soffio. Al cap
      // il Set si svuota: la memoization diventa una finestra scorrevole invece di
      // coprire tutta la ricerca, ma non può più crashare.
      const FAILED_STATES_CAP = 4_000_000;

      // Metriche di debug (console.debug a fine ricerca, MAI in UI): utili per
      // distinguere "esaurimento reale" da "limite euristico raggiunto" senza
      // dover indovinare dal conteggio edifici sulla mappa — vedi il gruppo
      // console alla fine di questa funzione.
      const debugInfo = {
        runs: [] as Array<{
          keepMunicipioInPlace: boolean;
          result: "found" | "no-solution" | "stopped";
          steps: number;
          smallBacktracksFinal: number;
          hitSmallCutoff: boolean;
          maxFailedStatesSize: number;
          failedStatesCapHit: boolean;
          enteredSmallOnlyPhase: boolean;
        }>,
      };

      const runSearch = async (keepMunicipioInPlace: boolean): Promise<Placement[] | null> => {
        let smallBacktracks = 0;
        let hitSmallCutoff = false;
        let maxFailedStatesSize = 0;
        let failedStatesCapHit = false;
        let enteredSmallOnlyPhase = false;
        const stepsAtStart = steps;
        // Il valore di un tentativo precedente non deve sopravvivere a questo
        // (vedi lastRunHitSmallCutoff), anche se questo termina prima di cercare.
        lastRunHitSmallCutoff = false;

        // ── CLASSI DI FORMA ─────────────────────────────────────────────────
        // La ricerca ragiona per FOOTPRINT, non per tipo di edificio: due tipi
        // con la stessa larghezza×altezza (es. Amaca e Imbarcazione, entrambi
        // 2x2; Spezie/Capanno/Grande Molo, tutti 3x3) sono geometricamente
        // intercambiabili, e il backtracking guarda solo la geometria (`pop` e
        // gli altri attributi non entrano mai qui dentro).
        //
        // Trattarli come tipi distinti faceva esplodere la ricerca su simmetrie
        // inutili: la chiave Zobrist include i conteggi residui PER TIPO, quindi
        // due stati con le stesse celle occupate ma tipi scambiati producevano
        // hash diversi e venivano riesplorati entrambi. Il numero di questi
        // duplicati è il coefficiente multinomiale della ripartizione — con 8
        // pezzi 2x2 divisi 2+6 sono C(8,2)=28 varianti per ogni layout, divisi
        // 1+7 sono C(8,1)=8: è la ragione per cui aggiungere un'Amaca costava
        // ~470k passi e aggiungere un'Imbarcazione ~350k, a parità di forma.
        //
        // Raggruppando, quelle varianti collassano in un unico stato. I tipi
        // concreti vengono riassegnati alla fine (assignConcreteTypes), quando
        // la geometria è già decisa: qualunque assegnazione che rispetti i
        // conteggi è valida per costruzione.
        type ShapeClass = {
          width: number;
          height: number;
          area: number;
          /** Residuo della classe, mutato/ripristinato dal backtracking. */
          count: number;
          /** Totale iniziale: dimensiona la tabella Zobrist dei conteggi. */
          initialCount: number;
          /** Tipi concreti che compongono la classe, con il rispettivo
           *  conteggio: NON mutati durante la ricerca, servono a valle. Il
           *  Municipio resta comunque una classe a sé (chiave dedicata in
           *  addToPool), mai fuso con altri tipi. */
          members: { id: string; count: number }[];
        };

        // Municipio tenuto fermo nella posizione attuale (primo tentativo, vedi
        // pinnedMunicipio): non entra nel pool, viene riaccodato dopo la ricerca.
        const seededPlacements: Placement[] = keepMunicipioInPlace ? [{ ...pinnedMunicipio }] : [];

        const buildingPool: ShapeClass[] = [];
        const classByKey = new Map<string, ShapeClass>();
        const addToPool = (source: { id: string; width: number; height: number; count: number }, isMunicipio: boolean) => {
          const key = isMunicipio ? "municipio" : `${source.width}x${source.height}`;
          let shapeClass = classByKey.get(key);
          if (!shapeClass) {
            shapeClass = {
              width: source.width,
              height: source.height,
              area: source.width * source.height,
              count: 0,
              initialCount: 0,
              members: [],
            };
            classByKey.set(key, shapeClass);
            buildingPool.push(shapeClass);
          }
          shapeClass.count += source.count;
          shapeClass.initialCount += source.count;
          shapeClass.members.push({ id: source.id, count: source.count });
        };

        if (!keepMunicipioInPlace) addToPool(MUNICIPIO, true);
        sourceBuildings.filter((building) => building.count > 0).forEach((building) => addToPool(building, false));
        buildingPool.sort((a, b) => b.area - a.area);

        // Dalla geometria ai tipi concreti: le posizioni trovate dalla ricerca
        // portano solo l'indice della classe, qui vengono distribuite tra i tipi
        // che la compongono rispettandone i conteggi. Si parte da `members`
        // (mai mutato) e non da `count`, che dopo un successo resta a metà
        // svolgimento — la ricorsione ritorna senza ripristinarlo.
        const assignConcreteTypes = (placed: Array<{ classIndex: number; row: number; col: number; w: number; h: number }>): Placement[] => {
          const remaining = buildingPool.map((shapeClass) => shapeClass.members.map((member) => ({ ...member })));
          const result: Placement[] = [...seededPlacements];
          for (const placement of placed) {
            const members = remaining[placement.classIndex];
            const member = members?.find((candidate) => candidate.count > 0);
            // `member` è sempre definito: la ricerca non piazza mai più istanze
            // di quante ne dichiari la classe. Il fallback evita comunque un
            // crash silenzioso se quell'invariante venisse infranta in futuro.
            if (!member) continue;
            member.count--;
            result.push({ buildingId: member.id, row: placement.row, col: placement.col, w: placement.w, h: placement.h });
          }
          return result;
        };

        const currentPlacements: Array<{ classIndex: number; row: number; col: number; w: number; h: number }> = [];

        const hasBigRemaining = () => buildingPool.some((shapeClass) => shapeClass.count > 0 && shapeClass.area > BIG_THRESHOLD);

        const occupied = new Uint8Array(cellCount);
        let freeCells = 0;

        for (let row = 0; row < gridRows; row++) {
          for (let col = 0; col < gridCols; col++) {
            const index = row * gridCols + col;
            if (!gridMask[row][col] || obstacles.has(cellKey(storageCell(row, col)))) {
              occupied[index] = 1;
            } else {
              freeCells++;
            }
          }
        }

        if (keepMunicipioInPlace) {
          for (let dr = 0; dr < pinnedMunicipio.h; dr++) {
            for (let dc = 0; dc < pinnedMunicipio.w; dc++) {
              const row = pinnedMunicipio.row + dr;
              const col = pinnedMunicipio.col + dc;
              const index = row * gridCols + col;
              if (row < 0 || col < 0 || row >= gridRows || col >= gridCols || occupied[index]) return null;
              occupied[index] = 1;
              freeCells--;
            }
          }
        }

        // Celle (indici in `occupied`) di un'istanza della classe con l'angolo in
        // alto a sinistra in (row, col), o null se esce dalla griglia o tocca una
        // cella già occupata.
        function cellsAt(shapeClass: ShapeClass, row: number, col: number): number[] | null {
          if (row + shapeClass.height > gridRows || col + shapeClass.width > gridCols) return null;
          const cells: number[] = [];
          for (let dr = 0; dr < shapeClass.height; dr++) {
            const rowStart = (row + dr) * gridCols + col;
            for (let dc = 0; dc < shapeClass.width; dc++) {
              if (occupied[rowStart + dc]) return null;
              cells.push(rowStart + dc);
            }
          }
          return cells;
        }

        // Controllo di fattibilità iniziale una tantum (non dentro il backtracking):
        // se una classe con count>0 non ha NESSUNA posizione valida in tutta la
        // griglia, la ricerca fallisce subito, senza nemmeno iniziare.
        const hasAnyPlacement = (shapeClass: ShapeClass) => {
          for (let row = 0; row + shapeClass.height <= gridRows; row++) {
            for (let col = 0; col + shapeClass.width <= gridCols; col++) {
              if (cellsAt(shapeClass, row, col)) return true;
            }
          }
          return false;
        };
        if (buildingPool.some((shapeClass) => shapeClass.count > 0 && !hasAnyPlacement(shapeClass))) return null;

        // Zobrist hashing per la chiave di memoization: ogni cella e ogni coppia
        // (tipo, count) ha un valore casuale a 64 bit fissato una volta, XORato
        // dentro/fuori quando cambia. Così la chiave è O(1) incrementale invece di
        // ricostruire una stringa lunga quanto la griglia ad ogni nodo.
        let seed = 0x9e3779b9;
        function nextRandomUint32() {
          // xorshift32: basta un PRNG ben distribuito, non serve sicurezza.
          seed ^= seed << 13; seed |= 0;
          seed ^= seed >>> 17;
          seed ^= seed << 5; seed |= 0;
          return seed >>> 0;
        }

        const cellHashLo = new Uint32Array(cellCount);
        const cellHashHi = new Uint32Array(cellCount);
        for (let index = 0; index < cellCount; index++) {
          cellHashLo[index] = nextRandomUint32();
          cellHashHi[index] = nextRandomUint32();
        }

        // Il count di una classe può solo diminuire dal valore iniziale (mai
        // salire oltre): la tabella copre [0, initialCount] per ogni classe.
        const countHashLo = buildingPool.map((shapeClass) => {
          const table = new Uint32Array(shapeClass.initialCount + 1);
          for (let c = 0; c <= shapeClass.initialCount; c++) table[c] = nextRandomUint32();
          return table;
        });
        const countHashHi = buildingPool.map((shapeClass) => {
          const table = new Uint32Array(shapeClass.initialCount + 1);
          for (let c = 0; c <= shapeClass.initialCount; c++) table[c] = nextRandomUint32();
          return table;
        });

        // Hash corrente, mantenuto incrementale per tutta la durata della ricerca.
        let hashLo = 0;
        let hashHi = 0;
        for (let index = 0; index < cellCount; index++) {
          if (occupied[index]) { hashLo ^= cellHashLo[index]; hashHi ^= cellHashHi[index]; }
        }
        for (let typeIndex = 0; typeIndex < buildingPool.length; typeIndex++) {
          hashLo ^= countHashLo[typeIndex][buildingPool[typeIndex].count];
          hashHi ^= countHashHi[typeIndex][buildingPool[typeIndex].count];
        }

        function toggleCellHash(index: number) {
          hashLo ^= cellHashLo[index];
          hashHi ^= cellHashHi[index];
        }
        function toggleCountHash(typeIndex: number, count: number) {
          hashLo ^= countHashLo[typeIndex][count];
          hashHi ^= countHashHi[typeIndex][count];
        }
        function currentHashKey() {
          return (hashHi >>> 0) * 4294967296 + (hashLo >>> 0);
        }

        // FAILED_STATES_CAP dichiarato fuori da runSearch (vedi sopra): usato
        // anche nel blocco di log a fine solve().
        let failedStates = new Set<number>();

        // Area ancora da piazzare, mantenuta incrementale invece di ricalcolata con
        // un reduce su tutti i tipi ad ogni nodo (viene letta una volta per nodo).
        let remainingArea = buildingPool.reduce((total, shapeClass) => total + shapeClass.count * shapeClass.area, 0);

        // Prima cella libera in ordine row-major: è l'ancora a cui restringere i
        // candidati di piazzamento. La scansione parte da `from` invece che da 0
        // perché un piazzamento valido non può contenere celle prima dell'ancora
        // del nodo padre (erano già occupate), quindi nel figlio la prima cella
        // libera è sempre > dell'ancora del padre.
        function firstFreeIndex(from: number): number {
          for (let index = from; index < cellCount; index++) {
            if (!occupied[index]) return index;
          }
          return -1;
        }

        // Branching ancorato alla prima cella libera (idx0): per ogni classe c'è al
        // più UN candidato, quello con l'angolo in alto a sinistra proprio su idx0
        // (vedi il commento sui candidati qui sotto) — è ciò che tiene sotto
        // controllo il branching factor. Le classi si provano nell'ordine del pool
        // (area decrescente); se falliscono tutte, idx0 resta vuota per sempre e si
        // prosegue (gli edifici non devono coprire tutta l'area).
        async function backtrack(availableCells: number, isSmallOnlyPhase: boolean, scanFrom: number): Promise<boolean> {
          if (isSmallOnlyPhase && smallBacktracks > SMALL_CUTOFF) {
            hitSmallCutoff = true;
            return false;
          }
          if (stopSolvingRef.current) return false;

          steps++;
          // Yield a TEMPO, non a numero di passi. Prima si cedeva il controllo
          // ogni 2500 passi: su una griglia con nodi economici significava
          // migliaia di interruzioni, ognuna delle quali costava il clamp dei
          // timer annidati (vedi yieldToEventLoop). Ora si lavora ininterrotti
          // per lotti di ~50ms, il che tiene comunque la UI reattiva (20
          // aggiornamenti al secondo, più di quanto l'occhio segua su un
          // contatore che scorre) e riduce le interruzioni di ordini di
          // grandezza.
          //
          // La lettura dell'orologio è protetta da un controllo economico sul
          // contatore: performance.now() a ogni nodo avrebbe un costo proprio
          // non trascurabile su milioni di nodi, mentre un AND bit a bit no.
          if ((steps & 1023) === 0) {
            const now = performance.now();
            if (now - lastYieldTime > YIELD_INTERVAL_MS) {
              lastYieldTime = now;
              setDisplaySteps(steps);
              await yieldToEventLoop();
              if (stopSolvingRef.current) return false;
            }
            // Tetto massimo di tempo (vedi SOLVE_TIME_LIMIT_MS): controllato qui,
            // dove l'orologio è già stato letto, così non costa nulla in più.
            if (now - startTime > SOLVE_TIME_LIMIT_MS) {
              timedOutRef.current = true;
              stopSolvingRef.current = true;
              return false;
            }
          }

          const areaLeft = remainingArea;
          if (areaLeft === 0) return true;
          if (areaLeft > availableCells) return false;

          const stateKey = currentHashKey();
          if (failedStates.has(stateKey)) return false;

          const idx0 = firstFreeIndex(scanFrom);
          if (idx0 === -1) return areaLeft === 0;
          const anchorRow = Math.floor(idx0 / gridCols);
          const anchorCol = idx0 % gridCols;

          const stillHasBig = hasBigRemaining();
          const enteringSmallOnly = !stillHasBig && !isSmallOnlyPhase;
          const nextIsSmallOnly = isSmallOnlyPhase || enteringSmallOnly;

          if (enteringSmallOnly) {
            smallBacktracks = 0;
            enteredSmallOnlyPhase = true;
          }

          // Candidati: tutte le celle prima di idx0 (ordine row-major) sono già
          // occupate, quindi un rettangolo che copre idx0 partendo più in alto o più
          // a sinistra ne includerebbe per forza una. L'UNICA posizione possibile per
          // una classe è quella con l'angolo in alto a sinistra su idx0: basta
          // testare quella. Una classe che lì non entra non fa fallire il nodo.
          // (Prima si generavano tutte le posizioni che coprono idx0 e le si
          // ordinava per MRV e punteggio euristico — angoli, bordi, posizione del
          // Municipio: con al più un candidato per classe l'ordine era sempre
          // quello del pool e il punteggio non influiva mai. Rimossi a settembre
          // 2026: stesse soluzioni e stessi passi, verificati con un test
          // differenziale, solo meno lavoro per nodo.)
          for (let typeIndex = 0; typeIndex < buildingPool.length; typeIndex++) {
            if (stopSolvingRef.current) break;
            const shapeClass = buildingPool[typeIndex];
            if (shapeClass.count <= 0) continue;
            if (nextIsSmallOnly && shapeClass.area > BIG_THRESHOLD) continue;
            const cells = cellsAt(shapeClass, anchorRow, anchorCol);
            if (!cells) continue;

            // L'hash del count va aggiornato in coppia: XOR fuori il valore vecchio,
            // decrementa, XOR dentro il valore nuovo (idem all'incremento sotto).
            toggleCountHash(typeIndex, shapeClass.count);
            shapeClass.count--;
            remainingArea -= shapeClass.area;
            toggleCountHash(typeIndex, shapeClass.count);

            for (const index of cells) { occupied[index] = 1; toggleCellHash(index); }
            // Solo la geometria: il tipo concreto viene deciso a fine ricerca
            // da assignConcreteTypes (vedi il commento sulle classi di forma).
            currentPlacements.push({ classIndex: typeIndex, row: anchorRow, col: anchorCol, w: shapeClass.width, h: shapeClass.height });

            if (await backtrack(availableCells - cells.length, nextIsSmallOnly, idx0 + 1)) return true;

            currentPlacements.pop();
            for (const index of cells) { occupied[index] = 0; toggleCellHash(index); }

            if (nextIsSmallOnly) smallBacktracks++;

            toggleCountHash(typeIndex, shapeClass.count);
            shapeClass.count++;
            remainingArea += shapeClass.area;
            toggleCountHash(typeIndex, shapeClass.count);
          }

          // Nessun tipo/candidato copre idx0 (o tutti i tentativi hanno fallito):
          // l'unica opzione rimasta è lasciare la cella vuota per sempre.
          occupied[idx0] = 1;
          toggleCellHash(idx0);
          const res = await backtrack(availableCells - 1, nextIsSmallOnly, idx0 + 1);
          occupied[idx0] = 0;
          toggleCellHash(idx0);

          if (res) return true;
          if (nextIsSmallOnly) smallBacktracks++;
          // Vedi commento su FAILED_STATES_CAP più sopra: evita il crash da
          // superamento del limite massimo del Set svuotandolo prima di raggiungerlo.
          if (failedStates.size >= FAILED_STATES_CAP) {
            failedStatesCapHit = true;
            failedStates = new Set<number>();
          }
          failedStates.add(stateKey);
          if (failedStates.size > maxFailedStatesSize) maxFailedStatesSize = failedStates.size;
          return false;
        }

        const initialSmallOnly = !hasBigRemaining();
        // La ricerca ha lavorato per classi di forma: qui la geometria trovata
        // viene tradotta in edifici concreti (e riaccodata al Municipio già
        // piazzato, quando questo tentativo lo teneva fermo).
        const result = (await backtrack(freeCells, initialSmallOnly, 0)) ? assignConcreteTypes(currentPlacements) : null;
        lastRunHitSmallCutoff = hitSmallCutoff;
        debugInfo.runs.push({
          keepMunicipioInPlace,
          result: stopSolvingRef.current ? "stopped" : result ? "found" : "no-solution",
          steps: steps - stepsAtStart,
          smallBacktracksFinal: smallBacktracks,
          hitSmallCutoff,
          maxFailedStatesSize,
          failedStatesCapHit,
          enteredSmallOnlyPhase,
        });
        return result;
      };

      const solvedPlacements = (await runSearch(true)) ?? (stopSolvingRef.current ? null : await runSearch(false));
      const found = solvedPlacements !== null;
      const endTime = performance.now();

      // Debug ricco SOLO in console (mai in UI, per non appesantire l'interfaccia):
      // permette di distinguere a colpo d'occhio "esaurimento reale" (nessuna fase
      // small-only raggiunta, o raggiunta ma senza toccare SMALL_CUTOFF) da "limite
      // euristico toccato" (hitSmallCutoff) o "memoization saturata e svuotata"
      // (failedStatesCapHit) — invece di doverlo dedurre dal conteggio edifici
      // sulla mappa. Apri la Console di Chrome (F12) subito dopo un Risolvi/AUTO.
      console.groupCollapsed(
        `%c[Pirati Solver] ${found ? "✅ soluzione trovata" : stopSolvingRef.current ? "⏸️ interrotta" : "❌ nessuna soluzione"} — ${steps} passi totali in ${Math.round(endTime - startTime)}ms`,
        "font-weight: bold;"
      );
      console.info("Esito:", found ? "trovata" : stopSolvingRef.current ? (timedOutRef.current ? "interrotta (timeout)" : "interrotta (stop manuale)") : "nessuna soluzione");
      console.info("Falso negativo possibile (SMALL_CUTOFF toccato nell'ultimo tentativo):", lastRunHitSmallCutoff);
      console.table(
        debugInfo.runs.map((run, i) => ({
          tentativo: i + 1,
          "municipio fisso": run.keepMunicipioInPlace,
          esito: run.result,
          passi: run.steps,
          "fase small-only raggiunta": run.enteredSmallOnlyPhase,
          "backtracks small-only finali": run.smallBacktracksFinal,
          // Flag esplicito, non più `smallBacktracksFinal > SMALL_CUTOFF`: il
          // contatore si azzera a ogni nuovo ingresso nella fase small-only, quindi
          // il valore finale poteva essere basso anche dopo aver toccato il cutoff.
          "cutoff SMALL_CUTOFF toccato": run.hitSmallCutoff,
          "max stati memorizzati (failedStates)": run.maxFailedStatesSize,
          "cap memoization (4M) toccato": run.failedStatesCapHit,
        }))
      );
      console.info("Edifici richiesti in questa ricerca:", sourceBuildings.filter((b) => b.count > 0).map((b) => `${b.id} ×${b.count} (${b.width}×${b.height}=${b.width * b.height})`));
      console.info(`BIG_THRESHOLD=${BIG_THRESHOLD} · SMALL_CUTOFF=${SMALL_CUTOFF} · SOLVE_TIME_LIMIT_MS=${SOLVE_TIME_LIMIT_MS} · FAILED_STATES_CAP=${FAILED_STATES_CAP}`);
      console.groupEnd();

      setDisplaySteps(steps);
      setStats({ steps, time: Math.round(endTime - startTime) });

      const wasInterrupted = stopSolvingRef.current;
      if (wasInterrupted) {
        // Stop manuale (o timeout): la ricerca lavora su variabili locali, non
        // ha mai toccato lo state, quindi la mappa a schermo è già quella di
        // prima — ma i conteggi (buildings) possono essere stati modificati
        // dall'utente subito prima di premere Risolvi. Stesso ripristino del
        // ramo "nessuna soluzione" sotto: si torna sempre interamente
        // (conteggi inclusi) all'ultima soluzione valida nota — lastSolvedRef
        // non è mai vuoto (vedi dichiarazione), quindi il ripristino avviene
        // sempre, invece di lasciare i conteggi nuovi disallineati dalla mappa.
        // Lo stato resta "interrupted" (pillola dedicata, Risolvi abilitato per
        // riprovare) qualunque sia quello della disposizione ripristinata.
        restoreLastSolved();
        setImportMessage({ kind: "error", text: t("piratiRestoredLastSolutionMessage", uiLang) });
        setStatus("interrupted");
        // Un'interruzione manuale (Stop o timeout) NON conta come fallimento per
        // il chiamante AUTO: l'utente ha scelto lui di fermarsi. isSolving e
        // stopSolvingRef vengono azzerati dal `finally` del wrapper, che è
        // l'unico punto di uscita della funzione.
        return true;
      } else if (found) {
        setPlacements(solvedPlacements);
        // Snapshot dell'ultima soluzione valida: sourceBuildings è lo stato
        // edifici effettivamente usato da questa ricerca (buildingsOverride se
        // presente, altrimenti buildings), coerente con solvedPlacements.
        lastSolvedRef.current = { buildings: sourceBuildings.map((b) => ({ ...b })), placements: solvedPlacements };
        // layoutStatus e non "success" fisso: tutti gli edifici sono piazzati per
        // costruzione, ma la ricerca non guarda la popolazione (caso AUTO con un
        // edificio a popolazione negativa), esattamente come '+'/sposta/scambia.
        setStatus(layoutStatus(sourceBuildings, solvedPlacements));
      } else {
        // Nessuna soluzione per i conteggi appena impostati: non lasciare la
        // mappa vecchia con conteggi nuovi disallineati, torna sempre
        // all'ultima soluzione valida nota (lastSolvedRef non è mai vuoto).
        // Niente stato "failed": il ripristino riporta a una disposizione valida
        // (di norma "success", Risolvi disabilitato come in ogni altra situazione
        // stabile; "idle" se quella disposizione era incompleta, vedi
        // restoreLastSolved). Ma il solo cambio di stato non spiegherebbe perché la
        // modifica appena fatta non è comparsa — un toast temporaneo colma il
        // vuoto (stesso meccanismo del toast di import, vedi useEffect su importMessage).
        setStatus(restoreLastSolved());
        // lastRunHitSmallCutoff: distingue un fallimento "pulito" (ogni alternativa
        // provata ed esclusa: la soluzione richiesta non esiste per questi
        // conteggi) da un fallimento dove l'ultimo tentativo si è fermato per il
        // tetto di tentativi SMALL_CUTOFF prima di esaurire davvero le
        // alternative — in quel caso potrebbe esistere una soluzione che la
        // ricerca non ha avuto modo di scoprire, messaggio diverso per non
        // far credere all'utente che il problema sia insolubile per certo.
        setImportMessage({
          kind: "error",
          text: t(lastRunHitSmallCutoff ? "piratiRestoredLastSolutionCutoffMessage" : "piratiRestoredLastSolutionMessage", uiLang),
        });

        // Il ripristino appena fatto rende superfluo qualunque aggiustamento
        // lato chiamante: lo stato è già coerente (buildings+placements tornati
        // all'ultima soluzione valida, che per costruzione NON contiene
        // l'edificio appena aggiunto da un eventuale AUTO).
        return false;
      }

      // Raggiunto solo dal ramo `found` (gli altri due ritornano prima): lo
      // stato a schermo è già quello risolto con successo.
      return true;
    } catch (error) {
      // Errore imprevisto: la ricerca non ha toccato lo state (lavora su
      // variabili locali), quindi basta riportare buildings/placements
      // all'ultima soluzione valida nota, come per un fallimento normale.
      console.error("[Pirati Solver] errore imprevisto durante la ricerca:", error);
      setStatus(restoreLastSolved());
      setImportMessage({ kind: "error", text: t("piratiSolverCrashed", uiLang) });
      return false;
    } finally {
      // Unico punto in cui la ricerca viene chiusa: vale per il ritorno
      // normale, per l'interruzione e per un'eccezione imprevista.
      setIsSolving(false);
      stopSolvingRef.current = false;
    }
  // i setter e lastSolvedRef arrivano dal componente: stabili, ci sono solo per la regola degli hook
  }, [buildings, gridCols, gridMask, gridRows, isSolving, obstacles, placements, uiLang, MUNICIPIO, MUNICIPIO_INITIAL_PLACEMENT, lastSolvedRef, setBuildings, setImportMessage, setIsSolving, setPlacements, setStats, setStatus]);

  return {
    timedOutRef,
    displaySteps,
    solve,
  };
}
