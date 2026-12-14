// ─────────────────────────────────────────────────────────────────────────────
//  planner/ModificaCitta.tsx — Pannello "Modifica città" del Planner
//
//  Prima di ottimizzare: togliere edifici della città e aggiungerne altri
//  dall'inventario (solo quelli posseduti, fino alle copie disponibili) o dal
//  database (tutto il catalogo, con la scelta del livello). Riepilogo delle
//  celle, elenco delle modifiche (ognuna annullabile) e avvisi. Le modifiche
//  sono temporanee: vivono nel Planner aperto (Reset le azzera). Logica pura
//  in modificheCitta.ts.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useMemo, useState } from "react";
import { Lock, LockOpen } from "lucide-react";
import type { CityMapBuilding } from "../data/cityMap";
import { t, type UiLang } from "../data/ui-strings";
import { FALLBACK_ERA, ageName } from "../data/ages";
import { anelliSenzaInizio } from "./catene";
import TabellaDifferenze, { Pop } from "./TabellaDifferenze";
import PannelloTps, { type Bersaglio, type UsoTps } from "./PannelloTps";
import { Area, BadgeFrammenti, BadgeKit, cambiaOrdine, Colore, Eff, Intestazione, limitiFamiglia, Num, ordina, QuattroPulsanti, type Ordine } from "./elenchi";
import { formatInt } from "../utils/format";
import { iconPop } from "../assets/icons";
import { MM_LUCCHETTI_KEY, MM_USO_TPS_KEY } from "../utils/storage";
import { celleSpazi, contaCambi, contaModifiche, deltaModifiche, NESSUNA_MODIFICA, riepilogoCelle, type Aggiunto, type CandidatiPlanner, type CandidatoEra, type CandidatoPlanner, type FamigliaPlanner, type Modifiche } from "./modificheCitta";
import { chiaveAggiunto, chiaveInv, copieDisponibili, eraInferiore, popolazioneDopo, risorseUsate } from "./massimizza";

interface Props {
  /** Città vera (senza modifiche). */
  citta: readonly CityMapBuilding[];
  /** Città con le modifiche (quella su cui lavora il Planner). */
  cittaModificata: readonly CityMapBuilding[];
  modifiche: Modifiche;
  setModifiche: (m: Modifiche) => void;
  candidati: CandidatiPlanner;
  celleSbloccate: number;
  /** Copie scollegate dalla strada in città (mapEntityId): togliere una casa scollegata non costa abitanti. */
  scollegati?: ReadonlySet<string>;
  /** Ricerca in corso (non in pausa): niente modifiche. */
  bloccato: boolean;
  /** Planner avviato (anche in pausa): cambiare la città lo riavvia. */
  inCorsa: boolean;
  onChiudi: () => void;
  /** (03/12/2026, utente) Città visitata: l'inventario non si conosce, quindi niente pannello
   *  TPS / MASSIMIZZA PF & BENI e il titolo resta "Modifica città". */
  visitata?: boolean;
  uiLang: UiLang;
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const LIMITE_RISULTATI = 60;

type ChiaveElenco = "nome" | "area" | "pop" | "eff" | "copie";
/** (03/12/2026, utente) Le righe modificate (tolte o aggiunte) in cima, nell'ordine scelto: con migliaia
 *  di edifici, dopo una soluzione di Massimizza tutto si vede subito cosa cambia. */
const primaModificati = <T,>(l: T[], modificata: (x: T) => boolean): T[] => [...l.filter(modificata), ...l.filter(x => !modificata(x))];
/** Valore di una riga per la colonna `k`; l'efficienza mancante va sempre in fondo. */
const valoreOrdine = (k: ChiaveElenco, nome: string, w: number, h: number, pop: number | undefined, eff: number | undefined, dir: 1 | -1, copie: number): number | string => {
  switch (k) {
    case "nome": return nome;
    case "area": return w * h;
    case "pop": return pop ?? 0;
    case "eff": return eff ?? (dir > 0 ? Infinity : -Infinity);
    case "copie": return copie;
  }
};
let contatoreUid = 0;

export default function ModificaCitta({ citta, cittaModificata, modifiche, setModifiche, candidati, celleSbloccate, scollegati, bloccato, inCorsa, onChiudi, visitata, uiLang }: Props) {
  const [cercaCitta, setCercaCitta] = useState("");
  /** (03/12/2026) Ordinamento dalle intestazioni (come Massimizza produzioni): in città i meno
   *  efficienti prima, da aggiungere i più efficienti prima. */
  const [ordine, setOrdine] = useState<Ordine<ChiaveElenco>>({ k: "eff", dir: 1 });
  const [scheda, setScheda] = useState<"inv" | "db" | "spazio">("inv");
  /** (07/12/2026, utente) Scheda Spazio vuoto: misure e strada dello spazio da riservare. */
  const [spW, setSpW] = useState(""), [spH, setSpH] = useState(""), [spStrada, setSpStrada] = useState(true);
  const [cercaAgg, setCercaAgg] = useState("");
  const [ordineAgg, setOrdineAgg] = useState<Ordine<ChiaveElenco>>({ k: "eff", dir: -1 });
  /** Quanto valgono i TPS: uso e bersaglio scelti */
  // (05/12/2026, utente) l'uso dei TPS si ricorda (il bersaglio no: dipende dalla città)
  const [usoTps, setUsoTpsS] = useState<UsoTps>(() => {
    try { const v = localStorage.getItem(MM_USO_TPS_KEY); if (v === "pf" || v === "beni" || v === "benip" || v === "benia" || v === "benis") return v; } catch { /* storage non disponibile */ }
    return "pf";
  });
  const setUsoTps = (u: UsoTps) => { setUsoTpsS(u); try { localStorage.setItem(MM_USO_TPS_KEY, u); } catch { /* storage non disponibile */ } };
  const [bersaglio, setBersaglio] = useState<Bersaglio | null>(null);
  // (14/12/2026, utente) lucchetti sulle righe "In città" (per edificio, ricordati): MASSIMIZZA non toglie
  // quell'edificio e i pulsanti − sono spenti. Il lucchetto grigio = già protetto dalle opzioni di Massimizza.
  const [lucchetti, setLucchetti] = useState<ReadonlySet<string>>(() => {
    try { const v: unknown = JSON.parse(localStorage.getItem(MM_LUCCHETTI_KEY) ?? "[]"); return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []); }
    catch { return new Set(); }
  });
  const cambiaLucchetto = (id: string) => setLucchetti(x => {
    const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id);
    try { localStorage.setItem(MM_LUCCHETTI_KEY, JSON.stringify([...n])); } catch { /* storage non disponibile */ }
    return n;
  });
  const togliLucchetti = () => {
    setLucchetti(new Set());
    try { localStorage.setItem(MM_LUCCHETTI_KEY, "[]"); } catch { /* storage non disponibile */ }
  };
  const [protetti, setProtettiStato] = useState<ReadonlySet<string>>(() => new Set());
  const setProtetti = useCallback((ids: ReadonlySet<string>) => setProtettiStato(p => (p.size === ids.size && [...ids].every(i => p.has(i)) ? p : ids)), []);
  const clicCitta = (k: ChiaveElenco) => setOrdine(o => cambiaOrdine(o, k, x => (x === "nome" || x === "eff" ? 1 : -1)));
  const clicAgg = (k: ChiaveElenco) => setOrdineAgg(o => cambiaOrdine(o, k, x => (x === "nome" ? 1 : -1)));
  /** Livello scelto per famiglia del database (indice in `livelli`; default l'ultimo). */
  const [livelloScelto, setLivelloScelto] = useState<ReadonlyMap<string, number>>(new Map());

  /** Popolazione di una copia (colonna Pop.). */
  const popDi = (id: string, fonte: "citta" | "inv" | "db", era?: string) => candidati.valori?.(id, fonte, era)?.b.pop;

  // ── Colonna "In città": edifici raggruppati per tipo (municipio e strade esclusi); (08/12/2026, utente)
  // una riga per era, come in Incrementa, col badge ▼ quando l'era è più vecchia di quella del giocatore
  const gruppi = useMemo(() => {
    const m = new Map<string, { key: string; entityId: string; name: string; w: number; h: number; ids: string[]; era?: string; pop?: number; c: Pick<CandidatoPlanner, "roadLevel" | "isGreatBuilding" | "isMilitary"> }>();
    for (const b of citta) {
      if (b.type === "street" || b.type === "main_building") continue;
      const key = chiaveInv(b.entityId, b.era), g = m.get(key);
      if (g) g.ids.push(b.mapEntityId);
      else m.set(key, { key, entityId: b.entityId, name: b.name, w: b.w, h: b.h, ids: [b.mapEntityId], era: b.era, pop: popDi(b.entityId, "citta", b.era), c: { roadLevel: b.roadLevel ?? 1, isGreatBuilding: b.isGreatBuilding, isMilitary: b.isMilitary } });
    }
    return [...m.values()];
  }, [citta, candidati.valori]); // eslint-disable-line react-hooks/exhaustive-deps
  const gruppiVisibili = useMemo(() => {
    const q = norm(cercaCitta.trim());
    return primaModificati(ordina(gruppi.filter(g => !q || norm(g.name).includes(q)), ordine.dir, g => valoreOrdine(ordine.k, g.name, g.w, g.h, g.pop, candidati.efficienza.get(g.entityId), ordine.dir,
      g.ids.length - g.ids.filter(i => modifiche.tolti.has(i)).length), g => g.name), g => g.ids.some(i => modifiche.tolti.has(i)));
  }, [gruppi, cercaCitta, ordine, candidati.efficienza, modifiche.tolti]);

  const togli = (ids: string[], tutte = false) => {
    const liberi = ids.filter(i => !modifiche.tolti.has(i));
    if (liberi.length) setModifiche({ ...modifiche, tolti: new Set([...modifiche.tolti, ...(tutte ? liberi : liberi.slice(0, 1))]) });
  };
  const rimetti = (ids: string[]) => {
    const id = ids.find(i => modifiche.tolti.has(i));
    if (!id) return;
    const tolti = new Set(modifiche.tolti); tolti.delete(id);
    setModifiche({ ...modifiche, tolti });
  };
  const rimettiTutte = (ids: string[]) => {
    const tolti = new Set(modifiche.tolti);
    for (const id of ids) tolti.delete(id);
    setModifiche({ ...modifiche, tolti });
  };
  /** (07/12/2026) » : `n` copie in una volta. */
  const aggiungiN = (c: CandidatoPlanner, fonte: Aggiunto["fonte"], n: number, r?: CandidatoEra) =>
    setModifiche({ ...modifiche, aggiunti: [...modifiche.aggiunti, ...Array.from({ length: n }, (): Aggiunto => ({ uid: `${Date.now().toString(36)}-${++contatoreUid}`, c, fonte, ...(r ? { riga: r.key } : {}), ...(r?.era ? { era: r.era } : {}) }))] });
  const togliTutti = (cond: (a: Aggiunto) => boolean) => setModifiche({ ...modifiche, aggiunti: modifiche.aggiunti.filter(a => !cond(a)) });
  const aggiungi = (c: CandidatoPlanner, fonte: Aggiunto["fonte"], r?: CandidatoEra) =>
    setModifiche({ ...modifiche, aggiunti: [...modifiche.aggiunti, { uid: `${Date.now().toString(36)}-${++contatoreUid}`, c, fonte, ...(r ? { riga: r.key } : {}), ...(r?.era ? { era: r.era } : {}) }] });
  // (07/12/2026, utente) spazi vuoti: restano con le soluzioni di Massimizza (Ripristina città li toglie)
  const spazi = modifiche.spazi ?? [];
  const conSpazi = (m: Modifiche): Modifiche => (spazi.length ? { ...m, spazi } : m);
  const misura = (v: string) => { const x = parseInt(v, 10); return x >= 1 && x <= 20 ? x : 0; };
  const aggiungiSpazio = () => {
    const w = misura(spW), h = misura(spH);
    if (!w || !h) return;
    setModifiche({ ...modifiche, spazi: [...spazi, { uid: `${Date.now().toString(36)}-${++contatoreUid}`, w, h, strada: spStrada }] });
  };
  const togliSpazio = (uid: string) => setModifiche({ ...modifiche, spazi: spazi.filter(x => x.uid !== uid) });
  /** Toglie l'ultimo aggiunto che soddisfa `cond` (pulsante − delle righe da aggiungere). */
  const togliUltimo = (cond: (a: Aggiunto) => boolean) => {
    const i = modifiche.aggiunti.map(cond).lastIndexOf(true);
    if (i >= 0) setModifiche({ ...modifiche, aggiunti: modifiche.aggiunti.filter((_, j) => j !== i) });
  };

  // ── Colonna "Aggiungi"
  // (03/12/2026, bug) Inventario: le righe della tab Inventario (non più sommate per edificio,
  // che contava più volte i kit condivisi), con le scorte di edifici e kit in comune: usare un kit
  // toglie le copie a tutte le righe che ne hanno bisogno (come Massimizza produzioni).
  const righeInv: readonly CandidatoEra[] = useMemo(() => candidati.inventarioEre ?? candidati.inventario.map(c => ({ key: c.entityId, c })), [candidati.inventarioEre, candidati.inventario]);
  const usate = useMemo(() => risorseUsate(modifiche.aggiunti), [modifiche.aggiunti]);
  const usatiInv = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of modifiche.aggiunti) if (a.fonte === "inv") m.set(chiaveAggiunto(a), (m.get(chiaveAggiunto(a)) ?? 0) + 1);
    return m;
  }, [modifiche.aggiunti]);
  const q = norm(cercaAgg.trim());
  const livelloDi = (f: FamigliaPlanner) => Math.min(livelloScelto.get(f.key) ?? f.livelli.length - 1, f.livelli.length - 1);
  const inventario = useMemo(() => {
    // righe senza copie possibili (kit o edifici usati altrove) nascoste, se non ne hai messe
    const l = righeInv.filter(r => (!q || norm(r.c.name).includes(q))
      && ((usatiInv.get(r.key) ?? 0) > 0 || copieDisponibili(r.c, 0, usate, candidati.scorte) > 0));
    return primaModificati(ordina(l, ordineAgg.dir, r => valoreOrdine(ordineAgg.k, r.c.name, r.c.w, r.c.h, popDi(r.c.entityId, "inv", r.era), candidati.efficienza.get(r.c.entityId), ordineAgg.dir,
      copieDisponibili(r.c, usatiInv.get(r.key) ?? 0, usate, candidati.scorte)), r => r.c.name), r => (usatiInv.get(r.key) ?? 0) > 0);
  }, [righeInv, q, ordineAgg, usatiInv, usate, candidati.scorte]); // eslint-disable-line react-hooks/exhaustive-deps
  const database = useMemo(() => {
    // (07/12/2026, utente) le famiglie con edifici già aggiunti restano sempre in elenco (in cima),
    // qualunque sia la ricerca: si vede sempre cosa si è messo dal database
    const messi = new Set(modifiche.aggiunti.filter(a => a.fonte === "db").map(a => a.c.entityId));
    const l = candidati.database.filter(f => f.livelli.some(x => messi.has(x.entityId))
      || (q.length >= 2 && (norm(f.name).includes(q) || f.livelli.some(x => norm(x.name).includes(q)))));
    return primaModificati(ordina(l, ordineAgg.dir, f => { const c = f.livelli[livelloDi(f)]!;
      return valoreOrdine(ordineAgg.k, f.name, c.w, c.h, popDi(c.entityId, "db"), candidati.efficienza.get(c.entityId), ordineAgg.dir, 0); }, f => f.name), f => f.livelli.some(x => messi.has(x.entityId)));
  }, [candidati.database, q, ordineAgg, livelloScelto, modifiche.aggiunti]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Riepilogo e avvisi
  const prima = riepilogoCelle(citta, celleSbloccate), dopo = riepilogoCelle(cittaModificata, celleSbloccate);
  const tolti = citta.filter(b => modifiche.tolti.has(b.mapEntityId));
  const celleTolte = tolti.reduce((s, b) => s + b.w * b.h, 0);
  const celleAggiunte = modifiche.aggiunti.reduce((s, a) => s + a.c.w * a.c.h, 0) + celleSpazi(modifiche);
  const geTolti = tolti.some(b => b.isGreatBuilding);
  const anelliSoli = useMemo(() => {
    const prima0 = new Set(anelliSenzaInizio(citta));
    return anelliSenzaInizio(cittaModificata).filter(n => !prima0.has(n));
  }, [citta, cittaModificata]);
  const n = contaCambi(modifiche);
  // Tabella delle differenze (11/11/2026, utente): aggiunti − tolti, colonna per colonna
  // (03/12/2026, utente) sempre visibile, anche senza modifiche (tutte "–"), come in Massimizza
  const differenze = useMemo(() => (candidati.valori ? deltaModifiche(citta, modifiche, candidati.valori) : null), [citta, modifiche, candidati.valori]);
  const alleatiTolti = tolti.reduce((s, b) => s + (candidati.alleati?.get(b.mapEntityId) ?? 0), 0);
  // (03/12/2026, utente) Popolazione libera dopo le modifiche: sotto zero gli edifici non si possono posizionare
  const popOggi = candidati.popolazioneLibera, valori = candidati.valori;
  const popDopo = useMemo(() => (popOggi === undefined || !valori ? undefined
    : popolazioneDopo(citta, modifiche, valori, popOggi, b => b.isInactive || !!scollegati?.has(b.mapEntityId))), [popOggi, valori, citta, modifiche, scollegati]);
  /** Popolazione di una copia (colonna Pop.). */

  const etichettaLivello = (c: CandidatoPlanner) => (c.level ? t("plannerLevel", uiLang, c.level) : "");
  /** Edifici aggiunti per entityId (da inventario e database). */
  const aggiuntiPer = new Map<string, number>();
  for (const a of modifiche.aggiunti) aggiuntiPer.set(a.c.entityId, (aggiuntiPer.get(a.c.entityId) ?? 0) + 1);
  // (07/12/2026, utente) famiglie con un limite di copie (Mercati Eterni: uno solo fra tutti i livelli)
  const { posti, avviso: avvisoLimite } = limitiFamiglia(citta, modifiche, uiLang);
  const pulsante = "h-6 w-6 shrink-0 rounded border text-[13px] font-bold leading-none disabled:opacity-30";
  const colonneCitta = "grid grid-cols-[minmax(0,1fr)_56px_76px_52px_52px_148px] items-center gap-x-2";
  const colonneAgg = "grid grid-cols-[minmax(0,1fr)_56px_76px_52px_52px_148px] items-center gap-x-2";

  return (
    <div className="mx-3 mt-3 rounded border-2 border-teal-600/70 bg-slate-950/70 p-3 text-[13px]">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <b className="uppercase tracking-wider text-teal-300">{t(visitata ? "plannerEditCity" : "r2PlEditMax", uiLang)}</b>
        <span className="text-slate-400">{t("plannerEditCityIntro", uiLang)}</span>
        <span className="ml-auto flex gap-2">
          <button type="button" disabled={!contaModifiche(modifiche) || bloccato} onClick={() => setModifiche(NESSUNA_MODIFICA)}
            className="rounded border border-slate-500 px-2 py-0.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40">{t("plannerEditCityRestore", uiLang)}</button>
          <button type="button" onClick={onChiudi} aria-label={t("plannerClose", uiLang)}
            className="rounded px-2 text-lg leading-none text-slate-400 hover:bg-slate-800 hover:text-white">✕</button>
        </span>
      </div>

      {/* Riepilogo */}
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 rounded bg-slate-900 px-2 py-1.5">
        <span>{t("plannerEditRemoved", uiLang)} <b className="text-red-300">{tolti.length}</b> ({celleTolte ? `−${celleTolte}` : "0"} {t("plannerEditCells", uiLang)})</span>
        <span>{t("plannerEditAdded", uiLang)} <b className="text-emerald-300">{modifiche.aggiunti.length}</b> ({modifiche.aggiunti.length ? `+${celleAggiunte - celleSpazi(modifiche)}` : "0"} {t("plannerEditCells", uiLang)})</span>
        {spazi.length > 0 && <span>{t("plannerSpaceCount", uiLang)} <b className="text-sky-300">{spazi.length}</b> (+{celleSpazi(modifiche)} {t("plannerEditCells", uiLang)})</span>}
        <span>{t("plannerEditFree", uiLang)} <b className={dopo.libere < prima.stradeAttuali ? "text-amber-300" : "text-slate-100"}>{dopo.libere}</b>
          <span className="text-slate-500"> {t("plannerEditFreeNow", uiLang, prima.libere, prima.stradeAttuali)}</span></span>
        {popOggi !== undefined && popDopo !== undefined && (
          <span className="flex items-center gap-1"><img src={iconPop} alt="" className="h-4 w-4 object-contain" />{t("mxPopLibera", uiLang)}
            <b className={`font-mono ${popDopo < 0 ? "text-red-400" : "text-sky-300"}`}>{formatInt(Math.round(popOggi))}{n > 0 ? ` → ${formatInt(Math.round(popDopo))}` : ""}</b></span>
        )}
      </div>

      {/* Messaggi (utente 11/11): stato del Planner, poi gli avvisi; dal 04/12/2026 la tabella
          "Cosa cambia" sta dopo le liste degli edifici.
          Spazio (tre livelli): nessuna cella libera → impossibile; meno celle delle strade
          di oggi → il Planner deve risparmiare strade, non è detto che ci riesca; città più
          piena → c'è spazio sulla carta, ma non è garantito (dipende dal Planner). */}
      {popDopo !== undefined && popDopo < 0 && <div className="mb-2 font-bold text-red-300">⛔ {t("mxPop", uiLang)}: {t("mxPopNota", uiLang).toLowerCase()}</div>}
      {bloccato && <div className="mb-2 text-amber-300">{t("plannerEditCityLocked", uiLang)}</div>}
      {!bloccato && inCorsa && <div className="mb-2 text-sky-300">{t("plannerEditCityRestarts", uiLang)}</div>}
      {(geTolti || anelliSoli.length > 0 || celleAggiunte > celleTolte || (differenze && (differenze.eraMassima > 0 || differenze.senzaDati > 0)) || alleatiTolti > 0) && (
        <ul className="mb-2 list-none space-y-0.5 text-amber-200">
          {geTolti && <li>⚠️ {t("plannerEditWarnGe", uiLang)}</li>}
          {anelliSoli.length > 0 && <li>⚠️ {t("plannerEditWarnChain", uiLang, anelliSoli.join(", "))}</li>}
          {dopo.libere <= 0 ? <li className="text-red-300">⛔ {t("plannerEditWarnNoSpace", uiLang)}</li>
            : dopo.libere < prima.stradeAttuali ? <li>⚠️ {t("plannerEditWarnSpace", uiLang, prima.stradeAttuali, dopo.libere, prima.stradeAttuali - dopo.libere)}</li>
            : celleAggiunte > celleTolte && <li className="text-sky-200">ℹ️ {t("plannerEditWarnMaybe", uiLang, dopo.libere, prima.stradeAttuali)}</li>}
          {differenze && differenze.eraMassima > 0 && <li>⚠️ {t("plannerEditDeltaEraMax", uiLang, differenze.eraMassima, ageName(FALLBACK_ERA, uiLang))}</li>}
          {differenze && differenze.senzaDati > 0 && <li>⚠️ {t("plannerEditDeltaNoData", uiLang, differenze.senzaDati)}</li>}
          {alleatiTolti > 0 && <li>⚠️ {t("plannerEditDeltaAllies", uiLang, alleatiTolti)}</li>}
        </ul>
      )}

      <div className="grid items-start gap-3 md:grid-cols-2">
        {/* In città (03/12/2026: stessa grafica di Massimizza produzioni, intestazioni per ordinare) */}
        <div className="min-w-0 rounded border border-slate-800">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-2 py-1.5">
            <b className="text-slate-200">{t("plannerEditInCity", uiLang)}</b>
            <input type="search" value={cercaCitta} onInput={e => setCercaCitta(e.currentTarget.value)} placeholder={t("plannerEditSearch", uiLang)}
              className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-100" />
          </div>
          <div className={`${colonneCitta} px-2 py-1`}>
            {/* (14/12/2026, utente) sopra la colonna dei lucchetti: acceso se ce n'è almeno uno, clic = toglierli tutti;
                il titolo allineato al nome (dopo lucchetto e pallino) */}
            <span className="flex min-w-0 items-center gap-1.5">
              {lucchetti.size > 0
                ? <button type="button" onClick={togliLucchetti} disabled={bloccato} title={(t("mmLucchettiTutti", uiLang) as string).replace("{n}", formatInt(lucchetti.size))}
                    aria-label={(t("mmLucchettiTutti", uiLang) as string).replace("{n}", formatInt(lucchetti.size))}
                    className="shrink-0 text-amber-300 hover:text-amber-100 disabled:opacity-40"><Lock size={13} strokeWidth={2.5} /></button>
                : <span className="shrink-0 text-slate-700" title={t("mmLucchettiNessuno", uiLang) as string}><Lock size={13} /></span>}
              <span className="w-2.5 shrink-0" aria-hidden="true" />
              <Intestazione o={ordine} k="nome" testo={t("mxColEdificio", uiLang) as string} onClic={clicCitta} uiLang={uiLang} />
            </span>
            <Intestazione o={ordine} k="area" testo={t("mxColArea", uiLang) as string} onClic={clicCitta} uiLang={uiLang} centro />
            <Intestazione o={ordine} k="pop" testo={t("mxColPop", uiLang) as string} onClic={clicCitta} uiLang={uiLang} centro />
            <Intestazione o={ordine} k="eff" testo={t("mxColEff", uiLang) as string} onClic={clicCitta} uiLang={uiLang} centro />
            <Intestazione o={ordine} k="copie" testo={t("mxColCopie", uiLang) as string} onClic={clicCitta} uiLang={uiLang} centro />
            <span />
          </div>
          <div className="max-h-80 overflow-y-auto">
            {gruppiVisibili.map(g => {
              const k = g.ids.filter(i => modifiche.tolti.has(i)).length, restano = g.ids.length - k;
              return (
                <div key={g.key} className={`${colonneCitta} border-t border-slate-800 px-2 py-1 ${k ? "bg-red-950/40" : "hover:bg-slate-900"}`}>
                  <span className="flex min-w-0 items-center gap-1.5">
                    {lucchetti.has(g.entityId)
                      ? <button type="button" onClick={() => cambiaLucchetto(g.entityId)} disabled={bloccato} aria-pressed title={t("mmLucchettoChiuso", uiLang) as string} aria-label={t("mmLucchettoChiuso", uiLang) as string}
                          className="shrink-0 text-amber-300 hover:text-amber-200 disabled:opacity-40"><Lock size={13} strokeWidth={2.5} /></button>
                      : g.ids.every(i => protetti.has(i))
                        // (14/12/2026, utente) già protetto dalle opzioni, ma si può bloccare lo stesso (resta anche se cambiano)
                        ? <button type="button" onClick={() => cambiaLucchetto(g.entityId)} disabled={bloccato} aria-pressed={false} title={t("mmLucchettoOpzioni", uiLang) as string} aria-label={t("mmLucchettoOpzioni", uiLang) as string}
                            className="shrink-0 text-slate-500 hover:text-amber-200 disabled:opacity-40"><Lock size={13} /></button>
                        : <button type="button" onClick={() => cambiaLucchetto(g.entityId)} disabled={bloccato} aria-pressed={false} title={t("mmLucchettoAperto", uiLang) as string} aria-label={t("mmLucchettoAperto", uiLang) as string}
                            className="shrink-0 text-slate-600 hover:text-slate-300 disabled:opacity-40"><LockOpen size={13} /></button>}
                    <Colore c={g.c} />
                    <span className={`truncate ${!k ? "text-slate-200" : restano ? "text-red-300" : "text-red-400/70 line-through"}`} title={g.name}>{g.name}</span>
                    <BadgeFrammenti id={g.entityId} f={candidati.frammenti} />
                    {eraInferiore(g.era, candidati.eraGiocatore) && g.era && <span className="shrink-0 whitespace-nowrap rounded border border-orange-800 px-1 text-[10px] text-orange-300" title={t("mxEraInferiore", uiLang)}>▼ {ageName(g.era, uiLang)}</span>}
                    {k > 0 && avvisoLimite(g.entityId)}
                  </span>
                  <Area w={g.w} h={g.h} />
                  <Pop v={g.pop} className="justify-self-center" />
                  <Eff v={candidati.efficienza.get(g.entityId)} />
                  <Num className="text-slate-200">{restano}</Num>
                  <QuattroPulsanti bloccato={bloccato}
                    badge={k > 0 && <span className="rounded bg-red-700 px-1 font-mono text-[11px] font-bold text-white">−{k}</span>}
                    togliTutte={restano && !lucchetti.has(g.entityId) ? () => togli(g.ids, true) : undefined} togliUna={restano && !lucchetti.has(g.entityId) ? () => togli(g.ids) : undefined}
                    mettiUna={k && posti(g.entityId) > 0 ? () => rimetti(g.ids) : undefined} mettiTutte={k && posti(g.entityId) >= k ? () => rimettiTutte(g.ids) : undefined}
                    titoli={[t("mxTogliTutte", uiLang), t("mxTogliUna", uiLang), t("mxRimetti", uiLang), t("mxRimettiTutte", uiLang)]} />
                </div>
              );
            })}
          </div>
        </div>

        {/* Aggiungi */}
        <div className="min-w-0 rounded border border-slate-800">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-2 py-1.5">
            <b className="text-slate-200">{t("plannerEditAdd", uiLang)}</b>
            <span className="inline-flex overflow-hidden rounded border border-slate-600" role="group">
              {(["inv", "db", "spazio"] as const).map(s => (
                <button key={s} type="button" aria-pressed={scheda === s} onClick={() => setScheda(s)}
                  className={`px-2 py-0.5 text-[12px] font-bold ${scheda === s ? "bg-teal-700 text-white" : "text-slate-300 hover:bg-slate-800"}`}>
                  {t(s === "inv" ? "plannerEditFromInventory" : s === "db" ? "plannerEditFromDatabase" : "plannerSpaceTab", uiLang)}
                </button>
              ))}
            </span>
            {scheda !== "spazio" && <input type="search" value={cercaAgg} onInput={e => setCercaAgg(e.currentTarget.value)} placeholder={t("plannerEditSearch", uiLang)}
              className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-100" />}
          </div>
          {/* (07/12/2026, utente) Spazio vuoto: un rettangolo delle misure esatte che il Planner tiene
              libero come un edificio esistente, con o senza strada (bordo verde o blu sulla mappa) */}
          {scheda === "spazio" && (
            <div className="p-2">
              <p className="mb-2 text-[12px] text-slate-400">{t("plannerSpaceIntro", uiLang)}</p>
              <div className="flex flex-wrap items-center gap-2">
                <input type="text" inputMode="numeric" maxLength={2} value={spW} onInput={e => setSpW(e.currentTarget.value.replace(/\D/g, ""))}
                  aria-label={t("plannerSpaceW", uiLang)} placeholder={t("plannerSpaceW", uiLang)}
                  className="w-14 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-center font-mono text-slate-100" />
                <span className="text-slate-400">×</span>
                <input type="text" inputMode="numeric" maxLength={2} value={spH} onInput={e => setSpH(e.currentTarget.value.replace(/\D/g, ""))}
                  onKeyDown={e => { if (e.key === "Enter") aggiungiSpazio(); }}
                  aria-label={t("plannerSpaceH", uiLang)} placeholder={t("plannerSpaceH", uiLang)}
                  className="w-14 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-center font-mono text-slate-100" />
                <label className="flex cursor-pointer items-center gap-1 text-slate-200">
                  <input type="checkbox" checked={spStrada} onChange={e => setSpStrada(e.currentTarget.checked)} className="accent-emerald-500" />
                  {t("plannerSpaceRoad", uiLang)}
                </label>
                <button type="button" disabled={bloccato || !misura(spW) || !misura(spH)} onClick={aggiungiSpazio}
                  className="rounded border border-emerald-700 px-2 py-0.5 font-bold text-emerald-300 hover:bg-emerald-950 disabled:opacity-30">+ {t("plannerSpaceAdd", uiLang)}</button>
              </div>
              {spazi.length > 0 && (
                <div className="mt-2 max-h-60 overflow-y-auto">
                  {spazi.map(x => (
                    <div key={x.uid} className="flex items-center gap-2 border-t border-slate-800 py-1">
                      <span className={`inline-block h-3 w-3 shrink-0 rounded-sm border-2 ${x.strada ? "border-green-500" : "border-blue-500"}`} aria-hidden="true" />
                      <span className="text-slate-200">{t("plannerSpaceItem", uiLang, x.w, x.h)}</span>
                      <span className="text-slate-400">· {t(x.strada ? "plannerSpaceWithRoad" : "plannerSpaceNoRoad", uiLang)}</span>
                      <button type="button" disabled={bloccato} onClick={() => togliSpazio(x.uid)} title={t("plannerSpaceRemove", uiLang)} aria-label={t("plannerSpaceRemove", uiLang)}
                        className={`${pulsante} ml-auto border-slate-600 text-slate-300 hover:bg-slate-800`}>−</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {scheda !== "spazio" && <>
          <div className={`${colonneAgg} px-2 py-1`}>
            <Intestazione o={ordineAgg} k="nome" testo={t("mxColEdificio", uiLang) as string} onClic={clicAgg} uiLang={uiLang} />
            <Intestazione o={ordineAgg} k="area" testo={t("mxColArea", uiLang) as string} onClic={clicAgg} uiLang={uiLang} centro />
            <Intestazione o={ordineAgg} k="pop" testo={t("mxColPop", uiLang) as string} onClic={clicAgg} uiLang={uiLang} centro />
            <Intestazione o={ordineAgg} k="eff" testo={t("mxColEff", uiLang) as string} onClic={clicAgg} uiLang={uiLang} centro />
            {scheda === "inv" ? <Intestazione o={ordineAgg} k="copie" testo={t("mxColCopie", uiLang) as string} onClic={clicAgg} uiLang={uiLang} centro /> : <span />}
            <span />
          </div>
          <div className="max-h-80 overflow-y-auto">
            {scheda === "inv" && (inventario.length === 0
              ? <div className="p-2 text-slate-500">{t(candidati.inventario.length ? "plannerEditNoResults" : "plannerEditNoInventory", uiLang)}</div>
              : inventario.map(r => {
                const c = r.c, usati = usatiInv.get(r.key) ?? 0, resta = copieDisponibili(c, usati, usate, candidati.scorte), puoi = Math.min(resta, posti(c.entityId));
                return (
                  <div key={r.key} className={`${colonneAgg} border-t border-slate-800 px-2 py-1 ${usati ? "bg-emerald-950/40" : "hover:bg-slate-900"}`}>
                    {/* nome e badge KIT / era inferiore subito dopo (come in Massimizza produzioni) */}
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Colore c={c} />
                      <span className={`truncate ${usati ? "text-emerald-300" : "text-slate-200"}`} title={c.name}>{c.name}</span>
                      <BadgeKit c={c} mostra={candidati.mostraKit} />
                      <BadgeFrammenti id={c.entityId} f={candidati.frammenti} />
                      {avvisoLimite(c.entityId)}
                      {eraInferiore(r.era, candidati.eraGiocatore) && r.era && <span className="shrink-0 whitespace-nowrap rounded border border-orange-800 px-1 text-[10px] text-orange-300" title={t("mxEraInferiore", uiLang)}>▼ {ageName(r.era, uiLang)}</span>}
                    </span>
                    <Area w={c.w} h={c.h} />
                    <Pop v={popDi(c.entityId, "inv", r.era)} className="justify-self-center" />
                    <Eff v={candidati.efficienza.get(c.entityId)} />
                    <Num className="text-slate-200">{resta}</Num>
                    <QuattroPulsanti bloccato={bloccato}
                      badge={usati > 0 && <span className="rounded bg-emerald-700 px-1 font-mono text-[11px] font-bold text-white">+{usati}</span>}
                      togliTutte={usati ? () => togliTutti(a => a.fonte === "inv" && chiaveAggiunto(a) === r.key) : undefined}
                      togliUna={usati ? () => togliUltimo(a => a.fonte === "inv" && chiaveAggiunto(a) === r.key) : undefined}
                      mettiUna={puoi > 0 ? () => aggiungi(c, "inv", r) : undefined} mettiTutte={puoi > 0 ? () => aggiungiN(c, "inv", puoi, r) : undefined}
                      titoli={[t("mxTogliAggiunte", uiLang), t("mxTogliAggiunta", uiLang), t("mxAggiungiUna", uiLang), t("mxAggiungiTutte", uiLang)]} />
                  </div>
                );
              }))}
            {scheda === "db" && (database.length === 0
              ? <div className="p-2 text-slate-500">{t(q.length < 2 ? "plannerEditTypeToSearch" : "plannerEditNoResults", uiLang)}</div>
              : <>
                {database.slice(0, LIMITE_RISULTATI).map(f => {
                  const i = livelloDi(f);
                  const c = f.livelli[i]!;
                  // aggiunti di questa famiglia (qualunque livello)
                  const ids = new Set(f.livelli.map(l => l.entityId));
                  const k = f.livelli.reduce((s, l) => s + (aggiuntiPer.get(l.entityId) ?? 0), 0);
                  return (
                    <div key={f.key} className={`${colonneAgg} border-t border-slate-800 px-2 py-1 ${k ? "bg-emerald-950/40" : "hover:bg-slate-900"}`}>
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Colore c={c} />
                        <span className={`truncate ${k ? "text-emerald-300" : "text-slate-200"}`} title={c.name}>{f.name}</span>
                        <BadgeFrammenti id={c.entityId} f={candidati.frammenti} />
                        {avvisoLimite(c.entityId)}
                        {f.livelli.length > 1 && (
                          <select value={i} onChange={e => setLivelloScelto(new Map(livelloScelto).set(f.key, Number(e.currentTarget.value)))} aria-label={`${t("plannerEditLevelLabel", uiLang)} · ${f.name}`}
                            className="max-w-[9rem] shrink-0 rounded border border-slate-700 bg-slate-900 px-1 text-[12px] text-slate-200">
                            {f.livelli.map((l, j) => <option key={l.entityId} value={j}>{l.level ? etichettaLivello(l) : l.name}{f.livelli.filter(x => x.level === l.level).length > 1 ? ` · ${l.name}` : ""}</option>)}
                          </select>
                        )}
                      </span>
                      <Area w={c.w} h={c.h} />
                      <Pop v={popDi(c.entityId, "db")} className="justify-self-center" />
                      <Eff v={candidati.efficienza.get(c.entityId)} />
                      <span />
                      {/* dal database non c'è un numero di copie: » resta spento */}
                      <QuattroPulsanti bloccato={bloccato}
                        badge={k > 0 && <span className="rounded bg-emerald-700 px-1 font-mono text-[11px] font-bold text-white">+{k}</span>}
                        togliTutte={k ? () => togliTutti(a => a.fonte === "db" && ids.has(a.c.entityId)) : undefined}
                        togliUna={k ? () => togliUltimo(a => a.fonte === "db" && ids.has(a.c.entityId)) : undefined}
                        mettiUna={posti(c.entityId) > 0 ? () => aggiungi(c, "db") : undefined}
                        titoli={[t("mxTogliAggiunte", uiLang), t("mxTogliAggiunta", uiLang), t("mxAggiungiUna", uiLang), t("mxAggiungiTutte", uiLang)]} />
                    </div>
                  );
                })}
                {database.length > LIMITE_RISULTATI && <div className="p-2 text-slate-500">{t("plannerEditMoreResults", uiLang, database.length - LIMITE_RISULTATI)}</div>}
                {q.length < 2 && <div className="border-t border-slate-800 p-2 text-slate-500">{t("plannerEditTypeToSearch", uiLang)}</div>}
              </>)}
          </div>
          </>}
        </div>
      </div>

      {/* (04/12/2026, utente) Cosa cambia: dopo le tabelle degli edifici */}
      {differenze && <TabellaDifferenze delta={differenze.delta} uiLang={uiLang} className="mt-3" />}

      {/* (03/12/2026, utente) Quanto valgono i TPS e MASSIMIZZA TUTTO: con le modifiche vere del Planner,
          sempre insieme alle liste (prima stava in Massimizza produzioni, obiettivo TPS) */}
      {!visitata && <PannelloTps citta={citta} m={modifiche} candidati={candidati} uso={usoTps} setUso={setUsoTps} bersaglio={bersaglio} setBersaglio={setBersaglio}
        celleSbloccate={celleSbloccate - celleSpazi(modifiche)} onSoluzione={m2 => setModifiche(conSpazi(m2))} bloccato={bloccato}
        lucchetti={lucchetti} onProtetti={setProtetti} uiLang={uiLang} />}
    </div>
  );
}
