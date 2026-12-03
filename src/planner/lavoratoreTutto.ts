/**
 * Worker di "MASSIMIZZA TUTTO" (Massimizza produzioni › TPS, 03/12/2026): riceve una
 * RichiestaTutto, manda le soluzioni man mano e alla fine.
 */
import { massimizzaTutto, type RichiestaTutto } from "./massimizzaTutto";

self.onmessage = (e: MessageEvent<RichiestaTutto>) => {
  const soluzioni = massimizzaTutto(e.data, (s) => self.postMessage({ tipo: "progresso", soluzioni: s }));
  self.postMessage({ tipo: "fine", soluzioni });
};
