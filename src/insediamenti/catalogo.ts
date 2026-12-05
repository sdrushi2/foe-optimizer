// ─────────────────────────────────────────────────────────────────────────────
//  insediamenti/catalogo.ts — edifici degli insediamenti dai dati del gioco (28/11/2026)
//
//  public/data/insediamenti.json, scritto dalla pipeline (RECUPERO DATI/insediamenti.py) dai
//  CityEntities di una cattura del ponte: misure, popolazione, diplomazia, strada, sblocco,
//  costi e produzioni di TUTTI gli insediamenti del gioco, con i nomi it/en. Il registro
//  (registro.ts) ci mette sopra solo l'aspetto (colori, icone, nomi brevi, categorie).
//  Si carica una volta, prima di montare il planner (prepara() in ui/PlannerInsediamento.tsx).
// ─────────────────────────────────────────────────────────────────────────────

import { caricaInsediamenti } from "../data/datiGioco";
import type { UiLang } from "../data/ui-strings";

/** Una produzione: dopo `t` secondi dà `out`; se costa, prima chiede `in`. */
interface ProduzioneCatalogo { t: number; out: Record<string, number>; in?: Record<string, number> }

export interface EdificioCatalogo {
  /** cityentity_id del gioco. */
  id: string;
  /** main_building, residential, cultural_goods_production, diplomacy, street, military,
   *  impediment, off_grid. */
  tipo: string;
  nome: Record<UiLang, string>;
  w: number;
  h: number;
  /** street_connection_level (assente = non chiede la strada). */
  strada?: number;
  /** tech_id dello sblocco (assente = sbloccato di partenza). */
  tech?: string;
  /** (05/12/2026) Secondi di costruzione (construction_time; assente = subito). */
  tempo?: number;
  /** Popolazione data (+) o consumata (−). */
  pop?: number;
  dipl?: number;
  /** Costo di costruzione nella valuta o nei beni dell'insediamento (monete e materiali esclusi). */
  costo?: Record<string, number>;
  prod?: ProduzioneCatalogo[];
}

export interface InsediamentoCatalogo {
  /** Risorsa prodotta dal municipio (rupees, doubloons...). */
  valuta: string | null;
  edifici: EdificioCatalogo[];
}

interface FileCatalogo { versione: number; cattura: string; insediamenti: Record<string, InsediamentoCatalogo> }

let dati: FileCatalogo | null = null;

/** Scarica insediamenti.json (una volta sola). Lancia se manca o non è valido. */
export async function caricaCatalogo(): Promise<void> {
  if (dati) return;
  const d = await caricaInsediamenti() as Partial<FileCatalogo> | null;
  if (!d || d.versione !== 1 || !d.insediamenti) throw new Error("insediamenti.json non valido");
  dati = d as FileCatalogo;
}

/** Edifici di un insediamento (`contenuto` del gioco: "mughals", "pirates"...).
 *  Lancia se il catalogo non è caricato o l'insediamento non c'è. */
export function insediamentoCatalogo(contenuto: string): InsediamentoCatalogo {
  if (!dati) throw new Error("catalogo degli insediamenti non caricato (caricaCatalogo)");
  const ins = dati.insediamenti[contenuto];
  if (!ins) throw new Error(`insediamenti.json: manca "${contenuto}"`);
  return ins;
}

