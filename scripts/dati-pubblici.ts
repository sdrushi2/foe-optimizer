// ─────────────────────────────────────────────────────────────────────────────
//  scripts/dati-pubblici.ts — Dati di gioco in public/data/ (FoE Optimizer 2.0)
//
//  Usato da vite.config.ts (plugin datiPlugin):
//   - manifestDati(): hash del contenuto di ogni file → /data/manifest.json.
//     L'app scarica i file con ?v=<hash>: un file cambiato ha un URL nuovo,
//     nessuna cache (HTTP o service worker) può servire quello vecchio;
//   - verificaDati(): controllo dei file PRIMA della build. Nella 1.x un dato
//     malformato faceva fallire la build (i dati erano nel bundle); ora i
//     dati si leggono nel browser, quindi gli stessi controlli dei parser
//     (colonne, righe, duplicati) si fanno qui: se un file non va, la build
//     (e la GitHub Action) si ferma e il sito pubblicato resta quello di prima.
// ─────────────────────────────────────────────────────────────────────────────

import { createHash } from "crypto";
import fs from "fs";
import path from "path";

/** Stessa lista di FILE_DATI in src/data/datiGioco.ts: i file scaricati all'avvio
 *  (anche precaricati da index.html, vedi datiPlugin in vite.config.ts). */
export const FILE_AVVIO = ["ages.csv", "buildings.csv", "allies.csv", "events.csv", "unique.csv", "kit.json", "catene.json", "pergamene.csv", "limiti.json"] as const;
const FILE = [...FILE_AVVIO,
  // 2.0: scaricati solo quando servono (es. datiGioco.caricaBuildingsExtra), ma con hash come gli altri
  "buildings_extra.csv", "ge.json",
  // livelli del Castello (RECUPERO DATI/castello.py), scaricati solo con un livello importato
  "castello.json",
  // (28/11/2026) edifici degli insediamenti (RECUPERO DATI/insediamenti.py), scaricati col planner degli insediamenti
  "insediamenti.json",
  // (23/11/2026) nomi brevi dei GE per il testo del Calcolatore GE: file statico, aggiornato a mano
  "ge_abbreviazioni.csv"] as const;

export interface ManifestDati { versione: string; file: Record<string, string> }

/** Valori livello per livello dei GE (RECUPERO DATI/wiki_ge.py, lanciato a mano):
 *  un file per GE, scaricato SOLO dal dettaglio del GE nel catalogo
 *  (datiGioco.caricaLivelliGe). Nel manifest con il loro hash (chiave
 *  "ge-livelli/<id>.json"), ma NON nel precache del service worker. */
export const DIR_GE_LIVELLI = "ge-livelli";
function fileGeLivelli(dir: string): string[] {
  const d = path.join(dir, DIR_GE_LIVELLI);
  return fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith(".json")).sort().map(f => `${DIR_GE_LIVELLI}/${f}`) : [];
}

/** Database per era (20/11/2026): buildings.csv di ogni era più vecchia
 *  (RECUPERO DATI/buildings.py, ERE_DIR), ere/buildings_<id>.csv. Scaricati solo
 *  scegliendo l'era nel Database (datiGioco.caricaBuildingsEra): nel manifest
 *  con il loro hash, NON nel precache del service worker. */
export const DIR_ERE = "ere";
function fileEre(dir: string): string[] {
  const d = path.join(dir, DIR_ERE);
  return fs.existsSync(d) ? fs.readdirSync(d).filter(f => /^buildings_\d+\.csv$/.test(f)).sort().map(f => `${DIR_ERE}/${f}`) : [];
}

/** Costi di sblocco dei livelli dei GE (RECUPERO DATI/sblocchi_ge.py): solo le
 *  tabelle diverse + id del GE -> indice della tabella (datiGioco.caricaSblocchiGe). */
export const FILE_SBLOCCHI_GE = `${DIR_GE_LIVELLI}/_sblocchi.json`;
function controllaSblocchi(dir: string, errori: string[]): void {
  const f = FILE_SBLOCCHI_GE;
  try {
    const o = JSON.parse(fs.readFileSync(path.join(dir, f), "utf-8")) as { tabelle?: { colonne?: unknown; righe?: unknown }[]; edifici?: Record<string, unknown> };
    if (!Array.isArray(o.tabelle) || !o.edifici || typeof o.edifici !== "object") { errori.push(`${f}: servono "tabelle" ed "edifici"`); return; }
    o.tabelle.forEach((t, k) => {
      if (!Array.isArray(t.colonne) || !Array.isArray(t.righe) || !t.righe.length) { errori.push(`${f}: tabella ${k} senza "colonne" e "righe"`); return; }
      const n = t.colonne.length;
      const i = (t.righe as unknown[]).findIndex(r => !Array.isArray(r) || r.length !== n || r.some(v => typeof v !== "number"));
      if (i >= 0) errori.push(`${f}: tabella ${k}, riga ${i + 1} non ha ${n} numeri`);
    });
    for (const [id, k] of Object.entries(o.edifici)) {
      if (typeof k !== "number" || !o.tabelle[k]) errori.push(`${f}: ${id} punta a una tabella inesistente (${String(k)})`);
    }
  } catch (e) {
    errori.push(`${f}: JSON non valido (${(e as Error).message})`);
  }
}

/** insediamenti.json: ogni insediamento ha esattamente un municipio e ogni edificio id, tipo,
 *  nomi it/en e misure; le produzioni hanno tempi in secondi (quelli rovinati del MainParser
 *  sono 1/3/7: insediamenti.py li rifiuta, qui si ricontrolla). */
function controllaInsediamenti(testo: string | null, errori: string[]): void {
  if (testo === null) return;
  let o: { insediamenti?: Record<string, { edifici?: unknown }> };
  try { o = JSON.parse(testo) as typeof o; } catch { return; /* lo segnala json() */ }
  for (const [c, ins] of Object.entries(o.insediamenti ?? {})) {
    const ed = Array.isArray(ins.edifici) ? ins.edifici as Array<Record<string, unknown>> : null;
    if (!ed) { errori.push(`insediamenti.json: ${c} senza "edifici"`); continue; }
    if (ed.filter(e => e.tipo === "main_building").length !== 1) errori.push(`insediamenti.json: ${c} deve avere un municipio`);
    for (const e of ed) {
      const nome = e.nome as Record<string, unknown> | undefined;
      if (typeof e.id !== "string" || typeof e.tipo !== "string" || typeof e.w !== "number" || typeof e.h !== "number"
        || typeof nome?.it !== "string" || typeof nome.en !== "string") { errori.push(`insediamenti.json: ${c}, edificio non valido ${JSON.stringify(e).slice(0, 80)}`); continue; }
      for (const q of (Array.isArray(e.prod) ? e.prod : []) as Array<{ t?: unknown }>)
        if (typeof q.t !== "number" || q.t < 60) errori.push(`insediamenti.json: ${e.id} con tempo di produzione ${String(q.t)}`);
    }
  }
}

export function manifestDati(dir: string): ManifestDati {
  const file: Record<string, string> = {};
  const tutto = createHash("sha256");
  for (const f of [...FILE, ...fileGeLivelli(dir), ...fileEre(dir)]) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) continue;
    const buf = fs.readFileSync(p);
    file[f] = createHash("sha256").update(buf).digest("hex").slice(0, 10);
    tutto.update(f).update(file[f]);
  }
  return { versione: tutto.digest("hex").slice(0, 10), file };
}

/** Righe di un CSV a ";" (virgolette come parseCsvRows di buildings.ts), senza BOM e righe vuote. */
function righeCsv(testo: string): string[][] {
  const righe: string[][] = [];
  let campo = "", riga: string[] = [], virgolette = false;
  const s = testo.replace(/^\uFEFF/, "");
  const chiudi = () => { riga.push(campo); if (riga.some(c => c.trim() !== "")) righe.push(riga); campo = ""; riga = []; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (virgolette) {
      if (c === '"' && s[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') virgolette = false;
      else campo += c;
    } else if (c === '"') virgolette = true;
    else if (c === ";") { riga.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") { chiudi(); if (c === "\r" && s[i + 1] === "\n") i++; }
    else campo += c;
  }
  if (campo !== "" || riga.length) chiudi();
  return righe;
}

/** Controlli di un CSV: colonne obbligatorie, nessuna riga più lunga
 *  dell'intestazione, almeno `minRighe` righe, chiave univoca. */
function controllaCsv(nome: string, testo: string, errori: string[], opz: {
  colonne: string[]; minRighe: number; chiave?: (r: string[], col: (n: string) => number) => string;
}): void {
  const righe = righeCsv(testo);
  const intest = (righe[0] ?? []).map(h => h.trim().toLowerCase());
  const col = (n: string) => intest.indexOf(n.toLowerCase());
  const mancanti = opz.colonne.filter(c => col(c) < 0);
  if (mancanti.length) { errori.push(`${nome}: colonne mancanti ${mancanti.join(", ")}`); return; }
  if (righe.length - 1 < opz.minRighe) errori.push(`${nome}: solo ${righe.length - 1} righe (attese almeno ${opz.minRighe})`);
  const visti = new Set<string>();
  righe.slice(1).forEach((r, i) => {
    if (r.length > intest.length) errori.push(`${nome} riga ${i + 2}: ${r.length} campi, l'intestazione ne ha ${intest.length}`);
    if (opz.chiave) {
      const k = opz.chiave(r, col);
      if (visti.has(k)) errori.push(`${nome} riga ${i + 2}: chiave duplicata ${k}`);
      visti.add(k);
    }
  });
}

/** Elenco degli errori trovati nei dati (vuoto = tutto a posto). */
export function verificaDati(dir: string): string[] {
  const errori: string[] = [];
  const leggi = (f: string): string | null => {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) { errori.push(`${f}: file mancante in ${dir}`); return null; }
    return fs.readFileSync(p, "utf-8");
  };
  const campo = (r: string[], i: number) => (r[i] ?? "").trim();

  const ages = leggi("ages.csv");
  if (ages !== null) {
    controllaCsv("ages.csv", ages, errori, { colonne: ["id", "age", "NomeEng"], minRighe: 20, chiave: (r, c) => campo(r, c("age")) });
    // Come ages.ts: id contigui 0..n-1.
    const ids = righeCsv(ages).slice(1).map(r => Number(r[0])).sort((a, b) => a - b);
    if (ids.some((id, i) => id !== i)) errori.push("ages.csv: gli id devono essere contigui 0..n-1");
  }
  const b = leggi("buildings.csv");
  if (b !== null) controllaCsv("buildings.csv", b, errori, {
    colonne: ["CityEntityId", "NomeIta", "NomeEng", "Hash", "Size", "Road", "Flags"], minRighe: 1000,
    chiave: (r, c) => campo(r, c("CityEntityId")),
  });
  // buildings.csv delle ere più vecchie: stesse colonne e stesse righe (stessi id) di buildings.csv
  if (b !== null) {
    const intest = righeCsv(b)[0] ?? [], ids = righeCsv(b).slice(1).map(r => (r[0] ?? "").trim()).join("\n");
    for (const f of fileEre(dir)) {
      const e = fs.readFileSync(path.join(dir, f), "utf-8");
      controllaCsv(f, e, errori, { colonne: ["CityEntityId", "NomeIta", "NomeEng", "Hash", "Size", "Road", "Flags"], minRighe: 1000, chiave: (r, c) => campo(r, c("CityEntityId")) });
      const re = righeCsv(e);
      if ((re[0] ?? []).join(";") !== intest.join(";")) errori.push(`${f}: colonne diverse da buildings.csv`);
      else if (re.slice(1).map(r => (r[0] ?? "").trim()).join("\n") !== ids) errori.push(`${f}: edifici diversi da buildings.csv`);
    }
  }
  const bx = leggi("buildings_extra.csv");
  if (bx !== null) controllaCsv("buildings_extra.csv", bx, errori, {
    colonne: ["CityEntityId", "NomeIta", "NomeEng", "Size", "Road"], minRighe: 100,
    chiave: (r, c) => campo(r, c("CityEntityId")),
  });
  const a = leggi("allies.csv");
  if (a !== null) controllaCsv("allies.csv", a, errori, {
    colonne: ["Id", "NomeIta", "NomeEng", "Rarity", "MaxLevel"], minRighe: 50,
    chiave: (r, c) => `${campo(r, c("Id"))}__${campo(r, c("Rarity"))}`,
  });
  // pergamene.csv (2.005, tabella dell'utente): pergamene per ARRIVARE a ogni livello 1..100 (livello 1 = 0)
  const pg = leggi("pergamene.csv");
  if (pg !== null) {
    controllaCsv("pergamene.csv", pg, errori, { colonne: ["livello", "pergamene"], minRighe: 100, chiave: (r, c) => campo(r, c("livello")) });
    const r = righeCsv(pg).slice(1).map(x => x.map(v => Number(v.trim())));
    if (r.some(([l, p], i) => l !== i + 1 || !Number.isInteger(p) || p! < 0)) errori.push("pergamene.csv: livelli 1, 2, 3… in ordine e pergamene intere ≥ 0");
  }
  // (23/11/2026) nomi brevi dei GE (Calcolatore GE): id;nome_ita;nome_eng, id dei GE di ge.json, nomi non vuoti
  const abbr = leggi("ge_abbreviazioni.csv");
  if (abbr !== null) {
    controllaCsv("ge_abbreviazioni.csv", abbr, errori, { colonne: ["id", "nome_ita", "nome_eng"], minRighe: 1, chiave: (r, c) => campo(r, c("id")) });
    let idGe: Set<string> | null = null;
    try { idGe = new Set(Object.keys((JSON.parse(fs.readFileSync(path.join(dir, "ge.json"), "utf-8")) as { edifici: object }).edifici)); } catch { /* ge.json lo controlla json() */ }
    righeCsv(abbr).slice(1).forEach((r, i) => {
      const [id, it, en] = [campo(r, 0), campo(r, 1), campo(r, 2)];
      if (idGe && !idGe.has(id)) errori.push(`ge_abbreviazioni.csv riga ${i + 2}: "${id}" non è un GE di ge.json`);
      if (!it || !en) errori.push(`ge_abbreviazioni.csv riga ${i + 2}: nome_ita e nome_eng non possono essere vuoti`);
    });
  }
  const ev = leggi("events.csv");
  if (ev !== null) controllaCsv("events.csv", ev, errori, { colonne: ["NomeIt", "NomeEng", "ID_LIST"], minRighe: 1 });
  const u = leggi("unique.csv");
  if (u !== null) u.split(/\r?\n/).map(l => l.trim()).forEach((l, i) => {
    if (l && !/^[\w.-]+$/.test(l)) errori.push(`unique.csv riga ${i + 1}: id non valido "${l.slice(0, 40)}"`);
  });

  const json = (f: string, chiavi: string[]) => {
    const t = leggi(f);
    if (t === null) return;
    try {
      const o = JSON.parse(t) as unknown;
      if (!o || typeof o !== "object" || Array.isArray(o)) { errori.push(`${f}: non è un oggetto JSON`); return; }
      const mancanti = chiavi.filter(k => !(k in o));
      if (mancanti.length) errori.push(`${f}: chiavi mancanti ${mancanti.join(", ")}`);
    } catch (e) {
      errori.push(`${f}: JSON non valido (${(e as Error).message})`);
    }
  };
  json("kit.json", ["buildingUpgrades", "selectionKits"]);
  json("catene.json", ["edifici"]);
  json("ge.json", ["versione", "edifici"]);   // Grandi Edifici (ge.py, Prestige)
  json("castello.json", ["versione", "livelli"]);   // livelli del Castello (castello.py)
  // (07/12/2026) copie massime in città per famiglia (buildings.py): { famiglia: { max, ids } }
  {
    const t = leggi("limiti.json");
    if (t !== null) {
      try {
        const o = JSON.parse(t) as Record<string, { max?: unknown; ids?: unknown }>;
        for (const [f, v] of Object.entries(o ?? {})) {
          if (!v || typeof v.max !== "number" || v.max < 1 || !Array.isArray(v.ids) || v.ids.some(x => typeof x !== "string"))
            errori.push(`limiti.json: famiglia ${f} senza "max" (≥ 1) o "ids"`);
        }
      } catch (e) {
        errori.push(`limiti.json: JSON non valido (${(e as Error).message})`);
      }
    }
  }
  json("insediamenti.json", ["versione", "insediamenti"]);   // edifici degli insediamenti (insediamenti.py)
  controllaInsediamenti(leggi("insediamenti.json"), errori);
  // valori livello per livello dei GE (wiki_ge.py): colonne e righe coerenti
  for (const f of fileGeLivelli(dir)) {
    if (f === FILE_SBLOCCHI_GE) { controllaSblocchi(dir, errori); continue; }
    try {
      const o = JSON.parse(fs.readFileSync(path.join(dir, f), "utf-8")) as { colonne?: unknown; righe?: unknown };
      if (!Array.isArray(o.colonne) || !Array.isArray(o.righe) || !o.righe.length) { errori.push(`${f}: servono "colonne" e "righe"`); continue; }
      const n = o.colonne.length;
      const i = (o.righe as unknown[]).findIndex(r => !Array.isArray(r) || r.length !== n || r.some(v => typeof v !== "number"));
      if (i >= 0) errori.push(`${f}: riga ${i + 1} (livello ${i + 1}) non ha ${n} numeri`);
    } catch (e) {
      errori.push(`${f}: JSON non valido (${(e as Error).message})`);
    }
  }
  return errori;
}
