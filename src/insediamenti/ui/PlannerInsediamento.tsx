// ─────────────────────────────────────────────────────────────────────────────
//  Planner degli insediamenti culturali (Pirati, Mughal)
//
//  (28/11/2026) Era components/PiratiTool.tsx: rinominato e spostato qui perché serve a tutti
//  gli insediamenti. Cosa cambia fra l'uno e l'altro lo dice la configurazione `cfg`
//  (insediamenti/registro.ts): cfg.solver (Pirati: Risolvi, Auto), cfg.ottimizzatore, cfg.valuta,
//  cfg.sblocchi (Mughal); i motori degli ottimizzatori stanno in insediamenti/motori/.
//  (28/11/2026) Cartella insediamenti/: registro.ts (configurazione), griglia.ts (tipi e
//  coordinate comuni), importa/ (import dal gioco, sblocchi), motori/ (produzione, diplomazia e
//  worker, generici), ui/ (questo planner, confronto, selettore della soglia).
//
//  Portato 1:1 (agosto 2026) dal tool standalone "foe-pirati" (D:\FOE\pirati),
//  dove era già validato su dati reali, e montato come componente nella tab
//  "Pirati" di FoE Optimizer. Il dominio (tipi/costanti/funzioni pure) vive in
//  insediamenti/griglia.ts (ex data/piratiBuildings.ts), l'import dei dati di gioco in
//  insediamenti/importa/importaInsediamento.ts (ex data/importCulturalOutpost.ts), il bookmarklet condiviso con il resto
//  dell'app in data/bookmarklet.ts (branch 'cultural_outpost').
//
//  Modulo volutamente autocontenuto (icone SVG/helper cx/formatTime propri,
//  invece di riusare quelli di App.tsx) per restare facile da mantenere/
//  aggiornare in blocco insieme al tool standalone di origine.
// ─────────────────────────────────────────────────────────────────────────────

import { forwardRef, useCallback, useMemo, useRef, useState } from "react";

// Unica eccezione all'autocontenimento (icone SVG proprie, vedi commento in testa al
// file): Wand2 è importata da lucide-react per riusare l'IDENTICA immagine della
// bacchetta magica mostrata come CTA in App.tsx (tab Città/Inventario, "Nessuna città
// importata...") nella guida rapida in fondo al planner — stesso font/stile, stessa icona.
import type { RibbonGroup } from "../../ui/ribbon/Ribbon";
import { iconaBeniCulturali, iconaDiplomazia, iconaResidenziali } from "./icone";
import { t, type UiLang } from "../../data/ui-strings";
import { diplomaziaDisposizione } from "../motori/diplomazia";
import { FrecciaConfronto, MappaSolaLettura, RiepilogoConfronto } from "./ConfrontoMappe";
import { caricaSblocchi, salvaSblocchi, type StatoSblocchi } from "../importa/sblocchi";
import { configInsediamento, type IdInsediamento } from "../registro";
import { caricaCatalogo, insediamentoCatalogo } from "../catalogo";
import { ID_MUNICIPIO, nonCollegati, valuta5hDi, type SolvedSnapshot } from "../disposizione";
import SoluzioniUltima from "./componenti/SoluzioniUltima";
import SoluzioniDiplomazia from "./componenti/SoluzioniDiplomazia";
import SoluzioniProduzione from "./componenti/SoluzioniProduzione";
import Legenda from "./componenti/Legenda";
import Pillole from "./componenti/Pillole";
import PartenzaConsigliata from "./componenti/PartenzaConsigliata";
import GuidaImport from "./componenti/GuidaImport";
import { useOttimizzatori } from "./hook/useOttimizzatori";
import { useNastro } from "./hook/useNastro";
import { useModificheMano } from "./hook/useModificheMano";
import { useGriglia } from "./hook/useGriglia";
import { useRisolvi } from "./hook/useRisolvi";
import { useImport } from "./hook/useImport";
import { useConfronto } from "./hook/useConfronto";
import MappaPlanner from "./componenti/MappaPlanner";
import {
  type BuildingType,
  type Placement,
  type EditMode,
  type Baseline,
  BLOCK_SIZE,
  blockKey,
  parseCellKey,
  buildUnlockedBlockSet as buildUnlockedBlockSetDa,
  isRemovableExpansion as isRemovableExpansionDa} from "../griglia";

// (28/11/2026) tipi dell'handle in ./tipi.ts (useImport li usa: qui creavano un ciclo di import)
export type { FotoPlanner, PlannerInsediamentoHandle } from "./tipi";
import type { PlannerInsediamentoHandle } from "./tipi";


type PlannerInsediamentoProps = {
  uiLang: UiLang;
  /** (25/11/2026) Quale insediamento: stessa mappa e stessi comandi, cambia la
   *  configurazione (insediamenti/registro.ts). Predefinito: Pirati. */
  insediamento?: IdInsediamento;
  /** 2.0: i comandi (Calcolo, Espansioni) stanno nel nastro: PlannerInsediamento
   *  consegna qui i suoi gruppi a ogni cambio di stato. */
  onNastro?: (gruppi: RibbonGroup[]) => void;
};

const PlannerInsediamento = forwardRef<PlannerInsediamentoHandle, PlannerInsediamentoProps>(function PlannerInsediamento({ uiLang, onNastro, insediamento = "pirati" }, ref) {
  // configurazione dell'insediamento: stessi nomi delle costanti dei Pirati di prima,
  // così il resto del componente non cambia
  const cfg = configInsediamento(insediamento);
  // (28/11/2026, utente) Mughal: gli edifici non si spostano né si tolgono sulla mappa, lo fanno
  // gli ottimizzatori; a mano restano ostacoli ed espansioni (e il numero delle manifatture)
  // (30/11/2026) senza l'ottimizzatore della valuta (Polinesia: in arrivo) la mappa resta a mano
  const mappaFissa = !!cfg.ottimizzatore && !cfg.ottimizzatore.inArrivo?.includes("produzione");
  // (30/11/2026) pannello della partenza consigliata al posto della mappa (solo da guardare)
  const [partenzaAperta, setPartenzaAperta] = useState(false);
  const MUNICIPIO = cfg.municipio;
  const MUNICIPIO_INITIAL_PLACEMENT = cfg.municipioIniziale;
  const INITIAL_BUILDINGS = cfg.edifici;
  const INITIAL_PLACEMENTS: Placement[] = [{ buildingId: ID_MUNICIPIO, row: MUNICIPIO_INITIAL_PLACEMENT.row, col: MUNICIPIO_INITIAL_PLACEMENT.col, w: MUNICIPIO.width, h: MUNICIPIO.height }];
  const ALLOWED_BLOCK_KEYS = cfg.blocchiPermessi;
  const ALLOWED_BLOCK_SET = useMemo(() => new Set(cfg.blocchiPermessi), [cfg]);
  const BASE_BLOCK_ROWS = cfg.baseRighe;
  const BASE_BLOCK_COLS = cfg.baseColonne;
  const buildUnlockedBlockSet = useCallback((e: Set<string>) => buildUnlockedBlockSetDa(e, cfg.baseBlocchi), [cfg]);
  const isRemovableExpansion = useCallback((e: Set<string>, k: string) => isRemovableExpansionDa(e, k, cfg.baseBlocchi), [cfg]);
  const [buildings, setBuildings] = useState<BuildingType[]>(INITIAL_BUILDINGS);
  // (25/11/2026) valuta dell'insediamento (Mughal: Rupie): saldo dall'import e prezzi per edificio
  const [saldoValuta, setSaldoValuta] = useState<number | null>(cfg.valuta?.iniziale ?? null);
  const [costiValuta, setCostiValuta] = useState<Record<string, number>>(() =>
    Object.fromEntries(cfg.edifici.filter((b) => b.currency?.cost).map((b) => [b.id, b.currency!.cost!])));
  // (25/11/2026) sblocchi degli edifici (solo se cfg.sblocchi): caselle della legenda, salvate
  // per mondo; prima di un import si mostra l'ultimo mondo usato
  const [sblocchi, setSblocchi] = useState<{ mondo: string | null; stato: StatoSblocchi }>(() => {
    const c = cfg.sblocchi ? caricaSblocchi(cfg.id) : { mondo: null, stato: null };
    return { mondo: c.mondo, stato: c.stato ?? { sbloccati: [] } };
  });
  // (05/12/2026, bug dell'utente) edifici con lo stesso tech_id si sbloccano insieme (es. Polinesia: a 280
  // Statua Melodica e Statua della Musica). Il gioco mette nell'advancement più ricompense, ma bacchetta
  // e ponte copiano solo la prima: qui si estende lo sblocco a tutto il gruppo dello stesso tech.
  const gruppiTech = useMemo(() => {
    const perTech = new Map<string, string[]>(), out = new Map<string, string[]>();
    let edifici: { id: string; tech?: string }[] = [];
    try { edifici = insediamentoCatalogo(cfg.contenuto).edifici; } catch { /* catalogo assente: nessun gruppo */ }
    for (const e of edifici) if (e.tech) perTech.set(e.tech, [...(perTech.get(e.tech) ?? []), e.id]);
    for (const ids of perTech.values()) if (ids.length > 1) for (const id of ids) out.set(id, ids);
    return out;
  }, [cfg.contenuto]);
  // (07/12/2026, utente) niente più sblocco a mano: il planner segue l'insediamento del gioco. Dove
  // ci sono gli advancements decidono loro (anche su uno sblocco a mano rimasto salvato da prima)
  const advancements = useMemo(() => new Map((sblocchi.stato.sblocchi ?? []).map((x) => [x.entita, x.sbloccato] as const)), [sblocchi.stato.sblocchi]);
  const sbloccato = (cityentityId: string | undefined) => {
    if (!cfg.sblocchi || !cityentityId) return true;
    const gruppo = gruppiTech.get(cityentityId) ?? [cityentityId];
    if (gruppo.some((id) => cfg.sblocchi!.partenza.includes(id))) return true;
    if (gruppo.some((id) => advancements.has(id))) return gruppo.some((id) => advancements.get(id) === true);
    return gruppo.some((id) => sblocchi.stato.sbloccati.includes(id));
  };
  // (30/11/2026, utente) caselle della legenda = edifici usati dagli ottimizzatori; tolta = escluso
  const escluso = (cityentityId: string | undefined) => !!cityentityId && !!sblocchi.stato.esclusi?.includes(cityentityId);
  const cambiaEscluso = (cityentityId: string, si: boolean) => {
    setSblocchi((prec) => {
      const s = new Set(prec.stato.esclusi ?? []);
      if (si) s.add(cityentityId); else s.delete(cityentityId);
      const stato = { ...prec.stato, esclusi: [...s].sort() };
      salvaSblocchi(cfg.id, prec.mondo, stato);
      return { mondo: prec.mondo, stato };
    });
  };
  // (07/12/2026, utente) lucchetto della legenda: le copie in città non si tolgono
  const tenuto = (cityentityId: string | undefined) => !!cityentityId && !!sblocchi.stato.tenuti?.includes(cityentityId);
  const cambiaTenuto = (cityentityId: string, si: boolean) => {
    setSblocchi((prec) => {
      const s = new Set(prec.stato.tenuti ?? []);
      if (si) s.add(cityentityId); else s.delete(cityentityId);
      const stato = { ...prec.stato, tenuti: [...s].sort() };
      salvaSblocchi(cfg.id, prec.mondo, stato);
      return { mondo: prec.mondo, stato };
    });
  };
  const [placements, setPlacements] = useState<Placement[]>(INITIAL_PLACEMENTS);
  // (12/12/2026, utente) valuta prodotta ogni 5 ore dalla mappa di adesso, nella pillola della valuta
  const produzione5h = useMemo(() => cfg.ottimizzatore && cfg.valuta ? valuta5hDi(placements, cfg.ottimizzatore, INITIAL_BUILDINGS) : null, [cfg, placements, INITIAL_BUILDINGS]);
  const [obstacles, setObstacles] = useState<Set<string>>(new Set());
  const [expansions, setExpansions] = useState<Set<string>>(new Set());
  // Espansioni provenienti da un import: non rimovibili con "Rimuovi EXP" (non
  // rispecchierebbe più lo stato reale della città), a differenza di quelle manuali.
  const [importedExpansions, setImportedExpansions] = useState<Set<string>>(new Set());
  // Registro permanente degli ostacoli dell'ultimo import, mai ripulito: serve a
  // mostrare l'anteprima anche su un blocco richiuso. `obstacles` è invece lo stato
  // vivo ed editabile, e viene ripulito dai blocchi rimossi per non lasciare orfani.
  const [importedObstacleCells, setImportedObstacleCells] = useState<Set<string>>(new Set());
  const [editMode, setEditMode] = useState<EditMode>("obstacle");
  const [isSolving, setIsSolving] = useState(false);
  // AUTO: toggle persistente (non salvato, riparte sempre spento). Attivo, un
  // '+' su un edificio che non trova subito posto lancia Risolvi da solo; se
  // anche Risolvi fallisce, quell'edificio viene tolto (vedi updateCount).
  const [autoMode, setAutoMode] = useState(false);
  // Niente stato "failed": da quando lastSolvedRef non è mai vuoto (vedi sotto),
  // un fallimento del solver ripristina SEMPRE l'ultima disposizione valida e
  // torna quindi a "success", spiegando l'accaduto con un toast temporaneo
  // invece che con uno stato persistente di errore.
  const [status, setStatus] = useState<"idle" | "solving" | "success" | "interrupted">("success");
  // `null` finché non è stata eseguita almeno una ricerca in questa sessione:
  // la pillola passi/tempo non ha senso prima (mostrava "0 passi · 0ms" al primo
  // caricamento) né dopo un import/Undo/Reset, dove resterebbero i numeri di una
  // ricerca precedente, riferiti a una disposizione che non è più quella a schermo.
  const [stats, setStats] = useState<{ steps: number; time: number } | null>(null);
  // Toast temporaneo per l'esito dell'import via bacchetta magica (non c'è un
  // pannello dedicato: appare vicino al pulsante e sparisce da solo, vedi
  // l'useEffect subito sotto la dichiarazione di questo state).
  const [importMessage, setImportMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Stato a cui torna il Reset: inizialmente lo stato vuoto di partenza, poi aggiornato
  // a ogni import riuscito (vedi runImport) così Reset riporta ai dati importati
  // invece che cancellarli.
  const [baseline, setBaseline] = useState<Baseline>({
    buildings: INITIAL_BUILDINGS,
    placements: INITIAL_PLACEMENTS,
    obstacles: new Set(),
    expansions: new Set(),
    importedExpansions: new Set(),
    importedObstacleCells: new Set(),
  });

  // true dopo un import riuscito, false all'inizio e dopo aver premuto Reset:
  // pilota solo lo stile/abilitazione del pulsante Reset (stesso schema del
  // cestino "elimina tutti i profili" nell'header: rosso scuro e disabilitato
  // quando non c'è niente da cancellare, rosso più chiaro e abilitato quando
  // c'è un import da cui tornare indietro).
  const [hasImportedCity, setHasImportedCity] = useState(false);
  // mondo (server) dell'ultimo import: un planner per mondo, vedi FotoPlanner
  const [mondo, setMondo] = useState<string | null>(null);

  // Ultima disposizione "risolta" nota (indipendente dalla baseline, che
  // cambia solo con import/Reset/Undo, anche se le due coincidono sempre
  // subito dopo uno di quei tre eventi): aggiornata a ogni successo del
  // solver O quando una modifica manuale (+/-) produce comunque un layout
  // valido, usata per riportare buildings+placements allo stato coerente
  // precedente quando un Risolvi successivo NON trova soluzione — altrimenti
  // la mappa resterebbe quella vecchia ma i conteggi edifici (già modificati
  // dall'utente prima di premere Risolvi) risulterebbero disallineati dalla
  // disposizione mostrata a schermo. Mai null dopo il mount: lo stato vuoto
  // iniziale è "risolto" per definizione (nessun edificio da piazzare oltre
  // al municipio), stesso principio dell'import/Reset/Undo più sotto.
  // ⚠️ Vive nello stesso spazio StorageCell di placements: ogni volta che la
  // griglia cambia (ancora traslata da addExpansion/removeExpansion, blocco
  // richiuso, nuovo ostacolo) va aggiornato anche lui, altrimenti il prossimo
  // ripristino rimette edifici sfalsati o su celle non più utilizzabili (bug
  // corretto settembre 2026: dopo un'espansione a sinistra, un Risolvi fallito o
  // fermato rimetteva tutto un blocco più a sinistra, su aree non sbloccate).
  const lastSolvedRef = useRef<SolvedSnapshot>({
    buildings: INITIAL_BUILDINGS.map((b) => ({ ...b })),
    placements: INITIAL_PLACEMENTS.map((p) => ({ ...p })),
  });

  const gridContainerRef = useRef<HTMLDivElement | null>(null);

  const { gridWrapperRef, gridWrapperSize, unlockedBlocks, candidateExpansionBlocks, minUnlockedBlockRow, minUnlockedBlockCol, minDisplayBlockRow, minDisplayBlockCol, gridRows, gridCols, gridMask, municipioBlockKeys, removableExpansionKeys, nonRemovableExpansionKeys, canEditGrid, removeObstacle, rimettiOstacolo, toggleObstacle, addExpansion, removeExpansion } = useGriglia({ buildUnlockedBlockSet, expansions, ALLOWED_BLOCK_KEYS, editMode, BASE_BLOCK_ROWS, BASE_BLOCK_COLS, ALLOWED_BLOCK_SET, placements, MUNICIPIO, importedExpansions, isRemovableExpansion, isSolving, setObstacles, hasImportedCity, obstacles, lastSolvedRef, buildings, setPlacements, importedObstacleCells, setImportedObstacleCells, setExpansions, setEditMode, setStatus, setImportMessage, uiLang });

  const { timedOutRef, displaySteps, solve } = useRisolvi({ isSolving, setIsSolving, setStatus, lastSolvedRef, setBuildings, setPlacements, gridRows, gridCols, buildings, placements, MUNICIPIO, MUNICIPIO_INITIAL_PLACEMENT, gridMask, obstacles, setStats, setImportMessage, uiLang });

  const municipioArea = MUNICIPIO.width * MUNICIPIO.height;
  const totalArea = buildings.reduce((accumulator, building) => accumulator + building.width * building.height * building.count, 0) + municipioArea;
  // Conta solo gli ostacoli effettivamente dentro un blocco sbloccato: un Impediment
  // importato da game può cadere in un'area non ancora sbloccata (blocco non presente
  // in unlockedBlocks), e in tal caso non deve sottrarsi all'area disponibile.
  const obstacleArea = Array.from(obstacles).filter((key) => {
    const { row, col } = parseCellKey(key);
    const blockRow = minUnlockedBlockRow + Math.floor(row / BLOCK_SIZE);
    const blockCol = minUnlockedBlockCol + Math.floor(col / BLOCK_SIZE);
    return unlockedBlocks.has(blockKey(blockRow, blockCol));
  }).length;
  const unlockedArea = unlockedBlocks.size * BLOCK_SIZE * BLOCK_SIZE;
  const maxArea = unlockedArea - obstacleArea;

  const totalPopProvided = buildings.reduce((accumulator, building) => accumulator + (building.pop > 0 ? building.pop * building.count : 0), 0);
  const totalPopRequired = buildings.reduce((accumulator, building) => accumulator + (building.pop < 0 ? Math.abs(building.pop) * building.count : 0), 0);
  // (30/11/2026, utente) con gli ottimizzatori: edifici aggiunti col + che non hanno trovato posto
  // sulla mappa (es. una Risaia in più) → riquadro rosso e avviso, come per la popolazione
  const nonPiazzati = cfg.ottimizzatore
    ? buildings.filter((b) => b.count > placements.filter((p) => p.buildingId === b.id).length).map((b) => b.nome[uiLang])
    : [];
  const hasStatsWarning = totalArea > maxArea || totalPopRequired > totalPopProvided || nonPiazzati.length > 0;
  // (30/11/2026, utente) "Disposizione cambiata: premi Ottimizza…": la mappa nuova e le Variazioni
  // non valgono finché non si ricalcola, resta solo la mappa del gioco
  const daRicalcolare = !!cfg.ottimizzatore && !!cfg.valuta && !cfg.ottimizzatore.inArrivo?.includes("produzione")
    && (nonPiazzati.length > 0 || totalPopRequired > totalPopProvided);
  const { draggedPlacement, dragTargetCell, suppressClickAfterDragRef, updateCount, removePlacement, canSwapPlacements, canMovePlacementTo, handlePlacementPointerDown, handlePlacementPointerMove, finishDrag, cancelDrag } = useModificheMano({ isSolving, buildings, placements, setBuildings, setPlacements, setStatus, lastSolvedRef, canEditGrid, municipioArea, maxArea, autoMode, solve, MUNICIPIO, gridRows, gridCols, gridMask, obstacles, gridContainerRef, mappaFissa, opt: cfg.ottimizzatore, minDisplayBlockRow, minDisplayBlockCol, minUnlockedBlockRow, minUnlockedBlockCol });
  // (26/11/2026) diplomazia dell'insediamento: somma degli edifici costruiti (0 di partenza)
  // (28/11/2026) Mughal: con i bonus delle catene (Canali sopra e sotto l'Ambasciata, Vialetti a
  // destra), dalla disposizione sulla mappa; gli altri insediamenti: somma della legenda
  const totalDiplomazia = useMemo(() => {
    if (!cfg.ottimizzatore) return buildings.reduce((acc, b) => acc + (b.diplomacy ?? 0) * b.count, 0);
    const base = new Map(buildings.map((b) => [b.id, b.diplomacy ?? 0]));
    const amb = placements.find((p) => p.buildingId === ID_MUNICIPIO);
    return diplomaziaDisposizione(placements.filter((p) => p.buildingId !== ID_MUNICIPIO).map((p) => ({ id: p.buildingId, row: p.row, col: p.col, w: p.w, h: p.h })), amb ? { row: amb.row, col: amb.col } : null,
      (id) => base.get(id) ?? 0, cfg.ottimizzatore.diplomazia.catene);
  }, [cfg, buildings, placements]);

  // Undo deve attivarsi solo se lo stato corrente si è davvero discostato dalla
  // baseline (stato vuoto, o stato subito dopo l'ultimo import riuscito) — altrimenti
  // cliccarlo non farebbe nulla di osservabile. Confronto per VALORE, non per
  // riferimento: `buildings`/`placements` sono nuovi array a ogni edit (anche quando
  // il contenuto torna identico), quindi va serializzato in una forma canonica
  // (ordinata) invece di un semplice `===`. Non include importedExpansions/
  // importedObstacleCells: sono registri derivati dall'import stesso, mai modificati
  // direttamente dall'utente — cambiano solo insieme a expansions/obstacles, già coperti.
  const hasChangesFromBaseline = useMemo(() => {
    const normalizeBuildings = (list: BuildingType[]) =>
      list
        .map((building) => `${building.id}:${building.count}`)
        .sort()
        .join("|");
    const normalizePlacements = (list: Placement[]) =>
      list
        .map((placement) => `${placement.buildingId}:${placement.row}:${placement.col}:${placement.w}:${placement.h}`)
        .sort()
        .join("|");
    const normalizeSet = (set: Set<string>) => Array.from(set).sort().join("|");

    if (normalizeBuildings(buildings) !== normalizeBuildings(baseline.buildings)) return true;
    if (normalizePlacements(placements) !== normalizePlacements(baseline.placements)) return true;
    if (normalizeSet(obstacles) !== normalizeSet(baseline.obstacles)) return true;
    if (normalizeSet(expansions) !== normalizeSet(baseline.expansions)) return true;
    return false;
  }, [buildings, placements, obstacles, expansions, baseline]);
  // (28/11/2026, utente) le due mappe del confronto solo se cambia la disposizione degli
  // edifici: togliere ostacoli non la sdoppia (gli ostacoli tolti si vedono tratteggiati)
  const disposizioneCambiata = useMemo(() => {
    const n = (list: Placement[]) => list.map((p) => `${p.buildingId}:${p.row}:${p.col}`).sort().join("|");
    return n(placements) !== n(baseline.placements);
  }, [placements, baseline]);


  // (25/11/2026) Edifici che vorrebbero la strada ma non toccano una strada collegata
  // all'Ambasciata (solo con cfg.ottimizzatore): tratteggiati sulla mappa. Le residenze
  // staccate danno solo popolazione, le manifatture e i diplomatici non producono.
  const scollegati = useMemo(() => nonCollegati(placements, cfg.ottimizzatore), [placements, cfg]);

  const { ottimizzatoreUsato, tentativi, tentativoScelto, ottimizzando, secondiOtt, partenzaOtt, modoOtt, ambasciataBloccata, cambiaSpostaAmbasciata, tentativiDipl, sceltoDipl, partenzaDipl, livelliDipl, soglieDipl, livelliSbloccati, sogliaDipl, fermaOttimizzatore, avviaOttimizzatore, puoContinuare, applicaTentativo, avviaDiplomazia, puoRiprendereDipl, azzeraOttimizzatori, applicaDiplomazia, cambiaSogliaDipl, avviaUltima, ultima, applicaUltima } = useOttimizzatori({ cfg, sbloccato, escluso, tenuto, buildings, gridRows, gridCols, gridMask, obstacles, MUNICIPIO, baseline, placements, saldoValuta, costiValuta, isSolving, editMode, scollegati, setBuildings, setPlacements, setStatus, lastSolvedRef, totalDiplomazia, hasImportedCity, setImportMessage, uiLang });
  const { annulla, reset } = useImport({ isSolving, uiLang, setImportMessage, cfg, buildings, MUNICIPIO, MUNICIPIO_INITIAL_PLACEMENT, setBuildings, setExpansions, setObstacles, setPlacements, setStatus, setStats, setEditMode, setImportedExpansions, setImportedObstacleCells, setBaseline, lastSolvedRef, setHasImportedCity, azzeraOttimizzatori, setMondo, setSaldoValuta, INITIAL_BUILDINGS, setCostiValuta, setSblocchi, ref, hasChangesFromBaseline, mondo, ottimizzando, saldoValuta, costiValuta, sblocchi, placements, obstacles, expansions, importedExpansions, importedObstacleCells, baseline, hasImportedCity, stats, importMessage, INITIAL_PLACEMENTS });
  const { confronto } = useConfronto({ cfg, hasImportedCity, disposizioneCambiata, editMode, buildUnlockedBlockSet, baseline, BASE_BLOCK_ROWS, BASE_BLOCK_COLS, placements, minUnlockedBlockRow, minUnlockedBlockCol, INITIAL_BUILDINGS, uiLang, obstacles, costiValuta });

  useNastro({ solve, annulla, reset, avviaOttimizzatore, fermaOttimizzatore, avviaDiplomazia, avviaUltima, cambiaSogliaDipl, cambiaSpostaAmbasciata, status, totalArea, maxArea, totalPopRequired, totalPopProvided, editMode, isSolving, ottimizzando, modoOtt, sogliaDipl, totalDiplomazia, livelliSbloccati, ambasciataBloccata, ottimizzatoreUsato, puoContinuare, puoRiprendereDipl, autoMode, hasChangesFromBaseline, hasImportedCity, candidateExpansionBlocks, removableExpansionKeys, uiLang, onNastro, cfg, setAutoMode, soglieDipl, livelliDipl, buildings, tentativi, tentativiDipl, setEditMode, partenzaAperta, apriPartenza: () => setPartenzaAperta((v) => !v) });

  // categorie dell'insediamento (insediamenti/registro.ts)
  // (28/11/2026) icone del gioco al posto delle emoji nei titoli delle sezioni
  const ICONE_SEZIONI = { residenziali: iconaResidenziali, beni: iconaBeniCulturali, diplomazia: iconaDiplomazia };
  const buildingCategories = cfg.categorie.map((c) => ({ title: t(c.titolo, uiLang, c.valuta ? t(c.valuta, uiLang) : ""), ids: c.ids, icona: ICONE_SEZIONI[c.icona] }));

  return (
    <div className="h-full min-h-0 flex flex-col font-sans">
      <Pillole baseline={baseline} buildings={buildings} cfg={cfg} costiValuta={costiValuta} displaySteps={displaySteps} hasImportedCity={hasImportedCity} importMessage={importMessage} isSolving={isSolving} maxArea={maxArea} obstacleArea={obstacleArea} saldoValuta={saldoValuta} produzione5h={produzione5h} stats={stats} status={status} timedOutRef={timedOutRef} totalArea={totalArea} totalDiplomazia={totalDiplomazia} totalPopProvided={totalPopProvided} totalPopRequired={totalPopRequired} nonPiazzati={nonPiazzati} uiLang={uiLang} onPartenza={cfg.partenzaConsigliata && !partenzaAperta ? () => setPartenzaAperta(true) : undefined} />

      {/* Layout affiancato (colonna edifici + planner) da 'sm' in su.
          h-full/min-h-0 propagano il vincolo di altezza REALE di App.tsx
          (main/section/wrapper tab resi min-h-0+overflow-hidden SOLO sulla
          tab Pirati, vedi App.tsx) fino a qui: senza, gridWrapperRef sotto
          non avrebbe un'altezza affidabile da misurare (si adatterebbe al
          proprio contenuto, la griglia stessa → dipendenza circolare).
          ⚠️ overflow-y-auto SEMPRE attivo, MAI sm:overflow-hidden (rimosso,
          agosto 2026, bug segnalato dall'utente): il breakpoint 'sm' (640px)
          guarda solo la LARGHEZZA, ma un telefono in landscape la supera
          facilmente pur avendo un'altezza reale molto ridotta (es. 915×412)
          — attivava il layout "desktop" a due colonne, pensato per schermi
          con altezza adeguata dove il contenuto si adatta internamente
          (ResizeObserver + min-h-0), disattivando lo scroll: su landscape
          mobile il contenuto in eccesso (parte della lista edifici, o il
          planner) restava tagliato fuori, IRRAGGIUNGIBILE (nessun modo di
          vederlo). Con overflow-y-auto sempre attivo, su schermi realmente
          grandi (desktop/tablet) lo scroll semplicemente non scatta mai
          (il contenuto ci sta già tutto in altezza) — nessuna regressione
          lì, e su mobile landscape resta sempre disponibile come rete di
          sicurezza. */}
      <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-[minmax(0,446px)_1fr] gap-2 pt-1 overflow-y-auto">
        {/* Colonna destra: il planner, cioè la griglia di piazzamento.
            h-full/min-h-0 sm:only: sotto 'sm' (stack verticale) il planner
            occupa l'altezza naturale del contenuto, come la colonna edifici
            sopra di lui — il vincolo rigido vale solo nel layout affiancato.
            flex flex-col: SENZA, questo div non è un flex container, quindi
            gridWrapperRef (primo figlio, sm:h-full) occupava TUTTA l'altezza
            disponibile lasciando zero spazio per gli elementi sotto (hint
            editMode, guida import) — finivano fuori dall'area visibile,
            tagliati dall'overflow-hidden ereditato dalla catena main/section
            (bug segnalato dall'utente: "non lo vedo, è sparito"). Con
            flex-col, gridWrapperRef diventa sm:flex-1 (si adatta allo spazio
            REALMENTE residuo dopo hint/guida, che restano shrink-0) invece
            di sm:h-full fisso. */}
        <div className="order-2 min-w-0 flex flex-col sm:h-full sm:min-h-0">
          {/* (30/11/2026) partenza consigliata: al posto delle mappe finché è aperta */}
          {partenzaAperta && <PartenzaConsigliata cfg={cfg} uiLang={uiLang} onChiudi={() => setPartenzaAperta(false)} />}
          <div className={partenzaAperta ? "hidden" : "contents"}>
          {/* (26/11/2026, Mughal) con il confronto: attuale | freccia (+ riepilogo su schermi
              larghi) | nuova, sempre affiancate; sugli schermi più stretti il riepilogo va sotto.
              Senza confronto, "contents" lascia il layout di prima */}
          <div className={confronto ? "flex w-full flex-col gap-2 sm:flex-1 sm:min-h-0" : "contents"}>
          <div className={confronto ? "flex w-full flex-row gap-2 flex-1 min-h-0" : "contents"}>
          {confronto && (
            <MappaSolaLettura righe={confronto.righe} colonne={confronto.colonne} maschera={confronto.maschera}
              ostacoli={baseline.obstacles} piazzamenti={baseline.placements} stato={confronto.statoPrima}
              staccati={confronto.staccatiPrima} ostacoliTolti={confronto.ostacoliTolti}
              edificio={(id) => (id === ID_MUNICIPIO ? MUNICIPIO : INITIAL_BUILDINGS.find((b) => b.id === id))}
              titolo={t("confrontoAttuale", uiLang) as string} uiLang={uiLang} />
          )}
          {confronto && !daRicalcolare && (
            <div className="flex shrink-0 flex-col items-center justify-center gap-2 lg:w-[190px]">
              <FrecciaConfronto />
              <div className="hidden w-full lg:flex lg:justify-center"><RiepilogoConfronto d={confronto.riepilogo} valuta={cfg.valuta ? t(cfg.valuta.etichetta, uiLang) as string : ""} uiLang={uiLang} /></div>
            </div>
          )}
          <div className={confronto ? (daRicalcolare ? "hidden" : "flex min-h-0 min-w-0 flex-1 flex-col") : "contents"}>
          {confronto && <div className="mb-1 text-center text-[11px] font-bold uppercase tracking-wide text-violet-200">{t("confrontoNuova", uiLang)}</div>}
          <MappaPlanner ALLOWED_BLOCK_SET={ALLOWED_BLOCK_SET} MUNICIPIO={MUNICIPIO} addExpansion={addExpansion} buildings={buildings} canEditGrid={canEditGrid} canMovePlacementTo={canMovePlacementTo} canSwapPlacements={canSwapPlacements} cancelDrag={cancelDrag} candidateExpansionBlocks={candidateExpansionBlocks} statoConfronto={confronto?.statoDopo ?? null} dragTargetCell={dragTargetCell} draggedPlacement={draggedPlacement} editMode={editMode} finishDrag={finishDrag} gridCols={gridCols} gridContainerRef={gridContainerRef} gridMask={gridMask} gridRows={gridRows} gridWrapperRef={gridWrapperRef} gridWrapperSize={gridWrapperSize} handlePlacementPointerDown={handlePlacementPointerDown} handlePlacementPointerMove={handlePlacementPointerMove} hasImportedCity={hasImportedCity} importedExpansions={importedExpansions} importedObstacleCells={importedObstacleCells} isSolving={isSolving} mappaFissa={mappaFissa} minDisplayBlockCol={minDisplayBlockCol} minDisplayBlockRow={minDisplayBlockRow} minUnlockedBlockCol={minUnlockedBlockCol} minUnlockedBlockRow={minUnlockedBlockRow} municipioBlockKeys={municipioBlockKeys} nonRemovableExpansionKeys={nonRemovableExpansionKeys} obstacles={obstacles} placements={placements} removableExpansionKeys={removableExpansionKeys} removeExpansion={removeExpansion} removeObstacle={removeObstacle} removePlacement={removePlacement} rimettiOstacolo={rimettiOstacolo} scollegati={scollegati} suppressClickAfterDragRef={suppressClickAfterDragRef} toggleObstacle={toggleObstacle} uiLang={uiLang} unlockedBlocks={unlockedBlocks} />
          </div>
          </div>
          {confronto && !daRicalcolare && <div className="flex justify-center lg:hidden"><RiepilogoConfronto d={confronto.riepilogo} valuta={cfg.valuta ? t(cfg.valuta.etichetta, uiLang) as string : ""} uiLang={uiLang} /></div>}
          </div>

          <GuidaImport cfg={cfg} editMode={editMode} hasImportedCity={hasImportedCity} uiLang={uiLang} />
          </div>
        </div>

        {/* Colonna sinistra: elenco edifici, per categoria, in stile FoE Optimizer
            (bordi sottili border-slate-700/60, meno padding, font più piccolo).
            ⚠️ sm:h-full sm:min-h-0 sm:overflow-y-auto (agosto 2026, bug
            segnalato dall'utente: "in desktop con finestra bassa gli ultimi
            edifici sono sempre nascosti, niente scrollbar"): nel layout
            affiancato la colonna planner (order-2, sopra) ha sm:h-full
            sm:min-h-0 — si ridimensiona internamente entro l'altezza della
            riga del grid, che è vincolata dall'altezza REALE propagata da
            App.tsx. La colonna edifici invece cresceva col proprio
            contenuto naturale (nessun vincolo di altezza): in una riga di
            CSS Grid, quando l'altra colonna FISSA l'altezza della traccia,
            una colonna senza il proprio overflow interno viene clippata
            SILENZIOSAMENTE dal grid (nessuno scroll visibile) invece di far
            scrollare il genitore — lo scroll-y del contenitore esterno
            (overflow-y-auto) non basta, serve un overflow dedicato su
            QUESTA colonna. Con sm:h-full sm:min-h-0 sm:overflow-y-auto,
            la colonna edifici ha ora il proprio scroll interno indipendente
            dal planner, esattamente come già ce l'ha il planner stesso.
            Sotto 'sm' (mobile stack verticale) resta invariato: nessun
            vincolo di altezza, cresce col contenuto come sempre — lì lo
            scroll è già gestito dal contenitore esterno. */}
        <div className="order-1 min-w-0 mt-1 sm:mt-0 sm:flex sm:h-full sm:min-h-0 sm:flex-col">
          {/* (25/11/2026) Tentativi dell'ottimizzatore: uno per numero di strade, clic = sulla mappa */}
          {/* (28/11/2026) Tentativi della diplomazia: uno per numero di Haveli e Shanti tolti
              (solo quelli che non si possono fare togliendo meno), clic = sulla mappa */}
          <SoluzioniDiplomazia applicaDiplomazia={applicaDiplomazia} buildings={buildings} cfg={cfg} modoOtt={modoOtt} ottimizzando={ottimizzando} partenzaDipl={partenzaDipl} puoRiprendereDipl={puoRiprendereDipl} sceltoDipl={sceltoDipl} secondiOtt={secondiOtt} sogliaDipl={sogliaDipl} tentativiDipl={tentativiDipl} uiLang={uiLang} />
          {/* (04/12/2026) Ultima missione: una soluzione per numero di Chahar bagh */}
          <SoluzioniUltima applicaUltima={applicaUltima} buildings={buildings} cfg={cfg} modoOtt={modoOtt} ottimizzando={ottimizzando} secondiOtt={secondiOtt} ultima={ultima} uiLang={uiLang} />
          <SoluzioniProduzione applicaTentativo={applicaTentativo} baseline={baseline} buildings={buildings} cfg={cfg} costiValuta={costiValuta} modoOtt={modoOtt} ottimizzando={ottimizzando} partenzaOtt={partenzaOtt} puoContinuare={puoContinuare} saldoValuta={saldoValuta} secondiOtt={secondiOtt} tentativi={tentativi} tentativoScelto={tentativoScelto} uiLang={uiLang} />
          <Legenda buildingCategories={buildingCategories} buildings={buildings} tenuto={tenuto} cambiaTenuto={cambiaTenuto} escluso={escluso} cambiaEscluso={cambiaEscluso} canEditGrid={canEditGrid} cfg={cfg} costiValuta={costiValuta} hasStatsWarning={hasStatsWarning} isSolving={isSolving} maxArea={maxArea} sbloccato={sbloccato} totalArea={totalArea} uiLang={uiLang} updateCount={updateCount} />
        </div>
      </div>
    </div>
  );
});

export default PlannerInsediamento;

/** (28/11/2026) Da chiamare prima di montare il planner (App.tsx): scarica il catalogo degli
 *  edifici degli insediamenti (public/data/insediamenti.json). Lancia se non si scarica. */
export const prepara = caricaCatalogo;
