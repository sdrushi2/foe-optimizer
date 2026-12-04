// ─────────────────────────────────────────────────────────────────────────────
//  planner/PannelloTps.tsx — Massimizza produzioni › TPS: quanto valgono i TPS
//  (03/12/2026, idea di un utente)
//
//  Un TPS (Termina Produzione Speciale) fa raccogliere subito un edificio: vale una
//  raccolta del "bersaglio" su cui lo usi (se ne possono usare quanti se ne vuole, uno
//  dopo l'altro). Righe = la statistica Produzione PF e beni della tab Città (stesse
//  regole, utils/produzioneCitta.ts); colonne:
//    Oggi · Oggi con TPS (i TPS di oggi sul bersaglio) · Dopo le modifiche ·
//    Bersaglio (una raccolta, con i boost di dopo) · Finale (dopo + TPS di dopo sul
//    bersaglio, con la variazione rispetto a "Oggi con TPS": il confronto onesto).
//  Il bersaglio è solo un riferimento: non occupa spazio, si dà per scontato di poterlo
//  usare (anche se viene dal database o se lo togli dalla città). Galassia esclusa.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import type { CityMapBuilding } from "../data/cityMap";
import type { Building } from "../data/buildings";
import { noRush } from "../data/buildings";
import { AGE_BY_CODE, AGES_BY_ID, FALLBACK_ERA, ageName } from "../data/ages";
import { isAllAgeBuildingId } from "../data/buildingClassification";
import { t, type UiLang } from "../data/ui-strings";
import { formatDecimal, formatInt } from "../utils/format";
import { unaRaccolta, type Produzione } from "../utils/produzioneCitta";
import * as I from "../assets/icons";
import { riepilogoCelle, type Aggiunto, type CandidatiPlanner, type CandidatoEra, type Modifiche } from "./modificheCitta";
import { unisciSoluzioni, type RichiestaTutto, type SoluzioneTutto } from "./massimizzaTutto";
import LavoratoreTutto from "./lavoratoreTutto?worker&inline";
import { cambiaOrdine, Intestazione, ordina, type Ordine } from "./elenchi";

/** Durata di una ricerca di MASSIMIZZA TUTTO (si può fermare prima). */
const DURATA_TUTTO_MS = 20000;

export type UsoTps = "pf" | "beni" | "benip" | "benia" | "benis";
export interface Bersaglio { entityId: string; nome: string; fonte: "citta" | "inv" | "db"; era?: string }

const USI: Array<{ id: UsoTps; label: Parameters<typeof t>[0] }> = [
  { id: "pf", label: "tpsUsoPf" }, { id: "beni", label: "tpsUsoBeni" }, { id: "benip", label: "tpsUsoBeniP" },
  { id: "benia", label: "tpsUsoBeniA" }, { id: "benis", label: "tpsUsoBeniS" },
];
/** Quanto rende una raccolta per l'uso scelto (per proporre il bersaglio migliore). */
const misura = (b: Building, uso: UsoTps) => uso === "pf" ? b.fp || 0 : uso === "beni" ? (b.beni || 0) + (b.benip || 0) + (b.benis || 0)
  : uso === "benip" ? b.benip || 0 : uso === "benia" ? b.beni || 0 : b.benis || 0;

interface Props {
  citta: readonly CityMapBuilding[];
  m: Modifiche;
  candidati: CandidatiPlanner;
  uso: UsoTps; setUso: (u: UsoTps) => void;
  bersaglio: Bersaglio | null; setBersaglio: (b: Bersaglio | null) => void;
  /** celle sbloccate della città (spazio per MASSIMIZZA TUTTO) */
  celleSbloccate: number;
  /** carica una soluzione di MASSIMIZZA TUTTO nelle modifiche del Planner (le sostituisce) */
  onSoluzione: (m: Modifiche) => void;
  /** ricerca del Planner in corso (non in pausa): le modifiche non si cambiano */
  bloccato?: boolean;
  uiLang: UiLang;
}

export default function PannelloTps({ citta, m, candidati, uso, setUso, bersaglio, setBersaglio, celleSbloccate, onSoluzione, bloccato = false, uiLang }: Props) {
  const valori = candidati.valori;
  const oggi = candidati.produzioneOggi;
  const dopo = useMemo(() => (valori && candidati.produzioneConModifiche ? candidati.produzioneConModifiche(m, valori) : undefined), [candidati, m, valori]);
  const eraGiocatore = candidati.eraGiocatore ?? FALLBACK_ERA;
  const eraAttuale = AGE_BY_CODE.get(eraGiocatore)?.id ?? -1;
  const [cerca, setCerca] = useState("");

  // ── Possibili bersagli in città e in inventario (accelerabili, non GE), dal migliore per l'uso
  const possibili = useMemo(() => {
    if (!valori) return [];
    const visti = new Map<string, { b: Bersaglio; v: number }>();
    const prova = (x: Bersaglio) => {
      const st = valori(x.entityId, x.fonte, x.era)?.b;
      if (!st || st.isGreatBuilding || noRush(st)) return;
      const v = misura(st, uso), k = `${x.entityId}|${x.era ?? ""}`;
      if (v > 0 && (visti.get(k)?.v ?? -1) < v) visti.set(k, { b: x, v });
    };
    for (const b of citta) if (b.type !== "street" && !b.isGreatBuilding && !b.isInactive) prova({ entityId: b.entityId, nome: b.name, fonte: "citta", era: b.era });
    for (const r of candidati.inventarioEre ?? []) prova({ entityId: r.c.entityId, nome: r.c.name, fonte: "inv", ...(r.era ? { era: r.era } : {}) });
    return [...visti.values()].sort((a, b) => b.v - a.v).slice(0, 12);
  }, [valori, citta, candidati.inventarioEre, uso]);

  // ricerca nel database (almeno 2 lettere): l'ultimo livello di ogni famiglia
  const trovati = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    if (q.length < 2 || !valori) return [];
    // (solo chi si può accelerare e dà PF o beni)
    const out: Bersaglio[] = [];
    for (const f of candidati.database) {
      if (out.length >= 8) break;
      if (f.isGreatBuilding || !f.name.toLowerCase().includes(q)) continue;
      const c = f.livelli[f.livelli.length - 1]!, st = valori(c.entityId, "db")?.b;
      if (!st || noRush(st) || !((st.fp || 0) + (st.beni || 0) + (st.benip || 0) + (st.benis || 0) + (st.benisp || 0) + (st.benig || 0))) continue;
      out.push({ entityId: c.entityId, nome: c.name, fonte: "db" });
    }
    return out;
  }, [cerca, candidati.database, valori]);

  // bersaglio in uso: quello scelto, altrimenti il migliore proposto
  const scelto = bersaglio ?? possibili[0]?.b ?? null;
  const stat = scelto && valori ? valori(scelto.entityId, scelto.fonte, scelto.era)?.b : undefined;
  const raccolta = (p?: Produzione) => (p && stat && scelto
    ? unaRaccolta(scelto.entityId, stat as unknown as Record<string, unknown>, scelto.era ?? eraGiocatore, isAllAgeBuildingId(scelto.entityId), eraAttuale,
      { pf: p.boostPf, beni: p.boostBeni, beniSp: p.boostBeniSp }, candidati.ingressoProduzione?.ere ?? { codici: {}, speciali: {} })
    : undefined);
  const raccoltaOggi = raccolta(oggi), raccoltaDopo = raccolta(dopo);
  const tpsOggi = (oggi?.frammenti.fsp ?? 0) / 30, tpsDopo = (dopo?.frammenti.fsp ?? 0) / 30;

  // ── MASSIMIZZA TUTTO: worker che cercano tolti/messi con la Differenza PF + beni più alta
  const [soluzioni, setSoluzioni] = useState<SoluzioneTutto[]>([]);
  const [cercando, setCercando] = useState(false);
  /** Anche gli edifici limitati dell'inventario (spento: rendono solo finché non scadono) */
  const [conLimitati, setConLimitati] = useState(false);
  /** (04/12/2026, utente) Uso dei TPS prodotti (acceso di default): spento, niente colonne dei TPS e la
   *  Differenza (e MASSIMIZZA PF & BENI) guardano solo la produzione della città. */
  const [usaTps, setUsaTps] = useState(true);
  const [scelta, setScelta] = useState<number | null>(null);
  const lavoratori = useRef<Worker[]>([]);
  /** copie della città per unità e righe dell'inventario della ricerca in corso (per ricostruire le modifiche) */
  const mappa = useRef<{ citta: string[][]; inv: CandidatoEra[] } | null>(null);
  const fermaTutto = () => { lavoratori.current.forEach(w => w.terminate()); lavoratori.current = []; setCercando(false); };
  useEffect(() => () => lavoratori.current.forEach(w => w.terminate()), []);
  const avviaTutto = () => {
    const ingresso = candidati.ingressoProduzione;
    if (!ingresso || !valori || cercando) return;
    // città: copie uguali (stesso gruppo che produce, o che non produce) insieme; GE e municipio esclusi
    const indice = new Map(ingresso.edifici.map((e, i) => [e.id, i]));
    const unita = new Map<string, { ids: string[]; ed: number; gr: number; costo: number; pop: number }>();
    const mezzaStrada = (w: number, h: number, road: number) => (road > 0 ? Math.min(w, h) / 2 : 0);
    for (const b of citta) {
      if (b.type === "street" || b.type === "main_building" || b.isGreatBuilding) continue;
      const spenta = b.isInactive || !!candidati.copieScollegate?.has(b.mapEntityId);
      let ed = spenta ? -1 : indice.get(b.entityId) ?? -1, gr = -1;
      if (ed >= 0) {
        const gruppi = ingresso.edifici[ed]!.gruppi;
        gr = gruppi.findIndex(g => g.age === b.era && g.on > 0);
        if (gr < 0) gr = gruppi.findIndex(g => g.on > 0);
        if (gr < 0) ed = -1;
      }
      const popCopia = valori(b.entityId, "citta", b.era)?.b.pop ?? 0;
      const k = `${b.entityId}|${b.era ?? ""}|${ed}|${gr}`;
      const u = unita.get(k);
      if (u) u.ids.push(b.mapEntityId);
      else unita.set(k, { ids: [b.mapEntityId], ed, gr, costo: b.w * b.h + mezzaStrada(b.w, b.h, b.roadLevel), pop: spenta && popCopia > 0 ? 0 : popCopia });
    }
    // un gruppo non può perdere più copie di quelle che producono
    for (const u of unita.values()) if (u.ed >= 0) u.ids = u.ids.slice(0, Math.max(0, ingresso.edifici[u.ed]!.gruppi[u.gr]!.on));
    const listaCitta = [...unita.values()].filter(u => u.ids.length);
    // (03/12/2026, utente) senza i limitati, se non chiesti: una città "strutturale" non conta su chi scade
    const righe = (candidati.inventarioEre ?? []).filter(r => {
      const st = !r.c.isGreatBuilding && (r.c.qty ?? 0) > 0 ? valori(r.c.entityId, "inv", r.era)?.b : undefined;
      return !!st && (conLimitati || !(st.time > 0));
    });
    const inv = righe.map(r => {
      const st = valori(r.c.entityId, "inv", r.era)!.b;
      return { key: r.key, id: r.c.entityId, age: r.era ?? eraGiocatore, tutteLeEre: isAllAgeBuildingId(r.c.entityId), s: st as unknown as Record<string, unknown>,
        qty: r.c.qty ?? 0, consumo: { ...(r.c.consumo ?? {}) }, costo: r.c.w * r.c.h + mezzaStrada(r.c.w, r.c.h, r.c.roadLevel), pop: st.pop || 0 };
    });
    const celle = riepilogoCelle(citta, celleSbloccate);
    const req: Omit<RichiestaTutto, "seme"> = {
      ingresso, citta: listaCitta.map(({ ed, gr, costo, pop, ids }) => ({ ids, ed, gr, costo, pop })), inv, scorte: { ...(candidati.scorte ?? {}) },
      bersaglio: usaTps && scelto && stat ? { id: scelto.entityId, s: stat as unknown as Record<string, unknown>, age: scelto.era ?? eraGiocatore, tutteLeEre: isAllAgeBuildingId(scelto.entityId) } : null,
      popOggi: candidati.popolazioneLibera ?? 1e12, libere: celle.libere, strade: celle.stradeAttuali, tempoMs: DURATA_TUTTO_MS,
    };
    mappa.current = { citta: listaCitta.map(u => u.ids), inv: righe };
    setSoluzioni([]); setScelta(null); setCercando(true);
    const quanti = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    const liste: SoluzioneTutto[][] = Array.from({ length: quanti }, () => []);
    let finiti = 0;
    const seme0 = Date.now() % 100000;
    lavoratori.current = Array.from({ length: quanti }, (_, i) => {
      const w = new LavoratoreTutto();
      w.onmessage = (e: MessageEvent<{ tipo: "progresso" | "fine"; soluzioni: SoluzioneTutto[] }>) => {
        liste[i] = e.data.soluzioni;
        setSoluzioni(unisciSoluzioni(liste));
        if (e.data.tipo === "fine" && ++finiti === quanti) fermaTutto();
      };
      w.onerror = () => { if (++finiti === quanti) fermaTutto(); };
      w.postMessage({ ...req, seme: seme0 * 10 + i + 1 });
      return w;
    });
  };
  /** Elenco diradato: la prima, l'ultima e quelle che guadagnano almeno il 3% più dell'ultima tenuta
   *  (con centinaia di soluzioni la lista resterebbe illeggibile). */
  const diradate = useMemo(() => {
    const out: SoluzioneTutto[] = [];
    soluzioni.forEach((s, i) => {
      const ult = out[out.length - 1];
      if (!ult || i === soluzioni.length - 1 || s.punteggio >= ult.punteggio * 1.03) out.push(s);
    });
    return out;
  }, [soluzioni]);
  /** Ordinamento delle soluzioni (intestazioni cliccabili): di partenza per numero di modifiche. */
  const [ordSol, setOrdSol] = useState<Ordine<"modifiche" | "pf" | "beni" | "punteggio">>({ k: "modifiche", dir: 1 });
  const clicSol = (k: "modifiche" | "pf" | "beni" | "punteggio") => setOrdSol(o => cambiaOrdine(o, k, x => (x === "modifiche" ? 1 : -1)));
  const ordinate = useMemo(() => ordina(diradate, ordSol.dir, x => x[ordSol.k], x => String(x.modifiche).padStart(5, "0")), [diradate, ordSol]);
  /** Colonne della tabella delle soluzioni (intestazione e righe uguali). */
  const colonneSol = "grid grid-cols-[minmax(0,1fr)_3.75rem_3.75rem_4rem] gap-x-1.5";
  /** Carica una soluzione nelle liste (copie tolte e messe). */
  const scegli = (sol: SoluzioneTutto) => {
    const mp = mappa.current;
    if (!mp) return;
    const tolti = new Set<string>();
    sol.tolti.forEach((n, i) => mp.citta[i]!.slice(0, n).forEach(id => tolti.add(id)));
    const aggiunti: Aggiunto[] = [];
    sol.messi.forEach((n, i) => {
      const r = mp.inv[i]!;
      for (let k = 0; k < n; k++) aggiunti.push({ uid: `mt-${sol.modifiche}-${i}-${k}-${Date.now().toString(36)}`, c: r.c, fonte: "inv", riga: r.key, ...(r.era ? { era: r.era } : {}) });
    });
    setScelta(sol.modifiche);
    onSoluzione({ tolti, aggiunti });
  };

  if (!oggi || !dopo) return null;

  // ── Righe: PF, beni di gilda, beni speciali, beni per era (dalla più recente), totale
  const ere = [...new Set([...oggi.beniPerEra.keys(), ...dopo.beniPerEra.keys(), ...(raccoltaDopo?.beniPerEra.keys() ?? [])])].sort((a, b) => b - a);
  type Riga = { k: string; icona: string; nome: string; val: (p: Produzione | ReturnType<typeof raccolta>) => number; evid?: boolean };
  const nomeEra = (id: number) => { const a = AGES_BY_ID.get(id), n = a ? ageName(a.age, uiLang) : String(id); return uiLang === "en" ? `${n} goods` : `Beni ${n}`; };
  const righe: Riga[] = [
    { k: "pf", icona: I.iconFP, nome: t("prodForgePoints", uiLang) as string, val: p => p?.pf ?? 0 },
    { k: "benig", icona: I.iconBeniG, nome: t("prodGuildGoods", uiLang) as string, val: p => p?.benig ?? 0 },
    { k: "benisp", icona: I.iconBeniSp, nome: t("prodGoodsSpecial", uiLang) as string, val: p => p?.benisp ?? 0 },
    ...ere.map(id => ({ k: `era-${id}`, icona: id === eraAttuale ? I.iconBeni : id < eraAttuale ? I.iconBeniP : I.iconBeniS, nome: nomeEra(id), val: (p: Produzione | ReturnType<typeof raccolta>) => p?.beniPerEra.get(id) ?? 0 })),
    { k: "tot", icona: I.iconBeni, nome: t("prodGoodsTotal", uiLang) as string, val: p => p?.totaleBeni ?? 0, evid: true },
  ];
  const delta = (v: number) => {
    const d = Math.round(v);
    return d === 0 ? null : <span className={`ml-1 text-[10px] ${d > 0 ? "text-emerald-400" : "text-red-400"}`}>({d > 0 ? "+" : "−"}{formatInt(Math.abs(d))})</span>;
  };
  /** Provenienza dopo il nome (03/12/2026, utente): in città niente, in inventario "(inv)", dal database "· dal database". */
  const etichettaFonte = (f: Bersaglio["fonte"]) => (f === "citta" ? "" : f === "inv" ? " (inv)" : ` · ${t("tpsFonteDb", uiLang)}`);
  const cella = "px-2 py-1 text-right font-mono";
  const tpsCella = "border-x border-sky-900/60 bg-sky-950/20";
  /** Colonna del rendimento dei TPS: in testa il numero di TPS al giorno, grande (con la variazione). */
  const colonnaTps = (n: number, label: "tpsColRendOggi" | "tpsColRendDopo", d?: number) => (
    <th className={`px-2 py-1 text-right font-normal ${tpsCella}`} title={t("tpsColRendTitle", uiLang)}>
      <div className="flex items-center justify-end gap-1"><img src={I.iconFSP} alt="" className="h-5 w-5 object-contain" />
        <span className="font-mono text-xl font-bold text-sky-300">{formatDecimal(n, 2)}</span></div>
      {d !== undefined && Math.abs(d) >= 0.005 && <div className={`font-mono text-[11px] ${d > 0 ? "text-emerald-400" : "text-red-400"}`}>({d > 0 ? "+" : "−"}{formatDecimal(Math.abs(d), 2)})</div>}
      <div className="font-bold text-slate-400">{t(label, uiLang)}</div>
    </th>
  );

  return (
    <div className="mt-3 rounded border border-amber-800/70">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-2 py-1.5">
        <b className="uppercase tracking-wider text-amber-300">{t("tpsTitolo", uiLang)}</b>
        <span className="text-[12px] text-slate-500">{t("tpsNota", uiLang)}</span>
      </div>
      <div className="flex flex-wrap items-start gap-3">
      <div className="overflow-x-auto">
        <table className="border-collapse text-[12px]">
          <thead>
            <tr className="border-b border-slate-800 align-bottom text-slate-400">
              <th className="px-2 py-1 text-left">{t("prodColumnLabel", uiLang)}</th>
              {/* Bersaglio: uso, edificio (proposti o cercati nel database), provenienza */}
              <th className={`w-[16rem] min-w-[16rem] border-x border-amber-900/60 bg-amber-950/20 px-2 py-1 text-left font-normal ${usaTps ? "" : "opacity-40"}`}>
                <div className="mb-1 cursor-help font-bold text-amber-300" title={t("tpsColBersaglioTitle", uiLang)}>{t("tpsColBersaglio", uiLang)}</div>
                <div className="flex flex-col gap-1">
                  <select value={uso} disabled={!usaTps} onChange={e => { setUso(e.currentTarget.value as UsoTps); setBersaglio(null); }} aria-label={t("tpsUso", uiLang)}
                    className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-200">
                    {USI.map(u => <option key={u.id} value={u.id}>{t(u.label, uiLang)}</option>)}
                  </select>
                  <select value={scelto ? `${scelto.fonte}|${scelto.entityId}|${scelto.era ?? ""}` : ""} aria-label={t("tpsColBersaglio", uiLang)} disabled={!usaTps}
                    onChange={e => { const [f, id, era] = e.currentTarget.value.split("|"); const x = [...possibili.map(p => p.b), ...(scelto ? [scelto] : [])].find(p => p.fonte === f && p.entityId === id && (p.era ?? "") === era); if (x) setBersaglio(x); }}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-200">
                    {!scelto && <option value="">{t("tpsNessunBersaglio", uiLang)}</option>}
                    {scelto && !possibili.some(p => p.b.fonte === scelto.fonte && p.b.entityId === scelto.entityId && (p.b.era ?? "") === (scelto.era ?? "")) &&
                      <option value={`${scelto.fonte}|${scelto.entityId}|${scelto.era ?? ""}`}>{scelto.nome}{etichettaFonte(scelto.fonte)}</option>}
                    {possibili.map(({ b }) => (
                      <option key={`${b.fonte}|${b.entityId}|${b.era ?? ""}`} value={`${b.fonte}|${b.entityId}|${b.era ?? ""}`}>
                        {b.nome}{b.era && b.era !== eraGiocatore ? ` (${ageName(b.era, uiLang)})` : ""}{etichettaFonte(b.fonte)}
                      </option>
                    ))}
                  </select>
                  <div className="relative">
                    <input type="search" value={cerca} disabled={!usaTps} onInput={e => setCerca(e.currentTarget.value)} placeholder={t("tpsCercaDb", uiLang)}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100" />
                    {trovati.length > 0 && (
                      <div className="absolute left-0 right-0 top-full z-10 max-h-48 overflow-y-auto rounded border border-slate-700 bg-slate-950 shadow-lg">
                        {trovati.map(x => (
                          <button key={x.entityId} type="button" onClick={() => { setBersaglio(x); setCerca(""); }}
                            className="block w-full truncate px-2 py-1 text-left text-slate-200 hover:bg-slate-800">{x.nome}</button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </th>
              <th className="px-2 py-1 text-right">{t("tpsColOggi", uiLang)}</th>
              {usaTps && colonnaTps(tpsOggi, "tpsColRendOggi")}
              {usaTps && <th className="px-2 py-1 text-right" title={t("tpsColOggiTpsTitle", uiLang)}>{t("tpsColOggiTps", uiLang)}</th>}
              {/* (04/12/2026, utente) senza TPS "Dopo le modifiche" e "Finale" coincidono: resta una
                  colonna sola, col titolo più chiaro e senza il delta (c'è già Differenza) */}
              {usaTps && <th className="px-2 py-1 text-right">{t("tpsColDopo", uiLang)}</th>}
              {usaTps && colonnaTps(tpsDopo, "tpsColRendDopo", tpsDopo - tpsOggi)}
              <th className="px-2 py-1 text-right" title={usaTps ? t("tpsColFinaleTitle", uiLang) : undefined}>{t(usaTps ? "tpsColFinale" : "tpsColDopo", uiLang)}</th>
              {/* la colonna più importante: guadagno o perdita finale rispetto a "Oggi con TPS" */}
              <th className="border-l-2 border-emerald-700 bg-emerald-950/30 px-3 py-1 text-right text-[13px] font-bold uppercase tracking-wider text-emerald-200" title={t("tpsColDiffTitle", uiLang)}>{t("tpsColDiff", uiLang)}</th>
            </tr>
          </thead>
          <tbody>
            {righe.map(r => {
              const rendOggi = usaTps ? tpsOggi * r.val(raccoltaOggi) : 0, rendDopo = usaTps ? tpsDopo * r.val(raccoltaDopo) : 0;
              const oggiTps = r.val(oggi) + rendOggi, fin = r.val(dopo) + rendDopo;
              const evid = r.evid ? "font-bold text-amber-200" : "text-amber-300";
              return (
                <tr key={r.k} className={`border-b border-slate-800/50 ${r.evid ? "bg-slate-900/40" : ""}`}>
                  <td className="px-2 py-1">
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      <img src={r.icona} alt="" className="h-4 w-4 object-contain" />
                      <span className={r.evid ? "font-bold text-slate-100" : "text-slate-300"}>{r.nome}</span>
                    </span>
                  </td>
                  <td className={`${cella} border-x border-amber-900/60 bg-amber-950/20 text-violet-300 ${usaTps ? "" : "opacity-40"}`}>{raccoltaDopo && r.val(raccoltaDopo) ? formatInt(r.val(raccoltaDopo)) : "–"}</td>
                  <td className={`${cella} ${evid}`}>{formatInt(r.val(oggi))}</td>
                  {usaTps && <td className={`${cella} ${tpsCella} text-sky-300`}>{rendOggi ? `+${formatInt(rendOggi)}` : "–"}</td>}
                  {usaTps && <td className={`${cella} ${evid}`}>{formatInt(oggiTps)}</td>}
                  {usaTps && <td className={`${cella} ${evid}`}>{formatInt(r.val(dopo))}{delta(r.val(dopo) - r.val(oggi))}</td>}
                  {usaTps && <td className={`${cella} ${tpsCella} text-sky-300`}>{rendDopo ? `+${formatInt(rendDopo)}` : "–"}{delta(rendDopo - rendOggi)}</td>}
                  <td className={`${cella} ${evid}`}>{formatInt(fin)}</td>
                  <td className={`border-l-2 border-emerald-700 bg-emerald-950/30 px-3 py-1 text-right font-mono text-base font-bold ${Math.round(fin - oggiTps) > 0 ? "text-emerald-300" : Math.round(fin - oggiTps) < 0 ? "text-red-400" : "text-slate-500"}`}>
                    {Math.round(fin - oggiTps) === 0 ? "0" : `${fin > oggiTps ? "+" : "−"}${formatInt(Math.abs(Math.round(fin - oggiTps)))}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* MASSIMIZZA TUTTO: pulsantone e soluzioni trovate */}
      <div className="w-72 shrink-0 p-2">
        <button type="button" onClick={cercando ? fermaTutto : avviaTutto} disabled={(usaTps && !scelto) || !candidati.ingressoProduzione}
          title={t("tpsTuttoTitle", uiLang)}
          className={`w-full rounded-lg border-2 px-3 py-4 text-lg font-extrabold uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-40 ${cercando
            ? "border-amber-500 bg-amber-900/60 text-amber-100 hover:bg-amber-800/60" : "border-emerald-400 bg-emerald-700 text-white shadow-lg shadow-emerald-900/50 hover:bg-emerald-600"}`}>
          {cercando ? t("tpsTuttoFerma", uiLang) : t("tpsTutto", uiLang)}
        </button>
        {/* uso dei TPS prodotti: acceso di default; cambiarlo invalida le soluzioni trovate */}
        <label className={`mt-2 flex cursor-pointer items-center gap-2 text-[12px] ${usaTps ? "text-sky-200" : "text-slate-300"}`} title={t("tpsUsaTpsTitle", uiLang)}>
          <button type="button" role="switch" aria-checked={usaTps} disabled={cercando} onClick={() => { setUsaTps(v => !v); setSoluzioni([]); setScelta(null); }}
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40 ${usaTps ? "bg-sky-600" : "bg-slate-600"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${usaTps ? "left-[18px]" : "left-0.5"}`} />
          </button>
          {t("tpsUsaTps", uiLang)}
        </label>
        {/* edifici limitati: spenti di default */}
        <label className={`mt-2 flex cursor-pointer items-center gap-2 text-[12px] ${conLimitati ? "text-amber-200" : "text-slate-300"}`} title={t("tpsLimitatiTitle", uiLang)}>
          <button type="button" role="switch" aria-checked={conLimitati} disabled={cercando} onClick={() => setConLimitati(v => !v)}
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40 ${conLimitati ? "bg-amber-600" : "bg-slate-600"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${conLimitati ? "left-[18px]" : "left-0.5"}`} />
          </button>
          {t("tpsLimitati", uiLang)}
        </label>
        <div className="mt-1.5 text-[11px] text-slate-400">{cercando ? t("tpsTuttoCerca", uiLang) : t("tpsTuttoNota", uiLang)}</div>
        {soluzioni.length > 0 && (
          <div className="mt-2 rounded border border-slate-800">
            {/* intestazione dentro la zona che scorre (sticky): stesse colonne e stessa larghezza delle righe */}
            <div className="max-h-72 overflow-y-auto">
              <div className={`${colonneSol} sticky top-0 z-10 border-b border-slate-800 bg-slate-950 px-2 py-1 text-[11px] text-slate-400`}>
                <Intestazione o={ordSol} k="modifiche" testo={t("tpsTuttoColModifiche", uiLang) as string} onClic={clicSol} uiLang={uiLang} />
                <Intestazione o={ordSol} k="pf" testo="PF" onClic={clicSol} uiLang={uiLang} destra />
                <Intestazione o={ordSol} k="beni" testo={t("tpsTuttoColBeni", uiLang) as string} onClic={clicSol} uiLang={uiLang} destra />
                <Intestazione o={ordSol} k="punteggio" testo={t("tpsTuttoColTot", uiLang) as string} onClic={clicSol} uiLang={uiLang} destra />
              </div>
              {ordinate.map(sol => (
                <button key={sol.modifiche} type="button" disabled={bloccato} onClick={() => scegli(sol)} title={t(bloccato ? "plannerEditCityLocked" : "tpsTuttoScegli", uiLang)}
                  className={`${colonneSol} w-full border-t border-slate-800 px-2 py-1 text-left font-mono text-[12px] hover:bg-slate-800 ${scelta === sol.modifiche ? "bg-emerald-950/60" : ""}`}>
                  <span className="text-slate-200">{sol.modifiche}</span>
                  <span className={`text-right ${sol.pf >= 0 ? "text-emerald-300" : "text-red-400"}`}>{sol.pf >= 0 ? "+" : "−"}{formatInt(Math.abs(Math.round(sol.pf)))}</span>
                  <span className={`text-right ${sol.beni >= 0 ? "text-emerald-300" : "text-red-400"}`}>{sol.beni >= 0 ? "+" : "−"}{formatInt(Math.abs(Math.round(sol.beni)))}</span>
                  <span className="text-right font-bold text-emerald-200">+{formatInt(Math.round(sol.punteggio))}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {/* Avvertenza su MASSIMIZZA TUTTO (03/12/2026, utente): chiara e schietta */}
      <div role="alert" className="w-72 shrink-0 self-stretch rounded-lg border-2 border-red-600 bg-red-950/60 p-3 text-[12px] leading-snug text-red-100 my-2">
        <div className="mb-2 flex items-center gap-2">
          <AlertTriangle size={28} strokeWidth={2.5} className="shrink-0 text-red-400" aria-hidden="true" />
          <b className="text-lg uppercase tracking-wider text-red-300">{t("tpsAttenzione", uiLang)}</b>
        </div>
        <p className="mb-1.5 font-bold">{t("tpsAttenzione1", uiLang)}</p>
        <p className="mb-1.5">{t("tpsAttenzione2", uiLang)}</p>
        <p className="font-bold text-red-300">{t("tpsAttenzione3", uiLang)}</p>
      </div>
      </div>
      {usaTps && !scelto && <div className="px-2 py-1.5 text-[12px] text-amber-300">{t("tpsNessunBersaglioNota", uiLang)}</div>}
    </div>
  );
}
