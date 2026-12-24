/**
 * Worker dell'"Ultima missione" degli insediamenti (04/12/2026): riceve una RichiestaUltima, manda le
 * soluzioni man mano che migliorano e alla fine. (24/12/2026) Con una città importata (`citta`) calcola qui
 * anche i due passi di ogni soluzione, per non fermare la pagina.
 */
import type { Passi } from "../passi";
import { passiUltima } from "../passiUltima";
import { ultimaMissione, type RichiestaUltima, type SoluzioneUltima } from "./ultimaMissione";

export interface CittaUltima {
  /** La città nel gioco, Ambasciata esclusa. */
  prima: Array<{ id: string; row: number; col: number }>;
  /** Case che si costruiscono in pochi secondi, sbloccate. */
  rapide: string[];
  idAmbasciata: string;
  idStrada?: string;
}

self.onmessage = (e: MessageEvent<RichiestaUltima & { citta?: CittaUltima }>) => {
  const { citta, ...req } = e.data;
  const tipi = new Map(req.tipi.map((t) => [t.id, { ...t, tempo: t.tempo ?? 0 }])), fatti = new Map<string, Passi | null>();
  const conPassi = (s: SoluzioneUltima): SoluzioneUltima => {
    if (!citta) return s;
    const dopo = [{ id: citta.idAmbasciata, ...s.ambasciata, ...req.ambasciata }, ...s.edifici, ...s.strade.map((q) => ({ id: citta.idStrada ?? "", row: q.row, col: q.col, w: 1, h: 1 }))];
    const k = dopo.map((p) => p.id + p.row + "," + p.col).join(";");
    let passi = fatti.get(k);
    if (passi === undefined) fatti.set(k, (passi = passiUltima(citta.prima, dopo, tipi, req.righe, req.colonne, (r, c) => !!req.libere[r * req.colonne + c], citta.rapide, citta.idAmbasciata, citta.idStrada)));
    return { ...s, passi };
  };
  const soluzioni = ultimaMissione(req, (s) => self.postMessage({ tipo: "progresso", soluzioni: s.map(conPassi) }));
  self.postMessage({ tipo: "fine", soluzioni: soluzioni.map(conPassi) });
};
