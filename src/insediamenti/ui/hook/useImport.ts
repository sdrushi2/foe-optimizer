// Import dal gioco (bacchetta, JSON, ponte), handle per App.tsx, Annulla e Reset (28/11/2026, tolti da PlannerInsediamento.tsx)
import { type Baseline, type Placement, blockKey, cellKey, storageCell, type BuildingType, type EditMode } from "../../griglia";
import type { SolvedSnapshot } from "../../disposizione";
import { type StatoSblocchi, caricaSblocchi, leggiSblocchi, salvaSblocchi, statoDopoImport } from "../../importa/sblocchi";
import { type UiLang, t } from "../../../data/ui-strings";
import type { ConfigInsediamento } from "../../registro";
import { type Dispatch, type ForwardedRef, type RefObject, type SetStateAction, useEffect, useImperativeHandle, useRef } from "react";
import type { FotoPlanner, OpzioniImport, PlannerInsediamentoHandle } from "../tipi";
import { ImportCulturalOutpostFailure, importCulturalOutpostPayload } from "../../importa/importaInsediamento";
import { improntaInsediamento, pacchettiPonte } from "../../../data/ponte";
import { isLegacyBookmarkletPayload, readPayloadDiagnostics, validateBookmarkletPirateOutpostData } from "../../../data/bookmarklet";


export interface DipendenzeImport {
  isSolving: boolean;
  uiLang: UiLang;
  setImportMessage: Dispatch<SetStateAction<{ kind: "success" | "error"; text: string; } | null>>;
  cfg: ConfigInsediamento;
  buildings: BuildingType[];
  MUNICIPIO: BuildingType;
  MUNICIPIO_INITIAL_PLACEMENT: Placement;
  setBuildings: Dispatch<SetStateAction<BuildingType[]>>;
  setExpansions: Dispatch<SetStateAction<Set<string>>>;
  setObstacles: Dispatch<SetStateAction<Set<string>>>;
  setPlacements: Dispatch<SetStateAction<Placement[]>>;
  setStatus: Dispatch<SetStateAction<"success" | "idle" | "solving" | "interrupted">>;
  setStats: Dispatch<SetStateAction<{ steps: number; time: number; } | null>>;
  setEditMode: Dispatch<SetStateAction<EditMode>>;
  setImportedExpansions: Dispatch<SetStateAction<Set<string>>>;
  setImportedObstacleCells: Dispatch<SetStateAction<Set<string>>>;
  setBaseline: Dispatch<SetStateAction<Baseline>>;
  lastSolvedRef: RefObject<SolvedSnapshot>;
  setHasImportedCity: Dispatch<SetStateAction<boolean>>;
  azzeraOttimizzatori: () => void;
  setMondo: Dispatch<SetStateAction<string | null>>;
  setSaldoValuta: Dispatch<SetStateAction<number | null>>;
  INITIAL_BUILDINGS: BuildingType[];
  setCostiValuta: Dispatch<SetStateAction<Record<string, number>>>;
  setSblocchi: Dispatch<SetStateAction<{ mondo: string | null; stato: StatoSblocchi; }>>;
  ref: ForwardedRef<PlannerInsediamentoHandle>;
  hasChangesFromBaseline: boolean;
  mondo: string | null;
  ottimizzando: boolean;
  saldoValuta: number | null;
  costiValuta: Record<string, number>;
  sblocchi: { mondo: string | null; stato: StatoSblocchi; };
  placements: Placement[];
  obstacles: Set<string>;
  expansions: Set<string>;
  importedExpansions: Set<string>;
  importedObstacleCells: Set<string>;
  baseline: Baseline;
  hasImportedCity: boolean;
  stats: { steps: number; time: number; } | null;
  importMessage: { kind: "success" | "error"; text: string; } | null;
  INITIAL_PLACEMENTS: Placement[];
}

export function useImport({ isSolving, uiLang, setImportMessage, cfg, buildings, MUNICIPIO, MUNICIPIO_INITIAL_PLACEMENT, setBuildings, setExpansions, setObstacles, setPlacements, setStatus, setStats, setEditMode, setImportedExpansions, setImportedObstacleCells, setBaseline, lastSolvedRef, setHasImportedCity, azzeraOttimizzatori, setMondo, setSaldoValuta, INITIAL_BUILDINGS, setCostiValuta, setSblocchi, ref, hasChangesFromBaseline, mondo, ottimizzando, saldoValuta, costiValuta, sblocchi, placements, obstacles, expansions, importedExpansions, importedObstacleCells, baseline, hasImportedCity, stats, importMessage, INITIAL_PLACEMENTS }: DipendenzeImport) {

  // Import dati: chiamato da App.tsx tramite l'handle imperativo esposto
  // sotto (useImperativeHandle), quando l'utente clicca la bacchetta magica
  // dell'header globale mentre si trova sulla tab Pirati. Non c'è più un
  // pulsante bacchetta dentro PlannerInsediamento stesso — un solo pulsante nell'app,
  // che qui riceve solo il testo già letto dagli appunti dal chiamante.
  const runImport = (rawText: string, opz?: OpzioniImport): { kind: "success" | "error"; text: string } => {
    // Guard critico: runImport è raggiungibile dalla bacchetta magica nell'header
    // globale (App.tsx), che non sa nulla dello stato isSolving interno a questo
    // componente. Senza questo controllo, un import durante una ricerca in corso
    // sovrascriverebbe buildings/placements/obstacles mentre solve() sta ancora
    // lavorando su uno snapshot precedente catturato nella sua closure — al termine
    // della ricerca, il risultato (calcolato su dati ormai superati) sovrascriverebbe
    // di nuovo lo stato, vanificando l'import appena fatto in modo silenzioso.
    if (isSolving) {
      const message = { kind: "error" as const, text: t("piratiImportBlockedWhileSolving", uiLang) };
      setImportMessage(message);
      return message;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawText);
    } catch {
      const message = { kind: "error" as const, text: t("piratiImportInvalidJson", uiLang) };
      setImportMessage(message);
      return message;
    }

    // Dal bookmarklet v4 in poi il payload negli appunti è SEMPRE quello unificato
    // città/inventario (BookmarkletData): i dati Pirati, quando presenti, sono
    // annidati in payload.pirateOutpost (vedi commento v4 in bookmarklet.ts — prima
    // catturava SOLO l'uno o l'altro con un `return` anticipato, rompendo l'import
    // città quando ci si trovava sull'Insediamento). Estraiamo quel blocco prima di
    // validarlo come BookmarkletPirateOutpostData.
    const isObjectPayload = !!payload && typeof payload === "object" && !Array.isArray(payload);
    const pirateOutpostPayload = isObjectPayload
      ? (payload as Record<string, unknown>).pirateOutpost
      : undefined;

    if (!validateBookmarkletPirateOutpostData(pirateOutpostPayload)) {
      // Tre casi distinti, nell'ordine in cui vanno controllati:
      // 1. Bacchetta PRECEDENTE alla v4 (`_v` assente o < CURRENT_BOOKMARKLET_VERSION,
      //    vedi isLegacyBookmarkletPayload): v3 "pura" (payload città senza alcun
      //    supporto Pirati) o v3.1 cliccata sull'Insediamento ({areas, entities} in
      //    cima, senza `_v`). Non avrà mai pirateOutpost: l'unica azione utile è
      //    ricreare la bacchetta.
      // 2. Payload v4+ senza pirateOutpost: l'Insediamento non è ancora in memoria in
      //    questa sessione di gioco, o la bacchetta è stata usata in visita da un altro
      //    giocatore (V, pirateOutpost mai catturato in quel caso). Non è "bacchetta
      //    vecchia": dirlo sarebbe fuorviante, l'azione giusta è visitare il proprio
      //    Insediamento e riprovare.
      // 3. pirateOutpost presente ma malformato, o JSON che non è un oggetto — generico.
      // ⚠️ Il caso 1 si riconosce da `_v`, non dalla forma: dalla v4 OGNI payload è un
      // payload città, e il vecchio controllo solo-forma dava "bacchetta vecchia" anche
      // nei casi 2 e 3, e "visita l'Insediamento" alla v3.1 (bug corretto settembre 2026).
      const text = isLegacyBookmarkletPayload(payload)
        ? t("piratiImportOutdatedBookmarklet", uiLang)
        : isObjectPayload && pirateOutpostPayload === undefined
          ? (() => {
              // v5: lo script segnala 'outpost' quando l'helper non espone
              // proprio l'oggetto dell'Insediamento (struttura cambiata dopo un
              // suo aggiornamento): "visitalo" non servirebbe a nulla.
              const diag = readPayloadDiagnostics(payload);
              if (diag.warnings.includes("outpost")) {
                const helper = [diag.helperName, diag.helperVersion].filter(Boolean).join(" ") || "?";
                return t(cfg.testi.helperNonSupportato, uiLang, helper);
              }
              return t(cfg.testi.visitaPrima, uiLang);
            })()
          : t("piratiImportInvalidStructure", uiLang);
      const message = { kind: "error" as const, text };
      setImportMessage(message);
      return message;
    }

    const known = new Map<string, string>();
    buildings.forEach((building) => {
      if (building.cityentityId) known.set(building.cityentityId, building.id);
    });

    let result;
    try {
      result = importCulturalOutpostPayload(pirateOutpostPayload, known, cfg.importa);
    } catch (error) {
      let text: string;
      if (error instanceof ImportCulturalOutpostFailure) {
        // NO_AREAS in pratica significa quasi sempre "non hai mai visitato
        // l'Insediamento in questa sessione": CityMap.CulturalOutpost può esistere
        // come oggetto (bookmarklet.ts lo cattura comunque, vedi commento v4) ma con
        // `areas: []` finché non lo si apre almeno una volta — un Insediamento
        // davvero visitato ha sempre almeno i 5 blocchi base sbloccati. Stesso
        // messaggio del caso "pirateOutpost assente del tutto" (validazione sopra),
        // invece del generico "il payload non contiene aree sbloccate".
        text = error.detail.code === "OUTDATED_BOOKMARKLET"
          ? t("piratiImportOutdatedBookmarklet", uiLang)
          : error.detail.code === "NO_AREAS"
            ? t(cfg.testi.visitaPrima, uiLang)
            : error.detail.code === "UNSUPPORTED_FACTION"
              ? t("piratiImportUnsupportedFaction", uiLang, error.detail.faction)
              : t(cfg.testi.nessunMunicipio, uiLang);
      } else {
        text = t("piratiImportUnknownError", uiLang);
      }
      const message = { kind: "error" as const, text };
      setImportMessage(message);
      return message;
    }

    // Espansioni: unione dei blocchi extra trovati (i 5 di base sono sempre impliciti).
    const nextExpansions = new Set<string>(result.expansionBlocks.map((b) => blockKey(b.row, b.col)));

    // Ostacoli: celle segnalate dagli Impediment.
    const nextObstacles = new Set<string>(result.obstacleCells.map((c) => cellKey(storageCell(c.row, c.col))));

    // Municipio: usa la posizione reale se presente nel payload, altrimenti quella di default.
    const townhallPlacement: Placement = result.townhall
      ? { buildingId: MUNICIPIO.id, row: result.townhall.row, col: result.townhall.col, w: MUNICIPIO.width, h: MUNICIPIO.height }
      : MUNICIPIO_INITIAL_PLACEMENT;

    // Edifici riconosciuti: un placement per istanza + conteggio per tipo.
    const counts = new Map<string, number>();
    const nextBuildingPlacements: Placement[] = result.buildings.map((b) => {
      const buildingId = known.get(b.cityentityId)!;
      counts.set(buildingId, (counts.get(buildingId) ?? 0) + 1);
      const type = buildings.find((building) => building.id === buildingId)!;
      return { buildingId, row: b.row, col: b.col, w: type.width, h: type.height };
    });

    // I nomi restano sempre quelli hardcodati in INITIAL_BUILDINGS/buildings: l'import
    // aggiorna solo i conteggi, non prova più a risolvere il nome reale dal gioco
    // (funzionalità rimossa su richiesta esplicita dell'utente per semplicità).
    const nextBuildings = buildings.map((building) => ({
      ...building,
      count: counts.get(building.id) ?? 0,
    }));
    const nextPlacements = [townhallPlacement, ...nextBuildingPlacements];

    setBuildings(nextBuildings);
    setExpansions(nextExpansions);
    setObstacles(nextObstacles);
    setPlacements(nextPlacements);
    setStatus("success");
    // Le statistiche dell'eventuale ricerca precedente si riferivano a un'altra
    // città: azzerate insieme al resto, la pillola passi/tempo sparisce finché
    // non viene lanciata una nuova ricerca su questi dati.
    setStats(null);
    // La griglia cambia completamente forma con l'import: se l'utente era in
    // "Aggiungi/Rimuovi EXP" quelle modalità non hanno più senso sui blocchi
    // appena importati. Stesso ritorno a 'obstacle' che fanno addExpansion e
    // removeExpansion al termine.
    setEditMode("obstacle");
    // Tutte le espansioni dopo un import sono considerate "reali" (sbloccate in game):
    // non devono poter essere rimosse con "Rimuovi EXP", altrimenti il tool andrebbe
    // fuori sincro con lo stato vero della città.
    setImportedExpansions(nextExpansions);
    // Registro permanente: non viene mai toccato da add/removeExpansion, così l'anteprima
    // ostacoli nei blocchi candidati resta corretta anche dopo sblocca+richiudi.
    setImportedObstacleCells(nextObstacles);

    // Il Reset deve tornare qui, non allo stato vuoto di partenza: da questo momento
    // "posizione iniziale" significa "subito dopo questo import".
    setBaseline({
      buildings: nextBuildings,
      placements: nextPlacements,
      obstacles: nextObstacles,
      expansions: nextExpansions,
      importedExpansions: nextExpansions,
      importedObstacleCells: nextObstacles,
    });
    // Un import riuscito è "risolto" per definizione (rispecchia la città
    // reale del giocatore): diventa subito l'ultima soluzione valida, così
    // anche un primissimo Risolvi fallito (prima di qualsiasi successo del
    // solver in questa sessione) ha comunque un posto coerente dove tornare,
    // invece di lasciare lo stato "failed" senza alcun ripristino possibile.
    lastSolvedRef.current = { buildings: nextBuildings.map((b) => ({ ...b })), placements: nextPlacements };
    setHasImportedCity(true);
    azzeraOttimizzatori();
    {
      const server = (payload as { server?: unknown }).server;
      const m = typeof server === "string" && /^[a-z]{2,4}[0-9]{1,3}$/.test(server) ? server : null;
      // (29/11/2026) `opz.chiave`: il planner è di quella città (città da un file), non del mondo
      setMondo(opz?.chiave ?? m);
      // (28/11/2026) per Reset: si riparte da qui se il ponte non ha l'insediamento
      ultimoImportRef.current = { testo: rawText, mondo: opz?.chiave ?? m, opz };
    }
    // valuta dell'insediamento: saldo dalle risorse della città, prezzi dalle definizioni del gioco
    if (cfg.valuta) {
      const v = cfg.valuta;
      const p = payload as { resources?: Record<string, unknown>; CityEntities?: Record<string, { requirements?: { cost?: { resources?: Record<string, unknown> } } }> };
      const saldo = p.resources?.[v.risorsa];
      setSaldoValuta(typeof saldo === "number" ? saldo : null);
      const costi: Record<string, number> = Object.fromEntries(INITIAL_BUILDINGS.filter((b) => b.currency?.cost).map((b) => [b.id, b.currency!.cost!]));
      for (const b of INITIAL_BUILDINGS) {
        const c = b.cityentityId ? p.CityEntities?.[b.cityentityId]?.requirements?.cost?.resources?.[v.risorsa] : undefined;
        if (typeof c === "number") costi[b.id] = c;
      }
      setCostiValuta(costi);
    }
    // sblocchi: dagli advancements del gioco se la bacchetta/il ponte li hanno portati,
    // altrimenti le caselle salvate; in ogni caso sbloccato ciò che è già sulla mappa
    if (cfg.sblocchi) {
      const p = payload as { server?: unknown };
      const mondo = typeof p.server === "string" && /^[a-z]{2,4}[0-9]{1,3}$/.test(p.server) ? p.server : null;
      const adv = leggiSblocchi((pirateOutpostPayload as { advancements?: unknown }).advancements, cfg.sblocchi.prefisso);
      // (29/11/2026) soloSessione (città da un file, magari di un altro giocatore): gli sblocchi
      // valgono solo nel suo planner, quelli salvati del mondo (i tuoi) non si leggono né si toccano
      const mondoSb = opz?.soloSessione ? null : mondo;
      const stato = statoDopoImport(mondoSb ? caricaSblocchi(cfg.id, mondoSb).stato : null, adv, result.buildings.map((b) => b.cityentityId));
      salvaSblocchi(cfg.id, mondoSb, stato);
      setSblocchi({ mondo: mondoSb, stato });
    }

    // (28/11/2026, utente) niente più "Importati N edifici, N celle ostacolo, N espansioni
    // extra": l'import si vede già sulla mappa. Resta solo l'avviso dei tipi non riconosciuti.
    const ignoti = result.unrecognizedCityentityIds;
    const message = {
      kind: "success" as const,
      text: ignoti.length > 0 ? t("piratiImportUnrecognized", uiLang, ignoti.length, ignoti.join(", ")) : "",
    };
    setImportMessage(ignoti.length > 0 ? message : null);
    return message;
  };

  useImperativeHandle(ref, () => ({
    importFromClipboardText: (rawText: string, opz?: OpzioniImport) => runImport(rawText, opz),
    haModifiche: () => hasChangesFromBaseline,
    mondo: () => mondo,
    occupato: () => isSolving || ottimizzando,
    fotografia: () => ({
      mondo, buildings, saldoValuta, costiValuta, sblocchi, placements, obstacles, expansions,
      importedExpansions, importedObstacleCells, baseline, hasImportedCity, lastSolved: lastSolvedRef.current, stats,
      modificato: hasChangesFromBaseline,
    }),
    ripristina: (f: FotoPlanner) => {
      setMondo(f.mondo);
      setBuildings(f.buildings);
      setSaldoValuta(f.saldoValuta);
      setCostiValuta(f.costiValuta);
      setSblocchi(f.sblocchi);
      setPlacements(f.placements);
      setObstacles(f.obstacles);
      setExpansions(f.expansions);
      setImportedExpansions(f.importedExpansions);
      setImportedObstacleCells(f.importedObstacleCells);
      setBaseline(f.baseline);
      setHasImportedCity(f.hasImportedCity);
      lastSolvedRef.current = f.lastSolved;
      setStats(f.stats);
      setStatus("success");
      setEditMode("obstacle");
      setImportMessage(null);
      azzeraOttimizzatori();
    },
    importato: () => hasImportedCity,
    vuoto: (m: string | null) => {
      azzera();
      setMondo(m);
      // sblocchi salvati solo per un mondo vero (non "file:<id>" di una città da un file)
      const mondoSb = m && /^[a-z]{2,4}[0-9]{1,3}$/.test(m) ? m : null;
      setSaldoValuta(cfg.valuta?.iniziale ?? null);
      setCostiValuta(Object.fromEntries(INITIAL_BUILDINGS.filter((b) => b.currency?.cost).map((b) => [b.id, b.currency!.cost!])));
      // sblocchi da capo (un insediamento nuovo riparte da quelli di partenza); non si salvano:
      // quelli salvati del mondo restano per il prossimo import
      setSblocchi({ mondo: mondoSb, stato: { sbloccati: [] } });
      setImportMessage(null);
    },
  }));

  // Il toast di esito import sparisce da solo dopo qualche secondo, non
  // essendoci più un pannello con un pulsante "Annulla" da cliccare.
  useEffect(() => {
    if (!importMessage) return;
    const timeoutMs = importMessage.kind === "success" ? 5000 : 7000;
    const timer = setTimeout(() => setImportMessage(null), timeoutMs);
    return () => clearTimeout(timer);
  }, [importMessage, setImportMessage]);

  // ── Undo / Reset (2.0: estratti dai pulsanti, chiamati dal nastro) ──────
  const annulla = () => {
            if (isSolving || !hasChangesFromBaseline) return;
            // 'success' e non 'idle': la baseline è già una disposizione valida
            // (vuota o post-import), quindi Risolvi deve restare disabilitato
            // esattamente come subito dopo una soluzione trovata.
            setStatus("success");
            // Torna allo stato "di partenza": lo stato vuoto se non è mai stato fatto
            // un import, altrimenti lo stato subito dopo l'ultimo import riuscito.
            // (ex "Reset", rinominato "Undo" quando è stato introdotto il vero Reset
            // qui sotto, che invece cancella anche i dati importati.)
            // La baseline è "risolta" per definizione (vuota o subito dopo un
            // import): diventa la nuova ultima soluzione valida, così un
            // Risolvi fallito dopo l'Undo torna qui e non a una disposizione
            // precedente all'Undo stesso.
            lastSolvedRef.current = { buildings: baseline.buildings.map((b) => ({ ...b })), placements: baseline.placements.map((p) => ({ ...p })) };
            // La disposizione a schermo non è più il risultato dell'ultima
            // ricerca: le sue statistiche non la descrivono più (vedi `stats`).
            setStats(null);
            setBuildings(baseline.buildings.map((building) => ({ ...building })));
            setPlacements(baseline.placements.map((placement) => ({ ...placement })));
            setObstacles(new Set(baseline.obstacles));
            setExpansions(new Set(baseline.expansions));
            setImportedExpansions(new Set(baseline.importedExpansions));
            setImportedObstacleCells(new Set(baseline.importedObstacleCells));
            // Come import/addExpansion/removeExpansion: le espansioni cambiano, e
            // restare in "Rimuovi EXP" senza più espansioni rimovibili lasciava il
            // pulsante −EXP disabilitato con la modalità ancora attiva (griglia
            // bloccata, "+" e Risolvi disabilitati — bug corretto settembre 2026).
            setEditMode("obstacle");
  };
  /** (28/11/2026) Ultimo import riuscito (testo e mondo): Reset riparte da qui. */
  const ultimoImportRef = useRef<{ testo: string; mondo: string | null; opz?: OpzioniImport } | null>(null);
  /**
   * Reset (28/11/2026, utente): torna alla situazione iniziale, cioè all'insediamento com'è
   * nel gioco. Prima l'ultimo pacchetto del ponte con questo insediamento (stesso mondo; senza
   * mondo l'unico arrivato), poi l'ultimo import (bacchetta o ponte); solo senza nessuno dei
   * due lo scenario vuoto. Come un import: tentativi, saldo, prezzi e sblocchi da capo.
   */
  const reset = () => {
    if (isSolving) return;
    // (28/11/2026) Reset globale: anche gli ottimizzatori (produzione e diplomazia), comprese
    // le soluzioni in pausa
    azzeraOttimizzatori();
    const fazione = /^H_([A-Za-z]+)_Townhall$/.exec(cfg.importa.municipio)?.[1];
    const suoi = fazione ? pacchettiPonte().filter((p) => p.tipo === "mia" && p.leggero && improntaInsediamento(p.leggero)?.fazione === fazione) : [];
    // (29/11/2026) solo quello dello stesso mondo: il planner vuoto di una città visitata (mondo
    // null) non prende più l'unico insediamento arrivato, che è di un'altra città
    const dalPonte = suoi.find((p) => p.server === mondo);
    if (dalPonte && runImport(dalPonte.json).kind === "success") return;
    const u = ultimoImportRef.current;
    if (u && hasImportedCity && u.mondo === mondo && runImport(u.testo, u.opz).kind === "success") return;
    azzera();
  };
  const azzera = () => {
            if (isSolving) return;
            azzeraOttimizzatori();
            ultimoImportRef.current = null;
            // Reset "vero": a differenza di Undo (sopra), riporta SEMPRE allo stato
            // vuoto iniziale, anche se è già stato fatto un import — e azzera anche
            // baseline stessa, così un Undo successivo non riporterebbe più ai dati
            // del vecchio import (comportamento esplicitamente richiesto dall'utente).
            setStatus("success");
            const emptyBaseline: Baseline = {
              buildings: INITIAL_BUILDINGS,
              placements: INITIAL_PLACEMENTS,
              obstacles: new Set(),
              expansions: new Set(),
              importedExpansions: new Set(),
              importedObstacleCells: new Set(),
            };
            setStats(null);
            setBuildings(INITIAL_BUILDINGS.map((building) => ({ ...building })));
            setPlacements(INITIAL_PLACEMENTS.map((placement) => ({ ...placement })));
            setObstacles(new Set());
            setExpansions(new Set());
            setImportedExpansions(new Set());
            setImportedObstacleCells(new Set());
            setBaseline(emptyBaseline);
            setSaldoValuta(cfg.valuta?.iniziale ?? null);
            // Stesso motivo dell'Undo sopra.
            setEditMode("obstacle");
            // Come per un nuovo import: lo stato vuoto è "risolto" per definizione
            // (nessun edificio da piazzare oltre al municipio), diventa la nuova
            // ultima soluzione valida.
            lastSolvedRef.current = { buildings: INITIAL_BUILDINGS.map((b) => ({ ...b })), placements: INITIAL_PLACEMENTS.map((p) => ({ ...p })) };
            setHasImportedCity(false);
  };

  return {
    annulla,
    reset,
  };
}
