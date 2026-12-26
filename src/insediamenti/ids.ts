// ─────────────────────────────────────────────────────────────────────────────
//  insediamenti/ids.ts — gli insediamenti con un planner (30/11/2026)
//
//  Piccolo e senza dipendenze: lo usano App.tsx e il nastro senza caricare il planner (che si
//  scarica alla prima apertura della scheda). La configurazione di ognuno sta in registro.ts.
// ─────────────────────────────────────────────────────────────────────────────

export type IdInsediamento = "pirati" | "mughal" | "polinesia" | "giappone" | "vichinghi" | "aztechi";

/** Insediamenti con un planner, nell'ordine del gioco (come nel nastro, ui/nastri.tsx). */
export const ID_INSEDIAMENTI: readonly IdInsediamento[] = ["vichinghi", "giappone", "aztechi", "mughal", "polinesia", "pirati"];

/** Planner della civiltà del gioco (dal municipio: H_<civiltà>_Townhall), o null se non c'è. */
export function idDaFazione(fazione: string | null | undefined): IdInsediamento | null {
  return fazione === "Mughals" ? "mughal" : fazione === "Pirates" ? "pirati" : fazione === "Polynesia" ? "polinesia"
    : fazione === "Japanese" ? "giappone" : fazione === "Vikings" ? "vichinghi" : fazione === "Aztecs" ? "aztechi" : null;
}

/** (22/12/2026) Civiltà del gioco di un planner (l'inverso di idDaFazione). */
export const FAZIONE_DI: Readonly<Record<IdInsediamento, string>> = {
  mughal: "Mughals", pirati: "Pirates", polinesia: "Polynesia", giappone: "Japanese", vichinghi: "Vikings", aztechi: "Aztecs",
};

/** (10/12/2026, utente) Planner dell'insediamento contenuto nel testo della bacchetta (dall'Ambasciata
 *  in `pirateOutpost.entities`), o null se il testo non ne contiene uno riconoscibile. */
export function idDaTestoBacchetta(testo: string): IdInsediamento | null {
  try {
    const dati = JSON.parse(testo) as { pirateOutpost?: { entities?: unknown } } | null;
    const ent = dati?.pirateOutpost?.entities;
    if (!Array.isArray(ent)) return null;
    for (const e of ent) {
      const m = typeof (e as { cityentity_id?: unknown })?.cityentity_id === "string"
        ? /^H_([A-Za-z]+)_Townhall$/.exec((e as { cityentity_id: string }).cityentity_id) : null;
      if (m) return idDaFazione(m[1]);
    }
  } catch { /* non è JSON: ci pensa il planner a dirlo */ }
  return null;
}
