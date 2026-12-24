/**
 * I due passi di una soluzione dell'Ultima missione (24/12/2026, utente). Regola del gioco: un edificio che vuole la
 * strada si costruisce solo se ne tocca una collegata per tutto il tempo, e dà diplomazia o popolazione solo a
 * costruzione finita; dopo si può spostare ovunque. Nelle soluzioni molti edifici sono staccati: vanno bene per
 * quelli che ci sono già, non per i nuovi lunghi da costruire.
 * Primo passo: gli edifici nuovi lunghi si costruiscono su strada (sentieri provvisori dall'Ambasciata) al posto di
 * quelli di sola diplomazia che si fanno in pochi secondi, con case rapide provvisorie se intanto la popolazione non
 * basta. Secondo passo: si spostano al loro posto e si completa tutto.
 * Modulo puro (nessun React).
 */
import { mulberry32 } from "./motori/comuni";
import { SUBITO, type Passi, type PezzoPasso, type TipoPasso as TipoConValuta } from "./passi";

type TipoPasso = Omit<TipoConValuta, "valuta">;

/** Disposizioni provate per il primo passo, e quante per sapere se un numero di rimandati può bastare. */
const PROVE = 40, PROVE_VELOCI = 12;

/** null se si può fare tutto subito; `subito` null se non si riesce nemmeno in due passi. Parametri come `calcolaPassi`. */
export function passiUltima(prima: ReadonlyArray<{ id: string; row: number; col: number }>, dopo: readonly PezzoPasso[], tipi: ReadonlyMap<string, TipoPasso>,
  righe: number, colonne: number, libera: (r: number, c: number) => boolean, rapide: readonly string[], idAmbasciata: string, idStrada: string | undefined): Passi | null {
  const quanti = (l: ReadonlyArray<{ id: string }>, id: string) => l.reduce((n, p) => n + (p.id === id ? 1 : 0), 0);
  const tempo = (p: PezzoPasso) => tipi.get(p.id)?.tempo ?? 0, pop = (p: PezzoPasso) => tipi.get(p.id)?.pop ?? 0;
  const qui = new Set(prima.map((p) => `${p.id}:${p.row}:${p.col}`)), eQui = (p: PezzoPasso) => qui.has(`${p.id}:${p.row}:${p.col}`);
  const intorno = (p: PezzoPasso) => {
    const out: number[] = [];
    for (let i = 0; i < p.h; i++) { if (p.col > 0) out.push((p.row + i) * colonne + p.col - 1); if (p.col + p.w < colonne) out.push((p.row + i) * colonne + p.col + p.w); }
    for (let j = 0; j < p.w; j++) { if (p.row > 0) out.push((p.row - 1) * colonne + p.col + j); if (p.row + p.h < righe) out.push((p.row + p.h) * colonne + p.col + j); }
    return out;
  };
  const caselle = (p: PezzoPasso) => Array.from({ length: p.w * p.h }, (_, k) => (p.row + Math.floor(k / p.w)) * colonne + p.col + (k % p.w));

  // rete dei sentieri della soluzione
  const amb = dopo.find((p) => p.id === idAmbasciata), strade = new Set(dopo.filter((p) => p.id === idStrada).map((p) => p.row * colonne + p.col));
  const rete = new Set<number>(), coda = amb ? intorno(amb) : [];
  while (coda.length) { const k = coda.pop()!; if (!strade.has(k) || rete.has(k)) continue; rete.add(k); coda.push(...intorno({ id: "", row: Math.floor(k / colonne), col: k % colonne, w: 1, h: 1 })); }
  const collegato = (p: PezzoPasso) => !idStrada || !tipi.get(p.id)?.strada || intorno(p).some((k) => rete.has(k));

  // edifici nuovi lunghi: prima nei posti su strada (quelli che ci sono già possono stare staccati)
  const nuovi: PezzoPasso[] = [], fuori: PezzoPasso[] = [];
  for (const t of tipi.values()) {
    if (t.tempo < SUBITO) continue;
    const suoi = dopo.filter((p) => p.id === t.id), n = suoi.length - quanti(prima, t.id);
    if (n <= 0) continue;
    const scelti = suoi.map((p) => ({ p, k: (collegato(p) ? 0 : 2) + (eQui(p) ? 1 : 0) })).sort((a, b) => a.k - b.k).slice(0, n).map((x) => x.p);
    nuovi.push(...scelti);
    fuori.push(...scelti.filter((p) => !collegato(p)));
  }
  const caseNuove = nuovi.filter((p) => pop(p) > 0);
  if (!fuori.length && dopo.reduce((s, p) => s + pop(p), 0) - caseNuove.reduce((s, p) => s + pop(p), 0) >= 0) return null;

  // nel secondo passo: quelli di sola diplomazia da pochi secondi, se non sono già lì
  const rapidi = new Set(dopo.filter((p) => p.id !== idAmbasciata && p.id !== idStrada && pop(p) <= 0 && tempo(p) < SUBITO));
  const vecchie = [...tipi.values()].filter((t) => t.pop > 0).map((t) => ({ t, max: quanti(prima, t.id) - quanti(dopo, t.id) })).filter((x) => x.max > 0);
  const rnd = mulberry32(1);
  const base = new Uint8Array(righe * colonne);
  for (let r = 0; r < righe; r++) for (let c = 0; c < colonne; c++) base[r * colonne + c] = libera(r, c) ? 0 : 1;

  type Primo = { pezzi: PezzoPasso[]; provvisorie: PezzoPasso[]; costo: number };
  /** Un primo passo senza `rimandati`. `libero`: nessuno è vincolato al posto della soluzione, si dispone tutto da
   *  capo (Ambasciata a parte) con i nuovi su strada. */
  const disponi = (rimandati: ReadonlySet<PezzoPasso>, giro: number, libero: boolean): Primo | null => {
    const g = base.slice(), via = new Set(libero ? [] : rete), pezzi: PezzoPasso[] = [], provvisorie: PezzoPasso[] = [];
    const segna = (p: PezzoPasso) => { for (const k of caselle(p)) g[k] = 1; };
    const ci = (p: PezzoPasso) => p.row >= 0 && p.col >= 0 && p.row + p.h <= righe && p.col + p.w <= colonne && caselle(p).every((k) => !g[k]);
    let serve = 0, costo = 0;
    const suStrada = libero ? nuovi.filter((p) => !rimandati.has(p)) : fuori, altri: PezzoPasso[] = [];
    for (const p of dopo) {
      if (suStrada.includes(p) || rapidi.has(p) || rimandati.has(p)) continue;
      if (libero && p.id === idStrada) continue;
      if (libero && p.id !== idAmbasciata) { altri.push(p); continue; }
      pezzi.push(p); segna(p);
      serve -= caseNuove.includes(p) ? 0 : pop(p);
    }
    /** Il posto più chiuso fra quelli liberi (con un po' di caso dal secondo giro). */
    const chiuso = (p: PezzoPasso) => intorno(p).reduce((n, k) => n + (g[k] ? 1 : 0), 2 * (p.w + p.h) - intorno(p).length) + (giro ? rnd() * 4 : 0);
    for (const x of suStrada.map((p) => ({ p, k: p.w * p.h * (giro ? 0.5 + rnd() : 1) })).sort((a, b) => b.k - a.k)) {
      // sentieri più corti dalla rete a ogni casella libera
      const da = new Int32Array(righe * colonne).fill(-1), passi = new Int32Array(righe * colonne).fill(1e6), fila: number[] = [];
      for (const k of via) { passi[k] = 0; fila.push(k); }
      const accanto = (amb ? intorno(amb) : []).filter((k) => !g[k]);
      for (let i = 0, aggiunti = false; ; i++) {
        // prima le caselle accanto alla rete, insieme a quelle accanto all'Ambasciata
        if (!aggiunti && i >= via.size) { aggiunti = true; for (const k of accanto) if (passi[k]! > 1) { passi[k] = 1; fila.push(k); } }
        if (i >= fila.length) break;
        const k = fila[i]!, r = Math.floor(k / colonne), c = k % colonne;
        for (const v of [r > 0 ? k - colonne : -1, r + 1 < righe ? k + colonne : -1, c > 0 ? k - 1 : -1, c + 1 < colonne ? k + 1 : -1]) if (v >= 0 && !g[v] && passi[v]! > passi[k]! + 1) { passi[v] = passi[k]! + 1; da[v] = k; fila.push(v); }
      }
      let scelta: { p: PezzoPasso; sentiero: number[] } | null = null, voto = -Infinity;
      for (let row = 0; row + x.p.h <= righe; row++) for (let col = 0; col + x.p.w <= colonne; col++) {
        const p = { ...x.p, row, col };
        if (!ci(p)) continue;
        const sue = new Set(caselle(p));
        for (const k of intorno(p).sort((a, b) => passi[a]! - passi[b]!)) {
          if (passi[k]! >= 1e6) break;
          const sentiero: number[] = [];
          let q = k;
          while (q >= 0 && !via.has(q)) { sentiero.push(q); q = da[q]!; }
          if (sentiero.some((c) => sue.has(c))) continue;
          const v = chiuso(p) - 3 * sentiero.length;
          if (v > voto) { voto = v; scelta = { p, sentiero }; }
          break;
        }
      }
      if (!scelta) return null;
      segna(scelta.p); pezzi.push(scelta.p);
      if (!caseNuove.includes(x.p)) serve -= pop(x.p);
      for (const k of scelta.sentiero) { g[k] = 1; via.add(k); costo++; pezzi.push({ id: idStrada!, row: Math.floor(k / colonne), col: k % colonne, w: 1, h: 1 }); }
    }
    /** Il posto più chiuso dove sta `t`. */
    const posto = (t: { id: string; w: number; h: number }) => {
      let scelta: PezzoPasso | null = null, voto = -Infinity;
      for (let row = 0; row + t.h <= righe; row++) for (let col = 0; col + t.w <= colonne; col++) {
        const p = { id: t.id, row, col, w: t.w, h: t.h };
        if (!ci(p)) continue;
        const v = chiuso(p);
        if (v > voto) { voto = v; scelta = p; }
      }
      return scelta;
    };
    // (libero) quelli che ci sono già: al loro posto nella soluzione se è rimasto, se no dove capita
    const daSistemare = altri.filter((p) => { if (!ci(p)) return true; pezzi.push(p); segna(p); serve -= pop(p); return false; });
    for (const p of daSistemare.sort((a, b) => b.w * b.h - a.w * a.h)) {
      const q = posto(p);
      if (!q) return null;
      pezzi.push(q); segna(q); serve -= pop(q); costo++;
    }
    // case provvisorie: le vecchie dove sono già, poi le rapide (e le vecchie spostate) nei posti più chiusi
    const metti = (p: PezzoPasso) => { segna(p); provvisorie.push(p); serve -= pop(p); };
    const restano = vecchie.map((x) => ({ ...x }));
    for (const x of restano) for (const p of prima.filter((q) => q.id === x.t.id)) {
      const casa = { id: p.id, row: p.row, col: p.col, w: x.t.w, h: x.t.h };
      if (serve > 0 && x.max > 0 && ci(casa)) { metti(casa); x.max--; }
    }
    const possibili = [...restano, ...rapide.map((id) => tipi.get(id)).filter((t): t is TipoPasso => !!t && t.pop > 0).map((t) => ({ t, max: Infinity }))].sort((a, b) => b.t.pop - a.t.pop);
    for (const x of possibili) while (serve > 0 && x.max > 0) {
      const scelta = posto(x.t);
      if (!scelta) break;
      metti(scelta); x.max--; costo++;
    }
    if (serve > 0) return null;
    // le strade già costruite che servono anche alla fine non si demoliscono (rifarle costa): da parte dove c'è posto
    let daPosare = Math.min(quanti(prima, idStrada ?? ""), strade.size) - quanti(pezzi, idStrada ?? "");
    const giaStrade = new Set(prima.filter((p) => p.id === idStrada).map((p) => p.row * colonne + p.col));
    for (const va of [(k: number) => strade.has(k), (k: number) => giaStrade.has(k), () => true]) for (let k = 0; k < g.length && daPosare > 0; k++) if (!g[k] && va(k)) {
      g[k] = 1; daPosare--;
      pezzi.push({ id: idStrada!, row: Math.floor(k / colonne), col: k % colonne, w: 1, h: 1 });
    }
    return { pezzi, provvisorie, costo: costo + 5 * Math.max(0, daPosare) };
  };

  // si rimandano meno edifici possibile fra quelli che consumano popolazione, prima i più rapidi da costruire: nel
  // secondo passo si costruiscono già al loro posto, quindi solo se lì toccano la strada
  const rimandabili = nuovi.filter((p) => pop(p) <= 0 && !fuori.includes(p)).sort((a, b) => tempo(a) - tempo(b) || pop(a) - pop(b));
  const lungo = (l: readonly PezzoPasso[]) => Math.max(0, ...l.map(tempo));
  const cerca = (n: number, prove: number, libero: boolean) => {
    const via = new Set(rimandabili.slice(0, n));
    let migliore: Primo | null = null;
    for (let giro = 0; giro < prove; giro++) { const x = disponi(via, giro, libero); if (x && (!migliore || x.costo < migliore.costo)) migliore = x; }
    return migliore;
  };
  /** Prima la soluzione com'è; se non basta (e ci sono strade) la disposizione libera. */
  const primoPasso = (n: number, prove: number) => cerca(n, prove, false) ?? (idStrada ? cerca(n, prove, true) : null);
  let n = 0, trovato = primoPasso(0, PROVE);
  if (!trovato && rimandabili.length && primoPasso(rimandabili.length, PROVE_VELOCI)) {
    let no = 0;
    n = rimandabili.length;
    while (n - no > 1) { const m = (n + no) >> 1; if (primoPasso(m, PROVE_VELOCI)) n = m; else no = m; }
    trovato = primoPasso(n, PROVE);
  }
  if (trovato) {
    const dopoAttesa = rimandabili.slice(0, n), primi = nuovi.filter((p) => !dopoAttesa.includes(p));
    // si aspettano gli edifici da spostare e, se la popolazione nel frattempo viene da case provvisorie, le case
    const inPosto = new Set(trovato.pezzi.map((p) => `${p.id}:${p.row}:${p.col}`));
    const mossi = primi.filter((p) => !inPosto.has(`${p.id}:${p.row}:${p.col}`));
    const attesa = lungo([...fuori, ...mossi, ...(trovato.provvisorie.length || n ? caseNuove : [])]);
    return { attesa, totale: Math.max(lungo(primi), attesa + lungo(dopoAttesa)), subito: { pezzi: trovato.pezzi, provvisorie: trovato.provvisorie }, demoliti: 0, rimandati: n };
  }
  const attesa = lungo([...fuori, ...caseNuove]);
  return { attesa, totale: attesa + lungo(rimandabili), subito: null, demoliti: 0, rimandati: rimandabili.length };
}
