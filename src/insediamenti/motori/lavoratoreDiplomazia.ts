/**
 * Worker dell'ottimizzatore della diplomazia dei Mughal (28/11/2026): riceve una
 * RichiestaDiplomazia (con le sue posizioni dell'Ambasciata), manda i tentativi man mano e alla fine.
 */
import { ottimizzaDiplomazia, type RichiestaDiplomazia } from "./diplomazia";

self.onmessage = (e: MessageEvent<RichiestaDiplomazia>) => {
  // i risultati parziali arrivano già diradati dal motore (AVVISO_MS)
  const tentativi = ottimizzaDiplomazia(e.data, (t) => self.postMessage({ tipo: "progresso", tentativi: t }));
  self.postMessage({ tipo: "fine", tentativi });
};
