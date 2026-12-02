// ─────────────────────────────────────────────────────────────────────────────
//  planner/MassimizzaProduzioni.tsx — Pannello "Massimizza produzioni" (02/12/2026)
//
//  Si sceglie un obiettivo (una produzione); a sinistra gli edifici della città
//  che si possono togliere (GE e produttori dell'obiettivo esclusi), con
//  l'efficienza solo come informazione; a destra le copie dell'inventario che
//  producono l'obiettivo, una riga per era (segnate quelle di un'era inferiore),
//  e i moltiplicatori. Sotto: totale dell'obiettivo prima → dopo, saldo delle
//  caselle, avvisi (spazio: avviso; popolazione: Applica spento) e la tabella
//  "Cosa cambia" di Modifica città. "Applica" sostituisce le modifiche di
//  Modifica città con queste. Logica in massimizza.ts.
// ─────────────────────────────────────────────────────────────────────────────

import { useMemo, useState } from "react";
import type { CityMapBuilding } from "../data/cityMap";
import { t, type UiKey, type UiLang } from "../data/ui-strings";
import { ageName } from "../data/ages";
import { formatDecimal, formatInt } from "../utils/format";
import * as I from "../assets/icons";
import { SET_DI_EDIFICI } from "./catene";
import TabellaDifferenze from "./TabellaDifferenze";
import { applicaModifiche, contaModifiche, deltaModifiche, NESSUNA_MODIFICA, riepilogoCelle, type CandidatiPlanner, type CandidatoEra, type Modifiche } from "./modificheCitta";
import { boostObiettivo, chiaveAggiunto, chiaveInv, copieDisponibili, eraInferiore, risorseUsate, obiettivo, OBIETTIVI, produce, totaleObiettivo, valoreObiettivo, vociCitta, type IdObiettivo } from "./massimizza";

export interface StatoMassimizza { ob: IdObiettivo; m: Modifiche }
export const STATO_MASSIMIZZA_INIZIALE: StatoMassimizza = { ob: "fsp", m: NESSUNA_MODIFICA };

interface Props {
  /** Città vera (senza le modifiche di Modifica città). */
  citta: readonly CityMapBuilding[];
  candidati: CandidatiPlanner;
  celleSbloccate: number;
  stato: StatoMassimizza;
  setStato: (s: StatoMassimizza) => void;
  /** Copie scollegate dalla strada in città (mapEntityId): oggi non producono. */
  scollegati?: ReadonlySet<string>;
  /** Tipi scollegati (entityId) che l'utente fa collegare nella nuova disposizione. */
  daCollegare?: ReadonlySet<string>;
  /** Ricerca in corso (non in pausa): niente Applica. */
  bloccato: boolean;
  /** Planner avviato: applicare le scelte lo riavvia. */
  inCorsa: boolean;
  onApplica: (m: Modifiche) => void;
  onChiudi: () => void;
  uiLang: UiLang;
}

/** Pulsanti degli obiettivi: icona del gioco, nome e suggerimento. */
const ASPETTO: Record<IdObiettivo, { icon: string; label: UiKey; title?: UiKey }> = {
  mon: { icon: I.iconMon, label: "diffCoins" },
  mat: { icon: I.iconMat, label: "diffMaterials" },
  fp: { icon: I.iconFP, label: "diffForgePoints" },
  med: { icon: I.iconMed, label: "diffMedals" },
  beni: { icon: I.iconBeni, label: "diffGoods", title: "mxObBeniTitle" },
  benisp: { icon: I.iconBeniSp, label: "diffGoodsSpecial" },
  fur: { icon: I.iconFUR, label: "diffRogues" },
  fsp: { icon: I.iconFSP, label: "mxObFsp", title: "prodRushSpecial" },
  tpm: { icon: I.iconTPM, label: "mxObTpm", title: "prodRushMaterials" },
  tpb: { icon: I.iconTPB, label: "mxObTpb", title: "prodRushGoods" },
  adm: { icon: I.iconAiuto, label: "diffMassAid" },
  mod: { icon: I.iconOneUp, label: "diffOneUpKit" },
  rin: { icon: I.iconRinn, label: "diffRenovationKit" },
  imm: { icon: I.iconImm, label: "diffStoreBuilding" },
};

/** Popolazione di una copia come nella tabella degli edifici: verde se la dà, rossa se la consuma, vuota se 0. */
const Pop = ({ v }: { v?: number }) => (v ? <span className={`badge-value justify-self-start ${v < 0 ? "badge-value-red" : "badge-value-green"}`}>{formatInt(v)}</span> : <span />);

/** Numero senza segno: intero se lo è, altrimenti un decimale. */
const num = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? formatInt(r) : formatDecimal(r, 1); };
const conSegno = (v: number) => { const r = Math.round(v * 10) / 10; return r > 0 ? `+${num(r)}` : r < 0 ? `−${num(-r)}` : "0"; };

type ChiaveL = "nome" | "caselle" | "pop" | "eff" | "copie";
type ChiaveR = "nome" | "caselle" | "pop" | "perCas" | "val" | "copie";
interface Ordine<K> { k: K; dir: 1 | -1 }
let contatoreUid = 0;

export default function MassimizzaProduzioni({ citta, candidati, celleSbloccate, stato, setStato, scollegati, daCollegare, bloccato, inCorsa, onApplica, onChiudi, uiLang }: Props) {
  const { m } = stato;
  const ob = obiettivo(stato.ob);
  const nomeOb = t(ASPETTO[ob.id].label, uiLang) as string;
  const valori = candidati.valori;
  const [ordL, setOrdL] = useState<Ordine<ChiaveL>>({ k: "eff", dir: 1 });
  const [ordR, setOrdR] = useState<Ordine<ChiaveR>>({ k: "perCas", dir: -1 });
  const setM = (nuova: Modifiche) => setStato({ ob: stato.ob, m: nuova });

  // Copie che non producono: inattive (evento finito) o scollegate; "dopo" restano spente
  // quelle scollegate che l'utente non fa collegare (interruttori del Planner).
  const spentaOra = (b: CityMapBuilding) => b.isInactive || !!scollegati?.has(b.mapEntityId);
  const spentaDopo = (b: CityMapBuilding) => b.isInactive || (!!scollegati?.has(b.mapEntityId) && !daCollegare?.has(b.entityId));

  // ── Sacrificabili: copie della città per edificio ed era (municipio, strade, GE e produttori
  //    esclusi; un inattivo non produce, quindi resta anche se il suo tipo produrrebbe l'obiettivo)
  const gruppi = useMemo(() => {
    const g = new Map<string, { key: string; entityId: string; name: string; area: number; ids: string[]; era?: string; inferiore: boolean; alleato: boolean; set: boolean; inattivo: boolean; scollegato: boolean; eff?: number; pop?: number }>();
    for (const b of citta) {
      if (b.type === "street" || b.type === "main_building" || b.isGreatBuilding) continue;
      const v = valori?.(b.entityId, "citta", b.era)?.b;
      if (v && produce(v, ob) && !b.isInactive) continue;
      const key = `${chiaveInv(b.entityId, b.era)}|${b.isInactive ? "i" : ""}`;
      const alleato = (candidati.alleati?.get(b.mapEntityId) ?? 0) > 0, scollegato = !!scollegati?.has(b.mapEntityId);
      const x = g.get(key);
      if (x) { x.ids.push(b.mapEntityId); x.alleato ||= alleato; x.scollegato ||= scollegato; continue; }
      g.set(key, { key, entityId: b.entityId, name: b.name, area: b.w * b.h, ids: [b.mapEntityId], era: b.era, inferiore: eraInferiore(b.era, candidati.eraGiocatore),
        alleato, set: SET_DI_EDIFICI.has(b.entityId), inattivo: b.isInactive, scollegato, eff: b.isInactive ? 0 : candidati.efficienza.get(b.entityId), pop: v?.pop });
    }
    // togliendo una copia: prima le scollegate, per ultime quelle che ospitano alleati
    const peso = (id: string) => ((candidati.alleati?.get(id) ?? 0) > 0 ? 2 : 0) - (scollegati?.has(id) ? 1 : 0);
    for (const x of g.values()) x.ids.sort((a, b) => peso(a) - peso(b));
    return [...g.values()];
  }, [citta, valori, ob, candidati.alleati, candidati.eraGiocatore, candidati.efficienza, scollegati]);

  // ── Dall'inventario: produttori dell'obiettivo e moltiplicatori, una riga per era
  const righeInv = useMemo(() => {
    const fonte: readonly CandidatoEra[] = candidati.inventarioEre ?? candidati.inventario.map(c => ({ key: c.entityId, c }));
    const produttori: Array<{ key: string; r: CandidatoEra; v: number; boost: number; inferiore: boolean; pop: number }> = [];
    const moltiplicatori: typeof produttori = [];
    for (const r of fonte) {
      const b = valori?.(r.c.entityId, "inv", r.era)?.b;
      if (!b) continue;
      const riga = { key: r.key, r, v: valoreObiettivo(b, ob), boost: boostObiettivo(b, ob), inferiore: eraInferiore(r.era, candidati.eraGiocatore), pop: b.pop };
      if (riga.v > 0) produttori.push(riga);
      else if (riga.boost > 0) moltiplicatori.push(riga);
    }
    return { produttori, moltiplicatori };
  }, [candidati.inventarioEre, candidati.inventario, candidati.eraGiocatore, valori, ob]);

  /** Edifici in inventario e kit già usati dagli aggiunti (scorte condivise fra le righe). */
  const usate = useMemo(() => risorseUsate(m.aggiunti), [m.aggiunti]);
  const usati = useMemo(() => {
    const u = new Map<string, number>();
    for (const a of m.aggiunti) u.set(chiaveAggiunto(a), (u.get(chiaveAggiunto(a)) ?? 0) + 1);
    return u;
  }, [m.aggiunti]);

  // ── Azioni
  const togli = (ids: string[], tutte: boolean) => {
    const liberi = ids.filter(i => !m.tolti.has(i));
    if (liberi.length) setM({ ...m, tolti: new Set([...m.tolti, ...(tutte ? liberi : liberi.slice(0, 1))]) });
  };
  const rimetti = (ids: string[]) => {
    const id = [...ids].reverse().find(i => m.tolti.has(i));
    if (!id) return;
    const tolti = new Set(m.tolti); tolti.delete(id);
    setM({ ...m, tolti });
  };
  const aggiungi = (r: CandidatoEra) =>
    setM({ ...m, aggiunti: [...m.aggiunti, { uid: `mx-${Date.now().toString(36)}-${++contatoreUid}`, c: r.c, fonte: "inv", riga: r.key, ...(r.era ? { era: r.era } : {}) }] });
  const togliAggiunto = (key: string) => {
    const i = m.aggiunti.map(chiaveAggiunto).lastIndexOf(key);
    if (i >= 0) setM({ ...m, aggiunti: m.aggiunti.filter((_, j) => j !== i) });
  };

  // ── Totali, caselle, popolazione, differenze
  const n = contaModifiche(m);
  const prima = useMemo(() => (valori ? totaleObiettivo(vociCitta(citta, NESSUNA_MODIFICA, valori, spentaOra), ob) : null), [citta, valori, ob, scollegati]); // eslint-disable-line react-hooks/exhaustive-deps
  const dopo = useMemo(() => (valori ? totaleObiettivo(vociCitta(citta, m, valori, spentaDopo), ob) : null), [citta, valori, ob, m, scollegati, daCollegare]); // eslint-disable-line react-hooks/exhaustive-deps
  const differenze = useMemo(() => (valori ? deltaModifiche(citta, m, valori) : null), [citta, m, valori]);
  const celle0 = riepilogoCelle(citta, celleSbloccate), celle1 = riepilogoCelle(applicaModifiche(citta, m), celleSbloccate);
  const celleTolte = citta.filter(b => m.tolti.has(b.mapEntityId)).reduce((s, b) => s + b.w * b.h, 0);
  const celleAggiunte = m.aggiunti.reduce((s, a) => s + a.c.w * a.c.h, 0);
  const saldoCelle = celleTolte - celleAggiunte;
  const mancanoCelle = n ? Math.max(0, celle0.stradeAttuali - celle1.libere) : 0;
  // popolazione libera dopo: come la tabella delle differenze, ma togliere una casa scollegata o
  // inattiva non costa abitanti (oggi non li dà); chi consuma popolazione la libera comunque
  const popDopo = useMemo(() => {
    if (candidati.popolazioneLibera === undefined || !valori) return undefined;
    let p = candidati.popolazioneLibera;
    for (const b of citta) {
      if (!m.tolti.has(b.mapEntityId)) continue;
      const v = valori(b.entityId, "citta", b.era)?.b.pop ?? 0;
      if (!(v > 0 && spentaOra(b))) p -= v;
    }
    for (const a of m.aggiunti) p += valori(a.c.entityId, a.fonte, a.era)?.b.pop ?? 0;
    return p;
  }, [candidati.popolazioneLibera, valori, citta, m, scollegati]); // eslint-disable-line react-hooks/exhaustive-deps
  const mancaPop = popDopo !== undefined && popDopo < 0 ? -popDopo : 0;

  // ── Ordinamento
  const ordina = <T,>(l: T[], dir: 1 | -1, val: (x: T) => number | string, nome: (x: T) => string) =>
    [...l].sort((a, b) => {
      const va = val(a), vb = val(b);
      const c = typeof va === "string" ? va.localeCompare(vb as string) : va - (vb as number);
      return c * dir || nome(a).localeCompare(nome(b));
    });
  const sinistra = ordina(gruppi, ordL.dir, g => {
    switch (ordL.k) {
      case "nome": return g.name;
      case "caselle": return g.area;
      case "pop": return g.pop ?? 0;
      case "eff": return g.eff ?? (ordL.dir > 0 ? Infinity : -Infinity);
      case "copie": return g.ids.length - g.ids.filter(i => m.tolti.has(i)).length;
    }
  }, g => g.name);
  // righe senza copie possibili (kit o edifici usati da altre righe) spariscono, se non ne hai messe
  const visibile = (x: { key: string; r: CandidatoEra }) => (usati.get(x.key) ?? 0) > 0 || copieDisponibili(x.r.c, 0, usate, candidati.scorte) > 0;
  const moltiplicatori = righeInv.moltiplicatori.filter(visibile);
  const destra = ordina(righeInv.produttori.filter(visibile), ordR.dir, x => {
    switch (ordR.k) {
      case "nome": return x.r.c.name;
      case "caselle": return x.r.c.w * x.r.c.h;
      case "pop": return x.pop;
      case "perCas": return x.v / (x.r.c.w * x.r.c.h);
      case "val": return x.v;
      case "copie": return copieDisponibili(x.r.c, usati.get(x.key) ?? 0, usate, candidati.scorte);
    }
  }, x => x.r.c.name);
  const clicL = (k: ChiaveL) => setOrdL(o => (o.k === k ? { k, dir: o.dir === 1 ? -1 : 1 } : { k, dir: k === "nome" || k === "eff" ? 1 : -1 }));
  const clicR = (k: ChiaveR) => setOrdR(o => (o.k === k ? { k, dir: o.dir === 1 ? -1 : 1 } : { k, dir: k === "nome" ? 1 : -1 }));
  /** Intestazione cliccabile; `icona`: al posto del testo (che resta nel suggerimento e per i lettori di schermo). */
  const intest = <K extends string,>(o: Ordine<K>, clic: (k: K) => void, k: K, testo: string, icona?: { src: string; dopo?: string }) => (
    <button type="button" onClick={() => clic(k)} title={icona ? `${testo} · ${t("mxOrdina", uiLang)}` : t("mxOrdina", uiLang)} aria-label={icona ? testo : undefined}
      className={`flex items-center gap-0.5 whitespace-nowrap text-left text-[11px] ${o.k === k ? "font-bold text-slate-100" : "text-slate-400 hover:text-slate-200"}`}>
      {icona ? <><img src={icona.src} alt="" className="h-4 w-4 object-contain" />{icona.dopo}</> : testo}
      <span className={`ml-0.5 ${o.k === k ? "text-amber-400" : "text-slate-600"}`}>{o.k === k ? (o.dir > 0 ? "▲" : "▼") : "↕"}</span>
    </button>
  );

  const etichettaEra = (era: string | undefined, inferiore: boolean) => inferiore && era
    ? <span className="shrink-0 whitespace-nowrap rounded border border-orange-800 px-1 text-[10px] text-orange-300" title={t("mxEraInferiore", uiLang)}>▼ {ageName(era, uiLang)}</span>
    : null;
  const pulsante = "h-6 w-6 shrink-0 rounded border text-[13px] font-bold leading-none disabled:opacity-30";
  const colonneL = "grid grid-cols-[minmax(0,1fr)_52px_64px_52px_52px_116px] items-center gap-x-2";
  const colonneR = "grid grid-cols-[minmax(0,1fr)_52px_64px_64px_52px_52px_88px] items-center gap-x-2";

  return (
    <div className="mx-3 mt-3 rounded border-2 border-emerald-600/70 bg-slate-950/70 p-3 text-[13px]">
      {/* Intestazione e obiettivi */}
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <b className="uppercase tracking-wider text-emerald-300">{t("r2PlMaximize", uiLang)}</b>
        <span className="text-slate-400">{t("mxIntro", uiLang)}</span>
        <span className="ml-auto flex items-center gap-2">
          <span className="text-[12px] text-slate-500">{t("mxRegola", uiLang)}</span>
          <button type="button" disabled={!n} onClick={() => setM(NESSUNA_MODIFICA)}
            className="rounded border border-slate-500 px-2 py-0.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40">{t("plannerEditCityRestore", uiLang)}</button>
          <button type="button" onClick={onChiudi} aria-label={t("plannerClose", uiLang)}
            className="rounded px-2 text-lg leading-none text-slate-400 hover:bg-slate-800 hover:text-white">✕</button>
        </span>
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label={t("mxObiettivo", uiLang)}>
        {OBIETTIVI.map(o => {
          const a = ASPETTO[o.id], attivo = o.id === ob.id;
          return (
            <button key={o.id} type="button" aria-pressed={attivo} onClick={() => !attivo && setStato({ ob: o.id, m: NESSUNA_MODIFICA })}
              title={t(a.title ?? a.label, uiLang)}
              className={`flex items-center gap-1.5 rounded border py-0.5 pl-1 pr-2 text-[12px] ${attivo ? "border-amber-500 bg-amber-950 font-bold text-amber-200" : "border-slate-700 text-slate-300 hover:bg-slate-800"}`}>
              <img src={a.icon} alt="" className="h-5 w-5 object-contain" />{t(a.label, uiLang)}
            </button>
          );
        })}
      </div>

      <div className="grid items-start gap-3 md:grid-cols-2">
        {/* Sacrificabili */}
        <div className="min-w-0 rounded border border-slate-800">
          <div className="flex flex-wrap items-baseline gap-2 border-b border-slate-800 px-2 py-1.5">
            <b className="text-red-300">{t("mxSacrificabili", uiLang)}</b>
            <span className="text-[12px] text-slate-500">{t("mxSacrificabiliNota", uiLang, nomeOb)}</span>
          </div>
          <div className={`${colonneL} px-2 py-1`}>
            {intest(ordL, clicL, "nome", t("mxColEdificio", uiLang) as string)}
            {intest(ordL, clicL, "caselle", t("mxColCaselle", uiLang) as string)}
            {intest(ordL, clicL, "pop", t("mxColPop", uiLang) as string)}
            {intest(ordL, clicL, "eff", t("mxColEff", uiLang) as string)}
            {intest(ordL, clicL, "copie", t("mxColCopie", uiLang) as string)}
            <span />
          </div>
          <div className="max-h-96 overflow-y-auto">
            {sinistra.length === 0 && <div className="p-2 text-slate-500">{t("mxNessunSacrificabile", uiLang)}</div>}
            {sinistra.map(g => {
              const k = g.ids.filter(i => m.tolti.has(i)).length, restano = g.ids.length - k;
              return (
                <div key={g.key} className={`${colonneL} border-t border-slate-800 px-2 py-1 ${k ? "bg-red-950/40" : "hover:bg-slate-900"}`}>
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className={`truncate ${!k ? "text-slate-200" : restano ? "text-red-300" : "text-red-400/70 line-through"}`} title={g.name}>{g.name}</span>
                    {g.alleato && <span className="shrink-0 text-[11px] text-amber-400" title={t("mxAlleatoTitle", uiLang)}>· {t("mxAlleato", uiLang)}</span>}
                    {g.set && <span className="shrink-0 text-[11px] text-amber-400" title={t("mxSetTitle", uiLang)}>· set</span>}
                    {g.inattivo && <span className="shrink-0 text-[11px] text-slate-400" title={t("mxInattivoTitle", uiLang)}>· {t("mxInattivo", uiLang)}</span>}
                    {g.scollegato && <span className="shrink-0 text-[11px] text-slate-400" title={t("mxScollegatoTitle", uiLang)}>· {t("mxScollegato", uiLang)}</span>}
                    {etichettaEra(g.era, g.inferiore)}
                  </span>
                  <span className="font-mono text-slate-300">{g.area}</span>
                  <Pop v={g.pop} />
                  <span className="font-mono text-slate-400">{g.eff !== undefined ? formatDecimal(g.eff, 1) : "–"}</span>
                  <span className="font-mono text-slate-200">{restano}</span>
                  <span className="flex items-center justify-end gap-1">
                    {k > 0 && <span className="rounded bg-red-700 px-1 font-mono text-[11px] font-bold text-white">−{k}</span>}
                    {k > 0 && <button type="button" onClick={() => rimetti(g.ids)} title={t("mxRimetti", uiLang)}
                      className={`${pulsante} border-slate-600 text-slate-300 hover:bg-slate-800`}>↺</button>}
                    <button type="button" disabled={!restano} onClick={() => togli(g.ids, true)} title={t("mxTogliTutte", uiLang)} aria-label={t("mxTogliTutte", uiLang)}
                      className={`${pulsante} border-red-800 text-red-300 hover:bg-red-950`}>«</button>
                    <button type="button" disabled={!restano} onClick={() => togli(g.ids, false)} title={t("mxTogliUna", uiLang)} aria-label={t("mxTogliUna", uiLang)}
                      className={`${pulsante} border-red-800 text-red-300 hover:bg-red-950`}>−</button>
                  </span>
                </div>
              );
            })}
          </div>
          <div className="border-t border-slate-800 px-2 py-1.5 text-[12px] text-slate-500">{t("mxEffNota", uiLang)}</div>
        </div>

        {/* Dall'inventario */}
        <div className="min-w-0 rounded border border-slate-800">
          <div className="flex flex-wrap items-baseline gap-2 border-b border-slate-800 px-2 py-1.5">
            <b className="text-emerald-300">{t("mxDaInventario", uiLang)}</b>
            <span className="text-[12px] text-slate-500">{t("mxDaInventarioNota", uiLang, nomeOb)}</span>
          </div>
          {destra.length === 0 && moltiplicatori.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-6 text-slate-400">
              <img src={ASPETTO[ob.id].icon} alt="" className="h-6 w-6 object-contain opacity-60" />
              {t("mxNessunProduttore", uiLang, nomeOb)}
            </div>
          ) : (<>
            <div className={`${colonneR} px-2 py-1`}>
              {intest(ordR, clicR, "nome", t("mxColEdificio", uiLang) as string)}
              {intest(ordR, clicR, "caselle", t("mxColCaselle", uiLang) as string)}
              {intest(ordR, clicR, "pop", t("mxColPop", uiLang) as string)}
              {intest(ordR, clicR, "perCas", t("mxColPerCasella", uiLang, nomeOb) as string, { src: ASPETTO[ob.id].icon, dopo: t("mxPerCas", uiLang) as string })}
              {intest(ordR, clicR, "val", nomeOb, { src: ASPETTO[ob.id].icon })}
              {intest(ordR, clicR, "copie", t("mxColCopie", uiLang) as string)}
              <span />
            </div>
            <div className="max-h-96 overflow-y-auto">
              {destra.length === 0 && <div className="p-2 text-slate-500">{t("mxNessunProduttore", uiLang, nomeOb)}</div>}
              {[...destra, ...moltiplicatori].map((x, i) => {
                const area = x.r.c.w * x.r.c.h, messi = usati.get(x.key) ?? 0, resta = copieDisponibili(x.r.c, messi, usate, candidati.scorte);
                const molt = i >= destra.length;
                return (<div key={x.key}>
                  {i === destra.length && <div className="border-t border-slate-700 px-2 py-1.5 font-bold text-violet-300">{t("mxMoltiplicatori", uiLang)}</div>}
                  <div className={`${colonneR} border-t border-slate-800 px-2 py-1 ${messi ? "bg-emerald-950/40" : "hover:bg-slate-900"}`}>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className={`truncate ${messi ? "text-emerald-300" : "text-slate-200"}`} title={x.r.c.name}>{x.r.c.name}</span>
                      {x.r.c.daKit && <span className="shrink-0 rounded border border-teal-700 px-1 text-[10px] font-bold text-teal-300" title={t("mxKitTitle", uiLang)}>KIT</span>}
                      {etichettaEra(x.r.era, x.inferiore)}
                    </span>
                    <span className="font-mono text-slate-300">{area}</span>
                    <Pop v={x.pop} />
                    {molt ? <>
                      <span className="font-mono text-violet-300">+{num(x.boost * 100)}%</span>
                      <span className="font-mono text-violet-200" title="≈">{dopo ? `+${num(x.boost * dopo.base)}` : "–"}</span>
                    </> : <>
                      <span className="font-mono text-amber-400">{formatDecimal(x.v / area, 2)}</span>
                      <span className="font-mono text-amber-200">{num(x.v)}</span>
                    </>}
                    <span className="font-mono text-slate-200">{resta}</span>
                    <span className="flex items-center justify-end gap-1">
                      {messi > 0 && <span className="rounded bg-emerald-700 px-1 font-mono text-[11px] font-bold text-white">+{messi}</span>}
                      {messi > 0 && <button type="button" onClick={() => togliAggiunto(x.key)} title={t("mxTogliAggiunta", uiLang)} aria-label={t("mxTogliAggiunta", uiLang)}
                        className={`${pulsante} border-slate-600 text-slate-300 hover:bg-slate-800`}>−</button>}
                      <button type="button" disabled={resta <= 0} onClick={() => aggiungi(x.r)} title={t("mxAggiungiUna", uiLang)} aria-label={t("mxAggiungiUna", uiLang)}
                        className={`${pulsante} border-emerald-700 text-emerald-300 hover:bg-emerald-950`}>+</button>
                    </span>
                  </div>
                </div>);
              })}
            </div>
            {(destra.some(x => x.inferiore) || moltiplicatori.some(x => x.inferiore)) && (
              <div className="border-t border-slate-800 px-2 py-1.5 text-[12px] text-slate-500">{t("mxEraNota", uiLang)}</div>
            )}
          </>)}
        </div>
      </div>

      {/* Obiettivo: prima → dopo, caselle, avvisi, Applica */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded border border-amber-800 bg-amber-950/30 px-4 py-3">
        {/* Popolazione libera prima → dopo (azzurra come nelle soluzioni degli insediamenti; rossa se va sotto zero) */}
        {candidati.popolazioneLibera !== undefined && popDopo !== undefined && (
          <span className="flex items-baseline gap-2 border-r border-amber-800 pr-4">
            <span className="flex items-center gap-1.5 self-center text-sky-200"><img src={I.iconPop} alt="" className="h-5 w-5 object-contain" />{t("mxPopLibera", uiLang)}</span>
            <span className={`font-mono text-xl font-bold ${popDopo < 0 ? "text-red-400" : "text-sky-300"}`}>
              {formatInt(Math.round(candidati.popolazioneLibera))} → {formatInt(Math.round(popDopo))}
              {n > 0 && Math.round(popDopo - candidati.popolazioneLibera) !== 0 && <span className={`ml-2 text-sm ${popDopo >= candidati.popolazioneLibera ? "text-emerald-400" : "text-red-400"}`}>({conSegno(Math.round(popDopo - candidati.popolazioneLibera))})</span>}
            </span>
          </span>
        )}
        <span className="flex items-center gap-2 text-amber-200">
          <img src={ASPETTO[ob.id].icon} alt="" className="h-6 w-6 object-contain" />{t(ob.frammenti ? "mxFrammentiAlGiorno" : "mxAlGiorno", uiLang, nomeOb)}
        </span>
        {prima && dopo && (
          <span className="font-mono text-2xl font-bold text-amber-400">
            {num(prima.totale)} → {num(dopo.totale)}
            {n > 0 && <span className={`ml-2 text-base ${dopo.totale - prima.totale >= 0 ? "text-emerald-400" : "text-red-400"}`}>({conSegno(dopo.totale - prima.totale)})</span>}
          </span>
        )}
        {/* Frammenti (TPS, kit…): anche gli oggetti interi al giorno */}
        {prima && dopo && ob.frammenti && (
          <span className="flex items-baseline gap-2 border-l border-amber-800 pl-4">
            <span className="text-amber-200">{t("mxInteri", uiLang, ob.frammenti)}</span>
            <span className="font-mono text-xl font-bold text-amber-300">
              {formatDecimal(prima.totale / ob.frammenti, 2)} → {formatDecimal(dopo.totale / ob.frammenti, 2)}
              {n > 0 && <span className={`ml-2 text-sm ${dopo.totale - prima.totale >= 0 ? "text-emerald-400" : "text-red-400"}`}>({dopo.totale >= prima.totale ? "+" : "−"}{formatDecimal(Math.abs(dopo.totale - prima.totale) / ob.frammenti, 2)})</span>}
            </span>
          </span>
        )}
        <span title={t("mxCaselleTitle", uiLang)}
          className={`flex items-center gap-1.5 rounded border px-2 py-1 ${mancanoCelle ? "border-red-800 bg-red-950/50 text-red-200" : "border-emerald-800 bg-emerald-950/40 text-emerald-200"}`}>
          <img src={I.iconSize} alt="" className="h-[18px] w-[18px] object-contain" />{t("mxCaselle", uiLang)}
          <b className={`font-mono ${mancanoCelle ? "text-red-400" : "text-emerald-400"}`}>{conSegno(saldoCelle)}</b>
        </span>
        {mancanoCelle > 0 && <span className="rounded border border-amber-700 bg-amber-950/60 px-2 py-1 text-amber-200">⚠️ {t("mxSpazio", uiLang, mancanoCelle)}</span>}
        {mancaPop > 0 && (
          <span className="flex items-center gap-1.5 rounded border border-red-800 bg-red-950/60 px-2 py-1 text-red-200">
            <img src={I.iconPop} alt="" className="h-[18px] w-[18px] object-contain" />{t("mxPop", uiLang)}
          </span>
        )}
        <span className="ml-auto flex flex-col items-end gap-1">
          <button type="button" disabled={!n || bloccato || mancaPop > 0} onClick={() => onApplica(m)}
            className="rounded border border-emerald-500 bg-emerald-700 px-5 py-2.5 font-bold text-emerald-50 hover:bg-emerald-600 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-800 disabled:text-slate-500">
            {t("mxApplica", uiLang)}
          </button>
          <span className={`text-[11px] ${mancaPop > 0 ? "text-red-300" : "text-slate-400"}`}>
            {mancaPop > 0 ? t("mxPopNota", uiLang) : bloccato ? t("plannerEditCityLocked", uiLang) : inCorsa ? t("plannerEditCityRestarts", uiLang) : t("mxApplicaNota", uiLang)}
          </span>
        </span>
      </div>

      {differenze && <TabellaDifferenze delta={differenze.delta} uiLang={uiLang} className="mt-3" />}
    </div>
  );
}
