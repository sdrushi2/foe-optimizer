// ─────────────────────────────────────────────────────────────────────────────
//  main.tsx — Avvio di FoE Optimizer 2.0
//
//  1. tema salvato (niente lampo di colore);
//  2. scarica i dati di gioco da /data/ (data/datiGioco.ts) mentre resta
//     visibile la schermata di caricamento di index.html;
//  3. SOLO ALLORA importa il resto dell'app (avvio.tsx): i moduli che
//     analizzano i dati al caricamento li trovano già pronti.
//  Qui si importano staticamente solo moduli che NON dipendono dai dati.
// ─────────────────────────────────────────────────────────────────────────────

import "./index.css";
import { applicaTemaSalvato } from "./ui/theme";
import { caricaDatiGioco } from "./data/datiGioco";
import { UI_LANG_KEY } from "./utils/storage";

applicaTemaSalvato();

// Un pezzo di codice caricato a richiesta (es. il Planner) non si trova più:
// è uscita una nuova versione e i file vecchi sono stati sostituiti. Si
// ricarica la pagina (una volta sola ogni 10 s, per non entrare in un ciclo;
// senza sessionStorage non si può contare, quindi non si ricarica).
let ricaricaInCorso = false;
/** foeRipristino: index.html sta controllando la rete per svuotare le cache e ricaricare (vedi lì). */
const finestra = window as Window & { foeRipristino?: boolean };
window.addEventListener("vite:preloadError", (e) => {
  try {
    const ultimo = Number(sessionStorage.getItem("foe2-ricarica") ?? 0);
    if (Date.now() - ultimo < 10_000) return;
    sessionStorage.setItem("foe2-ricarica", String(Date.now()));
  } catch { return; }
  ricaricaInCorso = true;
  e.preventDefault();
  // (il ripristino di index.html è più completo: gli si lasciano 3 s)
  if (finestra.foeRipristino) setTimeout(() => window.location.reload(), 3000);
  else window.location.reload();
});

/** Lingua dei messaggi di avvio: quella scelta nell'app, altrimenti quella del browser. */
function inItaliano(): boolean {
  try {
    const scelta = localStorage.getItem(UI_LANG_KEY);
    if (scelta === "it" || scelta === "en") return scelta === "it";
  } catch { /* storage non disponibile: lingua del browser */ }
  return !!navigator.language?.toLowerCase().startsWith("it");
}

function pulsanteRiprova(it: boolean): HTMLButtonElement {
  const riprova = document.createElement("button");
  riprova.type = "button";
  riprova.textContent = it ? "Riprova" : "Retry";
  riprova.onclick = () => window.location.reload();
  return riprova;
}

/** false finché i dati di gioco non sono arrivati: dice quale errore mostrare. */
let datiPronti = false;

/** Errore di avvio (dati non scaricabili o non validi, app che non parte): messaggio + Riprova. */
function mostraErrore(err: unknown): void {
  clearTimeout(attesaLunga);
  if (ricaricaInCorso) return; // la pagina sta per ricaricarsi: niente lampo rosso
  // Se index.html non ricarica entro 3 s, l'errore si mostra dopo.
  if (finestra.foeRipristino) { setTimeout(() => { finestra.foeRipristino = false; mostraErrore(err); }, 3000); return; }
  const it = inItaliano();
  const root = document.getElementById("root")!;
  root.replaceChildren();
  const box = document.createElement("div");
  box.className = "avvio";
  const titolo = document.createElement("p");
  titolo.className = "avvio-errore";
  titolo.textContent = datiPronti
    ? (it ? "Impossibile avviare il tool." : "Unable to start the tool.")
    : (it ? "Impossibile caricare i dati del tool." : "Unable to load the tool data.");
  const dettaglio = document.createElement("p");
  dettaglio.className = "avvio-dettaglio";
  dettaglio.textContent = String(err instanceof Error ? err.message : err);
  box.append(titolo, dettaglio, pulsanteRiprova(it));
  root.append(box);
  console.error(err);
}

// (11/11/2026) Avvio riuscito: via il segno del ripristino di index.html (rete di sicurezza
// per i file /assets/ mancanti) e il parametro ?r= che ha usato per saltare la cache.
function avvioRiuscito(): void {
  try { sessionStorage.removeItem("foe2-ripristino"); } catch { /* niente */ }
  const u = new URL(window.location.href);
  if (u.searchParams.has("r")) { u.searchParams.delete("r"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); }
}

// Rete lenta o bloccata: dopo 15 s un avviso con Riprova sotto la rotella. Il caricamento
// continua: se arriva, l'app parte lo stesso.
const attesaLunga = setTimeout(() => {
  const it = inItaliano(), nota = document.createElement("p");
  nota.className = "avvio-dettaglio";
  nota.textContent = it ? "La connessione è lenta o bloccata." : "The connection is slow or stuck.";
  document.querySelector(".avvio")?.append(nota, pulsanteRiprova(it));
}, 15_000);

caricaDatiGioco()
  .then(() => { datiPronti = true; return import("./avvio"); })
  .then(({ avvia }) => { clearTimeout(attesaLunga); avvia(); avvioRiuscito(); })
  .catch(mostraErrore);
