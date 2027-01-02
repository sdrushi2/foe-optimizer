/**
 * Passo intermedio di una soluzione della produzione (23/12/2026, utente). Se la soluzione conta sulla
 * popolazione di case nuove lunghe da costruire (Giappone: Tenuta Shinden-zukuri, 5 ore), le
 * manifatture e i produttori nuovi non si possono costruire tutti subito. Qui si calcola cosa fare
 * prima: tutto al posto definitivo tranne meno edifici possibile, e nel loro spazio (e nelle caselle
 * vuote) case provvisorie, prima quelle vecchie e poi quelle che si costruiscono in pochi secondi. Se
 * serve spazio, anche le strade che portano solo agli edifici rimandati si mettono da parte. Se non basta
 * nemmeno rimandando tutto il nuovo, si demolisce per un po' qualche edificio che c'è già.
 * (24/12/2026, utente) Regola del gioco: un edificio si costruisce solo se tocca una strada collegata per tutto il
 * tempo; una volta finito, la casa dà popolazione anche staccata. Le case lunghe nuove che nella soluzione sono
 * staccate stanno quindi su strada nel primo passo e si spostano nel secondo. Quelle da pochi secondi non contano:
 * si costruiscono su una strada e si spostano subito.
 * (02/01/2027, utente) Le case provvisorie stanno su strada, quando si può: mentre si aspetta producono.
 * Modulo puro (nessun React).
 */
import { mulberry32 } from "./motori/comuni";
import type { Tentativo } from "./motori/produzione";

/** Sotto questi secondi un edificio conta come pronto subito. */
export const SUBITO = 60;
/** Combinazioni di edifici provate al massimo per ogni numero di rimandati, e incastri per ognuna. */
const MAX_COMBINAZIONI = 250, INCASTRI = 16;
/** Disposizioni provate per le case lunghe da tenere su strada. */
const PROVE_SU_STRADA = 6;
/** Ordini a caso provati per demolire meno possibile. */
const ORDINI_A_CASO = 3;

/** Disposizioni provate per attaccare alle strade le case provvisorie. */
const PROVE_PROVVISORIE = 24;

/** `strada`: per funzionare deve toccare una strada collegata; `valuta`: quanta valuta produce all'ora. */
export interface TipoPasso { id: string; w: number; h: number; pop: number; tempo: number; strada: boolean; valuta: number }
export interface PezzoPasso { id: string; row: number; col: number; w: number; h: number }

export interface Passi {
  /** Secondi da aspettare prima del secondo passo (le case nuove). */
  attesa: number;
  /** (24/12/2026, utente) Secondi per finire tutto: attesa più l'edificio più lungo del secondo passo, o il
   *  più lungo del primo se dura di più. */
  totale: number;
  /** Cosa costruire subito: i pezzi della soluzione (senza i rimandati; le case lunghe nuove sempre su strada,
   *  anche se poi vanno altrove) e le case provvisorie. null se
   *  non ci si arriva in nessun modo. */
  subito: { pezzi: PezzoPasso[]; provvisorie: PezzoPasso[] } | null;
  /** Edifici che ci sono già da demolire nel primo passo e ricostruire nel secondo (con `veloce` basta
   *  sapere se ce ne sono: tutti). */
  demoliti: number;
  /** Edifici nuovi che si costruiscono solo nel secondo passo. */
  rimandati: number;
}

/**
 * null se si può fare tutto subito. `prima`: disposizione di adesso; `dopo`: la soluzione, strade e
 * Ambasciata comprese; `libera(r, c)`: casella utilizzabile; `rapide`: case che si possono costruire
 * nuove in pochi secondi. `veloce` (per la tabella): basta sapere l'attesa e se il primo passo esiste, si
 * prova solo rimandando tutto. Le strade già costruite (`prima`) ci sono sempre tutte.
 */
export function calcolaPassi(prima: ReadonlyArray<{ id: string; row: number; col: number }>, dopo: readonly PezzoPasso[], tipi: ReadonlyMap<string, TipoPasso>,
  righe: number, colonne: number, libera: (r: number, c: number) => boolean, rapide: readonly string[], idAmbasciata: string, idStrada: string | undefined, veloce = false): Passi | null {
  const conta = (l: ReadonlyArray<{ id: string }>) => { const m = new Map<string, number>(); for (const p of l) m.set(p.id, (m.get(p.id) ?? 0) + 1); return m; };
  const cPrima = conta(prima), cDopo = conta(dopo);
  const nuovi = (id: string) => (cDopo.get(id) ?? 0) - (cPrima.get(id) ?? 0);
  const popDopo = dopo.reduce((s, p) => s + (tipi.get(p.id)?.pop ?? 0), 0);

  // case nuove lunghe, dalla più lunga: si aspetta la prima senza la quale la popolazione non basta
  const lente = [...tipi.values()].filter((t) => t.pop > 0 && t.tempo >= SUBITO && nuovi(t.id) > 0).sort((a, b) => b.tempo - a.tempo);
  let attesa = 0, senza = popDopo;
  for (const t of lente) { senza -= nuovi(t.id) * t.pop; if (senza < 0 && !attesa) attesa = t.tempo; }
  if (!attesa) return null;

  // da rimandare: manifatture e produttori nuovi (non quelli che ci sono già)
  const qui = new Set(prima.map((p) => `${p.id}:${p.row}:${p.col}`));
  const restano = new Map<string, number>();
  const candidati = dopo.filter((p) => {
    const t = tipi.get(p.id);
    if (!t || t.pop >= 0 || qui.has(`${p.id}:${p.row}:${p.col}`)) return false;
    const n = restano.get(p.id) ?? nuovi(p.id);
    restano.set(p.id, n - 1);
    return n > 0;
  });
  // case provvisorie: le vecchie che la soluzione toglie, poi le rapide
  const vecchie = [...tipi.values()].filter((t) => t.pop > 0 && nuovi(t.id) < 0).map((t) => ({ t, max: -nuovi(t.id) }));
  const case_ = [...vecchie, ...rapide.map((id) => tipi.get(id)).filter((t): t is TipoPasso => !!t && t.pop > 0 && t.tempo < SUBITO && !vecchie.some((v) => v.t.id === t.id)).map((t) => ({ t, max: 0 }))]
    .map((c) => ({ ...c, rapida: rapide.includes(c.t.id) && c.t.tempo < SUBITO }));
  const posti = new Map(case_.map(({ t }) => [t.id, prima.filter((p) => p.id === t.id)]));

  const rnd = mulberry32(1);
  const base = new Uint8Array(righe * colonne);
  for (let r = 0; r < righe; r++) for (let c = 0; c < colonne; c++) base[r * colonne + c] = libera(r, c) ? 0 : 1;
  const segna = (g: Uint8Array, p: PezzoPasso, v: 0 | 1) => { for (let i = 0; i < p.h; i++) for (let j = 0; j < p.w; j++) g[(p.row + i) * colonne + p.col + j] = v; };
  for (const p of dopo) segna(base, p, 1);

  /** Case provvisorie che danno almeno `serve` di popolazione; null se non ci stanno. Le meno possibile. */
  const incastra = (g0: Uint8Array, serve: number): { pezzi: PezzoPasso[]; lavori: number } | null => {
    let migliore: { pezzi: PezzoPasso[]; lavori: number } | null = null;
    for (let giro = 0; giro < INCASTRI; giro++) {
      const g = g0.slice(), pezzi: PezzoPasso[] = [];
      let manca = serve, lavori = 0;
      const vuoto = (t: TipoPasso, r: number, c: number) => {
        if (r < 0 || c < 0 || r + t.h > righe || c + t.w > colonne) return false;
        for (let i = 0; i < t.h; i++) for (let j = 0; j < t.w; j++) if (g[(r + i) * colonne + c + j]) return false;
        return true;
      };
      const metti = (t: TipoPasso, row: number, col: number, lavoro: number) => { const p = { id: t.id, row, col, w: t.w, h: t.h }; segna(g, p, 1); pezzi.push(p); manca -= t.pop; lavori += lavoro; };
      // primo giro: le più popolose davanti; poi in ordine a caso
      const ordine = [...case_].map((x) => ({ x, k: x.t.pop * (giro ? 0.3 + rnd() : 1) + (x.max ? 1e-3 : 0) })).sort((a, b) => b.k - a.k).map(({ x }) => x);
      for (const { t, max, rapida } of ordine) {
        let vecchieMesse = 0;
        // prima dove sono già: nessun lavoro
        for (const p of posti.get(t.id)!) if (manca > 0 && vecchieMesse < max && vuoto(t, p.row, p.col)) { metti(t, p.row, p.col, 0); vecchieMesse++; }
        while (manca > 0 && (vecchieMesse < max || rapida)) {
          let mr = -1, mc = -1, mv = -1;
          for (let r = 0; r + t.h <= righe; r++) for (let c = 0; c + t.w <= colonne; c++) {
            if (!vuoto(t, r, c)) continue;
            // il posto più chiuso: lascia meno buchi
            let v = giro ? rnd() * 2 : 0;
            for (let i = 0; i < t.h; i++) { if (c === 0 || g[(r + i) * colonne + c - 1]) v++; if (c + t.w === colonne || g[(r + i) * colonne + c + t.w]) v++; }
            for (let j = 0; j < t.w; j++) { if (r === 0 || g[(r - 1) * colonne + c + j]) v++; if (r + t.h === righe || g[(r + t.h) * colonne + c + j]) v++; }
            if (v > mv) { mv = v; mr = r; mc = c; }
          }
          if (mr < 0) break;
          metti(t, mr, mc, 1); vecchieMesse++;
        }
      }
      if (manca > 0) continue;
      // via quelle che non servono: prima le spostate o nuove
      for (let i = pezzi.length - 1; i >= 0; i--) {
        const p = pezzi[i]!, pop = tipi.get(p.id)!.pop;
        if (manca + pop <= 0) { manca += pop; pezzi.splice(i, 1); if (!qui.has(`${p.id}:${p.row}:${p.col}`)) lavori--; }
      }
      if (!migliore || lavori < migliore.lavori || (lavori === migliore.lavori && pezzi.length < migliore.pezzi.length)) migliore = { pezzi, lavori };
    }
    return migliore;
  };

  // strade della soluzione e quante ce ne sono già (non si eliminano)
  const strade = dopo.filter((p) => p.id === idStrada), stradePrima = idStrada ? cPrima.get(idStrada) ?? 0 : 0;
  const intorno = (p: PezzoPasso) => {
    const out: number[] = [];
    for (let i = 0; i < p.h; i++) { if (p.col > 0) out.push((p.row + i) * colonne + p.col - 1); if (p.col + p.w < colonne) out.push((p.row + i) * colonne + p.col + p.w); }
    for (let j = 0; j < p.w; j++) { if (p.row > 0) out.push((p.row - 1) * colonne + p.col + j); if (p.row + p.h < righe) out.push((p.row + p.h) * colonne + p.col + j); }
    return out;
  };
  const amb = dopo.find((p) => p.id === idAmbasciata), perCasella = new Map(strade.map((q) => [q.row * colonne + q.col, q]));
  const rete = (senza_: ReadonlySet<PezzoPasso>) => {
    const viste = new Set<number>(), coda = amb ? intorno(amb) : [];
    while (coda.length) { const k = coda.pop()!, q = perCasella.get(k); if (!q || viste.has(k) || senza_.has(q)) continue; viste.add(k); coda.push(...intorno(q)); }
    return viste;
  };
  const tutta = rete(new Set());
  const collegato = (p: PezzoPasso) => intorno(p).some((k) => tutta.has(k));
  // case lunghe nuove che nella soluzione sono staccate: quelle già costruite possono cedere il posto su strada
  const daCostruire: PezzoPasso[] = [];
  if (idStrada) for (const t of lente) {
    if (!t.strada) continue;
    const sue = dopo.filter((p) => p.id === t.id), staccate = sue.filter((p) => !collegato(p)).sort((a, b) => Number(qui.has(`${a.id}:${a.row}:${a.col}`)) - Number(qui.has(`${b.id}:${b.row}:${b.col}`)));
    daCostruire.push(...staccate.slice(0, Math.max(0, nuovi(t.id) - (sue.length - staccate.length))));
  }
  daCostruire.sort((a, b) => b.w * b.h - a.w * a.h);
  /** Mette le case da costruire nelle caselle libere di `g` che toccano una strada (segnandole); null se non ci stanno. */
  const suStrada = (g: Uint8Array, prova: number): PezzoPasso[] | null => {
    const messe: PezzoPasso[] = [];
    for (const casa of daCostruire) {
      let scelta: PezzoPasso | null = null, voto = -Infinity;
      for (let row = 0; row + casa.h <= righe; row++) for (let col = 0; col + casa.w <= colonne; col++) {
        const p = { ...casa, row, col };
        let vuoto = true;
        for (let i = 0; i < p.h && vuoto; i++) for (let j = 0; j < p.w; j++) if (g[(row + i) * colonne + col + j]) { vuoto = false; break; }
        if (!vuoto || !collegato(p)) continue;
        // il posto più chiuso; dalla seconda prova anche a caso
        const v = intorno(p).reduce((n, k) => n + (g[k] === 0 ? 0 : 1), 0) + (prova ? rnd() * 6 : 0);
        if (v > voto) { voto = v; scelta = p; }
      }
      if (!scelta) return null;
      segna(g, scelta, 1);
      messe.push(scelta);
    }
    return messe;
  };
  /** Le strade senza le quali gli altri edifici restano tutti collegati come nella soluzione. */
  const inutili = (via: ReadonlySet<PezzoPasso>, inCorso: readonly PezzoPasso[]): PezzoPasso[] => {
    if (!amb || !strade.length) return [];
    const tolte = new Set<PezzoPasso>();
    const collegati = [...dopo.filter((p) => tipi.get(p.id)?.strada && !via.has(p)), ...inCorso].map(intorno).filter((l) => l.some((k) => tutta.has(k)));
    for (let cambia = true; cambia;) {
      cambia = false;
      for (const q of strade) {
        if (tolte.has(q)) continue;
        tolte.add(q);
        const v = rete(tolte);
        if (collegati.every((l) => l.some((k) => v.has(k)))) cambia = true; else tolte.delete(q);
      }
    }
    return [...tolte];
  };

  const densita = Math.max(0, ...case_.map(({ t }) => t.pop / (t.w * t.h)));
  const vuoteBase = base.reduce((s, x) => s + (x ? 0 : 1), 0);
  // meno edifici rimandati possibile; a parità meno lavori per le case provvisorie
  type Primo = { pezzi: PezzoPasso[]; provvisorie: PezzoPasso[]; lavori: number };
  /** Il miglior primo passo rimandando `n` pezzi di `lista` più quelli `sempre`. `costo`: quanto pesa
   *  rimandare un pezzo (vince prima il costo più basso, poi meno lavori). `cantieri`: false se le case lunghe
   *  staccate non si costruiranno (basta un passo). */
  const conRimandati = (lista: readonly PezzoPasso[], n: number, sempre: readonly PezzoPasso[], costo: (p: PezzoPasso) => number, cantieri = true): (Primo & { via: PezzoPasso[] }) | null => {
    let scelto: (Primo & { via: PezzoPasso[]; costo: number }) | null = null, provate = 0;
    const tieni = (x: Primo, via: PezzoPasso[]) => {
      const k = via.reduce((t, p) => t + costo(p), 0);
      if (!scelto || k < scelto.costo || (k === scelto.costo && x.lavori < scelto.lavori)) scelto = { ...x, via, costo: k };
    };
    const prova = (scelti: PezzoPasso[]) => {
      provate++;
      const via = new Set([...sempre, ...scelti]), daSpostare = cantieri ? daCostruire : [];
      let serve = -senza, spazio = vuoteBase;
      for (const p of via) { serve += tipi.get(p.id)!.pop; spazio += p.w * p.h; }
      const restanti = dopo.filter((p) => !via.has(p) && !daSpostare.includes(p));
      for (let prova = 0; prova < (daSpostare.length ? PROVE_SU_STRADA : 1); prova++) {
        const g = base.slice();
        for (const p of [...via, ...daSpostare]) segna(g, p, 0);
        const inCorso = daSpostare.length ? suStrada(g, prova) : [];
        if (!inCorso) return;
        const pezziOra = [...restanti, ...inCorso];
        if (serve <= 0) { tieni({ pezzi: pezziOra, provvisorie: [], lavori: 0 }, scelti); return; }
        if (spazio * densita >= serve) {
          const r1 = incastra(g, serve);
          if (r1) { tieni({ pezzi: pezziOra, provvisorie: r1.pezzi, lavori: r1.lavori }, scelti); return; }
        }
        // con le strade inutili da parte: poi tornano al loro posto se è rimasto libero, altrimenti nelle caselle vuote
        const sciolte = inutili(new Set([...via, ...daSpostare]), inCorso);
        if (!sciolte.length || (spazio + sciolte.length) * densita < serve) continue;
        for (const q of sciolte) segna(g, q, 0);
        const r2 = incastra(g, serve);
        if (!r2) continue;
        for (const p of r2.pezzi) segna(g, p, 1);
        const spostate = new Set(sciolte.filter((q) => g[q.row * colonne + q.col]));
        for (const q of sciolte) if (!spostate.has(q)) segna(g, q, 1);
        let daPosare = stradePrima - (strade.length - spostate.size);
        const pezzi = pezziOra.filter((p) => !spostate.has(p));
        for (let k = 0; k < g.length && daPosare > 0; k++) if (!g[k]) { g[k] = 1; pezzi.push({ id: idStrada!, row: Math.floor(k / colonne), col: k % colonne, w: 1, h: 1 }); daPosare--; }
        if (daPosare > 0) continue;
        tieni({ pezzi, provvisorie: r2.pezzi, lavori: r2.lavori + spostate.size }, scelti);
        return;
      }
    };
    const combina = (da: number, via: PezzoPasso[]) => {
      if (via.length === n) { prova(via); return; }
      for (let i = da; i <= lista.length - (n - via.length) && provate < MAX_COMBINAZIONI; i++) combina(i + 1, [...via, lista[i]!]);
    };
    combina(0, []);
    return scelto;
  };
  /**
   * (02/01/2027, utente) Le stesse case provvisorie, ma attaccate alla rete del primo passo quando c'è posto: mentre si
   * aspettano le case nuove non perdono la produzione. Conta la valuta all'ora, poi meno spostamenti. Il resto del
   * passo non cambia; se non si riesce restano dove sono.
   */
  const attacca = (pezzi: readonly PezzoPasso[], provvisorie: PezzoPasso[]): PezzoPasso[] => {
    if (!amb || !idStrada) return provvisorie;
    const vie = new Set(pezzi.filter((p) => p.id === idStrada).map((p) => p.row * colonne + p.col)), su = new Set<number>(), coda = intorno(amb);
    while (coda.length) { const k = coda.pop()!; if (!vie.has(k) || su.has(k)) continue; su.add(k); coda.push(...intorno({ id: idStrada, row: Math.floor(k / colonne), col: k % colonne, w: 1, h: 1 })); }
    const resa = (p: PezzoPasso) => tipi.get(p.id)!.valuta, tocca = (p: PezzoPasso) => !tipi.get(p.id)!.strada || intorno(p).some((k) => su.has(k));
    const valore = (l: readonly PezzoPasso[]) => l.reduce((n, p) => n + (tocca(p) ? resa(p) : 0), 0), mosse = (l: readonly PezzoPasso[]) => l.filter((p) => !qui.has(`${p.id}:${p.row}:${p.col}`)).length;
    const massimo = provvisorie.reduce((n, p) => n + resa(p), 0), caso = mulberry32(2);
    const vuota = new Uint8Array(righe * colonne);
    for (let r = 0; r < righe; r++) for (let c = 0; c < colonne; c++) vuota[r * colonne + c] = libera(r, c) ? 0 : 1;
    for (const p of pezzi) segna(vuota, p, 1);
    const ci = (g: Uint8Array, p: PezzoPasso) => { for (let i = 0; i < p.h; i++) for (let j = 0; j < p.w; j++) if (g[(p.row + i) * colonne + p.col + j]) return false; return true; };
    /** Il posto più chiuso per `p` (con un po' di caso); `strada`: solo fra quelli attaccati. */
    const posto = (g: Uint8Array, p: PezzoPasso, strada: boolean, disordine: number) => {
      let scelta: PezzoPasso | null = null, voto = -Infinity;
      for (let row = 0; row + p.h <= righe; row++) for (let col = 0; col + p.w <= colonne; col++) {
        const q = { ...p, row, col };
        if (!ci(g, q) || (strada && !tocca(q))) continue;
        const v = intorno(q).reduce((n, k) => n + (g[k] ? 1 : 0), 2 * (p.w + p.h) - intorno(q).length) + caso() * disordine;
        if (v > voto) { voto = v; scelta = q; }
      }
      return scelta;
    };
    let migliore = provvisorie, resaMigliore = valore(provvisorie), mosseMigliori = mosse(provvisorie);
    for (let giro = 0; giro < PROVE_PROVVISORIE && resaMigliore < massimo; giro++) {
      const g = vuota.slice(), messe: PezzoPasso[] = [], staccate: PezzoPasso[] = [];
      const metti = (p: PezzoPasso) => { segna(g, p, 1); messe.push(p); };
      // primo giro: si muovono solo le staccate, una alla volta; poi tutte, tranne chi c'è già e produce
      const ferme = new Set(provvisorie.filter((p) => tocca(p) && (!giro || qui.has(`${p.id}:${p.row}:${p.col}`))));
      for (const p of ferme) metti(p);
      const altre = provvisorie.filter((p) => !ferme.has(p)).map((p) => ({ p, k: resa(p) * (giro ? 0.3 + caso() : 1) })).sort((a, b) => b.k - a.k).map(({ p }) => p);
      for (const p of altre) { const q = resa(p) > 0 ? posto(g, p, true, giro ? 6 : 0) : null; if (q) metti(q); else staccate.push(p); }
      let entrano = true;
      for (const p of staccate) { const q = ci(g, p) ? p : posto(g, p, false, 0); if (!q) { entrano = false; break; } metti(q); }
      if (!entrano) continue;
      const v = valore(messe), m = mosse(messe);
      if (v > resaMigliore || (v === resaMigliore && m < mosseMigliori)) { migliore = messe; resaMigliore = v; mosseMigliori = m; }
    }
    return migliore;
  };
  const zero = () => 0;
  /** Tempo per finire tutto costruendo `dopoAttesa` nel secondo passo. */
  const totaleCon = (dopoAttesa: readonly PezzoPasso[]) => {
    const rimandati = conta(dopoAttesa);
    let primo = 0;
    for (const t of tipi.values()) if (nuovi(t.id) - (rimandati.get(t.id) ?? 0) > 0) primo = Math.max(primo, t.tempo);
    return Math.max(primo, attesa + Math.max(0, ...dopoAttesa.map((p) => tipi.get(p.id)!.tempo)));
  };
  /** Meno rimandati possibile fra i nuovi, con `sempre` demoliti. */
  const rimanda = (sempre: readonly PezzoPasso[]): Passi | null => {
    // (24/12/2026) prima si finisce, meglio è: si rimandano solo i più rapidi da costruire, se bastano
    const tempo = (p: PezzoPasso) => tipi.get(p.id)!.tempo;
    // -1: niente da rimandare, basta il posto per le case provvisorie
    for (const soglia of [-1, ...new Set(candidati.map(tempo).sort((a, b) => a - b))]) {
      const rapidi = candidati.filter((p) => tempo(p) <= soglia);
      // se non basta rimandarli tutti è inutile provare con meno
      const tutti = conRimandati(rapidi, rapidi.length, sempre, zero, soglia >= 0 || sempre.length > 0);
      if (!tutti) continue;
      const totale = totaleCon([...sempre, ...rapidi]);
      const passi = (x: Primo, via: readonly PezzoPasso[]): Passi => ({ attesa, totale: totaleCon([...sempre, ...via]), subito: { pezzi: x.pezzi, provvisorie: attacca(x.pezzi, x.provvisorie) }, demoliti: sempre.length, rimandati: via.length });
      if (veloce || !rapidi.length) return passi(tutti, rapidi);
      // meno rimandati possibile fra quelli che non allungano il tempo
      const lista = candidati.filter((p) => attesa + tempo(p) <= totale);
      for (let n = 0; n <= lista.length; n++) {
        const x = conRimandati(lista, n, sempre, zero);
        if (x) return passi(x, x.via);
      }
      return passi(tutti, rapidi);
    }
    return null;
  };
  const semplice = rimanda([]);
  if (semplice) return semplice;
  // non basta: si demolisce per un po' quello che c'è già, meno possibile; prima le manifatture (chi
  // produce valuta per ultimo), poi i più rapidi da ricostruire
  const nuovo = new Set(candidati), costo = (p: PezzoPasso) => { const t = tipi.get(p.id)!; return t.tempo + (t.valuta ? 1e7 : 0); };
  const esistenti = dopo.filter((p) => (tipi.get(p.id)?.pop ?? 0) < 0 && !nuovo.has(p)).sort((a, b) => costo(a) - costo(b));
  // (anche con `veloce`: il numero di demolizioni cambia il tempo, e tabella e mappa devono dire lo stesso).
  // Si parte da tutti demoliti e si rimette a posto ogni edificio che può restare, in più ordini
  const basta = (via: readonly PezzoPasso[]) => !!conRimandati(via, via.length, candidati, zero);
  if (esistenti.length && basta(esistenti)) {
    const area = (p: PezzoPasso) => p.w * p.h, somma = (l: readonly PezzoPasso[]) => l.reduce((n, p) => n + costo(p), 0);
    const ordini = [[...esistenti].reverse(), [...esistenti].sort((a, b) => area(a) - area(b)), ...Array.from({ length: ORDINI_A_CASO }, () => esistenti.map((p) => ({ p, k: rnd() })).sort((a, b) => a.k - b.k).map(({ p }) => p))];
    let meno = esistenti;
    for (const ordine of ordini) {
      let via = esistenti;
      for (const p of ordine) { const senzaP = via.filter((q) => q !== p); if (basta(senzaP)) via = senzaP; }
      if (via.length < meno.length || (via.length === meno.length && somma(via) < somma(meno))) meno = via;
    }
    const passi = rimanda(meno) ?? rimanda(esistenti);
    if (passi) return passi;
  }
  return { attesa, totale: totaleCon(candidati), subito: null, demoliti: 0, rimandati: candidati.length };
}

/** Produzione vera di una disposizione: anche le strade che avanzano, messe in caselle vuote, possono collegare
 *  una casa che il motore contava come staccata. Senza strade (`conStrade` false) conta tutto. `valutaOra(id)`: valuta all'ora di un tipo. */
export function conProduzioneVera(tt: Tentativo, ambasciata: { w: number; h: number }, colonne: number, conStrade: boolean, valutaOra: (id: string) => number): Tentativo {
  const intorno = (p: { row: number; col: number; w: number; h: number }) => {
    const out: number[] = [];
    for (let i = 0; i < p.h; i++) { if (p.col > 0) out.push((p.row + i) * colonne + p.col - 1); if (p.col + p.w < colonne) out.push((p.row + i) * colonne + p.col + p.w); }
    for (let j = 0; j < p.w; j++) out.push((p.row - 1) * colonne + p.col + j, (p.row + p.h) * colonne + p.col + j);
    return out;
  };
  const perCasella = new Map([...tt.celleStrada, ...tt.parcheggiate].map((q) => [q.row * colonne + q.col, q]));
  const rete = new Set<number>(), coda = intorno({ ...tt.ambasciata, ...ambasciata });
  while (coda.length) { const k = coda.pop()!, q = perCasella.get(k); if (!q || rete.has(k)) continue; rete.add(k); coda.push(...intorno({ ...q, w: 1, h: 1 })); }
  const collegate: Record<string, number> = {};
  let ora = 0;
  const edifici = tt.edifici.map((e) => {
    const collegato = !conStrade || intorno(e).some((k) => rete.has(k)), v = collegato ? valutaOra(e.id) : 0;
    if (v > 0) { ora += v; collegate[e.id] = (collegate[e.id] ?? 0) + 1; }
    return { ...e, collegato };
  });
  const strade = [...perCasella].map(([k, q]) => ({ q, su: rete.has(k) }));
  return { ...tt, edifici, collegate, valutaOra: ora, celleStrada: strade.filter((x) => x.su).map((x) => x.q), parcheggiate: strade.filter((x) => !x.su).map((x) => x.q) };
}

/**
 * (24/12/2026, utente) Se nel secondo passo resterebbero solo le case provvisorie da togliere, quel passo
 * non serve: le case restano dove sono e la soluzione si fa tutta subito. Con loro la popolazione basta
 * anche senza le case lunghe nuove, quindi quelle che non toccano una strada (non producono) non si
 * costruiscono nemmeno. null se il secondo passo serve davvero.
 */
export function inUnPasso(tt: Tentativo, passi: Passi, prima: ReadonlyArray<{ id: string }>, tipi: ReadonlyMap<string, TipoPasso>, idStrada: string | undefined): Tentativo | null {
  if (!passi.subito || passi.rimandati || passi.demoliti) return null;
  const { pezzi, provvisorie } = passi.subito;
  const inPiu = new Map<string, number>();
  for (const x of tt.edifici) inPiu.set(x.id, (inPiu.get(x.id) ?? 0) + 1);
  for (const x of prima) if (inPiu.has(x.id)) inPiu.set(x.id, inPiu.get(x.id)! - 1);
  const edifici = tt.edifici.filter((x) => {
    const tipo = tipi.get(x.id);
    if (x.collegato || !tipo || tipo.pop <= 0 || tipo.tempo < SUBITO || !((inPiu.get(x.id) ?? 0) > 0)) return true;
    inPiu.set(x.id, inPiu.get(x.id)! - 1);
    return false;
  });
  edifici.push(...provvisorie.map((p) => ({ ...p, collegato: !idStrada })));
  return { ...tt, edifici, popolazione: edifici.reduce((n, x) => n + (tipi.get(x.id)?.pop ?? 0), 0),
    celleStrada: pezzi.filter((p) => p.id === idStrada).map((q) => ({ row: q.row, col: q.col })), parcheggiate: [] };
}
