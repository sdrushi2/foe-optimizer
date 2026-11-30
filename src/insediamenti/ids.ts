// ─────────────────────────────────────────────────────────────────────────────
//  insediamenti/ids.ts — gli insediamenti con un planner (30/11/2026)
//
//  Piccolo e senza dipendenze: lo usano App.tsx e il nastro senza caricare il planner (che si
//  scarica alla prima apertura della scheda). La configurazione di ognuno sta in registro.ts.
// ─────────────────────────────────────────────────────────────────────────────

export type IdInsediamento = "pirati" | "mughal" | "polinesia";

/** Insediamenti con un planner, nell'ordine del gioco (come nel nastro, ui/nastri.tsx). */
export const ID_INSEDIAMENTI: readonly IdInsediamento[] = ["mughal", "polinesia", "pirati"];

/** Planner della civiltà del gioco (dal municipio: H_<civiltà>_Townhall), o null se non c'è. */
export function idDaFazione(fazione: string | null | undefined): IdInsediamento | null {
  return fazione === "Mughals" ? "mughal" : fazione === "Pirates" ? "pirati" : fazione === "Polynesia" ? "polinesia" : null;
}
