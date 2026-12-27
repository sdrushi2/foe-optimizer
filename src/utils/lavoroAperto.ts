// ─────────────────────────────────────────────────────────────────────────────
//  utils/lavoroAperto.ts — Lavoro in corso che una ricarica farebbe perdere
//
//  (27/12/2026) Planner e Insediamenti tengono disposizioni e soluzioni solo in
//  memoria. Finché una scheda del browser ne ha, tiene un Web Lock condiviso:
//  la versione nuova del tool (sw-template.js, registerSW.ts) si attiva solo
//  quando nessuna scheda lo tiene. Chiudendo o ricaricando la pagina il browser
//  lo rilascia da solo.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect } from "react";

/** Nome del lock: lo stesso in sw-template.js. */
export const LOCK_LAVORO = "foe-lavoro";

const aperti = new Set<string>();
let rilascia: (() => void) | null = null;
let chiesto = false;
/** Il browser ha rifiutato il lock: non lo si richiede (riprovando subito il ciclo non finiva più). */
let negato = false;

function aggiorna(): void {
  if (!aperti.size) { rilascia?.(); return; }
  if (chiesto || negato || !navigator.locks) return;
  chiesto = true;
  navigator.locks
    .request(LOCK_LAVORO, { mode: "shared" }, () => (aperti.size ? new Promise<void>(r => { rilascia = r; }) : undefined))
    .catch(() => { negato = true; /* ci si aggiorna subito, come senza Web Locks */ })
    .finally(() => { chiesto = false; rilascia = null; if (aperti.size) aggiorna(); });
}

/** Segna se `chi` (es. "planner") ha lavoro da non perdere. */
export function segnaLavoro(chi: string, aperto: boolean): void {
  if (aperto) aperti.add(chi); else aperti.delete(chi);
  aggiorna();
}

/** Come segnaLavoro, finché il componente è montato. */
export function useLavoroAperto(chi: string, aperto: boolean): void {
  useEffect(() => {
    segnaLavoro(chi, aperto);
    return () => segnaLavoro(chi, false);
  }, [chi, aperto]);
}
