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

import { useMemo, useState } from "react";
import type { CityMapBuilding } from "../data/cityMap";
import { t, type UiLang } from "../data/ui-strings";
import { FALLBACK_ERA, ageName } from "../data/ages";
import { MAP_COLOR_GREAT_BUILDING, MAP_COLOR_MILITARY, MAP_COLOR_MILITARY2, MAP_COLOR_NO_ROAD_REQUIRED, MAP_COLOR_ROAD2_REQUIRED, MAP_COLOR_ROAD_REQUIRED } from "../components/cityMapPng";
import { anelliSenzaInizio } from "./catene";
import TabellaDifferenze, { Pop } from "./TabellaDifferenze";
import { formatInt } from "../utils/format";
import { iconPop } from "../assets/icons";
import { contaModifiche, deltaModifiche, NESSUNA_MODIFICA, riepilogoCelle, type Aggiunto, type CandidatiPlanner, type CandidatoEra, type CandidatoPlanner, type FamigliaPlanner, type Modifiche } from "./modificheCitta";
import { chiaveAggiunto, copieDisponibili, eraInferiore, popolazioneDopo, risorseUsate } from "./massimizza";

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
  uiLang: UiLang;
}

/** Quadratino col colore della mappa (strada / due corsie / senza strada / GE / militare). */
function Colore({ c }: { c: Pick<CandidatoPlanner, "roadLevel" | "isGreatBuilding" | "isMilitary"> }) {
  const col = c.isGreatBuilding ? MAP_COLOR_GREAT_BUILDING : c.isMilitary ? (c.roadLevel >= 2 ? MAP_COLOR_MILITARY2 : MAP_COLOR_MILITARY)
    : c.roadLevel >= 2 ? MAP_COLOR_ROAD2_REQUIRED : c.roadLevel > 0 ? MAP_COLOR_ROAD_REQUIRED : MAP_COLOR_NO_ROAD_REQUIRED;
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: col }} />;
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const LIMITE_RISULTATI = 60;
let contatoreUid = 0;

export default function ModificaCitta({ citta, cittaModificata, modifiche, setModifiche, candidati, celleSbloccate, scollegati, bloccato, inCorsa, onChiudi, uiLang }: Props) {
  const [cercaCitta, setCercaCitta] = useState("");
  const [ordine, setOrdine] = useState<"nome" | "eff">("eff");
  const [scheda, setScheda] = useState<"inv" | "db">("inv");
  const [cercaAgg, setCercaAgg] = useState("");
  /** Ordine della colonna "Aggiungi": per nome o più efficienti prima. */
  const [ordineAgg, setOrdineAgg] = useState<"nome" | "eff">("eff");
  /** Livello scelto per famiglia del database (indice in `livelli`; default l'ultimo). */
  const [livelloScelto, setLivelloScelto] = useState<ReadonlyMap<string, number>>(new Map());

  // ── Colonna "In città": edifici raggruppati per tipo (municipio e strade esclusi)
  const gruppi = useMemo(() => {
    const m = new Map<string, { entityId: string; name: string; w: number; h: number; ids: string[]; era?: string; c: Pick<CandidatoPlanner, "roadLevel" | "isGreatBuilding" | "isMilitary"> }>();
    for (const b of citta) {
      if (b.type === "street" || b.type === "main_building") continue;
      const g = m.get(b.entityId);
      if (g) g.ids.push(b.mapEntityId);
      else m.set(b.entityId, { entityId: b.entityId, name: b.name, w: b.w, h: b.h, ids: [b.mapEntityId], era: b.era, c: { roadLevel: b.roadLevel ?? 1, isGreatBuilding: b.isGreatBuilding, isMilitary: b.isMilitary } });
    }
    return [...m.values()];
  }, [citta]);
  const gruppiVisibili = useMemo(() => {
    const q = norm(cercaCitta.trim());
    const eff = (id: string) => candidati.efficienza.get(id) ?? Infinity;
    return gruppi.filter(g => !q || norm(g.name).includes(q))
      .sort((a, b) => (ordine === "eff" ? eff(a.entityId) - eff(b.entityId) : 0) || a.name.localeCompare(b.name));
  }, [gruppi, cercaCitta, ordine, candidati.efficienza]);

  const togli = (ids: string[]) => {
    const id = ids.find(i => !modifiche.tolti.has(i));
    if (id) setModifiche({ ...modifiche, tolti: new Set([...modifiche.tolti, id]) });
  };
  const rimetti = (ids: string[]) => {
    const id = ids.find(i => modifiche.tolti.has(i));
    if (!id) return;
    const tolti = new Set(modifiche.tolti); tolti.delete(id);
    setModifiche({ ...modifiche, tolti });
  };
  const aggiungi = (c: CandidatoPlanner, fonte: Aggiunto["fonte"], r?: CandidatoEra) =>
    setModifiche({ ...modifiche, aggiunti: [...modifiche.aggiunti, { uid: `${Date.now().toString(36)}-${++contatoreUid}`, c, fonte, ...(r ? { riga: r.key } : {}), ...(r?.era ? { era: r.era } : {}) }] });
  const togliAggiunto = (uid: string) => setModifiche({ ...modifiche, aggiunti: modifiche.aggiunti.filter(a => a.uid !== uid) });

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
  /** Efficienza per l'aggiunta: più efficienti prima (senza dato in fondo). */
  const effAgg = (id: string) => candidati.efficienza.get(id) ?? -Infinity;
  const livelloDi = (f: FamigliaPlanner) => Math.min(livelloScelto.get(f.key) ?? f.livelli.length - 1, f.livelli.length - 1);
  const inventario = useMemo(() => {
    // righe senza copie possibili (kit o edifici usati altrove) nascoste, se non ne hai messe
    const l = righeInv.filter(r => (!q || norm(r.c.name).includes(q))
      && ((usatiInv.get(r.key) ?? 0) > 0 || copieDisponibili(r.c, 0, usate, candidati.scorte) > 0));
    return ordineAgg === "eff" ? [...l].sort((a, b) => effAgg(b.c.entityId) - effAgg(a.c.entityId) || a.c.name.localeCompare(b.c.name))
      : [...l].sort((a, b) => a.c.name.localeCompare(b.c.name));
  }, [righeInv, q, ordineAgg, usatiInv, usate, candidati.scorte]); // eslint-disable-line react-hooks/exhaustive-deps
  const database = useMemo(() => {
    if (q.length < 2) return [];
    const l = candidati.database.filter(f => norm(f.name).includes(q) || f.livelli.some(x => norm(x.name).includes(q)));
    const e = (f: FamigliaPlanner) => effAgg(f.livelli[livelloDi(f)]!.entityId);
    return ordineAgg === "eff" ? l.sort((a, b) => e(b) - e(a) || a.name.localeCompare(b.name)) : l;
  }, [candidati.database, q, ordineAgg, livelloScelto]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Riepilogo e avvisi
  const prima = riepilogoCelle(citta, celleSbloccate), dopo = riepilogoCelle(cittaModificata, celleSbloccate);
  const tolti = citta.filter(b => modifiche.tolti.has(b.mapEntityId));
  const celleTolte = tolti.reduce((s, b) => s + b.w * b.h, 0);
  const celleAggiunte = modifiche.aggiunti.reduce((s, a) => s + a.c.w * a.c.h, 0);
  const geTolti = tolti.some(b => b.isGreatBuilding);
  const anelliSoli = useMemo(() => {
    const prima0 = new Set(anelliSenzaInizio(citta));
    return anelliSenzaInizio(cittaModificata).filter(n => !prima0.has(n));
  }, [citta, cittaModificata]);
  const n = contaModifiche(modifiche);
  // Tabella delle differenze (11/11/2026, utente): aggiunti − tolti, colonna per colonna
  const differenze = useMemo(() => (n && candidati.valori ? deltaModifiche(citta, modifiche, candidati.valori) : null), [n, citta, modifiche, candidati.valori]);
  const alleatiTolti = tolti.reduce((s, b) => s + (candidati.alleati?.get(b.mapEntityId) ?? 0), 0);
  // (03/12/2026, utente) Popolazione libera dopo le modifiche: sotto zero gli edifici non si possono posizionare
  const popOggi = candidati.popolazioneLibera, valori = candidati.valori;
  const popDopo = useMemo(() => (popOggi === undefined || !valori ? undefined
    : popolazioneDopo(citta, modifiche, valori, popOggi, b => b.isInactive || !!scollegati?.has(b.mapEntityId))), [popOggi, valori, citta, modifiche, scollegati]);
  /** Popolazione di una copia (colonna Pop.). */
  const popDi = (id: string, fonte: "citta" | "inv" | "db", era?: string) => valori?.(id, fonte, era)?.b.pop;
  const cellaPop = (v?: number) => <span className="w-16 shrink-0 text-right"><Pop v={v} className="" /></span>;

  const etichettaLivello = (c: CandidatoPlanner) => (c.level ? t("plannerLevel", uiLang, c.level) : "");
  /** Riga delle liste: con modifiche, sfondo tinto e barra a sinistra (rosso = tolti, verde = aggiunti). */
  const riga = (stato?: "tolto" | "aggiunto") => `flex items-center gap-2 rounded border-l-4 px-2 py-1 ${
    stato === "tolto" ? "border-red-500 bg-red-950/40 hover:bg-red-950/60"
    : stato === "aggiunto" ? "border-emerald-500 bg-emerald-950/40 hover:bg-emerald-950/60"
    : "border-transparent hover:bg-slate-800/60"}`;
  /** Edifici aggiunti per entityId (da inventario e database). */
  const aggiuntiPer = new Map<string, number>();
  for (const a of modifiche.aggiunti) aggiuntiPer.set(a.c.entityId, (aggiuntiPer.get(a.c.entityId) ?? 0) + 1);
  const badgeAggiunti = (k: number) => (k ? <span className="rounded bg-emerald-700 px-1 text-[11px] font-bold text-white">+{k}</span> : null);
  const pulsante = "rounded border px-2 leading-5 font-bold disabled:opacity-30";

  return (
    <div className="mx-3 mt-3 rounded border-2 border-teal-600/70 bg-slate-950/70 p-3 text-[13px]">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <b className="text-teal-300">{t("plannerEditCity", uiLang)}</b>
        <span className="text-slate-400">{t("plannerEditCityIntro", uiLang)}</span>
        <span className="ml-auto flex gap-2">
          <button type="button" disabled={!n || bloccato} onClick={() => setModifiche(NESSUNA_MODIFICA)}
            className="rounded border border-slate-500 px-2 py-0.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40">{t("plannerEditCityRestore", uiLang)}</button>
          <button type="button" onClick={onChiudi} aria-label={t("plannerClose", uiLang)}
            className="rounded px-2 text-lg leading-none text-slate-400 hover:bg-slate-800 hover:text-white">✕</button>
        </span>
      </div>

      {/* Riepilogo */}
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 rounded bg-slate-900 px-2 py-1.5">
        <span>{t("plannerEditRemoved", uiLang)} <b className="text-red-300">{tolti.length}</b> ({celleTolte ? `−${celleTolte}` : "0"} {t("plannerEditCells", uiLang)})</span>
        <span>{t("plannerEditAdded", uiLang)} <b className="text-emerald-300">{modifiche.aggiunti.length}</b> ({celleAggiunte ? `+${celleAggiunte}` : "0"} {t("plannerEditCells", uiLang)})</span>
        <span>{t("plannerEditFree", uiLang)} <b className={dopo.libere < prima.stradeAttuali ? "text-amber-300" : "text-slate-100"}>{dopo.libere}</b>
          <span className="text-slate-500"> {t("plannerEditFreeNow", uiLang, prima.libere, prima.stradeAttuali)}</span></span>
        {popOggi !== undefined && popDopo !== undefined && (
          <span className="flex items-center gap-1"><img src={iconPop} alt="" className="h-4 w-4 object-contain" />{t("mxPopLibera", uiLang)}
            <b className={`font-mono ${popDopo < 0 ? "text-red-400" : "text-sky-300"}`}>{formatInt(Math.round(popOggi))}{n > 0 ? ` → ${formatInt(Math.round(popDopo))}` : ""}</b></span>
        )}
      </div>

      {/* Elenco delle modifiche, ognuna annullabile */}
      {n > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {[...new Map(tolti.map(b => [b.entityId, b])).values()].map(b => {
            const k = tolti.filter(x => x.entityId === b.entityId).length;
            return (
              <span key={`t-${b.entityId}`} className="inline-flex items-center gap-1 rounded border border-red-800 bg-red-950/50 px-1.5 text-red-200">
                − {b.name}{k > 1 ? ` ×${k}` : ""}
                <button type="button" disabled={bloccato} onClick={() => rimetti(tolti.filter(x => x.entityId === b.entityId).map(x => x.mapEntityId))}
                  title={t("plannerEditUndo", uiLang)} className="px-0.5 text-red-300 hover:text-white disabled:opacity-30">×</button>
              </span>
            );
          })}
          {modifiche.aggiunti.map(a => (
            <span key={a.uid} className="inline-flex items-center gap-1 rounded border border-emerald-800 bg-emerald-950/50 px-1.5 text-emerald-200">
              + {a.c.name}
              <button type="button" disabled={bloccato} onClick={() => togliAggiunto(a.uid)}
                title={t("plannerEditUndo", uiLang)} className="px-0.5 text-emerald-300 hover:text-white disabled:opacity-30">×</button>
            </span>
          ))}
        </div>
      )}

      {/* Cosa cambia: una riga di icone e una di differenze (verde = di più, rosso = di meno) */}
      {differenze && <TabellaDifferenze delta={differenze.delta} uiLang={uiLang} />}

      {/* Messaggi, tutti dopo la tabella (utente 11/11): stato del Planner, poi gli avvisi.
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

      <div className="grid gap-3 md:grid-cols-2">
        {/* In città */}
        <div className="min-w-0 rounded border border-slate-800">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-2 py-1.5">
            <b className="text-slate-200">{t("plannerEditInCity", uiLang)}</b>
            <input type="search" value={cercaCitta} onInput={e => setCercaCitta(e.currentTarget.value)} placeholder={t("plannerEditSearch", uiLang)}
              className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-100" />
            <select value={ordine} onChange={e => setOrdine(e.currentTarget.value as "nome" | "eff")} aria-label={t("plannerEditSortLabel", uiLang)}
              className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-200">
              <option value="nome">{t("plannerEditSortName", uiLang)}</option>
              <option value="eff">{t("plannerEditSortEff", uiLang)}</option>
            </select>
          </div>
          <div className="max-h-80 overflow-y-auto p-1">
            {gruppiVisibili.map(g => {
              const k = g.ids.filter(i => modifiche.tolti.has(i)).length, restano = g.ids.length - k;
              const eff = candidati.efficienza.get(g.entityId);
              return (
                <div key={g.entityId} className={riga(k ? "tolto" : undefined)}>
                  <Colore c={g.c} />
                  <span className={`min-w-0 flex-1 truncate ${!k ? "text-slate-200" : restano ? "text-red-300" : "text-red-400/70 line-through"}`} title={g.name}>{g.name}</span>
                  {cellaPop(popDi(g.entityId, "citta", g.era))}
                  {ordine === "eff" && eff !== undefined && <span className="text-[11px] text-amber-400">{eff.toFixed(1)}</span>}
                  <span className="text-[11px] text-slate-500">{g.w}×{g.h}</span>
                  {k > 0 && <span className="rounded bg-red-700 px-1 text-[11px] font-bold text-white">−{k}</span>}
                  <span className="w-8 text-right text-slate-300" title={t("plannerEditLeft", uiLang)}>{restano}</span>
                  <button type="button" disabled={bloccato || !restano} onClick={() => togli(g.ids)} title={t("plannerEditRemove", uiLang)}
                    className={`${pulsante} border-red-700 text-red-300 hover:bg-red-950`}>−</button>
                  <button type="button" disabled={bloccato || !k} onClick={() => rimetti(g.ids)} title={t("plannerEditUndo", uiLang)}
                    className={`${pulsante} border-slate-600 text-slate-300 hover:bg-slate-800`}>↺</button>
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
              {(["inv", "db"] as const).map(s => (
                <button key={s} type="button" aria-pressed={scheda === s} onClick={() => setScheda(s)}
                  className={`px-2 py-0.5 text-[12px] font-bold ${scheda === s ? "bg-teal-700 text-white" : "text-slate-300 hover:bg-slate-800"}`}>
                  {t(s === "inv" ? "plannerEditFromInventory" : "plannerEditFromDatabase", uiLang)}
                </button>
              ))}
            </span>
            <input type="search" value={cercaAgg} onInput={e => setCercaAgg(e.currentTarget.value)} placeholder={t("plannerEditSearch", uiLang)}
              className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-100" />
            <select value={ordineAgg} onChange={e => setOrdineAgg(e.currentTarget.value as "nome" | "eff")} aria-label={t("plannerEditSortLabel", uiLang)}
              className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-200">
              <option value="nome">{t("plannerEditSortName", uiLang)}</option>
              <option value="eff">{t("plannerEditSortEffBest", uiLang)}</option>
            </select>
          </div>
          <div className="max-h-80 overflow-y-auto p-1">
            {scheda === "inv" && (inventario.length === 0
              ? <div className="p-2 text-slate-500">{t(candidati.inventario.length ? "plannerEditNoResults" : "plannerEditNoInventory", uiLang)}</div>
              : inventario.map(r => {
                const c = r.c, usati = usatiInv.get(r.key) ?? 0, resta = copieDisponibili(c, usati, usate, candidati.scorte);
                return (
                  <div key={r.key} className={riga(usati ? "aggiunto" : undefined)}>
                    <Colore c={c} />
                    {/* nome e badge KIT / era inferiore subito dopo (come in Massimizza produzioni) */}
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                      <span className={`truncate ${usati ? "text-emerald-300" : "text-slate-200"}`} title={c.name}>{c.name}</span>
                      {c.daKit && <span className="shrink-0 rounded border border-teal-700 px-1 text-[10px] font-bold text-teal-300" title={t("mxKitTitle", uiLang)}>KIT</span>}
                      {eraInferiore(r.era, candidati.eraGiocatore) && r.era && <span className="shrink-0 whitespace-nowrap rounded border border-orange-800 px-1 text-[10px] text-orange-300" title={t("mxEraInferiore", uiLang)}>▼ {ageName(r.era, uiLang)}</span>}
                    </span>
                    {cellaPop(popDi(c.entityId, "inv", r.era))}
                    {ordineAgg === "eff" && candidati.efficienza.has(c.entityId) && <span className="text-[11px] text-amber-400">{candidati.efficienza.get(c.entityId)!.toFixed(1)}</span>}
                    <span className="text-[11px] text-slate-500">{c.w}×{c.h}</span>
                    {badgeAggiunti(usati)}
                    <span className="w-8 text-right text-slate-300" title={t("plannerEditAvailable", uiLang)}>{resta}</span>
                    <button type="button" disabled={bloccato || resta <= 0} onClick={() => aggiungi(c, "inv", r)} title={t("plannerEditAddOne", uiLang)}
                      className={`${pulsante} border-emerald-600 text-emerald-300 hover:bg-emerald-950`}>+</button>
                  </div>
                );
              }))}
            {scheda === "db" && (q.length < 2
              ? <div className="p-2 text-slate-500">{t("plannerEditTypeToSearch", uiLang)}</div>
              : database.length === 0 ? <div className="p-2 text-slate-500">{t("plannerEditNoResults", uiLang)}</div>
              : <>
                {database.slice(0, LIMITE_RISULTATI).map(f => {
                  const i = livelloDi(f);
                  const c = f.livelli[i]!;
                  // aggiunti di questa famiglia (qualunque livello)
                  const k = f.livelli.reduce((s, l) => s + (aggiuntiPer.get(l.entityId) ?? 0), 0);
                  return (
                    <div key={f.key} className={riga(k ? "aggiunto" : undefined)}>
                      <Colore c={c} />
                      <span className={`min-w-0 flex-1 truncate ${k ? "text-emerald-300" : "text-slate-200"}`} title={c.name}>{f.name}</span>
                      {badgeAggiunti(k)}
                      {cellaPop(popDi(c.entityId, "db"))}
                      {ordineAgg === "eff" && candidati.efficienza.has(c.entityId) && <span className="text-[11px] text-amber-400">{candidati.efficienza.get(c.entityId)!.toFixed(1)}</span>}
                      {f.livelli.length > 1 && (
                        <select value={i} onChange={e => setLivelloScelto(new Map(livelloScelto).set(f.key, Number(e.currentTarget.value)))} aria-label={`${t("plannerEditLevelLabel", uiLang)} · ${f.name}`}
                          className="max-w-[9rem] rounded border border-slate-700 bg-slate-900 px-1 text-[12px] text-slate-200">
                          {f.livelli.map((l, j) => <option key={l.entityId} value={j}>{l.level ? etichettaLivello(l) : l.name}{f.livelli.filter(x => x.level === l.level).length > 1 ? ` · ${l.name}` : ""}</option>)}
                        </select>
                      )}
                      <span className="text-[11px] text-slate-500">{c.w}×{c.h}</span>
                      <button type="button" disabled={bloccato} onClick={() => aggiungi(c, "db")} title={t("plannerEditAddOne", uiLang)}
                        className={`${pulsante} border-emerald-600 text-emerald-300 hover:bg-emerald-950`}>+</button>
                    </div>
                  );
                })}
                {database.length > LIMITE_RISULTATI && <div className="p-2 text-slate-500">{t("plannerEditMoreResults", uiLang, database.length - LIMITE_RISULTATI)}</div>}
              </>)}
          </div>
        </div>
      </div>
    </div>
  );
}
