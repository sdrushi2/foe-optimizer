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
//  Il gioco dice che l'insediamento non c'è (abbandonato) → lo slot si cancella; il gioco non
//  l'ha ancora letto (avviso "outpost") → resta quello di prima.
// ─────────────────────────────────────────────────────────────────────────────

import { improntaInsediamento } from "./ponte";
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
  return { ...ins, server, testo: JSON.stringify({ server: s.server, resources: s.resources, pirateOutpost: s.pirateOutpost }) };
}

/** Aggiorna l'insediamento della città da un pacchetto del gioco (bacchetta o estensione).
 *  Scrive solo se è cambiato. */
export function salvaInsediamentoCitta(pid: string, d: unknown): void {
  const o = (d ?? {}) as Record<string, unknown>;
  const ins = improntaInsediamento(o);
  if (!ins) {
    // nel gioco non c'è (il gioco l'ha detto: niente avviso "outpost"); non ancora letto: resta
    const warn = o.warn;
    if (!(Array.isArray(warn) && warn.includes("outpost"))) clearStoredJson(chiave(pid));
    return;
  }
  if (insediamentoCitta(pid)?.impronta === ins.impronta) return;
  const r = o.resources && typeof o.resources === "object" && !Array.isArray(o.resources) ? o.resources : undefined;
  writeStoredJson(chiave(pid), { v: 1, server: o.server, resources: r, pirateOutpost: o.pirateOutpost, ts: Date.now() } satisfies Slot);
}
