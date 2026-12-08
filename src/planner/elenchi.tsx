// ─────────────────────────────────────────────────────────────────────────────
//  planner/elenchi.tsx — Pezzi comuni degli elenchi di edifici di "Modifica città"
//  e "Massimizza produzioni" (03/12/2026): intestazioni cliccabili per ordinare,
//  ordinamento stabile e celle numeriche centrate (Area, Pop., Eff., Copie).
// ─────────────────────────────────────────────────────────────────────────────

import type { ReactNode } from "react";
import { t, type UiLang } from "../data/ui-strings";
import { formatDecimal } from "../utils/format";
import { MAP_COLOR_GREAT_BUILDING, MAP_COLOR_MILITARY, MAP_COLOR_MILITARY2, MAP_COLOR_NO_ROAD_REQUIRED, MAP_COLOR_ROAD2_REQUIRED, MAP_COLOR_ROAD_REQUIRED } from "../components/cityMapPng";
import type { CandidatoPlanner, InfoFrammenti, Modifiche, MostraKit } from "./modificheCitta";
import { iconFragment } from "../assets/icons";
import { limiteDi } from "../data/limitiCitta";

export interface Ordine<K extends string> { k: K; dir: 1 | -1 }

/** Ordina per `val` nella direzione data; a parità, per nome. Le stringhe con localeCompare. */
export function ordina<T>(l: readonly T[], dir: 1 | -1, val: (x: T) => number | string, nome: (x: T) => string): T[] {
  return [...l].sort((a, b) => {
    const va = val(a), vb = val(b);
    const c = typeof va === "string" ? va.localeCompare(vb as string) : va === vb ? 0 : va - (vb as number);
    return (Number.isNaN(c) ? 0 : c * dir) || nome(a).localeCompare(nome(b));
  });
}

/** Clic su un'intestazione: stessa colonna = inverte, nuova colonna = la sua direzione di partenza. */
export const cambiaOrdine = <K extends string>(o: Ordine<K>, k: K, partenza: (k: K) => 1 | -1): Ordine<K> =>
  (o.k === k ? { k, dir: o.dir === 1 ? -1 : 1 } : { k, dir: partenza(k) });

/** Intestazione cliccabile. `icona`: al posto del testo (che resta nel suggerimento e per i
 *  lettori di schermo). `centro`: centrata, come le colonne numeriche. */
export function Intestazione<K extends string>({ o, k, testo, onClic, uiLang, icona, centro = false, destra = false }: {
  o: Ordine<K>; k: K; testo: string; onClic: (k: K) => void; uiLang: UiLang; icona?: { src: string; dopo?: string }; centro?: boolean; destra?: boolean;
}) {
  const attiva = o.k === k;
  return (
    <button type="button" onClick={() => onClic(k)} title={icona ? `${testo} · ${t("mxOrdina", uiLang)}` : t("mxOrdina", uiLang)} aria-label={icona ? testo : undefined}
      className={`flex items-center gap-0.5 whitespace-nowrap text-[11px] ${centro ? "justify-center" : destra ? "justify-end" : "text-left"} ${attiva ? "font-bold text-slate-100" : "text-slate-400 hover:text-slate-200"}`}>
      {icona ? <><img src={icona.src} alt="" className="h-4 w-4 object-contain" />{icona.dopo}</> : testo}
      <span className={`ml-0.5 ${attiva ? "text-amber-400" : "text-slate-600"}`}>{attiva ? (o.dir > 0 ? "▲" : "▼") : "↕"}</span>
    </button>
  );
}

/** Cella numerica centrata. */
export const Num = ({ children, className = "text-slate-300" }: { children?: ReactNode; className?: string }) =>
  <span className={`text-center font-mono ${className}`}>{children}</span>;

/** Area "L×A" centrata. */
export const Area = ({ w, h }: { w: number; h: number }) => <Num>{w}×{h}</Num>;

/** Efficienza in giallo, "–" se manca. */
export const Eff = ({ v }: { v?: number }) => <Num className="text-amber-400">{v !== undefined && Number.isFinite(v) ? formatDecimal(v, 1) : "–"}</Num>;

/** Quadratino col colore della mappa (strada / due corsie / senza strada / GE / militare). */
export function Colore({ c }: { c: Pick<CandidatoPlanner, "roadLevel" | "isGreatBuilding" | "isMilitary"> }) {
  const col = c.isGreatBuilding ? MAP_COLOR_GREAT_BUILDING : c.isMilitary ? (c.roadLevel >= 2 ? MAP_COLOR_MILITARY2 : MAP_COLOR_MILITARY)
    : c.roadLevel >= 2 ? MAP_COLOR_ROAD2_REQUIRED : c.roadLevel > 0 ? MAP_COLOR_ROAD_REQUIRED : MAP_COLOR_NO_ROAD_REQUIRED;
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: col }} />;
}

/** (07/12/2026, utente) Sempre quattro pulsanti, in quest'ordine: « togli tutte, − togli una,
 *  + metti una, » metti tutte. Un'azione assente = pulsante spento. `badge` (−N / +N) prima. */
export function QuattroPulsanti({ badge, togliTutte, togliUna, mettiUna, mettiTutte, titoli, bloccato = false }: {
  badge?: ReactNode; togliTutte?: () => void; togliUna?: () => void; mettiUna?: () => void; mettiTutte?: () => void;
  titoli: readonly [string, string, string, string]; bloccato?: boolean;
}) {
  const base = "h-6 w-6 shrink-0 rounded border text-[13px] font-bold leading-none disabled:opacity-30";
  const rosso = `${base} border-red-800 text-red-300 hover:bg-red-950`, verde = `${base} border-emerald-700 text-emerald-300 hover:bg-emerald-950`;
  const voci: Array<[string, (() => void) | undefined, string]> = [["«", togliTutte, rosso], ["−", togliUna, rosso], ["+", mettiUna, verde], ["»", mettiTutte, verde]];
  return (
    <span className="flex items-center justify-end gap-1">
      {badge}
      {voci.map(([segno, azione, classe], i) => (
        <button key={segno} type="button" disabled={bloccato || !azione} onClick={azione} title={titoli[i]} aria-label={titoli[i]} className={classe}>{segno}</button>
      ))}
    </span>
  );
}

/** (07/12/2026, utente) Famiglie con un limite di copie in città (Mercati Eterni: uno solo fra tutti i
 *  livelli; GBG24A…: due): `posti(id)` = quante copie se ne possono ancora mettere dopo le modifiche
 *  (Infinity se l'edificio non ha limiti), `avviso(id)` = ⚠️ da mettere accanto al nome quando la
 *  famiglia è al completo. */
export function limitiFamiglia(citta: ReadonlyArray<{ entityId: string; mapEntityId: string }>, m: Modifiche, uiLang: UiLang) {
  const n = new Map<string, number>();
  const conta = (id: string) => { const l = limiteDi(id); if (l) n.set(l.famiglia, (n.get(l.famiglia) ?? 0) + 1); };
  for (const b of citta) if (!m.tolti.has(b.mapEntityId)) conta(b.entityId);
  for (const a of m.aggiunti) conta(a.c.entityId);
  const posti = (id: string) => { const l = limiteDi(id); return l ? Math.max(0, l.max - (n.get(l.famiglia) ?? 0)) : Infinity; };
  const avviso = (id: string): ReactNode => {
    const l = limiteDi(id);
    return l && posti(id) === 0 ? <span className="shrink-0 cursor-help" title={t("plannerEditLimite", uiLang, l.max) as string}>⚠️</span> : null;
  };
  return { posti, avviso };
}

/** (08/12/2026, utente) Puzzle "Produce frammenti di:" come in Città e Inventario (riquadro passando sopra). */
export function BadgeFrammenti({ id, f }: { id: string; f?: InfoFrammenti }) {
  if (!f?.produce(id)) return null;
  return (
    <img src={iconFragment} alt="" className="h-4 w-4 shrink-0 cursor-help object-contain"
      onMouseEnter={e => { const r = e.currentTarget.getBoundingClientRect(); f.mostra(id, r.left, r.bottom); }}
      onMouseLeave={() => f.nascondi()} />
  );
}

/** (07/12/2026, utente) Badge KIT come nella tab Inventario: giallo (fabbricato coi kit) o azzurro
 *  INV + KIT (già in inventario, migliorato); passandoci sopra lo stesso riquadro dei kit necessari. */
export function BadgeKit({ c, mostra }: { c: Pick<CandidatoPlanner, "daKit" | "kit">; mostra?: MostraKit }) {
  if (!c.daKit) return null;
  const k = c.kit, inv = k?.badge === "INV_UPGRADED";
  return (
    <span className={`inline-block shrink-0 cursor-help rounded border px-1 font-mono text-[11px] font-bold ${inv ? "border-sky-800 bg-sky-950/60 text-sky-300" : "border-amber-500/40 bg-amber-500/15 text-amber-400"}`}
      onMouseEnter={e => { if (!k || !mostra) return; const r = e.currentTarget.getBoundingClientRect(); const { badge: _b, ...dati } = k; mostra({ x: r.left, y: r.bottom, ...dati }); }}
      onMouseLeave={() => mostra?.(null)}>
      {inv ? "INV + KIT" : "KIT"}
    </span>
  );
}
