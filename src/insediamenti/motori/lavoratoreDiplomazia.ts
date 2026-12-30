/**
 * Worker dell'ottimizzatore della diplomazia (28/11/2026): riceve una RichiestaDiplomazia e manda i tentativi ogni
 * volta che ne trova di migliori, finché non lo si ferma. (30/12/2026) I messaggi dopo il primo sono le soluzioni
 * degli altri worker, come in lavoratoreProduzione.ts; i primi pezzi sono corti, così le prime arrivano subito.
 */
import { AVVISO_MS } from "./comuni";
import { cercatoreDiplomazia, type RichiestaDiplomazia, type TentativoDipl } from "./diplomazia";

let ricerca: ReturnType<typeof cercatoreDiplomazia> = null, pezzo = 50;

const lavora = () => {
  const tentativi = ricerca!.avanza(pezzo);
  pezzo = Math.min(AVVISO_MS, 2 * pezzo);
  if (tentativi) self.postMessage({ tipo: "progresso", tentativi });
  setTimeout(lavora);
};

self.onmessage = (e: MessageEvent<RichiestaDiplomazia | TentativoDipl[]>) => {
  if (Array.isArray(e.data)) { ricerca?.semina(e.data); return; }
  ricerca = cercatoreDiplomazia(e.data);
  // null = l'Ambasciata non sta da nessuna parte
  if (ricerca) lavora(); else self.postMessage({ tipo: "fine", tentativi: [] });
};
