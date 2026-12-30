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
//     (e la GitHub Action) si ferma e il sito pubblicato resta quello di prima;
//   - avvisiDati(): dati incompleti che NON fermano la build. ge.json lo aggiorna la
//     pipeline, livelli e sblocchi dei GE si lanciano a mano (wiki_ge.py, sblocchi_ge.py):
//     un GE appena uscito non deve bloccare la pubblicazione (27/12/2026).
// ─────────────────────────────────────────────────────────────────────────────

import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import { FILE_AVVIO } from "../src/data/fileAvvio.ts";
import { FAZIONE_DI } from "../src/insediamenti/ids.ts";

const FILE = [...FILE_AVVIO,
  // 2.0: scaricati solo quando servono (es. datiGioco.caricaBuildingsExtra), ma con hash come gli altri
  "buildings_extra.csv", "ge.json",
  // livelli del Castello (RECUPERO DATI/castello.py), scaricati solo con un livello importato
  "castello.json",
  // (28/11/2026) edifici degli insediamenti (RECUPERO DATI/insediamenti.py), scaricati col planner degli insediamenti
  "insediamenti.json",
  // (23/11/2026) nomi brevi dei GE per il testo del Calcolatore GE: file statico, aggiornato a mano
  "ge_abbreviazioni.csv"] as const;

/** Colonne di testo di buildings.csv (e di buildings_extra.csv e ere/, stessa intestazione). */
const TESTO_EDIFICI = ["CityEntityId", "NomeIta", "NomeEng", "Hash", "Size", "Ally", "Fragments"];
/** Tutte le colonne lette da parseBuildingsCsv (src/data/buildings.ts): se una manca o cambia
 *  nome l'app leggerebbe 0 senza avvisare. Una colonna nuova letta dal parser va aggiunta qui. */
const COLONNE_EDIFICI = [...TESTO_EDIFICI, ...("Time Flags Road RoadLvl Pop Fel BP PF PFB FUR TR TRNE Beni BeniP BeniS BeniSp BeniSpB BeniB BeniG "
  + "Mon MonB Mat MatB Med MedB GenAtk_A GenDef_A GenAtk_D GenDef_D CampiAtk_A CampiDef_A CampiAtk_D CampiDef_D "
  + "SpedAtk_A SpedDef_A SpedAtk_D SpedDef_D IQAtk_A IQDef_A IQAtk_D IQDef_D IQmonB IQmatB IQmon IQmat IQBeni IQTruppe IQAzioni IQCap "
  + "FSP TPM TPB ADM MOD RIN IMM Invecchiabile ProdMat").split(" ")];
/** Colonne lette da parseAlliesCsv (src/data/allies.ts), tranne quelle che lì sono facoltative (IQ…). */
const TESTO_ALLEATI = ["Id", "NomeIta", "NomeEng", "abilityIta", "abilityEng", "Tipo", "ProdLiv"];
const COLONNE_ALLEATI = [...TESTO_ALLEATI, ...("Rarity MaxLevel Val1 GenAtk_A GenDef_A GenAtk_D GenDef_D CampiAtk_A CampiDef_A CampiAtk_D CampiDef_D "
  + "SpedAtk_A SpedDef_A SpedAtk_D SpedDef_D PF Beni BeniP EvoValor").split(" ")];

export interface ManifestDati { versione: string; file: Record<string, string> }

/** Valori livello per livello dei GE (RECUPERO DATI/wiki_ge.py, lanciato a mano):
 *  un file per GE, scaricato SOLO dal dettaglio del GE nel catalogo
 *  (datiGioco.caricaLivelliGe). Nel manifest con il loro hash (chiave
 *  "ge-livelli/<id>.json"), ma NON nel precache del service worker. */
const DIR_GE_LIVELLI = "ge-livelli";
function fileGeLivelli(dir: string): string[] {
  const d = path.join(dir, DIR_GE_LIVELLI);
  return fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith(".json")).sort().map(f => `${DIR_GE_LIVELLI}/${f}`) : [];
}

/** Database per era (20/11/2026): buildings.csv di ogni era più vecchia
 *  (RECUPERO DATI/buildings.py, ERE_DIR), ere/buildings_<id>.csv. Scaricati solo
 *  scegliendo l'era nel Database (datiGioco.caricaBuildingsEra): nel manifest
 *  con il loro hash, NON nel precache del service worker. */
const DIR_ERE = "ere";
function fileEre(dir: string): string[] {
  const d = path.join(dir, DIR_ERE);
  return fs.existsSync(d) ? fs.readdirSync(d).filter(f => /^buildings_\d+\.csv$/.test(f)).sort().map(f => `${DIR_ERE}/${f}`) : [];
}

/** Costi di sblocco dei livelli dei GE (RECUPERO DATI/sblocchi_ge.py): solo le
 *  tabelle diverse, con i costi a fasce [dal livello, costo, scatto a livello],
 *  + id del GE -> indice della tabella (datiGioco.caricaSblocchiGe). */
const FILE_SBLOCCHI_GE = `${DIR_GE_LIVELLI}/_costi_sblocco.json`;
function controllaSblocchi(dir: string, errori: string[]): void {
  const f = FILE_SBLOCCHI_GE;
  try {
    const o = JSON.parse(fs.readFileSync(path.join(dir, f), "utf-8")) as { tabelle?: { livelli?: unknown; costi?: Record<string, unknown> }[]; edifici?: Record<string, unknown> };
    if (!Array.isArray(o.tabelle) || !o.edifici || typeof o.edifici !== "object") { errori.push(`${f}: servono "tabelle" ed "edifici"`); return; }
    o.tabelle.forEach((t, k) => {
      const livelli = t.livelli, costi = Object.entries(t.costi ?? {});
      if (typeof livelli !== "number" || !costi.length) { errori.push(`${f}: tabella ${k} senza "livelli" e "costi"`); return; }
      for (const [nome, fasce] of costi) {
        // la prima fascia parte dal livello 1, le altre in ordine e non oltre l'ultimo livello
        let prima = 0;
        const giuste = Array.isArray(fasce) && fasce.length > 0 && (fasce as unknown[]).every(x => {
          if (!Array.isArray(x) || x.length < 2 || x.length > 3 || !x.every(Number.isInteger)) return false;
          const dal = x[0] as number, inOrdine = prima ? dal > prima && dal <= livelli : dal === 1;
          prima = dal;
          return inOrdine;
        });
        if (!giuste) errori.push(`${f}: tabella ${k}, "${nome}" non è un elenco di fasce [dal livello, costo, scatto] dal livello 1 al ${livelli}`);
      }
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
  if (!o?.insediamenti) return; // idem
  const municipi = new Set<unknown>();
  for (const [c, ins] of Object.entries(o.insediamenti)) {
    const ed = Array.isArray(ins?.edifici) ? ins.edifici as Array<Record<string, unknown>> : null;
    if (!ed) { errori.push(`insediamenti.json: ${c} senza "edifici"`); continue; }
    if (ed.filter(e => e?.tipo === "main_building").length !== 1) errori.push(`insediamenti.json: ${c} deve avere un municipio`);
    for (const e of ed) if (e?.tipo === "main_building") municipi.add(e.id);
    if (new Set(ed.map(e => e?.id)).size !== ed.length) errori.push(`insediamenti.json: ${c} ha edifici con lo stesso id`);
    for (const e of ed) {
      const nome = e?.nome as Record<string, unknown> | undefined;
      if (typeof e?.id !== "string" || typeof e.tipo !== "string" || typeof e.w !== "number" || typeof e.h !== "number"
        || typeof nome?.it !== "string" || typeof nome.en !== "string") { errori.push(`insediamenti.json: ${c}, edificio non valido ${JSON.stringify(e).slice(0, 80)}`); continue; }
      for (const q of (Array.isArray(e.prod) ? e.prod : []) as Array<{ t?: unknown }>)
        if (typeof q.t !== "number" || q.t < 60) errori.push(`insediamenti.json: ${e.id} con tempo di produzione ${String(q.t)}`);
    }
  }
  for (const f of Object.values(FAZIONE_DI)) if (!municipi.has(`H_${f}_Townhall`)) errori.push(`insediamenti.json: manca l'insediamento ${f}, che ha un planner`);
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

/** Come parseCsvNumber di buildings.ts: decimali col punto, o con la virgola (file risalvato da
 *  Excel in italiano). Niente separatore delle migliaia. */
const NUMERO = /^-?\d+$|^-?\d+[.,]\d+$/;
const MISURE = /^[1-9]\d*x[1-9]\d*$/;
/** Errori mostrati per ogni file: una colonna slittata ne darebbe migliaia. */
const MAX_ERRORI_CSV = 10;

/** Controlli di un CSV: colonne obbligatorie, ogni riga con tanti campi quanti
 *  l'intestazione, almeno `minRighe` righe, chiave univoca e non vuota; con `testo`
 *  (colonne di testo) tutte le altre devono essere vuote o numeri; `Size` = LxA. */
function controllaCsv(nome: string, testo: string, errori: string[], opz: {
  colonne: string[]; minRighe: number; testo?: string[]; chiave?: (r: string[], col: (n: string) => number) => string;
}): void {
  const righe = righeCsv(testo);
  const intest = (righe[0] ?? []).map(h => h.trim().toLowerCase());
  const col = (n: string) => intest.indexOf(n.toLowerCase());
  const mancanti = opz.colonne.filter(c => col(c) < 0);
  if (mancanti.length) { errori.push(`${nome}: colonne mancanti ${mancanti.join(", ")}`); return; }
  if (righe.length - 1 < opz.minRighe) errori.push(`${nome}: solo ${righe.length - 1} righe (attese almeno ${opz.minRighe})`);
  const visti = new Set<string>(), trovati: string[] = [];
  const diTesto = opz.testo && new Set(opz.testo.map(c => c.toLowerCase())), size = col("Size");
  righe.slice(1).forEach((r, i) => {
    const dove = `${nome} riga ${i + 2} (${(r[0] ?? "").trim().slice(0, 40)})`;
    if (r.length !== intest.length) { trovati.push(`${dove}: ${r.length} campi, l'intestazione ne ha ${intest.length}`); return; }
    if (opz.chiave) {
      const k = opz.chiave(r, col);
      if (!k) trovati.push(`${dove}: chiave vuota o non valida`);
      else if (visti.has(k)) trovati.push(`${dove}: chiave duplicata ${k}`);
      visti.add(k);
    }
    if (diTesto) r.forEach((v, j) => {
      const c = v.trim();
      if (c && !diTesto.has(intest[j]!) && !NUMERO.test(c)) trovati.push(`${dove}: ${intest[j]} non è un numero ("${c.slice(0, 20)}")`);
    });
    if (size >= 0 && !MISURE.test((r[size] ?? "").trim())) trovati.push(`${dove}: misure non valide "${(r[size] ?? "").trim().slice(0, 20)}"`);
  });
  errori.push(...trovati.slice(0, MAX_ERRORI_CSV));
  if (trovati.length > MAX_ERRORI_CSV) errori.push(`${nome}: altri ${trovati.length - MAX_ERRORI_CSV} errori`);
}

/** Id delle ere più vecchie che devono avere il loro ere/buildings_<id>.csv: tutte tranne l'Età
 *  della pietra (0) e la più recente, che è buildings.csv (come ERE_DB di App.tsx). */
function ereAttese(ages: string): number[] {
  const ids = righeCsv(ages).slice(1).map(r => Number(r[0])), ultima = Math.max(...ids);
  return ids.filter(id => id >= 1 && id < ultima);
}

/** Costi per GE di mecenati-dati.js ("window.MECENATI = {…};", scritto da gecosti.py), o null. */
function costiMecenati(testo: string): Record<string, { costi?: unknown } | null> | null {
  try {
    const o = JSON.parse(testo.slice(testo.indexOf("{"), testo.lastIndexOf("}") + 1)) as { edifici?: Record<string, { costi?: unknown } | null> };
    return testo.includes("window.MECENATI") && o.edifici && typeof o.edifici === "object" ? o.edifici : null;
  } catch { return null; }
}

/** Dati incompleti che non fermano la build (vedi in testa): GE di ge.json senza livelli, costi
 *  di sblocco o costi in PF; file di ere che ages.csv non conosce ancora. I file illeggibili
 *  li segnala verificaDati(). */
export function avvisiDati(dir: string): string[] {
  const avvisi: string[] = [];
  const leggi = (f: string): string => { try { return fs.readFileSync(path.join(dir, f), "utf-8"); } catch { return ""; } };
  const chiavi = (testo: string): string[] => { try { return Object.keys((JSON.parse(testo) as { edifici: object }).edifici); } catch { return []; } };
  const ge = chiavi(leggi("ge.json"));
  const mancano = (cosa: string, presenti: string[], rimedio: string) => {
    const p = new Set(presenti), m = ge.filter(id => !p.has(id));
    if (m.length) avvisi.push(`${cosa} mancanti per ${m.length} GE (${m.slice(0, 5).join(", ")}${m.length > 5 ? "…" : ""}): lanciare ${rimedio}`);
  };
  mancano("livelli", fileGeLivelli(dir).map(f => path.basename(f, ".json")), "wiki_ge.py");
  mancano("costi di sblocco", chiavi(leggi(FILE_SBLOCCHI_GE)), "sblocchi_ge.py");
  mancano("costi in PF (Calcolatore GE)", Object.keys(costiMecenati(leggi("mecenati-dati.js")) ?? {}), "gecosti.py");
  const ere = new Set(ereAttese(leggi("ages.csv")).map(id => `${DIR_ERE}/buildings_${id}.csv`));
  const inPiu = fileEre(dir).filter(f => !ere.has(f));
  if (inPiu.length) avvisi.push(`${inPiu.join(", ")}: era non prevista da ages.csv (manca la riga di un'era nuova?)`);
  return avvisi;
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
    // (27/12/2026) un file per ogni era più vecchia: senza, il Database di quell'era resta vuoto
    const ere = new Set(fileEre(dir));
    for (const id of ereAttese(ages)) if (!ere.has(`${DIR_ERE}/buildings_${id}.csv`)) errori.push(`${DIR_ERE}/buildings_${id}.csv: file mancante`);
  }
  const b = leggi("buildings.csv");
  if (b !== null) controllaCsv("buildings.csv", b, errori, {
    colonne: COLONNE_EDIFICI, testo: TESTO_EDIFICI, minRighe: 1000,
    chiave: (r, c) => campo(r, c("CityEntityId")),
  });
  // buildings.csv delle ere più vecchie: stesse colonne e stesse righe (stessi id) di buildings.csv
  if (b !== null) {
    const intest = righeCsv(b)[0] ?? [], ids = righeCsv(b).slice(1).map(r => (r[0] ?? "").trim()).join("\n");
    for (const f of fileEre(dir)) {
      const e = fs.readFileSync(path.join(dir, f), "utf-8");
      controllaCsv(f, e, errori, { colonne: COLONNE_EDIFICI, testo: TESTO_EDIFICI, minRighe: 1000, chiave: (r, c) => campo(r, c("CityEntityId")) });
      const re = righeCsv(e);
      if ((re[0] ?? []).join(";") !== intest.join(";")) errori.push(`${f}: colonne diverse da buildings.csv`);
      else if (re.slice(1).map(r => (r[0] ?? "").trim()).join("\n") !== ids) errori.push(`${f}: edifici diversi da buildings.csv`);
    }
  }
  const bx = leggi("buildings_extra.csv");
  if (bx !== null) controllaCsv("buildings_extra.csv", bx, errori, {
    colonne: COLONNE_EDIFICI, testo: TESTO_EDIFICI, minRighe: 100,
    chiave: (r, c) => campo(r, c("CityEntityId")),
  });
  const a = leggi("allies.csv");
  if (a !== null) controllaCsv("allies.csv", a, errori, {
    colonne: COLONNE_ALLEATI, testo: TESTO_ALLEATI, minRighe: 50,
    // vuota (= errore) se manca l'id o la rarità non è un intero ≥ 1
    chiave: (r, c) => (campo(r, c("Id")) && /^[1-9]\d*$/.test(campo(r, c("Rarity"))) ? `${campo(r, c("Id"))}__${campo(r, c("Rarity"))}` : ""),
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
  if (u !== null && !u.replace(/^\uFEFF/, "").trim()) errori.push("unique.csv: vuoto");
  if (u !== null) u.split(/\r?\n/).map(l => l.trim()).forEach((l, i) => {
    if (l && !/^[\w.-]+$/.test(l)) errori.push(`unique.csv riga ${i + 1}: id non valido "${l.slice(0, 40)}"`);
  });

  /** `minimi`: chiave → quante voci deve avere almeno (oggetto o elenco); 0 = basta che ci sia.
   *  Restituisce il testo (null se il file manca). */
  const json = (f: string, minimi: Record<string, number>): string | null => {
    const t = leggi(f);
    if (t === null) return null;
    try {
      const o = JSON.parse(t) as Record<string, unknown> | null;
      if (!o || typeof o !== "object" || Array.isArray(o)) { errori.push(`${f}: non è un oggetto JSON`); return t; }
      const mancanti = Object.keys(minimi).filter(k => !(k in o));
      if (mancanti.length) errori.push(`${f}: chiavi mancanti ${mancanti.join(", ")}`);
      for (const [k, min] of Object.entries(minimi)) {
        if (!min || !(k in o)) continue;
        const v = o[k], n = v && typeof v === "object" ? Object.keys(v).length : 0;
        if (n < min) errori.push(`${f}: "${k}" ha ${n} voci (attese almeno ${min})`);
      }
    } catch (e) {
      errori.push(`${f}: JSON non valido (${(e as Error).message})`);
    }
    return t;
  };
  json("kit.json", { buildingUpgrades: 100, selectionKits: 100 });
  json("catene.json", { edifici: 50 });
  json("ge.json", { versione: 0, edifici: 40 });   // Grandi Edifici (ge.py, Prestige)
  json("castello.json", { versione: 0, livelli: 1 });   // livelli del Castello (castello.py)
  // costi per livello dei GE (gecosti.py): senza, il Calcolatore GE non parte
  const mec = leggi("mecenati-dati.js");
  if (mec !== null) {
    const costi = costiMecenati(mec);
    if (!costi) errori.push("mecenati-dati.js: contenuto non valido (atteso window.MECENATI = { edifici: … })");
    else {
      if (Object.keys(costi).length < 40) errori.push(`mecenati-dati.js: solo ${Object.keys(costi).length} GE (attesi almeno 40)`);
      for (const [id, g] of Object.entries(costi)) {
        if (!Array.isArray(g?.costi) || !g.costi.length || g.costi.some(c => typeof c !== "number" || !Number.isInteger(c) || c <= 0)) errori.push(`mecenati-dati.js: ${id} senza "costi" (interi > 0)`);
      }
    }
  }
  // (07/12/2026) copie massime in città per famiglia (buildings.py): { famiglia: { max, ids } }
  {
    const t = leggi("limiti.json");
    if (t !== null) {
      try {
        const o = JSON.parse(t) as Record<string, { max?: unknown; ids?: unknown }> | null;
        if (!o || typeof o !== "object" || Array.isArray(o) || !Object.keys(o).length) errori.push("limiti.json: vuoto o non è un oggetto JSON");
        else for (const [f, v] of Object.entries(o)) {
          if (!v || typeof v.max !== "number" || v.max < 1 || !Array.isArray(v.ids) || v.ids.some(x => typeof x !== "string"))
            errori.push(`limiti.json: famiglia ${f} senza "max" (≥ 1) o "ids"`);
        }
      } catch (e) {
        errori.push(`limiti.json: JSON non valido (${(e as Error).message})`);
      }
    }
  }
  controllaInsediamenti(json("insediamenti.json", { versione: 0, insediamenti: 1 }), errori);   // edifici degli insediamenti (insediamenti.py)
  // valori livello per livello dei GE (wiki_ge.py): colonne e righe coerenti. Un GE senza il suo
  // file è un avviso (avvisiDati), la cartella quasi vuota o senza sblocchi un errore.
  const livelliGe = fileGeLivelli(dir);
  if (!livelliGe.includes(FILE_SBLOCCHI_GE)) errori.push(`${FILE_SBLOCCHI_GE}: file mancante`);
  if (livelliGe.length < 40) errori.push(`${DIR_GE_LIVELLI}: solo ${livelliGe.length} file (attesi almeno 40)`);
  for (const f of livelliGe) {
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
