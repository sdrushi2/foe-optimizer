// =============================================================================
// Registrazione del Service Worker + avviso "nuova versione" con reload automatico.
// =============================================================================
// Il SW vero e proprio (dist/sw.js, generato dal plugin Vite con la versione
// iniettata) usa una strategia cache-first: l'app si apre istantaneamente dalla
// cache e in background controlla se c'e' un aggiornamento. Il nuovo SW si attiva
// da solo appena installato (vedi sw-template.js): qui mostriamo solo un avviso
// informativo (nessun pulsante, scelta esplicita dell'utente) e, quando il nuovo
// SW prende il controllo (controllerchange), ricarichiamo automaticamente dopo un
// breve ritardo che lascia il tempo di leggere l'avviso.
//
// (27/12/2026) Se una scheda ha lavoro aperto in Planner o Insediamenti
// (utils/lavoroAperto.ts) il nuovo SW resta in attesa: la ricarica lo farebbe
// perdere, e attivandosi cancellerebbe i file della versione in uso. Le pagine
// aperte controllano ogni 5 s e lo attivano quando il lavoro e' finito.
//
// In dev (import.meta.env.DEV) NON registriamo il SW: complica il refresh durante
// lo sviluppo e non serve. Si attiva solo nel build di produzione.
// =============================================================================

import { t } from "./data/ui-strings";
import { linguaIniziale } from "./utils/lingua";
import { LOCK_LAVORO } from "./utils/lavoroAperto";

/** Avviso puramente informativo (niente pulsanti): spiega il refresh imminente
 *  invece di lasciarlo sembrare un glitch, o l'aggiornamento rimandato. */
function mostraAvviso(chiave: "swUpdateAvailable" | "swUpdateWaiting"): HTMLElement {
  let toast = document.getElementById("sw-update-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "sw-update-toast";
    toast.setAttribute("role", "status");
    toast.style.cssText = [
      "position:fixed",
      "bottom:16px",
      "left:50%",
      "transform:translateX(-50%)",
      "z-index:9999",
      "padding:10px 16px",
      "border-radius:10px",
      "background:#1a1a2e",
      "color:#f1f5f9",
      "border:1px solid #f59e0b",
      "box-shadow:0 4px 20px rgba(0,0,0,0.4)",
      "font:600 13px/1.3 system-ui,sans-serif",
      "max-width:calc(100vw - 32px)",
    ].join(";");
    document.body.appendChild(toast);
  }
  toast.textContent = t(chiave, linguaIniziale());
  return toast;
}

let attesa: ReturnType<typeof setInterval> | undefined;
let attesaDetta = false;

/** Attiva la versione nuova in attesa appena nessuna scheda ha lavoro aperto. */
async function attivaSeLibero(registration: ServiceWorkerRegistration): Promise<void> {
  const nuovo = registration.waiting;
  if (!nuovo) { clearInterval(attesa); attesa = undefined; return; }
  const libero = !navigator.locks || await navigator.locks.request(LOCK_LAVORO, { ifAvailable: true }, l => !!l);
  if (libero) { nuovo.postMessage("attiva"); return; }
  if (attesaDetta) return;
  attesaDetta = true;
  const toast = mostraAvviso("swUpdateWaiting"), testo = toast.textContent;
  setTimeout(() => { if (toast.textContent === testo) toast.remove(); }, 10_000);
}

function seguiAttesa(registration: ServiceWorkerRegistration): void {
  if (attesa !== undefined) return;
  attesa = setInterval(() => { void attivaSeLibero(registration); }, 5000);
  void attivaSeLibero(registration);
}

export function registerServiceWorker(): void {
  if (import.meta.env.DEV) return;
  if (!("serviceWorker" in navigator)) return;

  // Quando il nuovo SW prende il controllo, ricarichiamo una volta sola per
  // servire la nuova versione. Il piccolo ritardo lascia visibile l'avviso.
  //
  // conControllo: alla PRIMA visita in assoluto non esiste ancora un controller;
  // il SW appena installato chiama clients.claim() e il controllerchange scatta
  // comunque (null → SW). Quello NON e' un aggiornamento (la pagina e' gia'
  // fresca dalla rete); i cambi successivi si'.
  let conControllo = !!navigator.serviceWorker.controller;
  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!conControllo) { conControllo = true; return; }
    if (refreshing) return;
    refreshing = true;
    mostraAvviso("swUpdateAvailable");
    setTimeout(() => window.location.reload(), 1200);
  });

  // Registrazione a pagina caricata, per non contendere banda all'avvio.
  // 2.0: questa funzione gira DOPO il download dei dati di gioco (avvio.tsx),
  // quando l'evento "load" di solito è GIÀ scattato: aspettarlo e basta
  // voleva dire non registrare mai il service worker. Se la pagina è già
  // completa si registra subito.
  const quandoCaricata = (fn: () => void) => {
    if (document.readyState === "complete") fn();
    else window.addEventListener("load", fn, { once: true });
  };
  quandoCaricata(() => {
    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        // Una versione nuova gia' in attesa (rimandata in una visita precedente o in un'altra scheda).
        if (registration.waiting) seguiAttesa(registration);
        registration.addEventListener("updatefound", () => {
          const nuovo = registration.installing;
          nuovo?.addEventListener("statechange", () => {
            if (nuovo.state === "installed" && navigator.serviceWorker.controller) seguiAttesa(registration);
          });
        });
      })
      .catch(() => {
        // Registrazione fallita: l'app funziona comunque senza SW.
      });
  });
}
