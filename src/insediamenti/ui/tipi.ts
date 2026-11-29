// ─────────────────────────────────────────────────────────────────────────────
//  insediamenti/ui/tipi.ts — tipi dell'handle del planner (28/11/2026)
//
//  Tolti da PlannerInsediamento.tsx, che li riesporta (App.tsx li importa da lì): hook/useImport.ts
//  li usa, e importarli dal componente faceva un ciclo PlannerInsediamento → useImport →
//  PlannerInsediamento (madge, check-all.bat).
// ─────────────────────────────────────────────────────────────────────────────

import type { Baseline, BuildingType, Placement } from "../griglia";
import type { StatoSblocchi } from "../importa/sblocchi";
import type { SolvedSnapshot } from "../disposizione";

/**
 * Handle imperativo esposto a App.tsx: la bacchetta magica dell'header
 * globale (handleWandClick) è l'UNICO pulsante bacchetta nell'app — quando
 * l'utente si trova sulla tab Pirati, invece di creare un profilo città/
 * inventario, importa direttamente nel planner qui sotto tramite questo
 * metodo (niente pulsante/icona duplicati dentro PlannerInsediamento stesso).
 */
export type PlannerInsediamentoHandle = {
  /** Importa un payload cultural_outpost dal testo (già letto dagli appunti
   *  dal chiamante). Restituisce l'esito per il messaggio da mostrare
   *  all'utente, sullo stesso modello di runImport/importMessage interni. */
  importFromClipboardText: (rawText: string, opz?: OpzioniImport) => { kind: "success" | "error"; text: string };
  /** (25/11/2026) Ci sono modifiche fatte a mano dopo l'ultimo import (o dalla partenza)?
   *  Il ponte importa da solo solo se no; altrimenti chiede con un avviso. */
  haModifiche: () => boolean;
  /** (25/11/2026) Mondo (server) dell'insediamento mostrato: quello dell'ultimo import, null
   *  prima di un import (Reset svuota il planner ma resta di quel mondo). Un planner per mondo: App fotografa lo stato prima di
   *  passare a un altro mondo e lo rimette tornando indietro. */
  mondo: () => string | null;
  /** Sta risolvendo: niente cambio di mondo finché non finisce. */
  occupato: () => boolean;
  fotografia: () => FotoPlanner;
  ripristina: (f: FotoPlanner) => void;
  /** (28/11/2026) Il planner mostra un insediamento importato (dal gioco), non quello vuoto? */
  importato: () => boolean;
  /** (28/11/2026) Insediamento vuoto del mondo `mondo`: nel gioco quel mondo non ha (più) un
   *  insediamento di questo tipo (mai fondato o abbandonato). Come Reset senza dati del gioco,
   *  con sblocchi, saldo e prezzi di partenza. (29/11/2026) `null`: nessun insediamento (città
   *  visitata o nessuna città); le caselle degli sblocchi allora non si salvano. */
  vuoto: (mondo: string | null) => void;
};

/** (29/11/2026) Import dall'insediamento salvato di una città da un file (città completa). */
export type OpzioniImport = {
  /** chiave del planner al posto del mondo del pacchetto ("file:<id città>") */
  chiave?: string;
  /** sblocchi solo in questo planner: quelli salvati del mondo non si leggono né si scrivono */
  soloSessione?: boolean;
};

/** Stato completo del planner di un mondo (in memoria, finché la pagina resta aperta). */
export type FotoPlanner = {
  mondo: string | null;
  buildings: BuildingType[];
  saldoValuta: number | null;
  costiValuta: Record<string, number>;
  sblocchi: { mondo: string | null; stato: StatoSblocchi };
  placements: Placement[];
  obstacles: Set<string>;
  expansions: Set<string>;
  importedExpansions: Set<string>;
  importedObstacleCells: Set<string>;
  baseline: Baseline;
  hasImportedCity: boolean;
  lastSolved: SolvedSnapshot;
  stats: { steps: number; time: number } | null;
  /** Modifiche a mano rispetto all'ultimo import al momento della foto. */
  modificato: boolean;
};
