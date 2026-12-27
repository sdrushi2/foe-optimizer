// ─────────────────────────────────────────────────────────────────────────────
//  editor/lettura.ts — "Importa JSON" e "Salva JSON" dell'editor (27/11/2026)
//
//  Caricato a richiesta da editor/condiviso.ts DOPO i dati del gioco (i moduli
//  del lettore li leggono appena caricati). Stesso lettore del tool (leggiCitta,
//  data/cityMapJson.ts), stessi messaggi d'errore (data/erroriJson.ts), stesso
//  formato dell'export della Mappa.
// ─────────────────────────────────────────────────────────────────────────────

import { ErroreJsonCitta, esportaCittaJson, leggiCitta, leggiCittaDati, type MetaExport } from "../data/cityMapJson";
import { isGreatBuildingId } from "../data/buildingClassification";
import { messaggioErroreJson } from "../data/erroriJson";
import { localDateStamp, prefissoFile } from "../utils/format";
import { nomeCitta } from "../data/citta";

export { impostaCatalogoExtra } from "../data/cityMapJson";

/** Giocatore, region, era, avatar e mondo della città nell'editor (per il JSON salvato). */
export type Meta = Pick<MetaExport, "player" | "region" | "currentEra" | "avatar" | "mondo">;

/** Voci del gioco dei Grandi Edifici (livello e bonus), da riscrivere in `cityData`:
 *  senza, il tool che riapre il file non sa il livello e li toglie dalle tabelle. */
const vociGrandiEdifici = (dati: unknown): ReadonlyMap<string, Record<string, unknown>> =>
  new Map(leggiCitta(dati).pezzi.filter(p => isGreatBuildingId(p.entityId)).map(p => [p.entityId, p.voce]));

/** `region` del file (chiave di Forge Hammer), anche dentro "data". */
function regionDi(dati: unknown): string | undefined {
  const r = dati as { region?: unknown; data?: { region?: unknown } | null };
  const v = r.data?.region ?? r.region;
  return typeof v === "string" ? v : undefined;
}

/** Qualsiasi JSON della città che legge il tool (completa o solo città: conta la
 *  mappa), convertito nel formato dell'export della Mappa, che l'editor disegna. */
export function leggiJson(testo: string, lang: "it" | "en"): { ok: true; json: unknown; ignorati: string[]; nome: string | null } | { ok: false; errore: string } {
  try {
    let dati: unknown;
    try { dati = JSON.parse(testo); } catch { throw new ErroreJsonCitta("json"); }
    const c = leggiCittaDati(dati);
    const region = regionDi(dati);
    const meta: MetaExport = {
      grandiEdifici: vociGrandiEdifici(dati),
      ...(region ? { region } : {}),
      ...(c.giocatore ? { player: { id: c.giocatore.id, name: c.giocatore.nome } } : {}),
      ...(c.giocatore?.era ? { currentEra: c.giocatore.era } : {}),
      ...(c.avatar ? { avatar: c.avatar } : {}),
      ...(c.mondo ? { mondo: c.mondo } : {}),
    };
    return { ok: true, json: esportaCittaJson(c.buildings, c.aree, undefined, meta), ignorati: c.ignorati ?? [],
      // nome della città come nel tool: lettera del mondo + giocatore ("F · Sdrushi")
      nome: c.giocatore ? nomeCitta(c.giocatore.nome, c.mondo ?? null) : null };
  } catch (err) {
    return { ok: false, errore: messaggioErroreJson(err, lang) };
  }
}

/** Solo la città (la mappa modificata), nel formato dell'export della Mappa;
 *  nome <città>-citta-<data>.json (`nome` = nome della città dal tool o dal file importato,
 *  altrimenti il giocatore del JSON). `json` = esporta() dell'editor. `esclusi` = pezzi
 *  che il lettore scarta (fuori dalle espansioni): l'editor lo dice prima di salvare. */
export function jsonDaSalvare(json: { CityMapData: Record<string, unknown> }, meta: Meta, lang: "it" | "en", nome?: string | null): { ok: true; nome: string; testo: string; esclusi: number } | { ok: false; errore: string } {
  try {
    const c = leggiCittaDati(json);
    const out = esportaCittaJson(c.buildings, c.aree, undefined, { ...meta, cittaReale: c.buildings, grandiEdifici: vociGrandiEdifici(json) });
    return { ok: true, nome: `${prefissoFile(nome || meta.player?.name)}-citta-${localDateStamp()}.json`, testo: JSON.stringify(out, null, 2),
      esclusi: Object.keys(json.CityMapData).length - c.buildings.length };
  } catch (err) {
    return { ok: false, errore: messaggioErroreJson(err, lang) };
  }
}
