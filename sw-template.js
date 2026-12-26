/* eslint-disable */
// =============================================================================
// Service Worker — FoE Optimizer
// =============================================================================
// Strategie (10/11/2026):
// - app "/" (index.html): stale-while-revalidate, si apre subito dalla cache;
// - altre pagine (Calcolatore /ge/ e /gb/, guide, editor): network-first, cache solo offline;
// - /data/manifest.json: network-first (dopo 5 s senza risposta, la cache se c'e');
// - tutto il resto (assets con hash, dati e file del Calcolatore con ?v=hash): cache-first.
//
// - Prima visita: scarica e mette in cache l'app (index.html, tutti i file di
//   dist/assets/ con hash, i dati di gioco di /data/ e le icone/manifest).
//   2.0: non più single-file; l'elenco dei file lo inietta la build
//   (__SW_PRECACHE__, plugin serviceWorkerPlugin in vite.config.ts).
// - Visite successive: l'app viene servita ISTANTANEAMENTE dalla cache, mentre in
//   background si controlla se c'e' una versione nuova. Se c'e', il nuovo SW si
//   installa e si attiva (skipWaiting + clients.claim), subito o quando non c'e'
//   piu' lavoro aperto in Planner e Insediamenti; la pagina se ne accorge da sola
//   (controllerchange in src/registerSW.ts), mostra l'avviso e ricarica.
// - Offline: l'app funziona comunque (e' tutto client-side).
//
// IL NOME DELLA CACHE INCLUDE LA VERSIONE DI BUILD (__SW_VERSION__, iniettata dal
// plugin Vite a build-time: versione del giorno + timestamp, quindi unica per ogni
// build, anche più build nello stesso giorno): ad ogni nuova build il nome cambia, quindi la vecchia
// cache viene cancellata in 'activate' e gli utenti non restano bloccati su una
// versione vecchia. Questo risolve la classica "trappola di caching" dei SW.
// =============================================================================

const VERSION = "__SW_VERSION__";
const CACHE_NAME = `foe-optimizer-${VERSION}`;

// Risorse da pre-cachare all'installazione: la root "/" (index.html), i file
// della build (codice/stile con hash e dati con ?v=hash, iniettati dalla build)
// e gli asset statici leggeri.
const PRECACHE_URLS = [
  "/",
  "__SW_PRECACHE__",
  "/site.webmanifest",
  "/favicon.png",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
];

// Una pagina HTML al posto di dati o codice (es. accesso a una rete Wi-Fi) non va in cache.
const salvabile = (r) => !!r && r.ok && !(r.headers.get("content-type") || "").includes("text/html");

// (11/11/2026) index.html "coerente": tutti i file /assets/ che cita sono di QUESTA build
// (nel precache). Dopo un deploy la CDN (GitHub Pages / Cloudflare) può servire per
// qualche minuto l'index.html VECCHIO, che cita file /assets/ già cancellati: messo in
// cache e servito subito, la pagina restava bianca (solo "FoE Optimizer", senza stile).
const PRECACHE_SET = new Set(PRECACHE_URLS);
const assetsDi = (html) => [...html.matchAll(/["'](\/assets\/[^"']+)["']/g)].map((m) => m[1]);
const indexValido = (html) => { const a = assetsDi(html); return a.length > 0 && a.every((u) => PRECACHE_SET.has(u)); };
// index.html dalla rete, saltando la cache del browser e quella della CDN (URL ogni volta
// diverso); solo se coerente con questa build, al più 3 tentativi.
async function scaricaIndex() {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`/?sw=${Date.now()}-${i}`, { cache: "no-store" });
      if (r && r.ok && indexValido(await r.clone().text())) return r;
    } catch (err) { /* rete assente: riprova */ }
  }
  return null;
}

// Un file del precache dalla rete (due tentativi), null se non arriva.
// (21/11/2026) i file con l'hash nel nome (/assets/) o nell'indirizzo (?v=hash) hanno
// sempre lo stesso contenuto: la cache del browser va bene, cosi' la prima visita non li
// riscarica (WebPageTest: 574 KB scaricati due volte). "reload" solo per le icone, che
// cambiano senza cambiare nome. Il manifest dei dati salta anche la cache della CDN, come
// index.html: uno vecchio citerebbe dati che non sono in questo precache.
async function scaricaPrecache(url) {
  if (url === "/") return scaricaIndex();
  const conHash = url.startsWith("/assets/") || url.includes("?v=");
  for (let i = 0; i < 2; i++) {
    try {
      const r = url === "/data/manifest.json" ? await fetch(`${url}?sw=${Date.now()}-${i}`, { cache: "no-store" })
        : await fetch(url, { cache: conHash ? "default" : "reload" });
      if (!salvabile(r)) continue;
      await r.clone().arrayBuffer(); // arrivato per intero (la rete puo' cadere a meta' file)
      return r;
    } catch (err) { /* rete assente: riprova */ }
  }
  return null;
}

// ── INSTALL ──────────────────────────────────────────────────────────────────
// Pre-cache delle risorse. skipWaiting() fa si' che il nuovo SW prenda il
// controllo il prima possibile invece di restare "in attesa" indefinitamente.
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // (27/12/2026) Codice, dati e index.html servono tutti: se uno non arriva (rete caduta
      // a meta') l'installazione fallisce e resta la versione di prima, completa anche
      // offline; il browser riprova alla visita dopo. Prima si attivava lo stesso e
      // cancellava la cache vecchia. Le icone possono mancare. Se invece e' la cache a non
      // accettare un file (spazio finito) si va avanti, altrimenti non ci si aggiornerebbe mai.
      const esiti = await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const r = await scaricaPrecache(url);
          if (r) await cache.put(url, r).catch(() => {});
          else if (url === "/" || url.startsWith("/assets/") || url.startsWith("/data/")) throw new Error(url);
        })
      );
      const mancante = esiti.find((e) => e.status === "rejected");
      if (mancante) {
        await caches.delete(CACHE_NAME);
        throw mancante.reason;
      }
      // (27/12/2026) Attiva subito, tranne se una scheda ha lavoro aperto in Planner o
      // Insediamenti (lock di src/utils/lavoroAperto.ts): attivarsi cancella i file della
      // versione in uso e fa ricaricare le pagine. In quel caso resta in attesa.
      const locks = self.navigator.locks;
      const libero = !locks || await locks.request("foe-lavoro", { ifAvailable: true }, (l) => !!l);
      if (libero) await self.skipWaiting();
    })()
  );
});

// Le pagine (src/registerSW.ts) lo chiedono quando il lavoro aperto e' finito.
self.addEventListener("message", (event) => {
  if (event.data === "attiva") self.skipWaiting();
});

// ── ACTIVATE ─────────────────────────────────────────────────────────────────
// Cancella tutte le cache di versioni precedenti (nome diverso dall'attuale) e
// prende il controllo di tutte le tab aperte (clients.claim()).
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("foe-optimizer-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

// ── FETCH ────────────────────────────────────────────────────────────────────
// Gestiamo solo richieste GET same-origin. Tutto il resto (le immagini e gli
// avatar dal CDN di InnoGames, cross-origin) passa direttamente in rete senza
// intercettazione.
self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Video (tutorial): richieste a intervalli (Range → 206) e file grandi, da
  // non mettere in cache (cache.put rifiuta le 206 e il seek si romperebbe).
  if (request.headers.has("range") || url.pathname.endsWith(".mp4")) return;

  // Navigazioni: la chiave di cache e' l'URL RICHIESTO, non sempre "/" (le pagine
  // fuori dall'app, es. /guida.html, mostravano l'ultima pagina cachata sotto "/").
  //
  // (10/11/2026) Pagine fuori dall'app (Calcolatore /ge/ e /gb/, guide, editor):
  // NETWORK-FIRST, la cache solo offline. Con lo stale-while-revalidate il Calcolatore
  // aperto dall'app usciva dalla cache con il codice vecchio finche' non si ricaricava.
  // "no-cache" rivalida anche la cache HTTP del browser (GitHub Pages: 10 min); i
  // browser che non accettano opzioni su una richiesta di navigazione la rifanno senza.
  if (request.mode === "navigate" && url.pathname !== "/" && url.pathname !== "/index.html") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        let response = null;
        try {
          response = await fetch(request, { cache: "no-cache" });
        } catch (err) {
          try { response = await fetch(request); } catch (err2) { response = null; }
        }
        if (response) {
          if (response.ok) cache.put(request, response.clone());
          return response;
        }
        return (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true })) || Response.error();
      })()
    );
    return;
  }

  // App "/": STALE-WHILE-REVALIDATE. Serviamo subito la cache (istantaneo) e in
  // parallelo aggiorniamo la cache con la versione di rete per la prossima volta
  // (una versione nuova la porta comunque il nuovo service worker: avviso e ricarica).
  // (27/12/2026) La chiave e' sempre "/": con parametri (es. ?fbclid=… dei link condivisi)
  // la pagina e' la stessa. Solo ?r= (ripristino di index.html) salta la cache.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        let cached = url.searchParams.has("r") ? undefined : await cache.match("/");
        // (copia in cache di un'altra build: non va servita, vedi indexValido)
        if (cached && !indexValido(await cached.clone().text())) { cached = undefined; await cache.delete("/"); }
        const networkFetch = scaricaIndex()
          .then((response) => {
            if (response) cache.put("/", response.clone());
            return response;
          })
          .catch(() => null);

        // Se abbiamo una copia in cache, la serviamo SUBITO (network in background).
        // Altrimenti (prima visita o ?r=) aspettiamo la rete, e se manca la copia in cache.
        return cached || (await networkFetch)
          || (await cache.match("/"))
          || (await fetch(request).catch(() => null))
          || Response.error();
      })()
    );
    return;
  }

  // Manifest dei dati (2.0): NETWORK-FIRST, la cache solo offline. E' lui a
  // dire quale versione (?v=hash) di ogni file di dati usare: deve arrivare
  // dalla rete appena c'e', cosi' un dato aggiornato si vede subito. Se la rete
  // non risponde entro 5 s (bloccata, non assente) si usa la copia in cache.
  if (url.pathname === "/data/manifest.json") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(url.pathname);
        const rete = fetch(request).then((response) => {
          if (salvabile(response)) { cache.put(url.pathname, response.clone()); return response; }
          return cached || response;
        }).catch(() => cached || Response.error());
        if (!cached) return rete;
        return Promise.race([rete, new Promise((ok) => setTimeout(() => ok(cached), 5000))]);
      })()
    );
    return;
  }

  // Altri asset same-origin: CACHE-FIRST con fallback rete. Vale anche per i
  // file con hash nel nome (/assets/) e per i dati con ?v=hash: un URL non
  // cambia mai contenuto, un dato aggiornato ha un URL nuovo.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (salvabile(response)) {
          cache.put(request, response.clone());
        }
        return response;
      } catch (err) {
        // Niente rete: per i dati va bene anche un'altra versione (?v= diverso, se il manifest
        // e i dati in cache non coincidono); altrimenti l'errore lo gestisce il browser.
        const altra = url.pathname.startsWith("/data/") ? await cache.match(request, { ignoreSearch: true }) : undefined;
        return altra || Response.error();
      }
    })()
  );
});
