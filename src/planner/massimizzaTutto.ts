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
// ─────────────────────────────────────────────────────────────────────────────

import { calcolaProduzione, unaRaccolta, type EdificioProd, type IngressoProduzione, type StatCopia } from "../utils/produzioneCitta";

/** Copie uguali della città (stesso edificio, era e stato): si tolgono a una a una. */
export interface UnitaCitta {
  /** mapEntityId delle copie */
  ids: string[];
  /** gruppo dell'ingresso da cui escono (copie collegate che producono); -1 = non produce */
  ed: number; gr: number;
  /** caselle "con mezza strada" liberate da una copia, popolazione di una copia (contata solo se produce) */
  costo: number; pop: number;
}
/** Una riga dell'inventario (le copie si prendono dalle scorte condivise). */
export interface UnitaInv {
  key: string; id: string; age: string; tutteLeEre: boolean; s: StatCopia;
  qty: number; consumo: Record<string, number>; costo: number; pop: number;
}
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
}
export interface SoluzioneTutto {
  modifiche: number;
  punteggio: number; pf: number; beni: number;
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

/** Calcolatore: PF e beni totali (con i TPS sul bersaglio) per una scelta di tolti/messi. */
export function valutatore(req: RichiestaTutto) {
  const base = req.ingresso;
  const valore = (tolti: readonly number[], messi: readonly number[]) => {
    const edifici: EdificioProd[] = base.edifici.map((e) => ({ ...e, gruppi: e.gruppi.map((g) => ({ ...g })) }));
    tolti.forEach((n, i) => {
      const u = req.citta[i]!;
      if (n > 0 && u.ed >= 0) edifici[u.ed]!.gruppi[u.gr]!.on -= n;
    });
    messi.forEach((n, i) => {
      if (n <= 0) return;
      const v = req.inv[i]!;
      edifici.push({ id: v.id, tutteLeEre: v.tutteLeEre, gruppi: [{ age: v.age, on: n, s: v.s }] });
    });
    const p = calcolaProduzione({ ...base, edifici });
    let pf = p.pf, beni = p.totaleBeni;
    if (req.bersaglio) {
      const tps = (p.frammenti.fsp ?? 0) / 30;
      const r = unaRaccolta(req.bersaglio.id, req.bersaglio.s, req.bersaglio.age, req.bersaglio.tutteLeEre, base.eraAttuale, { pf: p.boostPf, beni: p.boostBeni, beniSp: p.boostBeniSp }, base.ere);
      pf += tps * r.pf; beni += tps * r.totaleBeni;
    }
    return { pf, beni };
  };
  return valore;
}

export function massimizzaTutto(req: RichiestaTutto, avviso?: (s: SoluzioneTutto[]) => void): SoluzioneTutto[] {
  const rnd = casuale(req.seme || 1);
  const valore = valutatore(req);
  const nC = req.citta.length, nI = req.inv.length;
  const zero = valore(new Array(nC).fill(0), new Array(nI).fill(0));
  const archivio = new Map<number, SoluzioneTutto>();

  // ── stato corrente e vincoli
  const tolti = new Array<number>(nC).fill(0), messi = new Array<number>(nI).fill(0);
  const usate = new Map<string, number>();
  let spazio = req.libere - req.strade, pop = req.popOggi;
  const puoMettere = (i: number) => {
    const v = req.inv[i]!;
    if (messi[i]! >= v.qty) return false;
    for (const [r, per] of Object.entries(v.consumo)) if ((usate.get(r) ?? 0) + per > (req.scorte[r] ?? 0) + 1e-9) return false;
    return true;
  };
  const metti = (i: number, d: 1 | -1) => {
    const v = req.inv[i]!;
    messi[i]! += d; spazio -= d * v.costo; pop += d * v.pop;
    for (const [r, per] of Object.entries(v.consumo)) usate.set(r, (usate.get(r) ?? 0) + d * per);
  };
  const togli = (i: number, d: 1 | -1) => {
    const u = req.citta[i]!;
    tolti[i]! += d; spazio += d * u.costo; pop -= d * u.pop;
  };
  const valido = () => spazio >= -1e-9 && pop >= -1e-9;
  const punteggio = () => { const v = valore(tolti, messi); return { ...v, p: v.pf - zero.pf + v.beni - zero.beni }; };
  const registra = (p: { pf: number; beni: number; p: number }) => {
    const k = tolti.reduce((s, n) => s + n, 0) + messi.reduce((s, n) => s + n, 0);
    if (k === 0) return;
    const prec = archivio.get(k);
    if (prec && prec.punteggio >= p.p - 1e-9) return;
    archivio.set(k, { modifiche: k, punteggio: p.p, pf: p.pf - zero.pf, beni: p.beni - zero.beni, tolti: [...tolti], messi: [...messi] });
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
    if (u.ed < 0) return 0;
    zeroC[i] = 1; const v = valore(zeroC, zeroI); zeroC[i] = 0;
    return (zero.pf + zero.beni) - (v.pf + v.beni);   // quanto si perde togliendone una
  });
  const pesoI = req.inv.map((_, i) => {
    zeroI[i] = 1; const v = valore(zeroC, zeroI); zeroI[i] = 0;
    return (v.pf + v.beni) - (zero.pf + zero.beni);   // quanto si guadagna mettendone una
  });
  const perCasella = (x: number, costo: number) => x / Math.max(1, costo);
  const ordC = req.citta.map((_, i) => i).sort((a, b) => perCasella(pesoC[a]!, req.citta[a]!.costo) - perCasella(pesoC[b]!, req.citta[b]!.costo));
  const ordI = req.inv.map((_, i) => i).filter((i) => pesoI[i]! > 0).sort((a, b) => perCasella(pesoI[b]!, req.inv[b]!.costo) - perCasella(pesoI[a]!, req.inv[a]!.costo));

  /** Fa posto (spazio e popolazione) togliendo dalla città le copie meno utili per casella. */
  const faiPosto = (casuali: boolean): boolean => {
    let guardia = 0;
    while (!valido() && guardia++ < 500) {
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
        const salvaT = [...tolti], salvaM = [...messi], salvaU = new Map(usate), sS = spazio, sP = pop;
        metti(i, 1);
        const ok = faiPosto(false);
        const nuovo = ok ? punteggio() : null;
        if (nuovo && nuovo.p > attuale + 1e-6) { attuale = nuovo.p; registra(nuovo); continue; }
        tolti.splice(0, nC, ...salvaT); messi.splice(0, nI, ...salvaM); usate.clear(); salvaU.forEach((v, k) => usate.set(k, v)); spazio = sS; pop = sP;
        break;
      }
    }
    return attuale;
  };

  const fine = Date.now() + req.tempoMs;
  let ultimoAvviso = Date.now();
  let attuale = golosa();
  registra(punteggio());
  // ── ricottura: mosse piccole, accettate se migliorano (o a volte se peggiorano poco)
  let temp = Math.max(1, Math.abs(attuale) * 0.02), giri = 0;
  while (Date.now() < fine) {
    giri++;
    const salvaT = [...tolti], salvaM = [...messi], salvaU = new Map(usate), sS = spazio, sP = pop;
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
    } else {
      tolti.splice(0, nC, ...salvaT); messi.splice(0, nI, ...salvaM); usate.clear(); salvaU.forEach((v, k) => usate.set(k, v)); spazio = sS; pop = sP;
    }
    temp *= 0.9995;
    if (temp < 0.5) {
      // ripartenza dalla migliore trovata (o da zero), con la temperatura di nuovo alta
      temp = Math.max(1, Math.abs(attuale) * 0.02);
      const migliore = elenco().at(-1);
      tolti.fill(0); messi.fill(0); usate.clear(); spazio = req.libere - req.strade; pop = req.popOggi;
      if (migliore && rnd() < 0.7) {
        migliore.tolti.forEach((n, i) => { for (let k = 0; k < n; k++) togli(i, 1); });
        migliore.messi.forEach((n, i) => { for (let k = 0; k < n; k++) metti(i, 1); });
      }
      attuale = punteggio().p;
    }
    if (avviso && Date.now() - ultimoAvviso > 500) { ultimoAvviso = Date.now(); avviso(elenco()); }
  }
  void giri;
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
