import { execFileSync } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { build, defineConfig, minify, type HtmlTagDescriptor, type Plugin } from "vite";
import { avvisiDati, manifestDati, verificaDati } from "./scripts/dati-pubblici.ts";
import { FILE_AVVIO } from "./src/data/fileAvvio.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Versione automatica (2.0): v2.<giorni dal 28/10/2026>, a tre cifre.
// Il 28 ottobre 2026 è v2.000, il giorno dopo v2.001, e così via (conteggio
// continuo, non riparte a inizio anno). Giorni di calendario italiani, contati
// in UTC per non sbagliare di un giorno al cambio dell'ora legale. Fuso scritto
// qui (24/12/2026): la GitHub Action gira in UTC, e un push fra mezzanotte e
// l'una (le due d'estate) pubblicava la versione del giorno prima.
const now = new Date();
const GIORNO_ZERO = Date.UTC(2026, 9, 28);
const oggi = Date.parse(new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(now)); // "AAAA-MM-GG" = mezzanotte UTC
const giorni = Math.max(0, Math.round((oggi - GIORNO_ZERO) / 86_400_000));

// Versione VISIBILE nell'header dell'app: leggibile, stabile per giorno (es. v2.000).
const BUILD_VERSION = `v2.${String(giorni).padStart(3, "0")}`;

// Versione del NOME CACHE del service worker: deve essere unica ad OGNI build,
// non solo ogni giorno, altrimenti due build nello stesso giorno avrebbero lo
// stesso nome cache e il SW non invaliderebbe la cache vecchia (gli utenti
// resterebbero su una versione obsoleta). Aggiungiamo il timestamp di build.
const SW_CACHE_VERSION = `${BUILD_VERSION}-${now.getTime()}`;

// Plugin: anteprima social (og:image / twitter:image) sempre aggiornata.
// Discord, Facebook & co. tengono in cache l'anteprima per URL dell'immagine:
// se og-image.png cambia ma l'URL no, continuano a mostrare la vecchia.
// Qui ogni "og-image.png" in index.html diventa "og-image.png?v=<hash del
// file>": l'URL cambia da solo quando (e solo quando) cambia l'immagine.
function ogImagePlugin(): Plugin {
  return {
    name: "foe-og-image",
    apply: "build",
    transformIndexHtml(html) {
      const file = path.resolve(__dirname, "public", "og-image.png");
      if (!fs.existsSync(file)) return html;
      const hash = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 8);
      return html.replace(/og-image\.png(?:\?v=[^"]*)?"/g, `og-image.png?v=${hash}"`);
    },
  };
}

// Plugin: <lastmod> di dist/sitemap.xml = data dell'ultimo commit che ha toccato la pagina.
// (20/11/2026, audit SEO) Prima ogni build scriveva la data di build su TUTTE le pagine:
// a ogni pubblicazione la sitemap diceva a Google che tutte e 7 erano cambiate, e Google
// ignora i lastmod che non sono affidabili. Ora ogni <loc> prende la data (git log) del suo
// file in public/ (o index.html per la home), più i file da cui dipende il contenuto
// (DIPENDENZE_SITEMAP). Serve la cronologia git completa: in un clone "shallow" (il checkout
// predefinito di GitHub Actions, vedi fetch-depth in deploy.yml) git darebbe a tutti i file
// la data dell'unico commit presente, quindi lì si lasciano le date scritte in
// public/sitemap.xml, con un avviso. Stessa cosa se git non c'è.
const DIPENDENZE_SITEMAP: Record<string, string[]> = {
  "/": ["src"],                                                     // la home è l'app
  "/ge/": ["public/calcolatore", "public/data/mecenati-dati.js"],   // calcolatore e costi dei GE
  "/gb/": ["public/calcolatore", "public/data/mecenati-dati.js"],
};
function fileDellaPagina(loc: string): string[] {
  const p = new URL(loc).pathname;
  const pagina = p === "/" ? "index.html" : p.endsWith("/") ? `public${p}index.html` : `public${p}`;
  return [pagina, ...(DIPENDENZE_SITEMAP[p] ?? [])];
}
function git(args: string[]): string | null {
  try {
    return execFileSync("git", args, { cwd: __dirname, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}
function sitemapPlugin(): Plugin {
  return {
    name: "foe-sitemap",
    apply: "build",
    closeBundle() {
      const outPath = path.resolve(__dirname, "dist", "sitemap.xml");
      if (!fs.existsSync(outPath)) {
        this.warn("dist/sitemap.xml non trovato: lastmod non aggiornato.");
        return;
      }
      const shallow = git(["rev-parse", "--is-shallow-repository"]);
      if (shallow !== "false") {
        this.warn(shallow === "true"
          ? "sitemap: clone git senza cronologia (shallow), lastmod lasciati come in public/sitemap.xml."
          : "sitemap: git non disponibile, lastmod lasciati come in public/sitemap.xml.");
        return;
      }
      const content = fs.readFileSync(outPath, "utf-8");
      const updated = content.replace(/<url>[\s\S]*?<\/url>/g, blocco => {
        const loc = /<loc>([^<]*)<\/loc>/.exec(blocco)?.[1];
        if (!loc) return blocco;
        const file = fileDellaPagina(loc).filter(f => fs.existsSync(path.resolve(__dirname, f)));
        // %cs = data del commit, AAAA-MM-GG
        const data = file.length ? git(["log", "-1", "--format=%cs", "--", ...file]) : null;
        if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
          this.warn(`sitemap: nessun commit per ${loc}, lastmod invariato.`);
          return blocco;
        }
        return blocco.replace(/<lastmod>[^<]*<\/lastmod>/, `<lastmod>${data}</lastmod>`);
      });
      fs.writeFileSync(outPath, updated, "utf-8");
    },
  };
}

// Plugin (2.0): dati di gioco in public/data/ (vedi src/data/datiGioco.ts e
// scripts/dati-pubblici.ts).
// - build: prima di tutto controlla i dati (un file malformato ferma la build,
//   come nella 1.x quando i dati erano nel bundle); alla fine scrive
//   dist/data/manifest.json con l'hash di ogni file;
// - dev: /data/manifest.json calcolato al volo a ogni richiesta.
// true solo in "vite build": closeBundle scatta anche quando si chiude il server di
// sviluppo, e lì non deve scrivere in dist/ (27/12/2026).
let inBuild = false;
const DIR_DATI = path.resolve(__dirname, "public", "data");
function datiPlugin(): Plugin {
  return {
    name: "foe-dati",
    configResolved(config) { inBuild = config.command === "build"; },
    buildStart() {
      if (process.env.FOE_EDITOR_BUILD) return;
      const errori = verificaDati(DIR_DATI);
      if (errori.length) this.error(`Dati di gioco non validi (public/data):\n  - ${errori.join("\n  - ")}`);
      // dati incompleti (es. un GE nuovo senza livelli): si pubblica lo stesso, ma lo si dice
      for (const a of avvisiDati(DIR_DATI)) this.warn(`public/data: ${a}`);
    },
    configureServer(server) {
      server.middlewares.use("/data/manifest.json", (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-cache");
        res.end(JSON.stringify(manifestDati(DIR_DATI)));
      });
    },
    // Il codice dell'app (avvio.tsx) si esegue solo dopo i dati, ma si può
    // SCARICARE subito, in parallelo: modulepreload in index.html.
    // (21/11/2026, PageSpeed "albero delle dipendenze di rete") Anche i dati
    // dell'avvio: prima partivano solo dopo index.js e manifest.json (tre giri
    // di rete in fila); ora un preload per ognuno, con lo stesso ?v= che
    // datiGioco.ts ricava dal manifest, così il browser li scarica subito e la
    // fetch li trova pronti. Il manifest resta chiesto alla rete come prima: con
    // un index.html vecchio (cache) un preload al massimo va sprecato.
    transformIndexHtml: {
      order: "post",
      handler(_html, ctx) {
        const tag: HtmlTagDescriptor[] = [];
        const chunk = Object.values(ctx.bundle ?? {}).find(c => c.type === "chunk" && c.facadeModuleId?.endsWith("/src/avvio.tsx"));
        if (chunk) tag.push({ tag: "link", attrs: { rel: "modulepreload", crossorigin: true, href: `/${chunk.fileName}` }, injectTo: "head" });
        if (ctx.bundle && !process.env.FOE_EDITOR_BUILD) {
          const { file } = manifestDati(DIR_DATI);
          for (const f of FILE_AVVIO) if (file[f]) tag.push({ tag: "link", attrs: { rel: "preload", as: "fetch", crossorigin: true, href: `/data/${f}?v=${file[f]}` }, injectTo: "head" });
        }
        return tag;
      },
    },
    closeBundle() {
      if (!inBuild || process.env.FOE_EDITOR_BUILD) return;
      const out = path.resolve(__dirname, "dist", "data", "manifest.json");
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify(manifestDati(DIR_DATI)), "utf-8");
    },
  };
}

// Elenco dei file da mettere in cache all'installazione del service worker
// (2.0, build a più file): tutto dist/assets/ (codice e stile con hash, anche
// i pezzi caricati a richiesta come il Planner) e i dati con il loro ?v=hash.
// Senza, la prima visita non resterebbe usabile offline: la prima pagina non
// passa dal service worker, che quindi non vedrebbe quei file.
function filePrecache(): string[] {
  const dirAssets = path.resolve(__dirname, "dist", "assets");
  const assets = fs.existsSync(dirAssets) ? fs.readdirSync(dirAssets).map(f => `/assets/${f}`) : [];
  const { file } = manifestDati(DIR_DATI);
  // (i valori livello per livello dei GE no: si scaricano solo aprendo il dettaglio di un GE)
  // (né i buildings.csv delle ere più vecchie: si scaricano solo scegliendo l'era nel Database)
  const dati = Object.entries(file).filter(([f]) => !f.startsWith("ge-livelli/") && !f.startsWith("ere/")).map(([f, h]) => `/data/${f}?v=${h}`);
  return [...assets, "/data/manifest.json", ...dati];
}

// Plugin: genera dist/sw.js dal template sw-template.js, iniettando la versione
// di build nel nome della cache e l'elenco dei file da pre-cachare. Così a ogni
// nuova build la cache vecchia viene invalidata (il SW rileva il nome cache
// diverso e cancella la precedente). Il template NON sta in public/ apposta,
// per non essere copiato così com'è, senza versione.
function serviceWorkerPlugin(version: string): Plugin {
  return {
    name: "foe-service-worker",
    apply: "build",
    closeBundle() {
      if (process.env.FOE_EDITOR_BUILD) return;
      const templatePath = path.resolve(__dirname, "sw-template.js");
      const outPath = path.resolve(__dirname, "dist", "sw.js");
      if (!fs.existsSync(templatePath)) {
        this.warn("sw-template.js non trovato: sw.js non generato.");
        return;
      }
      const template = fs.readFileSync(templatePath, "utf-8");
      const output = template
        .replace(/__SW_VERSION__/g, version)
        .replace('"__SW_PRECACHE__"', JSON.stringify(filePrecache()).slice(1, -1));
      fs.writeFileSync(outPath, output, "utf-8");
    },
  };
}

// Plugin: codice del tool condiviso con l'editor esterno (public/editor.html).
// L'editor carica /editor-condiviso.js = src/editor/condiviso.ts compilato
// (export PNG, Importa / Salva JSON: UN SOLO codice per tool ed editor).
// - dev: /editor-condiviso.js è rediretto al sorgente, compilato da Vite al volo;
// - build: compilato a parte (libreria ES) in dist/editor-condiviso.js, più
//   dist/editor-condiviso-lettura-*.js (Importa / Salva JSON, caricato a richiesta).
function editorCondivisoPlugin(): Plugin {
  const entry = path.resolve(__dirname, "src/editor/condiviso.ts");
  let outDir = path.resolve(__dirname, "dist");
  return {
    name: "foe-editor-condiviso",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use("/editor-condiviso.js", (_req, res) => {
        res.statusCode = 302;
        res.setHeader("Location", "/src/editor/condiviso.ts");
        res.end();
      });
    },
    async closeBundle() {
      if (!inBuild || process.env.FOE_EDITOR_BUILD) return; // nessuna ricorsione
      process.env.FOE_EDITOR_BUILD = "1";
      try {
        await build({
          configFile: false,
          logLevel: "warn",
          build: {
            outDir,
            emptyOutDir: false,
            copyPublicDir: false,
            lib: { entry, formats: ["es"], fileName: () => "editor-condiviso.js" },
            // Importa / Salva JSON (editor/lettura.ts) è un import a richiesta: un
            // secondo file, caricato solo quando serve (27/11/2026)
            rollupOptions: { output: { chunkFileNames: "editor-condiviso-[name]-[hash].js" } },
          },
        });
      } finally {
        delete process.env.FOE_EDITOR_BUILD;
      }
      // (27/12/2026) ?v=<hash> in dist/editor.html: senza, dopo una pubblicazione la cache HTTP
      // (10 minuti) dava il codice vecchio e il service worker lo teneva fino alla versione
      // dopo. L'hash cambia anche se cambia solo la parte a richiesta: il suo nome è nel file.
      const pagina = path.join(outDir, "editor.html");
      const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(outDir, "editor-condiviso.js"))).digest("hex").slice(0, 10);
      const html = fs.readFileSync(pagina, "utf-8"), nuovo = html.replace('src="/editor-condiviso.js"', `src="/editor-condiviso.js?v=${hash}"`);
      if (nuovo === html) this.error("editor.html: script /editor-condiviso.js non trovato");
      fs.writeFileSync(pagina, nuovo, "utf-8");
    },
  };
}

// Calcolatore dei GE (public/ge/ italiano, public/gb/ inglese): in dev Vite serve i file di public/
// solo col percorso esatto, e /ge o /ge/ finivano nel fallback dell'app (la
// pagina iniziale). Qui li riscriviamo in /ge/index.html; in produzione ci
// pensa GitHub Pages (index.html della cartella).
function calcolatoreGePlugin(): Plugin {
  return {
    name: "foe-calcolatore-ge",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const [percorso, query] = (req.url ?? "").split("?");
        const m = /^\/(ge|gb)\/?$/.exec(percorso ?? "");
        if (m) req.url = `/${m[1]}/index.html` + (query ? `?${query}` : "");
        next();
      });
    },
    // (10/11/2026) Nella build il ?v=… di calcolatore.js, calcolatore.css e mecenati-dati.js
    // nelle due pagine diventa l'hash del file: prima era un numero da cambiare a mano, e
    // un mecenati-dati.js rigenerato dalla pipeline con lo stesso ?v restava in cache
    // (service worker cache-first e cache HTTP) con i costi vecchi.
    async closeBundle() {
      if (!inBuild || process.env.FOE_EDITOR_BUILD) return;
      const dist = path.resolve(__dirname, "dist");
      // (11/11/2026, PageSpeed) codice del calcolatore compresso nella build (in public/
      // resta leggibile, con i commenti), PRIMA di calcolarne l'hash
      const js = path.join(dist, "calcolatore/calcolatore.js");
      if (fs.existsSync(js)) {
        const r = await minify(js, fs.readFileSync(js, "utf-8"), {});
        if (r.errors.length) this.error(`calcolatore.js: ${r.errors.map(e => e.message).join("; ")}`);
        fs.writeFileSync(js, r.code, "utf-8");
      }
      const hash = (rel: string) => {
        const f = path.join(dist, rel);
        return fs.existsSync(f) ? crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 10) : null;
      };
      const versioni: Record<string, string | null> = {
        "calcolatore.js": hash("calcolatore/calcolatore.js"), "calcolatore.css": hash("calcolatore/calcolatore.css"), "mecenati-dati.js": hash("data/mecenati-dati.js"),
        "ge_abbreviazioni.csv": hash("data/ge_abbreviazioni.csv"),   // (23/11/2026) nomi brevi dei GE
      };
      for (const pagina of ["ge/index.html", "gb/index.html"]) {
        const f = path.join(dist, pagina);
        if (!fs.existsSync(f)) continue;
        const html = fs.readFileSync(f, "utf-8").replace(/(calcolatore\.js|calcolatore\.css|mecenati-dati\.js|ge_abbreviazioni\.csv)\?v=[\w-]+/g,
          (m, nome: string) => (versioni[nome] ? `${nome}?v=${versioni[nome]}` : m));
        fs.writeFileSync(f, html, "utf-8");
      }
    },
  };
}

export default defineConfig({
  define: {
    __BUILD_VERSION__: JSON.stringify(BUILD_VERSION),
  },
  plugins: [
    react(),
    tailwindcss(),
    datiPlugin(),
    serviceWorkerPlugin(SW_CACHE_VERSION),
    sitemapPlugin(),
    ogImagePlugin(),
    editorCondivisoPlugin(),
    calcolatoreGePlugin(),
  ],
  // 2.0: il codice principale (avvio + App) è circa 1 MB minificato (440 kB compresso,
  // 13/11/2026); Planner e report dei GE sono già pezzi a parte. Soglia dell'avviso
  // alzata di conseguenza: l'avviso torna utile se il pezzo principale cresce ancora.
  // inlineConst: false (26/12/2026): rolldown ricopiava le costanti in ogni punto che le usa,
  // anche le icone incorporate (218 copie di 128 icone): pacchetto di avvio da 437 a 353 kB compressi.
  build: { chunkSizeWarningLimit: 1200, rolldownOptions: { optimization: { inlineConst: false } } },
  resolve: {
    alias: {
      // Preact come drop-in replacement di React (~4 kB contro ~45 kB, compressi).
      // Per tornare a React, rimuovi le tre righe seguenti e npm uninstall preact.
      "react": "preact/compat",
      "react-dom": "preact/compat",
      "react-dom/client": "preact/compat/client",
    },
  },
});
