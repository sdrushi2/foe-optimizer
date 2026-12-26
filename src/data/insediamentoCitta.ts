// ─────────────────────────────────────────────────────────────────────────────
//  data/insediamentoCitta.ts — Insediamento salvato con la città (29/11/2026)
//
//  Ogni città ha il suo insediamento (uno per città, una città per mondo). Finora viveva
//  solo nel planner (in memoria) e nella copia dell'estensione: non finiva né nel file della
//  città completa né nel backup. Ora è uno slot della città (`insediamento`, compresso come
//  gli altri, utils/storage.ts), scritto:
//  - a ogni import di una tua città (bacchetta, estensione: handleImportAll);
//  - a ogni pacchetto di una tua città che arriva dall'estensione (anche se la città non si
//    reimporta: l'impronta della città non guarda l'insediamento).
//  Contenuto: il blocco `pirateOutpost` del gioco (aree, edifici, sblocchi), il mondo e le
//  risorse (saldo di rupie, dobloni…), cioè quello che il planner legge da un pacchetto.
//  Pacchetto senza insediamento (statoInsediamento): finito o abbandonato → lo slot si cancella;
//  non ancora riaperto dopo una ricarica del gioco → resta quello di prima.
// ─────────────────────────────────────────────────────────────────────────────

import { improntaInsediamento, insediamentoFinito } from "./ponte";
import { clearStoredJson, profileStorageKey, readStoredJson, writeStoredJson } from "../utils/storage";

/** Insediamento salvato di una città, pronto per il planner. */
export interface InsediamentoSalvato {
  /** civiltà dal municipio ("Mughals", "Pirates"…) */
  fazione: string;
  impronta: string;
  /** mondo del gioco (it6, zz1…), o null */
  server: string | null;
  /** testo da passare al planner (importFromClipboardText) */
  testo: string;
  /** (22/12/2026) quando è stato letto l'ultima volta nel gioco (ms), o null */
  ts: number | null;
}

/** (22/12/2026) Cosa dice un pacchetto del gioco sull'insediamento `fazione` ("Vikings"…):
 *  - "letto": il pacchetto contiene un insediamento;
 *  - "finito": le sue risorse sono tutte a zero (anche se l'helper ne ha ancora la mappa);
 *  - "ignoto": non lo contiene ma le risorse ci sono ancora (non riaperto dopo una ricarica del
 *    gioco), o non si può sapere (risorse non arrivate, civiltà sconosciuta).
 *  Prima "mappa presente ma vuota" valeva "non c'è": FoE Helper la crea vuota a ogni avvio
 *  (CityMap.CulturalOutpost), quindi un F5 nel gioco cancellava l'insediamento salvato. */
export function statoInsediamento(d: unknown, fazione: string | null | undefined): "letto" | "finito" | "ignoto" {
  if (improntaInsediamento(d)) return "letto";
  const r = (d as { resources?: unknown } | null | undefined)?.resources;
  return insediamentoFinito(r, fazione) ? "finito" : "ignoto";
}

interface Slot { v: 1; server?: unknown; resources?: unknown; pirateOutpost?: unknown; ts?: unknown }

const chiave = (pid: string) => profileStorageKey(pid, "insediamento");

/** L'insediamento salvato della città, o null (nessuno, o slot illeggibile). */
export function insediamentoCitta(pid: string): InsediamentoSalvato | null {
  const s = readStoredJson<Slot | null>(chiave(pid), null);
  if (!s || typeof s !== "object") return null;
  const ins = improntaInsediamento(s);
  if (!ins) return null;
  const server = typeof s.server === "string" ? s.server : null;
  return { ...ins, server, testo: JSON.stringify({ server: s.server, resources: s.resources, pirateOutpost: s.pirateOutpost }), ts: typeof s.ts === "number" ? s.ts : null };
}

/** Aggiorna l'insediamento della città da un pacchetto del gioco (bacchetta o estensione).
 *  Scrive solo se è cambiato, o se l'ultima lettura (`ts`) è più recente di oltre un minuto.
 *  (26/12/2026) Un pacchetto letto prima di quello salvato (copia dell'estensione dopo un backup o
 *  una bacchetta più recenti) non tocca nulla. false = memoria del browser piena. */
export function salvaInsediamentoCitta(pid: string, d: unknown, ts: number = Date.now()): boolean {
  const o = (d ?? {}) as Record<string, unknown>;
  const ins = improntaInsediamento(o);
  const prima = insediamentoCitta(pid);
  if (prima?.ts && ts < prima.ts) return true;
  if (!ins) {
    if (prima && statoInsediamento(o, prima.fazione) === "finito") clearStoredJson(chiave(pid));
    return true;
  }
  if (prima?.impronta === ins.impronta && ts - (prima.ts ?? 0) < 60_000) return true;
  const r = o.resources && typeof o.resources === "object" && !Array.isArray(o.resources) ? o.resources : undefined;
  return writeStoredJson(chiave(pid), { v: 1, server: o.server, resources: r, pirateOutpost: o.pirateOutpost, ts } satisfies Slot);
}
