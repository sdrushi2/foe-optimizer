/**
 * Worker dell'ottimizzatore della produzione (25/11/2026): riceve una RichiestaOttimizzatore (con
 * le sue posizioni dell'Ambasciata), manda i tentativi man mano e alla fine.
 */
import { ottimizza, type RichiestaOttimizzatore } from "./produzione";

self.onmessage = (e: MessageEvent<RichiestaOttimizzatore>) => {
  // i risultati parziali arrivano già diradati dal motore (AVVISO_MS)
  const tentativi = ottimizza(e.data, (t) => self.postMessage({ tipo: "progresso", tentativi: t }));
  self.postMessage({ tipo: "fine", tentativi });
};
