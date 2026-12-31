// ─────────────────────────────────────────────────────────────────────────────
//  utils/scadenze.ts — scadenza degli edifici limitati / ascesi (colonna ⏱ della Città)
//
//  Nella città si salva la DATA (secondi, ora assoluta), mai i giorni: quelli si calcolano qui a ogni
//  minuto. 0 = già scaduto e trasformato dal gioco nell'edificio di prima (la data non si sa più).
// ─────────────────────────────────────────────────────────────────────────────

/** Copia con una scadenza: [chiave sulla mappa, entityId, data, edificio a tempo di prima (solo se già trasformata)]. */
export type Scadenza = [string, string, number, string?];

/** Scadenze delle copie di una riga della tabella. */
export interface ScadenzeRiga {
  /** Dalla più vicina (0 = scaduta) alla più lontana. */
  date: number[];
  /** Edifici a tempo da cui vengono le copie già trasformate. */
  da: string[];
}

const GIORNO = 86400;
const num = (v: unknown): number => (typeof v === "number" && isFinite(v) && v > 0 ? v : 0);

/** Scadenza di una copia dai dati del gioco. `durata` = secondi di un edificio a tempo (0 = non a
 *  tempo o a raccolte), `aTempo` = l'edificio ATTUALE è limitato: decayedFromCityEntityId può
 *  restare anche dopo averlo riasceso. null = senza data. */
export function scadenzaCopia(e: { state?: { decaysAt?: unknown; constructionFinishedAt?: unknown }; decayedFromCityEntityId?: unknown }, aTempo: boolean, durata: number): { data: number; da?: string } | null {
  const data = num(e.state?.decaysAt);
  if (data) return { data };
  if (aTempo) {
    const fine = num(e.state?.constructionFinishedAt);
    return fine && durata > 0 ? { data: fine + durata } : null;
  }
  return typeof e.decayedFromCityEntityId === "string" && e.decayedFromCityEntityId ? { data: 0, da: e.decayedFromCityEntityId } : null;
}

// ── Orologio al minuto, uno per tutta la pagina ──
let adesso = Date.now();
const ascoltatori = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
const avvisa = () => ascoltatori.forEach(f => f());
const tornaVisibile = () => { if (document.visibilityState === "visible") avvisa(); };

/** Ora in secondi, che cambia al massimo una volta al minuto. */
export function oraScadenze(): number {
  const n = Date.now();
  if (n - adesso >= 55_000 || n < adesso) adesso = n;
  return adesso / 1000;
}
/** Per useSyncExternalStore: chi ascolta si ridisegna solo se il suo valore è cambiato. */
export function iscriviMinuto(f: () => void): () => void {
  ascoltatori.add(f);
  if (ascoltatori.size === 1) {
    timer = setInterval(avvisa, 60_000);
    document.addEventListener("visibilitychange", tornaVisibile);
  }
  return () => {
    ascoltatori.delete(f);
    if (ascoltatori.size) return;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", tornaVisibile);
  };
}

/** Tempo rimasto, per difetto: giorni, sotto le 24 ore le ore, 0 ore = meno di una. null = scaduto. */
export function rimasto(data: number, ora: number): { n: number; unita: "g" | "h" } | null {
  const s = data - ora;
  if (s <= 0) return null;
  return s < GIORNO ? { n: Math.floor(s / 3600), unita: "h" } : { n: Math.floor(s / GIORNO), unita: "g" };
}

/** Prossima scadenza fra le copie non ancora scadute (`date` in ordine). undefined = nessuna. */
export const prossimaScadenza = (date: readonly number[], ora: number): number | undefined => date.find(d => d > ora);

/** Cella della colonna: "colore|testo", vuota se le copie sono tutte scadute. Una stringa, così un
 *  orologio che non cambia nulla non ridisegna la cella. */
export function cellaScadenza(date: readonly number[], ora: number, giorno: string): string {
  const data = prossimaScadenza(date, ora), r = data === undefined ? null : rimasto(data, ora);
  if (!r) return "";
  const colore = r.unita === "h" || r.n <= 3 ? "rosso" : r.n <= 7 ? "giallo" : "normale";
  return `${colore}|${r.unita === "g" ? `${r.n}${giorno}` : r.n ? `${r.n}h` : "<1h"}`;
}

/** Almeno una copia che scade entro 7 giorni (filtro "In scadenza"). */
export const inScadenza = (date: readonly number[], ora: number): boolean => (prossimaScadenza(date, ora) ?? Infinity) - ora < 7 * GIORNO;
export const conOra = (data: number, ora: number): boolean => data - ora < 7 * GIORNO;
