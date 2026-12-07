import { datiGioco } from "./datiGioco";

/**
 * (07/12/2026, utente) Copie massime in città per famiglia di edifici: alcuni edifici hanno un
 * limite che vale per tutta la loro famiglia, a qualsiasi livello (es. i Mercati Eterni,
 * W_MultiAge_LTE24A1…A11: uno solo in tutto; i GBG24A…, GBG25A…, le torri GBGWatchtower2023: due).
 * Dati dal MainParser (BuildingFamilyLimits + cityLimit.buildingFamily di ogni edificio), scritti
 * da RECUPERO DATI/buildings.py in public/data/limiti.json: { famiglia: { max, ids } }.
 */
export interface LimiteFamiglia { famiglia: string; max: number }

const PER_ID: ReadonlyMap<string, LimiteFamiglia> = (() => {
  const m = new Map<string, LimiteFamiglia>();
  const o = datiGioco().limiti;
  if (o && typeof o === "object") {
    for (const [famiglia, v] of Object.entries(o as Record<string, { max?: unknown; ids?: unknown }>)) {
      if (!v || typeof v.max !== "number" || !Array.isArray(v.ids)) continue;
      for (const id of v.ids) if (typeof id === "string") m.set(id, { famiglia, max: v.max });
    }
  }
  return m;
})();

/** Famiglia e massimo di un edificio, o undefined se non ha limiti. */
export function limiteDi(cityEntityId: string): LimiteFamiglia | undefined {
  return PER_ID.get(cityEntityId);
}
