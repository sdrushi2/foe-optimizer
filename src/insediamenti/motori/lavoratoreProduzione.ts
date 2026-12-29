/**
 * Worker dell'ottimizzatore della produzione (25/11/2026): riceve una RichiestaOttimizzatore e manda i
 * tentativi ogni volta che ne trova di migliori, finché non lo si ferma. (29/12/2026) I messaggi dopo il
 * primo sono le soluzioni degli altri worker: per leggerli la ricerca va avanti a pezzi di AVVISO_MS.
 */
import { AVVISO_MS } from "./comuni";
import { cercatore, type Partenza, type RichiestaOttimizzatore } from "./produzione";

let ricerca: ReturnType<typeof cercatore> = null;

const lavora = () => {
  const tentativi = ricerca!.avanza(AVVISO_MS);
  if (tentativi) self.postMessage({ tipo: "progresso", tentativi });
  setTimeout(lavora);
};

self.onmessage = (e: MessageEvent<RichiestaOttimizzatore | Partenza[]>) => {
  if (Array.isArray(e.data)) { ricerca?.semina(e.data); return; }
  ricerca = cercatore(e.data);
  // null = l'Ambasciata non sta da nessuna parte
  if (ricerca) lavora(); else self.postMessage({ tipo: "fine", tentativi: [] });
};
