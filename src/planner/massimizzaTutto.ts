// ─────────────────────────────────────────────────────────────────────────────
//  planner/massimizzaTutto.ts — "MASSIMIZZA TUTTO" (Massimizza produzioni › TPS,
//  03/12/2026): cerca quali edifici togliere dalla città e quali mettere
//  dall'inventario per massimizzare Differenza PF + Differenza Totale beni del
//  pannello "Quanto valgono i TPS" (stesso calcolo: utils/produzioneCitta.ts).
//
//  Combinazioni enormi: non si provano tutte. Partenza golosa (valore per casella),
//  poi ricottura simulata con mosse piccole (aggiungi, togli, scambia) valutate col
//  calcolo esatto, e ripartenze. Vincoli: popolazione libera ≥ 0; spazio con la regola
//  dell'indicatore Caselle (celle libere dopo ≥ strade di oggi) contando per ogni
//  edificio con strada anche metà del lato corto; scorte condivise di kit e copie.
//  Si può togliere tutto tranne i GE (senza lucchetti, scelta dell'utente).
//  Risultato: per ogni numero di modifiche la soluzione migliore trovata.
//
//  (04/12/2026, utente) Anche i Campi: ogni prova calcola insieme PF + beni e le
//  quattro statistiche dei Campi (Generale + Campi, con Castello, GE e i loro
//  moltiplicativi, e gli alleati: i più forti nelle stanze militari che restano).
//  (07/12/2026, utente) Cosa conta lo decide `modi`: per PF, beni, Campi e Spedizioni
//  Libera (non conta), Tieni (non sotto `tolleranza` × oggi; Campi e Spedizioni sul
//  totale delle quattro statistiche) o Aumenta (Tieni + farla crescere). Il Voto è la
//  media delle statistiche su Aumenta, ognuna come frazione del massimo raggiungibile;
//  ⚖️ Bilancia (Campi, Spedizioni) aggiunge l'obiettivo "quattro statistiche più uguali".
//  Variazione di Campi e Spedizioni (lo scopo è bilanciare rosso e blu): metà la
//  variazione % della più bassa delle quattro statistiche + metà quella del totale.
// ─────────────────────────────────────────────────────────────────────────────

import { arrotondaBoost, beniConBonus, calcolaProduzione, unaRaccolta, type IngressoProduzione, type StatCopia } from "../utils/produzioneCitta";

export type Obiettivo = "pf" | "beni" | "campi" | "sped";
/** obiettivi del Voto: le quattro statistiche più i due Bilancia */
type Chiave = Obiettivo | "bilC" | "bilS";
const CHIAVI: readonly Chiave[] = ["pf", "beni", "campi", "sped", "bilC", "bilS"];
export type Modo = "libera" | "tieni" | "aumenta";

/** Copie uguali della città (stesso edificio, era e stato): si tolgono a una a una. */
interface UnitaCitta {
  /** mapEntityId delle copie */
  ids: string[];
  /** gruppo dell'ingresso da cui escono (copie collegate che producono); -1 = non produce */
  ed: number; gr: number;
  /** caselle "con mezza strada" liberate da una copia, popolazione di una copia (contata solo se produce) */
  costo: number; pop: number;
  /** (04/12/2026) Campi: Generale + Campi di una copia (0 se non conta: scollegata, inattiva) e stanze militari;
   *  IQ: le quattro statistiche e le azioni in più di una copia (0 se non conta) */
  mil?: number[]; stanze?: number; iq?: number[]; azioni?: number;
  /** (07/12/2026) Spedizioni: Generale + Spedizioni di una copia (0 se non conta) */
  milS?: number[];
  /** (07/12/2026) indice in `RichiestaTutto.famiglie` se l'edificio ha un limite di copie */
  fam?: number;
  /** (15/12/2026) 1 se una copia conta fra gli Edifici di produzione (materiali in tutte le durate, attiva) */
  prod?: number;
}
/** Una riga dell'inventario (le copie si prendono dalle scorte condivise). */
interface UnitaInv {
  key: string; id: string; age: string; tutteLeEre: boolean; s: StatCopia;
  qty: number; consumo: Record<string, number>; costo: number; pop: number;
  mil?: number[]; stanze?: number; iq?: number[]; azioni?: number; milS?: number[];
  fam?: number;
  /** (15/12/2026) 1 se una copia conta fra gli Edifici di produzione */
  prod?: number;
}
/** (04/12/2026) Dati dei Campi della città: totale di oggi senza gli alleati militari (con
 *  Castello, GE, Globale), % dei moltiplicativi per statistica, alleati militari (Generale +
 *  Campi per statistica, dal più forte) e stanze militari di oggi. */
export interface MilitareTutto {
  base: number[]; pct: number[]; alleati: number[][]; stanze: number;
  /** IQ: totale di oggi senza gli alleati militari, % dei GE per le IQ, statistiche IQ degli alleati
   *  (stesso ordine di `alleati`) e azioni in più di oggi */
  iq?: { base: number[]; pct: number[]; alleati: number[][]; azioni: number };
  /** (07/12/2026, utente) Spedizioni: come i Campi (totale di oggi senza gli alleati militari, % dei GE,
   *  alleati nello stesso ordine di `alleati` con Generale + Spedizioni) */
  sped?: { base: number[]; pct: number[]; alleati: number[][] };
}
/** (04/12/2026, utente) IQ da proteggere: azioni, statistiche rosse (attacco e difesa dell'esercito
 *  attaccante), blu (del difensore); ognuna non sotto `soglia` × oggi (1 = non scendere). */
interface ProtezioneIq { soglia: number; azioni: boolean; rosse: boolean; blu: boolean }
export interface RichiestaTutto {
  ingresso: IngressoProduzione;
  citta: UnitaCitta[];
  inv: UnitaInv[];
  scorte: Record<string, number>;
  bersaglio: { id: string; s: StatCopia; age: string; tutteLeEre: boolean } | null;
  popOggi: number;
  /** celle libere per le strade oggi (riepilogoCelle) e strade di oggi */
  libere: number; strade: number;
  tempoMs: number; seme: number;
  /** (04/12/2026) Campi e peso del punteggio (assenti = solo PF e beni) */
  militare?: MilitareTutto;
  protezioneIq?: ProtezioneIq;
  /** (05/12/2026, utente) checkpoint: soluzioni da cui ripartire (copie tolte e messe per indice di
   *  città e inventario); con `soloValuta` si ricalcolano e basta, senza cercare. */
  iniziali?: Array<{ tolti: number[]; messi: number[] }>;
  soloValuta?: boolean;
  /** (07/12/2026, utente) per ogni statistica: libera, tieni o aumenta (assente = PF aumenta, il resto tieni) */
  modi?: Record<Obiettivo, Modo>;
  /** (07/12/2026, utente) ⚖️ Bilancia: rendere le quattro statistiche di Campi / Spedizioni il più
   *  uguali possibile (obiettivo in più, alla pari con gli Aumenta; solo se non sono su Libera) */
  bilancia?: { campi: boolean; sped: boolean };
  /** (07/12/2026, utente) Tieni e Aumenta: non sotto tolleranza × oggi (1 = mai sotto oggi) */
  tolleranza?: number;
  /** (04/12/2026, utente) al massimo tante modifiche (copie tolte + messe); 0 o assente = nessun limite */
  maxModifiche?: number;
  /** (07/12/2026, utente) famiglie con un limite di copie in città (es. Mercati Eterni: 1 fra tutti i
   *  livelli): `max` e `fisse` = copie in città che il motore non può togliere (non in `citta`) */
  famiglie?: Array<{ max: number; fisse: number }>;
  /** (14/12/2026, utente) modifiche fatte a mano in Modifica città: copie tolte per unità della città e
   *  messe per riga dell'inventario che ci sono SEMPRE (la ricerca parte da lì e non le annulla). Non
   *  contano nel numero di modifiche né in `maxModifiche`; sono comprese in `tolti` / `messi` delle soluzioni. */
  fissi?: { tolti: number[]; messi: number[] };
  /** (15/12/2026, utente) Edifici di produzione (missioni "Porta a termine N produzioni da …"): almeno
   *  `minimo` copie in città con materiali in tutte le durate; `fisse` = quelle che il motore non può
   *  togliere (fuori da `citta`). Come le IQ protette: in elenco solo le soluzioni che ci arrivano. */
  produzione?: { minimo: number; fisse: number };
}
export interface SoluzioneTutto {
  modifiche: number;
  punteggio: number; pf: number; beni: number;
  /** (07/12/2026) Voto in punti: 100 = il massimo raggiungibile su tutti gli obiettivi pesati */
  voto: number;
  /** (07/12/2026) da dove viene il Voto: la parte di PF, beni, Campi e Spedizioni (sommate = Voto) */
  parti?: { pf: number; beni: number; campi: number; sped: number; bilC: number; bilS: number };
  /** (04/12/2026) le quattro statistiche dei Campi con i bonus, dopo (se c'è `militare`) */
  campi?: number[];
  /** (07/12/2026) le quattro statistiche delle Spedizioni con i bonus, dopo */
  sped?: number[];
  /** copie tolte per unità della città, copie messe per riga dell'inventario (comprese quelle `fissi`) */
  tolti: number[]; messi: number[];
  /** (08/12/2026, utente) "Fab Four": la soluzione valida con più PF, beni, Campi o Spedizioni
   *  (a qualsiasi numero di modifiche); assente nelle soluzioni dell'elenco per numero di modifiche. */
  campione?: Obiettivo;
}

/** (08/12/2026) Misura di una soluzione per i Fab Four (Campi e Spedizioni: totale delle quattro). */
function misuraCampione(s: SoluzioneTutto, k: Obiettivo): number | null {
  if (k === "pf" || k === "beni") return s[k];
  const q = s[k];
  return q ? q.reduce((a, x) => a + x, 0) : null;
}
const OBIETTIVI_TUTTI: readonly Obiettivo[] = ["pf", "beni", "campi", "sped"];
/** Tiene in `c` la soluzione se batte il campione di qualche statistica (a parità, meno modifiche). */
function provaCampione(c: Map<Obiettivo, SoluzioneTutto>, s: SoluzioneTutto) {
  for (const k of OBIETTIVI_TUTTI) {
    const v = misuraCampione(s, k);
    if (v === null || v <= 0) continue;
    const p = c.get(k), vp = p ? misuraCampione(p, k)! : -Infinity;
    if (v > vp + 1e-9 || (Math.abs(v - vp) <= 1e-9 && p && s.modifiche < p.modifiche)) c.set(k, { ...s, campione: k });
  }
}

/** Generatore pseudocasuale con seme (mulberry32). */
function casuale(seme: number) {
  let a = seme >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Calcolatore: PF, beni totali (con i TPS sul bersaglio) e Campi per una scelta di tolti/messi.
 *
 * (04/12/2026) Veloce ma con gli stessi numeri di `calcolaProduzione` (verificato a caso sul banco
 * contro il calcolo completo): tutto è lineare nelle copie tranne i beni col bonus %, che dipendono
 * solo dal boost dei beni della città; quindi si parte dai totali di oggi e si tolgono/aggiungono le
 * sole copie cambiate. I beni di una copia a un dato boost si tengono in memoria (i boost diversi
 * che capitano sono pochi). GE, Castello, alleati e riserve della Royal Albert Hall non cambiano:
 * stanno nella parte costante (totale di oggi − la parte degli edifici). Totale beni = somma su tutte
 * le ere (spostare i beni fra le ere non cambia il totale).
 */
function valutatore(req: RichiestaTutto) {
  const base = req.ingresso;
  const n = (s: StatCopia, k: string) => (s[k] as number) || 0;
  /** parte lineare di una copia: PF, boost PF, boost beni, frammenti dei TPS */
  const lin = (s: StatCopia) => [n(s, "fp"), n(s, "fpb"), n(s, "benib"), n(s, "fsp")];
  const beniCopia = (s: StatCopia, boost: number) => beniConBonus(s, "beni", boost) + beniConBonus(s, "benip", boost) + beniConBonus(s, "benis", boost);
  // copie di oggi (gruppi che producono) e delle unità
  const gruppi = base.edifici.flatMap((e) => e.gruppi.filter((g) => g.on > 0));
  const statC = req.citta.map((u) => (u.ed >= 0 ? base.edifici[u.ed]!.gruppi[u.gr]!.s : null));
  const linC = statC.map((st) => (st ? lin(st) : null)), linI = req.inv.map((v) => lin(v.s));
  const L0 = [0, 0, 0, 0];
  for (const g of gruppi) lin(g.s).forEach((x, k) => { L0[k]! += x * g.on; });
  L0[1] = arrotondaBoost(L0[1]!); L0[2] = arrotondaBoost(L0[2]!);
  /** beni con bonus a un dato boost: totale dei gruppi di oggi, per unità della città e per riga */
  const cacheBeni = new Map<number, { tot: number; c: Float64Array; i: Float64Array }>();
  const beniA = (boost: number) => {
    let x = cacheBeni.get(boost);
    if (!x) {
      x = { tot: gruppi.reduce((t, g) => t + beniCopia(g.s, boost) * g.on, 0), c: new Float64Array(statC.length).fill(NaN), i: new Float64Array(req.inv.length).fill(NaN) };
      if (cacheBeni.size > 64) cacheBeni.clear();
      cacheBeni.set(boost, x);
    }
    return x;
  };
  const p0 = calcolaProduzione(base);
  const costPf = p0.pf - L0[0]! * (1 + L0[1]!);
  const costBeni = p0.totaleBeni - beniA(L0[2]!).tot;
  // bersaglio dei TPS: una raccolta ai boost di dopo (pochi valori diversi)
  const cacheRaccolta = new Map<string, { pf: number; totaleBeni: number }>();
  const raccolta = (bPf: number, bBeni: number) => {
    const bs = req.bersaglio!, k = `${bPf}|${bBeni}`;
    let r = cacheRaccolta.get(k);
    if (!r) {
      const x = unaRaccolta(bs.id, bs.s, bs.age, bs.tutteLeEre, base.eraAttuale, { pf: bPf, beni: bBeni, beniSp: p0.boostBeniSp }, base.ere);
      r = { pf: x.pf, totaleBeni: x.totaleBeni };
      if (cacheRaccolta.size > 256) cacheRaccolta.clear();
      cacheRaccolta.set(k, r);
    }
    return r;
  };
  /** (15/12/2026) tutte le posizioni, per le chiamate senza l'elenco di quelle diverse da zero */
  const tutteC = req.citta.map((_, i) => i), tutteI = req.inv.map((_, i) => i);
  /** `idxC`/`idxI`: le posizioni dove `tolti`/`messi` possono non essere zero (lo stato della ricerca le
   *  tiene aggiornate: si scorrono solo quelle, non centinaia di zeri a ogni prova) */
  const valore = (tolti: readonly number[], messi: readonly number[], idxC: readonly number[] = tutteC, idxI: readonly number[] = tutteI, stato = false) => {
    const veloce = stato && interi;
    // (la parte lineare no: PF, boost e frammenti hanno decimali, 0,01 o 0,6, e sommare e togliere non è esatto)
    let L0p = L0[0]!, L1 = L0[1]!, L2 = L0[2]!, L3 = L0[3]!;
    for (const i of idxC) { const t = tolti[i]!, l = linC[i]; if (t && l) { L0p -= t * l[0]!; L1 -= t * l[1]!; L2 -= t * l[2]!; L3 -= t * l[3]!; } }
    for (const i of idxI) { const m = messi[i]!; if (m) { const l = linI[i]!; L0p += m * l[0]!; L1 += m * l[1]!; L2 += m * l[2]!; L3 += m * l[3]!; } }
    L1 = arrotondaBoost(L1); L2 = arrotondaBoost(L2);
    const b = beniA(L2);
    let beni = b.tot + costBeni;
    for (const i of idxC) {
      const t = tolti[i]!;
      if (!t || !statC[i]) continue;
      if (Number.isNaN(b.c[i]!)) b.c[i] = beniCopia(statC[i]!, L2);
      beni -= t * b.c[i]!;
    }
    for (const i of idxI) {
      const m = messi[i]!;
      if (!m) continue;
      if (Number.isNaN(b.i[i]!)) b.i[i] = beniCopia(req.inv[i]!.s, L2);
      beni += m * b.i[i]!;
    }
    const L = [L0p, L1, L2, L3];
    let pf = L[0]! * (1 + L[1]!) + costPf;
    if (req.bersaglio) {
      const tps = L[3]! / 30, r = raccolta(L[1]!, L[2]!);
      pf += tps * r.pf; beni += tps * r.totaleBeni;
    }
    return { pf, beni, ...militari(tolti, messi, idxC, idxI, veloce) };
  };
  // Campi e IQ: base + copie tolte/messe + i migliori alleati nelle stanze che restano, poi i moltiplicativi
  const mil = req.militare, iqM = mil?.iq, spM = mil?.sped;
  const prefisso = (lista: number[][]) => { const p: number[][] = [[0, 0, 0, 0]]; for (const a of lista) { const u = p[p.length - 1]!; p.push([0, 1, 2, 3].map((i) => u[i]! + (a[i] ?? 0))); } return p; };
  const prefissi = prefisso(mil?.alleati ?? []), prefissiIq = prefisso(iqM?.alleati ?? []), prefissiSp = prefisso(spM?.alleati ?? []);
  // (15/12/2026) contributi militari di ogni unità e riga in un solo vettore piatto (Campi 0-3,
  // Spedizioni 4-7, IQ 8-11, stanze 12, azioni 13): niente funzioni né oggetti a ogni prova
  const W = 14;
  const piatto = (lista: ReadonlyArray<UnitaCitta | UnitaInv>) => {
    const a = new Float64Array(lista.length * W);
    lista.forEach((u, i) => {
      const o = i * W;
      for (let k = 0; k < 4; k++) { a[o + k] = u.mil?.[k] ?? 0; a[o + 4 + k] = u.milS?.[k] ?? 0; a[o + 8 + k] = u.iq?.[k] ?? 0; }
      a[o + 12] = u.stanze ?? 0; a[o + 13] = u.azioni ?? 0;
    });
    return a;
  };
  const milC = piatto(req.citta), milI = piatto(req.inv);
  const acc = new Float64Array(W);
  const conBonus = (o: number, base: readonly number[], pct: readonly number[], al: readonly number[]) => {
    const r = new Array<number>(4);
    for (let k = 0; k < 4; k++) { const tot = base[k]! + acc[o + k]! + al[k]!; r[k] = tot + Math.round(tot * (pct[k] ?? 0) / 100); }
    return r;
  };
  const militari = (tolti: readonly number[], messi: readonly number[], idxC: readonly number[], idxI: readonly number[], veloce: boolean): { campi?: number[]; sped?: number[]; iq?: number[]; azioni?: number } => {
    if (!mil) return {};
    if (veloce) acc.set(statoM); else {
      acc.fill(0);
      for (const i of idxC) { const x = tolti[i]!; if (x) { const o = i * W; for (let k = 0; k < W; k++) acc[k]! -= x * milC[o + k]!; } }
      for (const i of idxI) { const x = messi[i]!; if (x) { const o = i * W; for (let k = 0; k < W; k++) acc[k]! += x * milI[o + k]!; } }
    }
    const stanze = mil.stanze + acc[12]!;
    const n = Math.max(0, Math.min(prefissi.length - 1, stanze));
    const out: { campi?: number[]; sped?: number[]; iq?: number[]; azioni?: number } = { campi: conBonus(0, mil.base, mil.pct, prefissi[n]!) };
    if (spM) out.sped = conBonus(4, spM.base, spM.pct, prefissiSp[Math.min(n, prefissiSp.length - 1)]!);
    if (iqM) { out.iq = conBonus(8, iqM.base, iqM.pct, prefissiIq[Math.min(n, prefissiIq.length - 1)]!); out.azioni = iqM.azioni + acc[13]!; }
    return out;
  };
  // (15/12/2026) somme militari dello stato della ricerca tenute aggiornate mossa per mossa (`sposta`):
  // costano O(1) invece di scorrere le copie cambiate. Solo se tutti i contributi sono interi (lo sono:
  // Campi, Spedizioni, IQ, stanze, azioni): allora sommare e togliere è esatto e una mossa annullata
  // riporta proprio gli stessi numeri
  const interi = milC.every(Number.isInteger) && milI.every(Number.isInteger);
  const statoM = new Float64Array(W);
  /** `citta`: cambia `tolti[i]` di `d`; altrimenti `messi[i]` */
  const sposta = (citta: boolean, i: number, d: number) => {
    if (!interi || !mil) return;
    const s = citta ? -d : d, m = citta ? milC : milI, o = i * W;
    for (let k = 0; k < W; k++) statoM[k]! += s * m[o + k]!;
  };
  const azzeraStato = () => { statoM.fill(0); };
  return { valore, sposta, azzeraStato };
}

/** (04/12/2026, utente) Quanto pesa una perdita rispetto a un guadagno nel Voto. */
/** (07/12/2026) scala del punteggio nella ricottura (Voto 1 = 1% del massimo pesato = 100) */
const SCALA = 10000;
/** (05/12/2026) ALL GREEN: quanto pesa, nel punteggio, andare sotto oggi (vedi `violazione`). */
const PESO_VERDE = 20; // banco del vecchio ALL GREEN (alfa 0,3, 20 s, 3 semi): peso 1 → Voto 3,2–3,6%, peso 20 → 4,7–6,2%


export function massimizzaTutto(req: RichiestaTutto, avviso?: (s: SoluzioneTutto[]) => void): SoluzioneTutto[] {
  const rnd = casuale(req.seme || 1);
  const { valore, sposta, azzeraStato } = valutatore(req);
  const nC = req.citta.length, nI = req.inv.length;
  const zero = valore(new Array(nC).fill(0), new Array(nI).fill(0));
  const archivio = new Map<number, SoluzioneTutto>();
  const campioni = new Map<Obiettivo, SoluzioneTutto>();

  // ── stato corrente e vincoli
  const tolti = new Array<number>(nC).fill(0), messi = new Array<number>(nI).fill(0);
  /** (14/12/2026) modifiche a mano: la ricerca non scende mai sotto questi valori */
  const fT = req.fissi?.tolti.length === nC ? req.fissi.tolti : new Array<number>(nC).fill(0);
  const fM = req.fissi?.messi.length === nI ? req.fissi.messi : new Array<number>(nI).fill(0);
  const nFissi = fT.reduce((a, x) => a + x, 0) + fM.reduce((a, x) => a + x, 0);
  /** copie tolte + messe dalla ricerca (le modifiche della soluzione, senza quelle a mano), aggiornato a ogni mossa */
  let nMod = 0;
  // (15/12/2026) scorte per indice (prima una Map con le chiavi di testo, a ogni mossa)
  const risorse = [...new Set([...Object.keys(req.scorte), ...req.inv.flatMap((v) => Object.keys(v.consumo))])];
  const idRisorsa = new Map(risorse.map((r, k) => [r, k]));
  const scorte = Float64Array.from(risorse, (r) => req.scorte[r] ?? 0);
  const usate = new Float64Array(risorse.length);
  /** (15/12/2026) insiemi di posizioni con aggiunta e tolta in O(1) (per scegliere a caso e per `valore`) */
  const insieme = (n: number) => {
    const pos = new Int32Array(n).fill(-1), el: number[] = [];
    return {
      el,
      metti: (i: number, dentro: boolean) => {
        if (dentro === (pos[i]! >= 0)) return;
        if (dentro) { pos[i] = el.length; el.push(i); return; }
        const p = pos[i]!, ultimo = el.pop()!;
        if (ultimo !== i) { el[p] = ultimo; pos[ultimo] = p; }
        pos[i] = -1;
      },
      svuota: () => { for (const i of el) pos[i] = -1; el.length = 0; },
    };
  };
  /** posizioni con `tolti`/`messi` diversi da zero, e quelle oltre le modifiche a mano (mosse "rimetti" e "togli") */
  const nzC = insieme(nC), nzI = insieme(nI), extraC = insieme(nC), extraI = insieme(nI);
  let spazio = req.libere - req.strade, pop = req.popOggi;
  // (15/12/2026) Edifici di produzione in città adesso: fissi + quelli delle unità − tolti + messi
  const prodMin = Math.max(0, req.produzione?.minimo ?? 0);
  const prodOggi = (req.produzione?.fisse ?? 0) + req.citta.reduce((s, u) => s + (u.prod ?? 0) * u.ids.length, 0);
  let prodOra = prodOggi;
  /** la città di oggi non ha abbastanza Edifici di produzione: anche le soluzioni che peggiorano il voto
   *  servono (sono le uniche valide), quindi in elenco pure con punteggio ≤ 0 */
  const servonoProd = prodOggi < prodMin;
  /** righe dell'inventario che contano fra gli Edifici di produzione (compreso il jolly, il Fabbro) */
  const righeProd = prodMin > 0 ? req.inv.flatMap((v, i) => ((v.prod ?? 0) > 0 ? [i] : [])) : [];
  const consumi = req.inv.map((v) => Object.entries(v.consumo).map(([r, per]) => [idRisorsa.get(r)!, per] as const));
  // (07/12/2026, utente) copie in città per famiglia con limite: le fisse + quelle delle unità − tolte + messe
  const famiglie = req.famiglie ?? [];
  const famOggi = famiglie.map((f, k) => f.fisse + req.citta.reduce((s, u) => s + (u.fam === k ? u.ids.length : 0), 0));
  const famUsate = [...famOggi];
  /** nessuna famiglia oltre il massimo (oppure non oltre quanto c'era già oggi, se la città lo supera) */
  const famOk = () => famUsate.every((n, k) => n <= Math.max(famiglie[k]!.max, famOggi[k]!));
  const puoMettere = (i: number) => {
    const v = req.inv[i]!;
    if (messi[i]! >= v.qty) return false;
    if (v.fam !== undefined && famUsate[v.fam]! >= famiglie[v.fam]!.max) return false;
    for (const [r, per] of consumi[i]!) if (usate[r]! + per > scorte[r]! + 1e-9) return false;
    return true;
  };
  // (04/12/2026) diario delle mosse: una mossa rifiutata si annulla al contrario, senza copiare
  // a ogni giro tutte le scelte (centinaia di numeri) e le scorte
  const diario: number[] = [];
  const mettiSenzaDiario = (i: number, d: number) => {
    const v = req.inv[i]!;
    messi[i]! += d; nMod += d; spazio -= d * v.costo; pop += d * v.pop; prodOra += d * (v.prod ?? 0);
    if (v.fam !== undefined) famUsate[v.fam]! += d;
    for (const [r, per] of consumi[i]!) usate[r]! += d * per;
    sposta(false, i, d);
    nzI.metti(i, messi[i] !== 0); extraI.metti(i, messi[i]! > fM[i]!);
  };
  const togliSenzaDiario = (i: number, d: number) => {
    const u = req.citta[i]!;
    tolti[i]! += d; nMod += d; spazio += d * u.costo; pop -= d * u.pop; prodOra -= d * (u.prod ?? 0);
    if (u.fam !== undefined) famUsate[u.fam]! -= d;
    nzC.metti(i, tolti[i] !== 0); extraC.metti(i, tolti[i]! > fT[i]!);
    sposta(true, i, d);
  };
  const metti = (i: number, d: 1 | -1) => { mettiSenzaDiario(i, d); diario.push(1, i, d); };
  const togli = (i: number, d: 1 | -1) => { togliSenzaDiario(i, d); diario.push(0, i, d); };
  /** annulla le mosse del diario fino alla posizione `segno` (le prove di `ripara`) */
  const annullaFino = (segno: number) => {
    for (let k = diario.length - 3; k >= segno; k -= 3) (diario[k] ? mettiSenzaDiario : togliSenzaDiario)(diario[k + 1]!, -diario[k + 2]!);
    diario.length = segno;
  };
  const annulla = () => {
    for (let k = diario.length - 3; k >= 0; k -= 3) (diario[k] ? mettiSenzaDiario : togliSenzaDiario)(diario[k + 1]!, -diario[k + 2]!);
    diario.length = 0;
  };
  /** spazio e popolazione bastano */
  const postoOk = () => spazio >= -1e-9 && pop >= -1e-9;
  // (04/12/2026, utente) "Modifiche massime": una disposizione oltre il limite non è valida (le mosse
  // che lo sforano si scartano; faiPosto toglie solo per spazio e popolazione, poi si controlla il limite)
  const maxMod = req.maxModifiche && req.maxModifiche > 0 ? req.maxModifiche : Infinity;
  const valido = () => postoOk() && nMod <= maxMod && famOk();
  // (07/12/2026, utente) modi delle quattro statistiche e tolleranza di Tieni
  const modi: Record<Obiettivo, Modo> = req.modi ?? { pf: "aumenta", beni: "tieni", campi: "tieni", sped: "tieni" };
  const tol = Math.max(0, Math.min(1, req.tolleranza ?? 1));
  const pf0 = Math.max(1, zero.pf), beni0 = Math.max(1, zero.beni);
  // Campi: metà variazione % del minimo delle quattro statistiche + metà variazione % del totale
  const min0 = zero.campi ? Math.max(1, Math.min(...zero.campi)) : 1;
  const tot0 = zero.campi ? Math.max(1, zero.campi.reduce((s, x) => s + x, 0)) : 1;
  const deltaCampi = (c: readonly number[]) => 0.5 * (Math.min(...c) - min0) / min0 + 0.5 * (c.reduce((s, x) => s + x, 0) - tot0) / tot0;
  // (07/12/2026, utente) Spedizioni, stesso calcolo
  const minS0 = zero.sped ? Math.max(1, Math.min(...zero.sped)) : 1;
  const totS0 = zero.sped ? Math.max(1, zero.sped.reduce((s, x) => s + x, 0)) : 1;
  const deltaSped = (c: readonly number[]) => 0.5 * (Math.min(...c) - minS0) / minS0 + 0.5 * (c.reduce((s, x) => s + x, 0) - totS0) / totS0;
  const haCampi = !!zero.campi, haSped = !!zero.sped;
  /** i valori militari servono (pesi delle copie militari) se Campi o Spedizioni non sono liberi */
  const usaMil = (haCampi && modi.campi !== "libera") || (haSped && modi.sped !== "libera");
  // (07/12/2026, utente) ogni statistica su Aumenta si misura rispetto a quanto si può ottenere: la
  // variazione % diviso la migliore trovata massimizzando quella statistica da sola (`calibra`, partenza
  // golosa, con gli stessi vincoli). Più statistiche su Aumenta contano alla pari. Minimo 1%.
  // (07/12/2026, utente) squilibrio delle quattro statistiche: distanza media dalla loro media, in
  // frazione della media (0 = tutte uguali). Bilancia = quanto si riduce rispetto a oggi.
  const squilibrio = (c: readonly number[]) => { const m = c.reduce((s, x) => s + x, 0) / c.length; return m > 0 ? c.reduce((s, x) => s + Math.abs(x - m), 0) / c.length / m : 0; };
  const sqC0 = zero.campi ? squilibrio(zero.campi) : 0, sqS0 = zero.sped ? squilibrio(zero.sped) : 0;
  const scala: Record<Chiave, number> = { pf: 1, beni: 1, campi: 1, sped: 1, bilC: 1, bilS: 1 };
  const rel = (v: { pf: number; beni: number; campi?: number[]; sped?: number[] }): Record<Chiave, number> => ({
    pf: (v.pf - zero.pf) / pf0, beni: (v.beni - zero.beni) / beni0,
    campi: v.campi && zero.campi ? deltaCampi(v.campi) : 0, sped: v.sped && zero.sped ? deltaSped(v.sped) : 0,
    bilC: v.campi && zero.campi ? sqC0 - squilibrio(v.campi) : 0, bilS: v.sped && zero.sped ? sqS0 - squilibrio(v.sped) : 0,
  });
  const esiste: Record<Obiettivo, boolean> = { pf: true, beni: true, campi: haCampi, sped: haSped };
  const attivo: Record<Chiave, boolean> = {
    pf: modi.pf === "aumenta", beni: modi.beni === "aumenta", campi: haCampi && modi.campi === "aumenta", sped: haSped && modi.sped === "aumenta",
    bilC: haCampi && !!req.bilancia?.campi && modi.campi !== "libera", bilS: haSped && !!req.bilancia?.sped && modi.sped !== "libera",
  };
  const nAumenta = CHIAVI.filter((k) => attivo[k]).length;
  const pesoOb: Record<Chiave, number> = { pf: 0, beni: 0, campi: 0, sped: 0, bilC: 0, bilS: 0 };
  for (const k of CHIAVI) if (attivo[k]) pesoOb[k] = 1 / nAumenta;
  // (07/12/2026) dividere per la scala ingrandisce gli obiettivi: la penalità dei vincoli si ingrandisce
  // allo stesso modo (altrimenti un grande guadagno di PF "compra" una perdita di Campi e la ricerca
  // passa il tempo fra soluzioni non valide: banco, Campi su Tieni, PF +840 invece di +7.500)
  let amplia = 1;
  /** durante `calibra`: l'obiettivo da massimizzare da solo */
  let solo: Chiave | null = null;
  // (04/12/2026, utente) IQ protette: quanto si va sotto le soglie, in proporzione (0 = rispettate).
  // Nel punteggio è una penalità forte (il motore può passare da stati che le violano per trovare,
  // per esempio, un edificio IQ migliore in inventario); in elenco vanno solo le soluzioni che le rispettano.
  const prot = req.protezioneIq;
  const minimi = prot && zero.iq ? {
    azioni: prot.azioni ? (zero.azioni ?? 0) * prot.soglia : -Infinity,
    iq: zero.iq.map((x, k) => ((k < 2 ? prot.rosse : prot.blu) ? x * prot.soglia : -Infinity)),
  } : null;
  const violazione = (v: { pf: number; beni: number; campi?: number[]; sped?: number[]; iq?: number[]; azioni?: number }) => {
    let x = 0;
    if (minimi && v.iq) {
      x += minimi.azioni > 0 ? Math.max(0, minimi.azioni - (v.azioni ?? 0) - 1e-9) / minimi.azioni : 0;
      for (let k = 0; k < v.iq.length; k++) { const m = minimi.iq[k]!; if (m > 0) x += Math.max(0, m - v.iq[k]! - 1e-9) / m; }
    }
    // (15/12/2026, utente) Edifici di produzione: quanti ne mancano, in proporzione (sempre, anche in
    // `calibra`: lo spazio che prendono c'è comunque). Conta lo stato di adesso, non `v`.
    if (prodMin > 0) x += PESO_VERDE * Math.max(0, prodMin - prodOra) / prodMin;
    // (07/12/2026, utente) Tieni e Aumenta: non sotto tolleranza × oggi (Campi e Spedizioni sul totale;
    // peso PESO_VERDE, come il vecchio ALL GREEN: la ricerca deve restare vicino alle soluzioni valide)
    const sotto = (k: Obiettivo, ora: number, oggi: number, base: number) =>
      (esiste[k] && modi[k] !== "libera" ? Math.max(0, tol * oggi - ora - 1e-9) / base : 0);
    // (durante `calibra` no: il massimo di una statistica si misura senza i vincoli delle altre, la
    // partenza golosa coi vincoli si ferma presto e sottostimava il massimo anche di 5 volte)
    if (!solo) {
      let y = sotto("pf", v.pf, zero.pf, pf0) + sotto("beni", v.beni, zero.beni, beni0);
      if (v.campi) y += sotto("campi", v.campi.reduce((a, b) => a + b, 0), tot0, tot0);
      if (v.sped) y += sotto("sped", v.sped.reduce((a, b) => a + b, 0), totS0, totS0);
      x += PESO_VERDE * y;
    }
    return x;
  };
  // (07/12/2026, utente) Campi e Spedizioni su Tieni: una penalità se la statistica più bassa scende
  // (bilancia l'esercito senza contare come obiettivo). Solo penalità: un premio se sale faceva
  // inseguire le Spedizioni su Tieni (prova sulla città reale: Sped +23.500 con PF e Campi su Aumenta)
  // (in unità degli obiettivi, quindi × `amplia`; banco: 0,05 non spostava niente, la più bassa dei
  // Campi scendeva del 3% a totale fermo)
  const BILANCIA = 0.5;
  const bilanciaC = (v: { campi?: number[] }) => (v.campi && haCampi && modi.campi === "tieni" && !attivo.bilC ? amplia * BILANCIA * Math.min(0, (Math.min(...v.campi) - min0) / min0) : 0);
  const bilanciaS = (v: { sped?: number[] }) => (v.sped && haSped && modi.sped === "tieni" && !attivo.bilS ? amplia * BILANCIA * Math.min(0, (Math.min(...v.sped) - minS0) / minS0) : 0);
  /** parti del Voto: ogni statistica su Aumenta come frazione del suo massimo, già pesata (Campi e
   *  Spedizioni su Tieni: il premio o la penalità del bilanciamento) */
  const parti = (v: { pf: number; beni: number; campi?: number[]; sped?: number[] }) => {
    const r = rel(v), n = (k: Chiave) => pesoOb[k] * r[k] / scala[k];
    return { pf: n("pf"), beni: n("beni"), campi: n("campi") + bilanciaC(v), sped: n("sped") + bilanciaS(v), bilC: n("bilC"), bilS: n("bilS") };
  };
  /** (15/12/2026) la somma delle `parti`, negli stessi passi ma senza creare oggetti (si chiama a ogni prova) */
  const sommaParti = (v: { pf: number; beni: number; campi?: number[]; sped?: number[] }) => {
    const c = v.campi && zero.campi ? v.campi : null, s = v.sped && zero.sped ? v.sped : null;
    const pf = pesoOb.pf * ((v.pf - zero.pf) / pf0) / scala.pf, beni = pesoOb.beni * ((v.beni - zero.beni) / beni0) / scala.beni;
    const campi = pesoOb.campi * (c ? deltaCampi(c) : 0) / scala.campi + bilanciaC(v);
    const sped = pesoOb.sped * (s ? deltaSped(s) : 0) / scala.sped + bilanciaS(v);
    const bilC = pesoOb.bilC * (c ? sqC0 - squilibrio(c) : 0) / scala.bilC, bilS = pesoOb.bilS * (s ? sqS0 - squilibrio(s) : 0) / scala.bilS;
    return pf + beni + campi + sped + bilC + bilS;
  };
  const voto = (v: { pf: number; beni: number; campi?: number[]; sped?: number[]; iq?: number[]; azioni?: number }) => {
    let x: number;
    if (solo) x = rel(v)[solo];
    else x = sommaParti(v);
    return (x - violazione(v) * 2 * (solo ? 1 : amplia)) * SCALA;
  };
  const punteggio = () => { const v = valore(tolti, messi, nzC.el, nzI.el, true) as ReturnType<typeof valore> & { p: number }; v.p = voto(v); return v; };
  // (05/12/2026, utente) togliere una copia dalla città e mettere dall'inventario una copia identica
  // (stesso edificio alla stessa era, stesso spazio e popolazione, stessi PF, Campi e IQ) non cambia
  // niente ma costa un kit Store Building e due modifiche: prima di registrare una soluzione le coppie
  // così si annullano e resta la copia in città. `gemelli[i]` = unità della città identiche alla riga i
  // dell'inventario. I beni non si confrontano: le due copie li contano per era in modo diverso e lo
  // scambio può spostare ±1-2 beni di arrotondamento, che nel gioco non esistono (e che la ricerca
  // finiva per "comprare" con scambi inutili).
  const gemelli = req.inv.map((v, i) => req.citta.flatMap((u, j) => {
    if (u.ed < 0 || u.costo !== v.costo || u.pop !== v.pop) return [];
    const ed = req.ingresso.edifici[u.ed]!;
    if (ed.id !== v.id || ed.gruppi[u.gr]!.age !== v.age) return [];
    const tC = new Array<number>(nC).fill(0), mI = new Array<number>(nI).fill(0);
    tC[j] = 1; mI[i] = 1;
    const x = valore(tC, mI);
    const uguali = (a?: readonly number[], b?: readonly number[]) => (a ?? []).every((q, k) => Math.abs(q - (b?.[k] ?? 0)) < 1e-6);
    return Math.abs(x.pf - zero.pf) < 1e-6 && uguali(x.campi, zero.campi) && uguali(x.sped, zero.sped) && uguali(x.iq, zero.iq)
      && Math.abs((x.azioni ?? 0) - (zero.azioni ?? 0)) < 1e-6 ? [j] : [];
  }));
  // (08/12/2026, segnalazione di un utente) lo stesso per una copia in città MIGLIORE o uguale a quella
  // messa dall'inventario (es. tolti 2 Orafi Celtici Beati, hub senza strada, e messo un Orafo Favoloso
  // che chiede strada e vale meno in tutto): la ricerca non lo sistema da sola, perché servirebbero due
  // passi insieme (togliere il nuovo, rimettere quello in città) e il primo da solo peggiora il voto.
  // `dominanti[i]` = unità della città che valgono almeno quanto la riga i in PF, beni (±2 di
  // arrotondamento), ognuna delle statistiche di Campi, Spedizioni e IQ e azioni (contributi di una copia
  // da sola). Lo scambio si annulla solo se resta valido (spazio, popolazione, famiglie) e il punteggio
  // non scende (con Bilancia una copia più forte potrebbe sbilanciare).
  const contributo = (v: { pf: number; beni: number; campi?: number[]; sped?: number[]; iq?: number[]; azioni?: number }, segno: number) => ({
    pf: segno * (v.pf - zero.pf), beni: segno * (v.beni - zero.beni), azioni: segno * ((v.azioni ?? 0) - (zero.azioni ?? 0)),
    campi: (v.campi ?? []).map((q, k) => segno * (q - (zero.campi?.[k] ?? 0))),
    sped: (v.sped ?? []).map((q, k) => segno * (q - (zero.sped?.[k] ?? 0))),
    iq: (v.iq ?? []).map((q, k) => segno * (q - (zero.iq?.[k] ?? 0))),
  });
  const dominanti: number[][] = (() => {
    const unoC = req.citta.map((_, j) => { const tC = new Array<number>(nC).fill(0); tC[j] = 1; return contributo(valore(tC, new Array<number>(nI).fill(0)), -1); });
    const unoI = req.inv.map((_, i) => { const mI = new Array<number>(nI).fill(0); mI[i] = 1; return contributo(valore(new Array<number>(nC).fill(0), mI), 1); });
    const almeno = (a: readonly number[], b: readonly number[]) => b.every((q, k) => (a[k] ?? 0) >= q - 1e-6);
    return unoI.map((ci, i) => req.citta.flatMap((u, j) => {
      if (u.ed < 0 || gemelli[i]!.includes(j)) return [];
      const cj = unoC[j]!;
      return cj.pf >= ci.pf - 1e-6 && cj.beni >= ci.beni - 2 && cj.azioni >= ci.azioni - 1e-6
        && almeno(cj.campi, ci.campi) && almeno(cj.sped, ci.sped) && almeno(cj.iq, ci.iq) ? [j] : [];
    }));
  })();
  const semplifica = () => {
    let cambiato = false;
    for (const i of [...extraI.el]) {
      for (const j of gemelli[i]!) while (messi[i]! > fM[i]! && tolti[j]! > fT[j]!) { mettiSenzaDiario(i, -1); togliSenzaDiario(j, -1); cambiato = true; }
    }
    for (const i of [...extraI.el]) {
      for (const j of dominanti[i]!) {
        while (messi[i]! > fM[i]! && tolti[j]! > fT[j]!) {
          const prima = punteggio().p;
          mettiSenzaDiario(i, -1); togliSenzaDiario(j, -1);
          if (valido() && punteggio().p >= prima - 1e-9) { cambiato = true; continue; }
          togliSenzaDiario(j, 1); mettiSenzaDiario(i, 1);
          break;
        }
      }
    }
    return cambiato;
  };
  const registra = (p0: { pf: number; beni: number; campi?: number[]; sped?: number[]; iq?: number[]; azioni?: number; p: number }) => {
    if (solo) return;
    const p = semplifica() ? punteggio() : p0;
    if (violazione(p) > 0) return;
    const k = tolti.reduce((s, n) => s + n, 0) + messi.reduce((s, n) => s + n, 0) - nFissi;
    if (k <= 0) return;
    const sol = soluzione(p, k);
    provaCampione(campioni, sol);
    const prec = archivio.get(k);
    if (prec && prec.punteggio >= p.p - 1e-9) return;
    archivio.set(k, sol);
  };
  const soluzione = (p: { pf: number; beni: number; campi?: number[]; sped?: number[]; p: number }, k: number): SoluzioneTutto =>
    ({ modifiche: k, punteggio: p.p, voto: (p.p / SCALA) * 100, parti: (() => { const q = parti(p); return { pf: q.pf * 100, beni: q.beni * 100, campi: q.campi * 100, sped: q.sped * 100, bilC: q.bilC * 100, bilS: q.bilS * 100 }; })(), pf: p.pf - zero.pf, beni: p.beni - zero.beni, ...(p.campi ? { campi: p.campi } : {}), ...(p.sped ? { sped: p.sped } : {}), tolti: [...tolti], messi: [...messi] });
  /** (08/12/2026, utente) Fab Four: ogni stato valido attraversato dalla ricerca (anche se la ricottura
   *  lo scarta) può diventare il campione di una statistica; la copia si fa solo se lo batte davvero. */
  const controllaCampioni = (p: { pf: number; beni: number; campi?: number[]; sped?: number[]; p: number }) => {
    if (solo || violazione(p) > 0) return;
    const k = nMod;
    if (k === 0) return;
    const prova = { pf: p.pf - zero.pf, beni: p.beni - zero.beni, campi: p.campi, sped: p.sped, modifiche: k } as SoluzioneTutto;
    if (!OBIETTIVI_TUTTI.some(o => { const v = misuraCampione(prova, o), c = campioni.get(o); return v !== null && v > 0 && (!c || v > misuraCampione(c, o)! + 1e-9 || (v >= misuraCampione(c, o)! - 1e-9 && k < c.modifiche)); })) return;
    const prima = new Map(campioni);
    provaCampione(campioni, soluzione(p, k));
    for (const [o, c] of campioni) if (prima.get(o) !== c) grezzi.add(c);
  };
  /** I campioni presi durante la ricottura non sono passati da `semplifica` (scambi inutili): si
   *  puliscono prima di mandarli al pannello, poi si torna allo stato della ricerca. */
  const grezzi = new WeakSet<SoluzioneTutto>();
  const pulisci = () => {
    if (![...campioni.values()].some(c => grezzi.has(c))) return;
    const ora = { tolti: [...tolti], messi: [...messi] };
    for (const [o, c] of campioni) {
      if (!grezzi.has(c)) continue;
      grezzi.delete(c);
      if (!vaiA(c) || !semplifica()) continue;
      const p = punteggio();
      if (violazione(p) <= 0 && nMod > 0) campioni.set(o, { ...soluzione(p, nMod), campione: o });
    }
    vaiA(ora); diario.length = 0;
  };
  const elenco = () => {
    const out: SoluzioneTutto[] = [];
    for (const s of [...archivio.values()].sort((a, b) => a.modifiche - b.modifiche)) {
      if (s.punteggio <= 0 && !servonoProd) continue;
      if (out.length && s.punteggio <= out[out.length - 1]!.punteggio + 1e-6) continue;
      out.push(s);
    }
    return out;
  };
  /** Elenco più i Fab Four (quello che va al pannello). */
  const conCampioni = () => { pulisci(); return [...elenco(), ...campioni.values()]; };

  // ── valore di una copia da sola (per la partenza golosa e per scegliere le mosse)
  const zeroC = new Array<number>(nC).fill(0), zeroI = new Array<number>(nI).fill(0);
  const perCasella = (x: number, costo: number) => x / Math.max(1, costo);
  let pesoC: number[] = [], pesoI: number[] = [], ordC: number[] = [], ordI: number[] = [], pcC: number[] = [];
  /** (07/12/2026) pesi e ordini delle copie per il voto di adesso (cambia con `solo` e `scala`) */
  const prepara = () => {
  // (15/12/2026) rispetto alla città senza modifiche: con gli Edifici di produzione la città di partenza
  // può già violare il vincolo (prima il voto di partenza era 0 e i pesi erano voti assoluti)
  // (e come se il minimo degli Edifici di produzione fosse già rispettato, come durante la ricerca grazie a
  // `ripara`: metterne uno in più non vale niente di suo, toglierne uno costa)
  const prodVero = prodOra;
  prodOra = Math.max(prodOra, prodMin);
  const base = voto(valore(zeroC, zeroI));
  pesoC = req.citta.map((u, i) => {
    const prod = prodMin > 0 ? u.prod ?? 0 : 0;
    if (u.ed < 0 && !prod && !(usaMil && (u.mil?.some((x) => x) || u.milS?.some((x) => x) || u.stanze))) return 0;
    zeroC[i] = 1; prodOra -= prod; const v = voto(valore(zeroC, zeroI)); prodOra += prod; zeroC[i] = 0;
    return base - v;   // quanto si perde togliendone una
  });
  pesoI = req.inv.map((v0, i) => {
    const prod = prodMin > 0 ? v0.prod ?? 0 : 0;
    zeroI[i] = 1; prodOra += prod; const v = voto(valore(zeroC, zeroI)); prodOra -= prod; zeroI[i] = 0;
    return v - base;   // quanto si guadagna mettendone una
  });
  prodOra = prodVero;
  pcC = req.citta.map((u, i) => perCasella(pesoC[i]!, u.costo));
  ordC = req.citta.map((_, i) => i).sort((a, b) => pcC[a]! - pcC[b]!);
  ordI = req.inv.map((_, i) => i).filter((i) => pesoI[i]! > 0).sort((a, b) => perCasella(pesoI[b]!, req.inv[b]!.costo) - perCasella(pesoI[a]!, req.inv[a]!.costo));
  };

  /** (15/12/2026) Edifici di produzione: se ne mancano, ne mette uno alla volta (facendo posto) finché
   *  bastano, ogni volta quello che dà il voto migliore (il Fabbro o uno dell'inventario: Neo Piazza degli
   *  Scacchi…). La ricerca resta così fra gli stati che rispettano il minimo (con la sola penalità passava
   *  il tempo a barattare le IQ protette con gli edifici di produzione e non trovava niente di valido). */
  const ripara = () => {
    let guardia = 0;
    while (prodOra < prodMin && guardia++ < 200) {
      let meglio = -Infinity, scelta = -1;
      for (const i of righeProd) {
        if (!puoMettere(i)) continue;
        const segno = diario.length;
        metti(i, 1); faiPosto(false);
        const p = valido() ? punteggio().p : -Infinity;
        annullaFino(segno);
        if (scelta < 0 || p > meglio) { meglio = p; scelta = i; }
      }
      if (scelta < 0) return;
      metti(scelta, 1); faiPosto(false);
    }
  };
  /** 8 unità della città diverse, a caso, dalla meno utile per casella */
  const scelte: number[] = [];
  const otto = () => {
    const k = Math.min(8, ordC.length);
    scelte.length = 0;
    while (scelte.length < k) {
      const j = ordC[Math.floor(rnd() * ordC.length)]!;
      if (scelte.includes(j)) continue;
      // inserimento in ordine (sono al più 8)
      let p = scelte.length; scelte.push(j);
      while (p > 0 && pcC[scelte[p - 1]!]! > pcC[j]!) { scelte[p] = scelte[p - 1]!; p--; }
      scelte[p] = j;
    }
    return scelte;
  };
  /** Fa posto (spazio e popolazione) togliendo dalla città le copie meno utili per casella. */
  const faiPosto = (casuali: boolean): boolean => {
    let guardia = 0;
    while (!postoOk() && guardia++ < 500) {
      // (15/12/2026) 8 a caso senza mescolare ogni volta tutta la città (era metà del tempo della ricerca)
      const lista = casuali ? otto() : ordC;
      let i = -1;
      for (const j of lista) { const u = req.citta[j]!; if (tolti[j]! < u.ids.length && (pop >= 0 || u.pop <= 0) && (spazio >= 0 || u.costo > 0)) { i = j; break; } }
      if (i < 0) return false;
      togli(i, 1);
    }
    return valido();
  };

  // ── partenza golosa: mette i migliori per casella finché conviene, facendo posto
  const golosa = () => {
    // (14/12/2026) le modifiche a mano da sole possono non starci: prima si fa posto togliendo
    if (!postoOk()) { diario.length = 0; if (faiPosto(false)) registra(punteggio()); }
    if (prodOra < prodMin) { diario.length = 0; ripara(); if (valido()) registra(punteggio()); }
    let attuale = punteggio().p;
    for (const i of ordI) {
      while (puoMettere(i)) {
        diario.length = 0;
        metti(i, 1);
        let ok = faiPosto(false);
        if (prodOra < prodMin) { ripara(); ok = valido(); }
        const nuovo = ok ? punteggio() : null;
        if (nuovo && nuovo.p > attuale + 1e-6) { attuale = nuovo.p; registra(nuovo); continue; }
        annulla();
        break;
      }
    }
    return attuale;
  };

  const azzera = () => {
    tolti.fill(0); messi.fill(0); usate.fill(0); azzeraStato(); nzC.svuota(); nzI.svuota(); extraC.svuota(); extraI.svuota(); spazio = req.libere - req.strade; pop = req.popOggi; prodOra = prodOggi; famOggi.forEach((n, k) => { famUsate[k] = n; });
    // (14/12/2026) le modifiche a mano ci sono sempre e non contano come modifiche della ricerca
    for (let i = 0; i < nC; i++) if (fT[i]) togliSenzaDiario(i, fT[i]!);
    for (let i = 0; i < nI; i++) if (fM[i]) mettiSenzaDiario(i, fM[i]!);
    nMod = 0; diario.length = 0;
  };
  /** Porta lo stato a una soluzione (da zero); falso se non si può (copie o righe in più del possibile). */
  const vaiA = (sol: { tolti: readonly number[]; messi: readonly number[] }) => {
    azzera();
    if (sol.tolti.length !== nC || sol.messi.length !== nI) return false;
    // (le soluzioni comprendono le modifiche a mano, già messe da azzera)
    for (let i = 0; i < nC; i++) { if (sol.tolti[i]! > req.citta[i]!.ids.length || sol.tolti[i]! < fT[i]!) return false; for (let k = fT[i]!; k < sol.tolti[i]!; k++) togli(i, 1); }
    for (let i = 0; i < nI; i++) { if (sol.messi[i]! < fM[i]!) return false; for (let k = fM[i]!; k < sol.messi[i]!; k++) { if (!puoMettere(i)) return false; metti(i, 1); } }
    return true;
  };
  // (07/12/2026, utente) calibrazione: per ogni obiettivo che pesa, la partenza golosa da sola dice
  // quanto si può guadagnare (deterministica: uguale in tutti i worker, quindi i voti si confrontano)
  // (Bilancia: minimo 0,2 punti di squilibrio, che di solito è qualche %)
  for (const k of CHIAVI) {
    if (pesoOb[k] <= 0) continue;
    solo = k; azzera(); prepara(); golosa();
    scala[k] = Math.max(k === "bilC" || k === "bilS" ? 0.002 : 0.01, rel(punteggio())[k]);
  }
  amplia = Math.max(1, ...CHIAVI.filter((k) => pesoOb[k] > 0).map((k) => pesoOb[k] / scala[k]));
  solo = null; azzera(); prepara();
  // (05/12/2026) checkpoint: le soluzioni caricate si ricalcolano con le impostazioni di adesso
  for (const sol of req.iniziali ?? []) { diario.length = 0; if (vaiA(sol) && valido()) registra(punteggio()); }
  if (req.soloValuta) return conCampioni();
  if (req.iniziali?.length) azzera();

  const fine = Date.now() + req.tempoMs;
  let ultimoAvviso = Date.now();
  let attuale = golosa();
  registra(punteggio());
  // ── ricottura: mosse piccole, accettate se migliorano (o a volte se peggiorano poco)
  let temp = Math.max(1, Math.abs(attuale) * 0.02);
  // (15/12/2026) l'orologio ogni 64 giri, non a ogni giro
  let giro = 0, adesso = Date.now();
  while (((giro++ & 63) !== 0 || (adesso = Date.now()) < fine)) {
    diario.length = 0;
    const m = rnd();
    if (m < 0.4 && ordI.length) {
      // aggiungi una copia (fra le migliori, un po' a caso) e fai posto
      const i = ordI[Math.floor(Math.pow(rnd(), 2) * ordI.length)]!;
      if (puoMettere(i)) { metti(i, 1); faiPosto(true); }
    } else if (m < 0.6) {
      // togli una copia aggiunta
      const ii = extraI.el;
      if (ii.length) metti(ii[Math.floor(rnd() * ii.length)]!, -1);
    } else if (m < 0.8) {
      // rimetti in città una copia tolta (se c'è posto)
      const ii = extraC.el;
      if (ii.length) togli(ii[Math.floor(rnd() * ii.length)]!, -1);
    } else {
      // scambio: togli una copia della città a caso e metti una copia dell'inventario
      const i = Math.floor(rnd() * nC);
      if (nC && tolti[i]! < req.citta[i]!.ids.length) togli(i, 1);
      if (ordI.length) { const j = ordI[Math.floor(Math.pow(rnd(), 2) * ordI.length)]!; if (puoMettere(j)) metti(j, 1); }
      faiPosto(true);
    }
    ripara();
    const nuovo = valido() ? punteggio() : null;
    if (nuovo) controllaCampioni(nuovo);
    if (nuovo && (nuovo.p >= attuale || rnd() < Math.exp((nuovo.p - attuale) / temp))) {
      attuale = nuovo.p;
      registra(nuovo);
    } else annulla();
    // (04/12/2026) col valutatore veloce i giri sono circa 10 volte tanti: raffreddamento più lento
    temp *= 0.9999;
    if (temp < 0.5) {
      // ripartenza dalla migliore trovata (o da zero), con la temperatura di nuovo alta
      temp = Math.max(1, Math.abs(attuale) * 0.02);
      // (04/12/2026) da una soluzione trovata a caso (più spesso quelle con più modifiche), non sempre l'ultima
      const tutte = elenco();
      const migliore = tutte.length ? tutte[Math.floor(Math.sqrt(rnd()) * tutte.length)] : undefined;
      if (!(migliore && rnd() < 0.7 && vaiA(migliore))) azzera();
      diario.length = 0; ripara(); diario.length = 0;
      attuale = punteggio().p;
    }
    if (avviso && (giro & 63) === 0 && adesso - ultimoAvviso > 500) { ultimoAvviso = adesso; avviso(conCampioni()); }
  }
  return conCampioni();
}

/** Unisce i risultati di più worker: per ogni numero di modifiche la migliore, poi solo
 *  quelle che guadagnano più di tutte quelle con meno modifiche. */
export function unisciSoluzioni(liste: SoluzioneTutto[][]): SoluzioneTutto[] {
  const per = new Map<number, SoluzioneTutto>();
  const campioni = new Map<Obiettivo, SoluzioneTutto>();
  for (const l of liste) for (const s of l) {
    // (08/12/2026, utente) Fab Four: il migliore per statistica fra tutti i worker
    provaCampione(campioni, { ...s, campione: undefined });
    if (s.campione) continue;
    const p = per.get(s.modifiche); if (!p || p.punteggio < s.punteggio) per.set(s.modifiche, s);
  }
  const out: SoluzioneTutto[] = [];
  for (const s of [...per.values()].sort((a, b) => a.modifiche - b.modifiche)) {
    if (out.length && s.punteggio <= out[out.length - 1]!.punteggio + 1e-6) continue;
    out.push(s);
  }
  return [...out, ...OBIETTIVI_TUTTI.flatMap(k => { const c = campioni.get(k); return c ? [c] : []; })];
}
