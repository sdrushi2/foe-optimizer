/**
 * Worker dell'"Ultima missione" degli insediamenti (04/12/2026): riceve una RichiestaUltima, manda le
 * soluzioni man mano che migliorano e alla fine.
 */
import { ultimaMissione, type RichiestaUltima } from "./ultimaMissione";

self.onmessage = (e: MessageEvent<RichiestaUltima>) => {
  const soluzioni = ultimaMissione(e.data, (s) => self.postMessage({ tipo: "progresso", soluzioni: s }));
  self.postMessage({ tipo: "fine", soluzioni });
};
