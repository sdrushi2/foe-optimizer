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
//  Punteggio regolabile con `alfa` (0 = solo PF e beni, 1 = solo Campi, in mezzo
//  una media): (1 − alfa) × ΔPF+beni + alfa × Δ% Campi × (PF+beni di oggi), cioè
//  un +1% di Campi vale un +1% di produzione. Variazione dei Campi (utente,
//  04/12/2026: lo scopo è bilanciare rosso e blu): metà la variazione % della più
//  bassa delle quattro statistiche + metà la variazione % del loro totale.
// ─────────────────────────────────────────────────────────────────────────────

import { arrotondaBoost, beniConBonus, calcolaProduzione, unaRaccolta, type IngressoProduzione, type StatCopia } from "../utils/produzioneCitta";

/** Copie uguali della città (stesso edificio, era e stato): si tolgono a una a una. */
export interface UnitaCitta {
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
}
/** Una riga dell'inventario (le copie si prendono dalle scorte condivise). */
export interface UnitaInv {
  key: string; id: string; age: string; tutteLeEre: boolean; s: StatCopia;
  qty: number; consumo: Record<string, number>; costo: number; pop: number;
  mil?: number[]; stanze?: number; iq?: number[]; azioni?: number; milS?: number[];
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
export interface ProtezioneIq { soglia: number; azioni: boolean; rosse: boolean; blu: boolean }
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
  /** (05/12/2026, utente) ALL GREEN: in elenco solo soluzioni senza perdite di PF, beni e Campi (totale). */
  tuttoVerde?: boolean;
  /** (05/12/2026, utente) checkpoint: soluzioni da cui ripartire (copie tolte e messe per indice di
   *  città e inventario); con `soloValuta` si ricalcolano e basta, senza cercare. */
  iniziali?: Array<{ tolti: number[]; messi: number[] }>;
  soloValuta?: boolean;
  alfa?: number;
  /** (07/12/2026, utente) terzo slider: quanto contano le Spedizioni nella parte militare (0 = solo Campi) */
  quotaSped?: number;
  /** (04/12/2026, utente) secondo slider: quota dei beni nella produzione (0 = solo PF, 1 = solo beni;
   *  assente = 0,5). La produzione è la media pesata delle variazioni % di PF e beni. */
  quotaBeni?: number;
  /** (04/12/2026, utente) al massimo tante modifiche (copie tolte + messe); 0 o assente = nessun limite */
  maxModifiche?: number;
}
export interface SoluzioneTutto {
  modifiche: number;
  punteggio: number; pf: number; beni: number;
  /** (04/12/2026) Voto in percentuale: il punteggio diviso per PF + beni di oggi, × 100 */
  voto: number;
  /** (04/12/2026) le quattro statistiche dei Campi con i bonus, dopo (se c'è `militare`) */
  campi?: number[];
  /** (07/12/2026) le quattro statistiche delle Spedizioni con i bonus, dopo */
  sped?: number[];
  /** copie tolte per unità della città, copie messe per riga dell'inventario */
  tolti: number[]; messi: number[];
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
export function valutatore(req: RichiestaTutto) {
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
  const valore = (tolti: readonly number[], messi: readonly number[]) => {
    const L = [...L0];
    for (let i = 0; i < tolti.length; i++) { const t = tolti[i]!; if (t && linC[i]) for (let k = 0; k < 4; k++) L[k]! -= t * linC[i]![k]!; }
    for (let i = 0; i < messi.length; i++) { const m = messi[i]!; if (m) for (let k = 0; k < 4; k++) L[k]! += m * linI[i]![k]!; }
    L[1] = arrotondaBoost(L[1]!); L[2] = arrotondaBoost(L[2]!);
    const b = beniA(L[2]!);
    let beni = b.tot + costBeni;
    for (let i = 0; i < tolti.length; i++) {
      const t = tolti[i]!;
      if (!t || !statC[i]) continue;
      if (Number.isNaN(b.c[i]!)) b.c[i] = beniCopia(statC[i]!, L[2]!);
      beni -= t * b.c[i]!;
    }
    for (let i = 0; i < messi.length; i++) {
      const m = messi[i]!;
      if (!m) continue;
      if (Number.isNaN(b.i[i]!)) b.i[i] = beniCopia(req.inv[i]!.s, L[2]!);
      beni += m * b.i[i]!;
    }
    let pf = L[0]! * (1 + L[1]!) + costPf;
    if (req.bersaglio) {
      const tps = L[3]! / 30, r = raccolta(L[1]!, L[2]!);
      pf += tps * r.pf; beni += tps * r.totaleBeni;
    }
    return { pf, beni, ...militari(tolti, messi) };
  };
  // Campi e IQ: base + copie tolte/messe + i migliori alleati nelle stanze che restano, poi i moltiplicativi
  const mil = req.militare, iqM = mil?.iq, spM = mil?.sped;
  const prefisso = (lista: number[][]) => { const p: number[][] = [[0, 0, 0, 0]]; for (const a of lista) { const u = p[p.length - 1]!; p.push([0, 1, 2, 3].map((i) => u[i]! + (a[i] ?? 0))); } return p; };
  const prefissi = prefisso(mil?.alleati ?? []), prefissiIq = prefisso(iqM?.alleati ?? []), prefissiSp = prefisso(spM?.alleati ?? []);
  const militari = (tolti: readonly number[], messi: readonly number[]): { campi?: number[]; sped?: number[]; iq?: number[]; azioni?: number } => {
    if (!mil) return {};
    const t = [...mil.base], q = iqM ? [...iqM.base] : null, sp = spM ? [...spM.base] : null;
    let stanze = mil.stanze, azioni = iqM?.azioni ?? 0;
    const passa = (u: UnitaCitta | UnitaInv, x: number) => {
      if (u.mil) for (let k = 0; k < 4; k++) t[k]! += x * (u.mil[k] ?? 0);
      if (sp && u.milS) for (let k = 0; k < 4; k++) sp[k]! += x * (u.milS[k] ?? 0);
      if (q && u.iq) for (let k = 0; k < 4; k++) q[k]! += x * (u.iq[k] ?? 0);
      stanze += x * (u.stanze ?? 0); azioni += x * (u.azioni ?? 0);
    };
    for (let i = 0; i < tolti.length; i++) if (tolti[i]) passa(req.citta[i]!, -tolti[i]!);
    for (let i = 0; i < messi.length; i++) if (messi[i]) passa(req.inv[i]!, messi[i]!);
    const n = Math.max(0, Math.min(prefissi.length - 1, stanze));
    const conBonus = (v: number[], pct: number[], al: number[]) => v.map((x, k) => { const tot = x + al[k]!; return tot + Math.round(tot * (pct[k] ?? 0) / 100); });
    return {
      campi: conBonus(t, mil.pct, prefissi[n]!),
      ...(sp && spM ? { sped: conBonus(sp, spM.pct, prefissiSp[Math.min(n, prefissiSp.length - 1)]!) } : {}),
      ...(q && iqM ? { iq: conBonus(q, iqM.pct, prefissiIq[Math.min(n, prefissiIq.length - 1)]!), azioni } : {}),
    };
  };
  return valore;
}

/** (04/12/2026, utente) Quanto pesa una perdita rispetto a un guadagno nel Voto. */
const PESO_PERDITE = 3;
/** (05/12/2026) ALL GREEN: quanto pesa, nel punteggio, andare sotto oggi (vedi `violazione`). */
const PESO_VERDE = 20; // banco (alfa 0,3, 20 s, 3 semi): peso 1 → Voto 3,2–3,6%, peso 20 → 4,7–6,2%


export function massimizzaTutto(req: RichiestaTutto, avviso?: (s: SoluzioneTutto[]) => void): SoluzioneTutto[] {
  const rnd = casuale(req.seme || 1);
  const valore = valutatore(req);
  const nC = req.citta.length, nI = req.inv.length;
  const zero = valore(new Array(nC).fill(0), new Array(nI).fill(0));
  const archivio = new Map<number, SoluzioneTutto>();

  // ── stato corrente e vincoli
  const tolti = new Array<number>(nC).fill(0), messi = new Array<number>(nI).fill(0);
  /** copie tolte + messe (le modifiche della soluzione), aggiornato a ogni mossa */
  let nMod = 0;
  const usate = new Map<string, number>();
  let spazio = req.libere - req.strade, pop = req.popOggi;
  const consumi = req.inv.map((v) => Object.entries(v.consumo));
  const puoMettere = (i: number) => {
    const v = req.inv[i]!;
    if (messi[i]! >= v.qty) return false;
    for (const [r, per] of consumi[i]!) if ((usate.get(r) ?? 0) + per > (req.scorte[r] ?? 0) + 1e-9) return false;
    return true;
  };
  // (04/12/2026) diario delle mosse: una mossa rifiutata si annulla al contrario, senza copiare
  // a ogni giro tutte le scelte (centinaia di numeri) e le scorte
  const diario: number[] = [];
  const mettiSenzaDiario = (i: number, d: number) => {
    const v = req.inv[i]!;
    messi[i]! += d; nMod += d; spazio -= d * v.costo; pop += d * v.pop;
    for (const [r, per] of consumi[i]!) usate.set(r, (usate.get(r) ?? 0) + d * per);
  };
  const togliSenzaDiario = (i: number, d: number) => {
    const u = req.citta[i]!;
    tolti[i]! += d; nMod += d; spazio += d * u.costo; pop -= d * u.pop;
  };
  const metti = (i: number, d: 1 | -1) => { mettiSenzaDiario(i, d); diario.push(1, i, d); };
  const togli = (i: number, d: 1 | -1) => { togliSenzaDiario(i, d); diario.push(0, i, d); };
  const annulla = () => {
    for (let k = diario.length - 3; k >= 0; k -= 3) (diario[k] ? mettiSenzaDiario : togliSenzaDiario)(diario[k + 1]!, -diario[k + 2]!);
    diario.length = 0;
  };
  /** spazio e popolazione bastano */
  const postoOk = () => spazio >= -1e-9 && pop >= -1e-9;
  // (04/12/2026, utente) "Modifiche massime": una disposizione oltre il limite non è valida (le mosse
  // che lo sforano si scartano; faiPosto toglie solo per spazio e popolazione, poi si controlla il limite)
  const maxMod = req.maxModifiche && req.maxModifiche > 0 ? req.maxModifiche : Infinity;
  const valido = () => postoOk() && nMod <= maxMod;
  // punteggio: (1 − alfa) × Δ(PF + beni) + alfa × Δ% Campi × (PF + beni di oggi)
  const alfa = req.militare ? Math.max(0, Math.min(1, req.alfa ?? 0)) : 0;
  // (04/12/2026, utente) produzione = media pesata (secondo slider) delle variazioni % di PF e beni:
  // non può valere più della migliore delle due, quindi non si "gonfia" rispetto ai Campi.
  // `prod0` resta solo la scala del punteggio (ricottura) e del Voto in percentuale.
  const qBeni = Math.max(0, Math.min(1, req.quotaBeni ?? 0.5));
  const pf0 = Math.max(1, zero.pf), beni0 = Math.max(1, zero.beni);
  const deltaProd = (v: { pf: number; beni: number }) => (1 - qBeni) * (v.pf - zero.pf) / pf0 + qBeni * (v.beni - zero.beni) / beni0;
  const prod0 = Math.max(1, zero.pf + zero.beni);
  // Campi: metà variazione % del minimo delle quattro statistiche + metà variazione % del totale
  const min0 = zero.campi ? Math.max(1, Math.min(...zero.campi)) : 1;
  const tot0 = zero.campi ? Math.max(1, zero.campi.reduce((s, x) => s + x, 0)) : 1;
  const deltaCampi = (c: readonly number[]) => 0.5 * (Math.min(...c) - min0) / min0 + 0.5 * (c.reduce((s, x) => s + x, 0) - tot0) / tot0;
  // (07/12/2026, utente) Spedizioni, stesso calcolo; la parte militare è la media pesata (terzo slider)
  const minS0 = zero.sped ? Math.max(1, Math.min(...zero.sped)) : 1;
  const totS0 = zero.sped ? Math.max(1, zero.sped.reduce((s, x) => s + x, 0)) : 1;
  const deltaSped = (c: readonly number[]) => 0.5 * (Math.min(...c) - minS0) / minS0 + 0.5 * (c.reduce((s, x) => s + x, 0) - totS0) / totS0;
  const qSped = zero.sped ? Math.max(0, Math.min(1, req.quotaSped ?? 0.5)) : 0;
  const deltaMil = (v: { campi?: number[]; sped?: number[] }) => (1 - qSped) * deltaCampi(v.campi!) + (qSped && v.sped ? qSped * deltaSped(v.sped) : 0);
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
      v.iq.forEach((q, k) => { const m = minimi.iq[k]!; if (m > 0) x += Math.max(0, m - q - 1e-9) / m; });
    }
    // (05/12/2026, utente) ALL GREEN: PF, beni e totale dei Campi non sotto oggi (stessa penalità delle IQ)
    // (peso PESO_VERDE: la ricerca deve restare vicino alle soluzioni valide, altrimenti insegue la
    // produzione e passa quasi tutto il tempo con i Campi in calo)
    if (req.tuttoVerde) {
      let y = Math.max(0, zero.pf - v.pf - 1e-9) / pf0 + Math.max(0, zero.beni - v.beni - 1e-9) / beni0;
      if (v.campi && zero.campi) y += Math.max(0, tot0 - v.campi.reduce((a, b) => a + b, 0) - 1e-9) / tot0;
      if (v.sped && zero.sped) y += Math.max(0, totS0 - v.sped.reduce((a, b) => a + b, 0) - 1e-9) / totS0;
      x += PESO_VERDE * y;
    }
    return x;
  };
  // (04/12/2026, utente) Voto: (1 − alfa) × f(Δ% PF + beni) + alfa × f(Δ% Campi), con f(x) = x se
  // x ≥ 0 e 3x se x < 0 (una perdita pesa il triplo di un guadagno: al centro dello slider +35% di
  // produzione e −11% di Campi valgono +1%, non +12%). Nel motore è moltiplicato per PF + beni di
  // oggi (stessa scala di prima per la ricottura); in elenco come percentuale (`voto`).
  const f = (x: number) => (x >= 0 ? x : PESO_PERDITE * x);
  const voto = (v: { pf: number; beni: number; campi?: number[]; sped?: number[]; iq?: number[]; azioni?: number }) =>
    ((1 - alfa) * f(deltaProd(v)) + (alfa && v.campi ? alfa * f(deltaMil(v)) : 0)) * prod0
    - violazione(v) * prod0 * 2;
  const punteggio = () => { const v = valore(tolti, messi); return { ...v, p: voto(v) }; };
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
  const semplifica = () => {
    let cambiato = false;
    for (let i = 0; i < nI; i++) {
      if (!messi[i]) continue;
      for (const j of gemelli[i]!) while (messi[i]! > 0 && tolti[j]! > 0) { mettiSenzaDiario(i, -1); togliSenzaDiario(j, -1); cambiato = true; }
    }
    return cambiato;
  };
  const registra = (p0: { pf: number; beni: number; campi?: number[]; sped?: number[]; iq?: number[]; azioni?: number; p: number }) => {
    const p = semplifica() ? punteggio() : p0;
    if (violazione(p) > 0) return;
    const k = tolti.reduce((s, n) => s + n, 0) + messi.reduce((s, n) => s + n, 0);
    if (k === 0) return;
    const prec = archivio.get(k);
    if (prec && prec.punteggio >= p.p - 1e-9) return;
    archivio.set(k, { modifiche: k, punteggio: p.p, voto: (p.p / prod0) * 100, pf: p.pf - zero.pf, beni: p.beni - zero.beni, ...(p.campi ? { campi: p.campi } : {}), ...(p.sped ? { sped: p.sped } : {}), tolti: [...tolti], messi: [...messi] });
  };
  const elenco = () => {
    const out: SoluzioneTutto[] = [];
    for (const s of [...archivio.values()].sort((a, b) => a.modifiche - b.modifiche)) {
      if (s.punteggio <= 0) continue;
      if (out.length && s.punteggio <= out[out.length - 1]!.punteggio + 1e-6) continue;
      out.push(s);
    }
    return out;
  };

  // ── valore di una copia da sola (per la partenza golosa e per scegliere le mosse)
  const zeroC = new Array<number>(nC).fill(0), zeroI = new Array<number>(nI).fill(0);
  const pesoC = req.citta.map((u, i) => {
    if (u.ed < 0 && !(alfa && (u.mil?.some((x) => x) || u.milS?.some((x) => x) || u.stanze))) return 0;
    zeroC[i] = 1; const v = valore(zeroC, zeroI); zeroC[i] = 0;
    return -voto(v);   // quanto si perde togliendone una
  });
  const pesoI = req.inv.map((_, i) => {
    zeroI[i] = 1; const v = valore(zeroC, zeroI); zeroI[i] = 0;
    return voto(v);   // quanto si guadagna mettendone una
  });
  const perCasella = (x: number, costo: number) => x / Math.max(1, costo);
  const ordC = req.citta.map((_, i) => i).sort((a, b) => perCasella(pesoC[a]!, req.citta[a]!.costo) - perCasella(pesoC[b]!, req.citta[b]!.costo));
  const ordI = req.inv.map((_, i) => i).filter((i) => pesoI[i]! > 0).sort((a, b) => perCasella(pesoI[b]!, req.inv[b]!.costo) - perCasella(pesoI[a]!, req.inv[a]!.costo));

  /** Fa posto (spazio e popolazione) togliendo dalla città le copie meno utili per casella. */
  const faiPosto = (casuali: boolean): boolean => {
    let guardia = 0;
    while (!postoOk() && guardia++ < 500) {
      const lista = casuali ? [...ordC].sort(() => rnd() - 0.5).slice(0, 8).sort((a, b) => perCasella(pesoC[a]!, req.citta[a]!.costo) - perCasella(pesoC[b]!, req.citta[b]!.costo)) : ordC;
      const i = lista.find((j) => tolti[j]! < req.citta[j]!.ids.length && (pop >= 0 || req.citta[j]!.pop <= 0) && (spazio >= 0 || req.citta[j]!.costo > 0));
      if (i === undefined) return false;
      togli(i, 1);
    }
    return valido();
  };

  // ── partenza golosa: mette i migliori per casella finché conviene, facendo posto
  const golosa = () => {
    let attuale = punteggio().p;
    for (const i of ordI) {
      while (puoMettere(i)) {
        diario.length = 0;
        metti(i, 1);
        const ok = faiPosto(false);
        const nuovo = ok ? punteggio() : null;
        if (nuovo && nuovo.p > attuale + 1e-6) { attuale = nuovo.p; registra(nuovo); continue; }
        annulla();
        break;
      }
    }
    return attuale;
  };

  /** Porta lo stato a una soluzione (da zero); falso se non si può (copie o righe in più del possibile). */
  const vaiA = (sol: { tolti: readonly number[]; messi: readonly number[] }) => {
    tolti.fill(0); messi.fill(0); nMod = 0; usate.clear(); spazio = req.libere - req.strade; pop = req.popOggi;
    if (sol.tolti.length !== nC || sol.messi.length !== nI) return false;
    for (let i = 0; i < nC; i++) { if (sol.tolti[i]! > req.citta[i]!.ids.length) return false; for (let k = 0; k < sol.tolti[i]!; k++) togli(i, 1); }
    for (let i = 0; i < nI; i++) for (let k = 0; k < sol.messi[i]!; k++) { if (!puoMettere(i)) return false; metti(i, 1); }
    return true;
  };
  // (05/12/2026) checkpoint: le soluzioni caricate si ricalcolano con le impostazioni di adesso
  for (const sol of req.iniziali ?? []) { diario.length = 0; if (vaiA(sol) && valido()) registra(punteggio()); }
  if (req.soloValuta) return elenco();
  if (req.iniziali?.length) vaiA({ tolti: new Array<number>(nC).fill(0), messi: new Array<number>(nI).fill(0) });

  const fine = Date.now() + req.tempoMs;
  let ultimoAvviso = Date.now();
  let attuale = golosa();
  registra(punteggio());
  // ── ricottura: mosse piccole, accettate se migliorano (o a volte se peggiorano poco)
  let temp = Math.max(1, Math.abs(attuale) * 0.02);
  while (Date.now() < fine) {
    diario.length = 0;
    const m = rnd();
    if (m < 0.4 && ordI.length) {
      // aggiungi una copia (fra le migliori, un po' a caso) e fai posto
      const i = ordI[Math.floor(Math.pow(rnd(), 2) * ordI.length)]!;
      if (puoMettere(i)) { metti(i, 1); faiPosto(true); }
    } else if (m < 0.6) {
      // togli una copia aggiunta
      const ii = messi.map((n, i) => (n > 0 ? i : -1)).filter((i) => i >= 0);
      if (ii.length) metti(ii[Math.floor(rnd() * ii.length)]!, -1);
    } else if (m < 0.8) {
      // rimetti in città una copia tolta (se c'è posto)
      const ii = tolti.map((n, i) => (n > 0 ? i : -1)).filter((i) => i >= 0);
      if (ii.length) togli(ii[Math.floor(rnd() * ii.length)]!, -1);
    } else {
      // scambio: togli una copia della città a caso e metti una copia dell'inventario
      const i = Math.floor(rnd() * nC);
      if (nC && tolti[i]! < req.citta[i]!.ids.length) togli(i, 1);
      if (ordI.length) { const j = ordI[Math.floor(Math.pow(rnd(), 2) * ordI.length)]!; if (puoMettere(j)) metti(j, 1); }
      faiPosto(true);
    }
    const nuovo = valido() ? punteggio() : null;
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
      tolti.fill(0); messi.fill(0); nMod = 0; usate.clear(); spazio = req.libere - req.strade; pop = req.popOggi;
      if (migliore && rnd() < 0.7) {
        migliore.tolti.forEach((n, i) => { for (let k = 0; k < n; k++) togli(i, 1); });
        migliore.messi.forEach((n, i) => { for (let k = 0; k < n; k++) metti(i, 1); });
      }
      attuale = punteggio().p;
    }
    if (avviso && Date.now() - ultimoAvviso > 500) { ultimoAvviso = Date.now(); avviso(elenco()); }
  }
  return elenco();
}

/** Unisce i risultati di più worker: per ogni numero di modifiche la migliore, poi solo
 *  quelle che guadagnano più di tutte quelle con meno modifiche. */
export function unisciSoluzioni(liste: SoluzioneTutto[][]): SoluzioneTutto[] {
  const per = new Map<number, SoluzioneTutto>();
  for (const l of liste) for (const s of l) { const p = per.get(s.modifiche); if (!p || p.punteggio < s.punteggio) per.set(s.modifiche, s); }
  const out: SoluzioneTutto[] = [];
  for (const s of [...per.values()].sort((a, b) => a.modifiche - b.modifiche)) {
    if (out.length && s.punteggio <= out[out.length - 1]!.punteggio + 1e-6) continue;
    out.push(s);
  }
  return out;
}
