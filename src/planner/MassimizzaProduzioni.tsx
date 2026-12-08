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
import TabellaDifferenze, { Pop } from "./TabellaDifferenze";
import { inUnSet } from "../data/setEdifici";
import { Area, BadgeFrammenti, BadgeKit, cambiaOrdine, Colore, Eff, Intestazione, limitiFamiglia, Num, ordina, QuattroPulsanti, type Ordine } from "./elenchi";
import { applicaModifiche, contaModifiche, deltaModifiche, NESSUNA_MODIFICA, riepilogoCelle, type CandidatiPlanner, type CandidatoEra, type CandidatoPlanner, type Modifiche } from "./modificheCitta";
import { popolazioneDopo, boostObiettivo, chiaveAggiunto, chiaveInv, copieDisponibili, eraInferiore, risorseUsate, obiettivo, OBIETTIVI, produce, totaleObiettivo, valoreObiettivo, vociCitta, type IdObiettivo } from "./massimizza";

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


/** Numero senza segno: intero se lo è, altrimenti un decimale. */
const num = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? formatInt(r) : formatDecimal(r, 1); };
const conSegno = (v: number) => { const r = Math.round(v * 10) / 10; return r > 0 ? `+${num(r)}` : r < 0 ? `−${num(-r)}` : "0"; };

type ChiaveL = "nome" | "area" | "pop" | "eff" | "copie";
type ChiaveR = "nome" | "area" | "pop" | "perCas" | "val" | "copie";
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
    const g = new Map<string, { key: string; entityId: string; name: string; w: number; h: number; area: number; ids: string[]; era?: string; inferiore: boolean; alleato: boolean; set: boolean; inattivo: boolean; scollegato: boolean; eff?: number; pop?: number; c: Pick<CandidatoPlanner, "roadLevel" | "isGreatBuilding" | "isMilitary"> }>();
    for (const b of citta) {
      if (b.type === "street" || b.type === "main_building" || b.isGreatBuilding) continue;
      const v = valori?.(b.entityId, "citta", b.era)?.b;
      if (v && produce(v, ob) && !b.isInactive) continue;
      const key = `${chiaveInv(b.entityId, b.era)}|${b.isInactive ? "i" : ""}`;
      const alleato = (candidati.alleati?.get(b.mapEntityId) ?? 0) > 0, scollegato = !!scollegati?.has(b.mapEntityId);
      const x = g.get(key);
      if (x) { x.ids.push(b.mapEntityId); x.alleato ||= alleato; x.scollegato ||= scollegato; continue; }
      g.set(key, { key, entityId: b.entityId, name: b.name, w: b.w, h: b.h, area: b.w * b.h, ids: [b.mapEntityId], era: b.era, inferiore: eraInferiore(b.era, candidati.eraGiocatore),
        alleato, set: SET_DI_EDIFICI.has(b.entityId), inattivo: b.isInactive, scollegato, eff: b.isInactive ? 0 : candidati.efficienza.get(b.entityId), pop: v?.pop,
        c: { roadLevel: b.roadLevel ?? 1, isGreatBuilding: b.isGreatBuilding, isMilitary: b.isMilitary } });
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
      // (08/12/2026, utente) mai gli edifici dei set: i loro bonus valgono solo con il set accanto
      if (!b || inUnSet(r.c.entityId)) continue;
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

  // (07/12/2026, utente) famiglie con un limite di copie in città (Mercati Eterni: uno solo fra tutti i livelli)
  const { posti, avviso: avvisoLimite } = limitiFamiglia(citta, m, uiLang);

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
  const rimettiTutte = (ids: string[]) => {
    const tolti = new Set(m.tolti);
    for (const id of ids) tolti.delete(id);
    setM({ ...m, tolti });
  };
  /** (07/12/2026) » : tutte le copie disponibili in una volta; « : via tutte quelle aggiunte. */
  const aggiungiN = (r: CandidatoEra, n: number) =>
    setM({ ...m, aggiunti: [...m.aggiunti, ...Array.from({ length: n }, () => ({ uid: `mx-${Date.now().toString(36)}-${++contatoreUid}`, c: r.c, fonte: "inv" as const, riga: r.key, ...(r.era ? { era: r.era } : {}) }))] });
  const togliAggiunti = (key: string) => setM({ ...m, aggiunti: m.aggiunti.filter(a => chiaveAggiunto(a) !== key) });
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
  const popDopo = useMemo(() => (candidati.popolazioneLibera === undefined || !valori ? undefined
    : popolazioneDopo(citta, m, valori, candidati.popolazioneLibera, spentaOra)), [candidati.popolazioneLibera, valori, citta, m, scollegati]); // eslint-disable-line react-hooks/exhaustive-deps
  const mancaPop = popDopo !== undefined && popDopo < 0 ? -popDopo : 0;

  // ── Ordinamento
  // ── Ordinamento (intestazioni cliccabili, pezzi comuni in elenchi.tsx)
  const sinistra = ordina(gruppi, ordL.dir, g => {
    switch (ordL.k) {
      case "nome": return g.name;
      case "area": return g.area;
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
      case "area": return x.r.c.w * x.r.c.h;
      case "pop": return x.pop;
      case "perCas": return x.v / (x.r.c.w * x.r.c.h);
      case "val": return x.v;
      case "copie": return copieDisponibili(x.r.c, usati.get(x.key) ?? 0, usate, candidati.scorte);
    }
  }, x => x.r.c.name);
  const clicL = (k: ChiaveL) => setOrdL(o => cambiaOrdine(o, k, x => (x === "nome" || x === "eff" ? 1 : -1)));
  const clicR = (k: ChiaveR) => setOrdR(o => cambiaOrdine(o, k, x => (x === "nome" ? 1 : -1)));
  const etichettaEra = (era: string | undefined, inferiore: boolean) => inferiore && era
    ? <span className="shrink-0 whitespace-nowrap rounded border border-orange-800 px-1 text-[10px] text-orange-300" title={t("mxEraInferiore", uiLang)}>▼ {ageName(era, uiLang)}</span>
    : null;
  const colonneL = "grid grid-cols-[minmax(0,1fr)_56px_76px_52px_52px_148px] items-center gap-x-2";
  const colonneR = "grid grid-cols-[minmax(0,1fr)_56px_76px_64px_52px_52px_148px] items-center gap-x-2";

  return (
    <div className="mx-3 mt-3 rounded border-2 border-emerald-600/70 bg-slate-950/70 p-3 text-[13px]">
      {/* Intestazione e obiettivi */}
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <b className="uppercase tracking-wider text-emerald-300">{t("mxTitolo", uiLang)}</b>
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
            <Intestazione o={ordL} k="nome" testo={t("mxColEdificio", uiLang) as string} onClic={clicL} uiLang={uiLang} />
            <Intestazione o={ordL} k="area" testo={t("mxColArea", uiLang) as string} onClic={clicL} uiLang={uiLang} centro />
            <Intestazione o={ordL} k="pop" testo={t("mxColPop", uiLang) as string} onClic={clicL} uiLang={uiLang} centro />
            <Intestazione o={ordL} k="eff" testo={t("mxColEff", uiLang) as string} onClic={clicL} uiLang={uiLang} centro />
            <Intestazione o={ordL} k="copie" testo={t("mxColCopie", uiLang) as string} onClic={clicL} uiLang={uiLang} centro />
            <span />
          </div>
          <div className="max-h-96 overflow-y-auto">
            {sinistra.length === 0 && <div className="p-2 text-slate-500">{t("mxNessunSacrificabile", uiLang)}</div>}
            {sinistra.map(g => {
              const k = g.ids.filter(i => m.tolti.has(i)).length, restano = g.ids.length - k;
              return (
                <div key={g.key} className={`${colonneL} border-t border-slate-800 px-2 py-1 ${k ? "bg-red-950/40" : "hover:bg-slate-900"}`}>
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Colore c={g.c} />
                    <span className={`truncate ${!k ? "text-slate-200" : restano ? "text-red-300" : "text-red-400/70 line-through"}`} title={g.name}>{g.name}</span>
                    {g.alleato && <span className="shrink-0 text-[11px] text-amber-400" title={t("mxAlleatoTitle", uiLang)}>· {t("mxAlleato", uiLang)}</span>}
                    {g.set && <span className="shrink-0 text-[11px] text-amber-400" title={t("mxSetTitle", uiLang)}>· set</span>}
                    {g.inattivo && <span className="shrink-0 text-[11px] text-slate-400" title={t("mxInattivoTitle", uiLang)}>· {t("mxInattivo", uiLang)}</span>}
                    {g.scollegato && <span className="shrink-0 text-[11px] text-slate-400" title={t("mxScollegatoTitle", uiLang)}>· {t("mxScollegato", uiLang)}</span>}
                    <BadgeFrammenti id={g.entityId} f={candidati.frammenti} />
                    {etichettaEra(g.era, g.inferiore)}
                    {k > 0 && avvisoLimite(g.entityId)}
                  </span>
                  <Area w={g.w} h={g.h} />
                  <Pop v={g.pop} className="justify-self-center" />
                  <Eff v={g.eff} />
                  <Num className="text-slate-200">{restano}</Num>
                  <QuattroPulsanti
                    badge={k > 0 && <span className="rounded bg-red-700 px-1 font-mono text-[11px] font-bold text-white">−{k}</span>}
                    togliTutte={restano ? () => togli(g.ids, true) : undefined} togliUna={restano ? () => togli(g.ids, false) : undefined}
                    mettiUna={k && posti(g.entityId) > 0 ? () => rimetti(g.ids) : undefined} mettiTutte={k && posti(g.entityId) >= k ? () => rimettiTutte(g.ids) : undefined}
                    titoli={[t("mxTogliTutte", uiLang), t("mxTogliUna", uiLang), t("mxRimetti", uiLang), t("mxRimettiTutte", uiLang)]} />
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
              <Intestazione o={ordR} k="nome" testo={t("mxColEdificio", uiLang) as string} onClic={clicR} uiLang={uiLang} />
              <Intestazione o={ordR} k="area" testo={t("mxColArea", uiLang) as string} onClic={clicR} uiLang={uiLang} centro />
              <Intestazione o={ordR} k="pop" testo={t("mxColPop", uiLang) as string} onClic={clicR} uiLang={uiLang} centro />
              <Intestazione o={ordR} k="perCas" testo={t("mxColPerCasella", uiLang, nomeOb) as string} onClic={clicR} uiLang={uiLang} centro icona={{ src: ASPETTO[ob.id].icon, dopo: t("mxPerCas", uiLang) as string }} />
              <Intestazione o={ordR} k="val" testo={nomeOb} onClic={clicR} uiLang={uiLang} centro icona={{ src: ASPETTO[ob.id].icon }} />
              <Intestazione o={ordR} k="copie" testo={t("mxColCopie", uiLang) as string} onClic={clicR} uiLang={uiLang} centro />
              <span />
            </div>
            <div className="max-h-96 overflow-y-auto">
              {destra.length === 0 && <div className="p-2 text-slate-500">{t("mxNessunProduttore", uiLang, nomeOb)}</div>}
              {[...destra, ...moltiplicatori].map((x, i) => {
                const area = x.r.c.w * x.r.c.h, messi = usati.get(x.key) ?? 0, resta = copieDisponibili(x.r.c, messi, usate, candidati.scorte), puoi = Math.min(resta, posti(x.r.c.entityId));
                const molt = i >= destra.length;
                return (<div key={x.key}>
                  {i === destra.length && <div className="border-t border-slate-700 px-2 py-1.5 font-bold text-violet-300">{t("mxMoltiplicatori", uiLang)}</div>}
                  <div className={`${colonneR} border-t border-slate-800 px-2 py-1 ${messi ? "bg-emerald-950/40" : "hover:bg-slate-900"}`}>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Colore c={x.r.c} />
                      <span className={`truncate ${messi ? "text-emerald-300" : "text-slate-200"}`} title={x.r.c.name}>{x.r.c.name}</span>
                      <BadgeKit c={x.r.c} mostra={candidati.mostraKit} />
                      <BadgeFrammenti id={x.r.c.entityId} f={candidati.frammenti} />
                      {avvisoLimite(x.r.c.entityId)}
                      {etichettaEra(x.r.era, x.inferiore)}
                    </span>
                    <Area w={x.r.c.w} h={x.r.c.h} />
                    <Pop v={x.pop} className="justify-self-center" />
                    {molt ? <>
                      <Num className="text-violet-300">+{num(x.boost * 100)}%</Num>
                      <Num className="text-violet-200">{dopo ? `+${num(x.boost * dopo.base)}` : "–"}</Num>
                    </> : <>
                      <Num className="text-amber-400">{formatDecimal(x.v / area, 2)}</Num>
                      <Num className="text-amber-200">{num(x.v)}</Num>
                    </>}
                    <Num className="text-slate-200">{resta}</Num>
                    <QuattroPulsanti
                      badge={messi > 0 && <span className="rounded bg-emerald-700 px-1 font-mono text-[11px] font-bold text-white">+{messi}</span>}
                      togliTutte={messi ? () => togliAggiunti(x.key) : undefined} togliUna={messi ? () => togliAggiunto(x.key) : undefined}
                      mettiUna={puoi > 0 ? () => aggiungi(x.r) : undefined} mettiTutte={puoi > 0 ? () => aggiungiN(x.r, puoi) : undefined}
                      titoli={[t("mxTogliAggiunte", uiLang), t("mxTogliAggiunta", uiLang), t("mxAggiungiUna", uiLang), t("mxAggiungiTutte", uiLang)]} />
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

      {/* (04/12/2026, utente) Cosa cambia: dopo le tabelle degli edifici, come in Modifica & Massimizza */}
      {differenze && <TabellaDifferenze delta={differenze.delta} uiLang={uiLang} className="mt-3" />}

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


    </div>
  );
}
