// ─────────────────────────────────────────────────────────────────────────────
//  utils/produzioneCitta.ts — Totali del pannello "Produzione Punti Forge e beni"
//  (tab Città › Statistiche › Produzione), estratti da App.tsx il 03/12/2026 per
//  usarli anche nel Planner (Massimizza produzioni › TPS) sulla città modificata:
//  stesse regole, quindi stessi numeri.
//
//  Regole (vedi i commenti storici in App.tsx, renderProdSummary):
//  - contano solo le copie collegate (`on`) degli edifici normali e i GE collegati;
//  - PF: Σ edifici × (1 + Σ boost PF degli edifici) + GE + Castello + alleati scienza;
//  - beni: bonus % per singolo bene (beniParti) o ceil sul totale della copia; ogni
//    copia dà beni della sua era, della precedente e della successiva (un'era che
//    non esiste resta su quella della copia); edifici di tutte le ere all'era attuale;
//  - GE all'era del giocatore, senza boost; riserve della Royal Albert Hall divise fra
//    le ere delle fabbriche di beni; Castello e alleati senza bonus %.
// ─────────────────────────────────────────────────────────────────────────────

import type { EraStats } from "../models/BuildingModel";

// (03/12/2026) Niente import di data/ages o di BuildingModel: questo file gira anche nel worker di
// MASSIMIZZA TUTTO, dove i dati di gioco non sono caricati. Le ere arrivano in `TabellaEre`.
/** Ere del gioco: id per codice, e quanti beni speciali ci sono fino a ogni era (countSpecialGoodEras). */
export interface TabellaEre { codici: Record<string, number>; speciali: Record<number, number> }
const esiste = (t: TabellaEre, id: number) => t.speciali[id] !== undefined;

/** Statistiche di una copia (EraStats o Building: si leggono i campi numerici per nome). */
export type StatCopia = Record<string, unknown>;

/** Copie di un edificio alla stessa era: `on` = quante producono (collegate). */
interface GruppoProd { age: string; on: number; s: StatCopia }
interface EdificioProd { id: string; tutteLeEre: boolean; gruppi: GruppoProd[] }
interface GeProd { fp: number; beni: number; benip: number; benis: number; benisp: number; benig: number; gbRiserve?: number }
export interface IngressoProduzione {
  edifici: EdificioProd[];
  /** GE collegati */
  ge: GeProd[];
  /** id dell'era del giocatore */
  eraAttuale: number;
  /** fabbriche di beni (G_) per era: id era → copie (riserve della Royal Albert Hall) */
  fabbriche: ReadonlyMap<number, number>;
  castello: { pf: number; beni: number; beniPrec: number } | null;
  /** alleati scienza attivi: produzione e era id della copia che li ospita */
  alleati: Array<{ pf: number; beni: number; beniP: number; era: number }>;
  ere: TabellaEre;
}
export interface Produzione {
  pf: number;
  benig: number;
  benisp: number;
  /** id era → beni (con bonus) */
  beniPerEra: Map<number, number>;
  totaleBeni: number;
  /** Boost in frazione (0,25 = 25%) */
  boostPf: number; boostBeni: number; boostBeniSp: number;
  /** Frammenti al giorno (fsp, tpm, tpb…), dalle sole copie collegate, senza GE */
  frammenti: Record<string, number>;
}

const num = (s: StatCopia, k: string) => (s[k] as number) || 0;

/** Errore dei decimali binari da non far contare negli arrotondamenti: 25 × 1,12 = 28,000000000000004
 *  dava 29, e 525 × 1,86 dava 976 o 977 a seconda dell'ordine in cui si sommavano i bonus. */
const RUMORE = 1e-9;
const ceil = (x: number) => Math.ceil(x - RUMORE);

/** Beni con il bonus % (09/11/2026): il gioco arrotonda per singolo bene di ogni produzione
 *  (EraStats.beniParti); se mancano, o non tornano col totale, ceil sul totale della copia.
 *  (27/12/2026, letti nel gioco) Con +86%: 229 beni = 425,94 danno 426 (arrotonda, non tronca) e
 *  525 = 976,5 danno 976 (la metà esatta va per difetto). */
export function beniConBonus(s: StatCopia, field: "beni" | "benip" | "benis", boost: number): number {
  const tot = num(s, field), i = field === "beni" ? 0 : field === "benip" ? 1 : 2;
  const parti = (s.beniParti as EraStats["beniParti"])?.filter(p => p[0] === i);
  if (parti?.length && Math.abs(parti.reduce((a, p) => a + p[1] * p[2], 0) - tot) < 1e-6) {
    return parti.reduce((a, [, v, prob, n]) => a + Math.round((v / n) * (1 + boost) - RUMORE) * n * prob, 0);
  }
  return ceil(tot * (1 + boost));
}

/** Unico edificio noto che usa each_special_goods_up_to_age: il suo `benisp` è già
 *  moltiplicato per il numero di beni speciali dell'era, il ceil va per singolo bene. */
const EACH_SPECIAL_GOOD_BUILDING_ID = "W_MultiAge_LTE24A11";

/** Valore con boost, ceil per gruppo (non sul totale città); beni per singolo bene. */
export function conBoost(id: string, field: string, s: StatCopia, age: string, boost: number, ere: TabellaEre): number {
  if (field === "beni" || field === "benip" || field === "benis") return beniConBonus(s, field, boost);
  const value = num(s, field);
  if (id === EACH_SPECIAL_GOOD_BUILDING_ID && field === "benisp") {
    const eraId = ere.codici[age];
    const mult = eraId !== undefined ? ere.speciali[eraId] ?? 0 : 0;
    if (mult > 0) return ceil((value / mult) * (1 + boost)) * mult;
  }
  return ceil(value * (1 + boost));
}

/** Somma `v` nei beni dell'era `era + delta` (se non esiste, all'era `era`). */
function aggiungiBeni(m: Map<number, number>, era: number, delta: number, v: number, ere: TabellaEre) {
  if (v <= 0) return;
  const e = esiste(ere, era + delta) ? era + delta : era;
  m.set(e, (m.get(e) ?? 0) + v);
}

const CAMPI_FRAMMENTI = ["fsp", "tpm", "tpb", "adm", "mod", "rin", "imm"] as const;

/** Boost (frazione) senza il rumore dei decimali binari. */
export const arrotondaBoost = (x: number) => Math.round(x * 1e9) / 1e9;

/** Ere dei beni che produce un gruppo di copie (stesso calcolo di `calcolaProduzione`: beni
 *  dell'era della copia, dell'era precedente e della successiva). Per i lucchetti di MASSIMIZZA. */
export function ereBeniGruppo(s: StatCopia, age: string, tutteLeEre: boolean, inp: Pick<IngressoProduzione, "eraAttuale" | "ere">): number[] {
  const era = tutteLeEre ? inp.eraAttuale : inp.ere.codici[age] ?? inp.eraAttuale;
  const out: number[] = [];
  (["beni", "benip", "benis"] as const).forEach((k, i) => {
    if (num(s, k) <= 0) return;
    const d = [0, -1, 1][i]!;
    out.push(esiste(inp.ere, era + d) ? era + d : era);
  });
  return out;
}

export function calcolaProduzione(inp: IngressoProduzione): Produzione {
  const somma = (k: string) => inp.edifici.reduce((t, e) => t + e.gruppi.reduce((u, g) => u + num(g.s, k) * g.on, 0), 0);
  // (04/12/2026) boost arrotondati a 1e-9: le somme di decimali (0,1 + 0,2…) non devono far scattare
  // un arrotondamento diverso dei beni a seconda dell'ordine dei conti (MASSIMIZZA li calcola a pezzi)
  const boostPf = arrotondaBoost(somma("fpb")), boostBeni = arrotondaBoost(somma("benib")), boostBeniSp = arrotondaBoost(somma("benispb"));
  const ge = (k: keyof GeProd) => inp.ge.reduce((t, g) => t + ((g[k] as number) || 0), 0);
  const pf = somma("fp") * (1 + boostPf) + ge("fp") + (inp.castello?.pf ?? 0) + inp.alleati.reduce((t, a) => t + a.pf, 0);
  const benig = somma("benig") + ge("benig");
  const benisp = inp.edifici.reduce((t, e) => t + e.gruppi.reduce((u, g) => u + conBoost(e.id, "benisp", g.s, g.age, boostBeniSp, inp.ere) * g.on, 0), 0) + ge("benisp");
  const beniPerEra = new Map<number, number>();
  for (const e of inp.edifici) for (const g of e.gruppi) {
    if (g.on <= 0) continue;
    const era = e.tutteLeEre ? inp.eraAttuale : inp.ere.codici[g.age] ?? inp.eraAttuale;
    aggiungiBeni(beniPerEra, era, 0, beniConBonus(g.s, "beni", boostBeni) * g.on, inp.ere);
    aggiungiBeni(beniPerEra, era, -1, beniConBonus(g.s, "benip", boostBeni) * g.on, inp.ere);
    aggiungiBeni(beniPerEra, era, 1, beniConBonus(g.s, "benis", boostBeni) * g.on, inp.ere);
  }
  const nFabbriche = [...inp.fabbriche.values()].reduce((t, n) => t + n, 0);
  for (const g of inp.ge) {
    const riserve = g.gbRiserve ?? 0;
    aggiungiBeni(beniPerEra, inp.eraAttuale, 0, g.beni - riserve, inp.ere);
    if (riserve > 0 && nFabbriche > 0) inp.fabbriche.forEach((n, e) => aggiungiBeni(beniPerEra, e, 0, riserve * n / nFabbriche, inp.ere));
    aggiungiBeni(beniPerEra, inp.eraAttuale, -1, g.benip, inp.ere);
    aggiungiBeni(beniPerEra, inp.eraAttuale, 1, g.benis, inp.ere);
  }
  if (inp.castello) {
    aggiungiBeni(beniPerEra, inp.eraAttuale, 0, inp.castello.beni, inp.ere);
    aggiungiBeni(beniPerEra, inp.eraAttuale, -1, inp.castello.beniPrec, inp.ere);
  }
  for (const a of inp.alleati) {
    aggiungiBeni(beniPerEra, a.era, 0, a.beni, inp.ere);
    aggiungiBeni(beniPerEra, a.era, -1, a.beniP, inp.ere);
  }
  const totaleBeni = [...beniPerEra.values()].reduce((t, v) => t + v, 0);
  const frammenti: Record<string, number> = {};
  for (const k of CAMPI_FRAMMENTI) frammenti[k] = somma(k);
  return { pf, benig, benisp, beniPerEra, totaleBeni, boostPf, boostBeni, boostBeniSp, frammenti };
}

/** Una raccolta di un edificio (es. dopo un Termina Produzione Speciale) con i boost
 *  della città: PF, beni di gilda, beni speciali e beni per era, come una copia collegata. */
export function unaRaccolta(id: string, s: StatCopia, age: string, tutteLeEre: boolean, eraAttuale: number, boost: { pf: number; beni: number; beniSp: number }, ere: TabellaEre) {
  const beniPerEra = new Map<number, number>();
  const era = tutteLeEre ? eraAttuale : ere.codici[age] ?? eraAttuale;
  aggiungiBeni(beniPerEra, era, 0, beniConBonus(s, "beni", boost.beni), ere);
  aggiungiBeni(beniPerEra, era, -1, beniConBonus(s, "benip", boost.beni), ere);
  aggiungiBeni(beniPerEra, era, 1, beniConBonus(s, "benis", boost.beni), ere);
  return {
    pf: num(s, "fp") * (1 + boost.pf),
    benig: num(s, "benig"),
    benisp: conBoost(id, "benisp", s, age, boost.beniSp, ere),
    beniPerEra,
    totaleBeni: [...beniPerEra.values()].reduce((t, v) => t + v, 0),
  };
}
