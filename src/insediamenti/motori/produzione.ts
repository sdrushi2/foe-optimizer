/**
 * Ottimizzatore della disposizione degli insediamenti (25/11/2026, nato per i Mughal).
 *
 * (28/11/2026) Generico: niente nomi di edifici qui dentro, i tipi arrivano con la richiesta.
 * `valutaOra` è la valuta dell'insediamento all'ora (Mughal: rupie). Gli esempi qui sotto sono
 * quelli dei Mughal.
 *
 * Regole (dall'utente, come la città principale):
 * - le strade (Sentiero 1×1, 200 rupie l'una) partono dai bordi dell'Ambasciata e ogni pezzo
 *   deve restare collegato all'Ambasciata attraverso altre strade;
 * - un edificio è collegato se almeno una sua casella tocca (di lato) una strada collegata;
 * - manifatture dei beni e diplomatici con popolazione: SEMPRE collegati;
 * - residenze: collegate producono rupie, staccate danno solo popolazione;
 * - produttori (27/11/2026: Chhatri, Baldacchino, Chahar bagh): producono rupie se collegati
 *   ma CONSUMANO popolazione; quanti metterne lo decide l'ottimizzatore (vedi `valuta`);
 * - Canale d'acqua e Vialetto: niente strada (non ancora usati qui);
 * - popolazione mai negativa; nessuna rotazione; l'Ambasciata si può spostare.
 * Obiettivo: più rupie dalle residenze collegate, meno strade. Le due cose si contraddicono,
 * quindi il risultato è un elenco di tentativi, il migliore per ogni numero di strade
 * (solo quelli che producono più di tutti i tentativi con meno strade).
 *
 * Ricerca (niente schemi di partenza, a differenza del Planner della città):
 * 1. tutte le posizioni dell'Ambasciata (metà se l'area è simmetrica: la disposizione
 *    riflessa vale uguale, e senza rotazioni un w×h riflesso resta w×h);
 * 2. per ogni posizione le strade crescono una casella alla volta (la migliore fra quelle
 *    di bordo) e per ogni numero di strade una ricerca locale sposta pezzi di strada
 *    (ricottura simulata) tenendo la rete collegata;
 * 3. ogni rete si valuta mettendo prima le manifatture (che devono toccare la strada) e poi
 *    le residenze collegate (scelta golosa pesata sulle sovrapposizioni), infine le
 *    residenze staccate che servono alla popolazione.
 * (30/11/2026) Senza strade (Polinesia, `senzaStrade`): ogni edificio conta come collegato e
 * c'è una sola "rete", vuota. Stesse fasi (manifatture, poi residenze e produttori golosi, poi
 * popolazione), ma la ricerca invece di spostare strade rifà il riempimento goloso con un
 * piccolo disturbo casuale (`rumore`) sulle posizioni delle manifatture e sulla scelta delle
 * residenze: la migliore disposizione trovata resta, una sola (0 strade).
 * Modulo puro (nessun React): gira nel worker e nel banco di prova (node).
 */

export interface TipoOttimizzatore {
  id: string;
  /** Larghezza (colonne) e altezza (righe) in caselle: fisse, niente rotazioni. */
  w: number;
  h: number;
  /** Popolazione data (>0) o richiesta (<0). */
  pop: number;
  /** Valuta dell'insediamento all'ora se collegato (Mughal: rupie); 0 per chi non ne produce. */
  valutaOra: number;
}

export interface RichiestaOttimizzatore {
  righe: number;
  colonne: number;
  /** righe×colonne, 1 = casella utilizzabile (blocco sbloccato, niente ostacolo). */
  libere: Uint8Array | number[];
  ambasciata: { w: number; h: number };
  /** Edifici nel numero scelto dall'utente: manifatture e diplomatici con popolazione (sempre
   *  collegati); `senzaStrada` per Canale d'acqua e Vialetto (dove resta posto). */
  fisse: Array<{ tipo: TipoOttimizzatore; quante: number; senzaStrada?: boolean }>;
  /** Residenze sbloccate da usare. */
  residenze: TipoOttimizzatore[];
  /** (27/11/2026) Produttori sbloccati (rupie se collegati, popolazione negativa): il loro
   *  numero lo sceglie l'ottimizzatore, insieme alle residenze. */
  produttori?: TipoOttimizzatore[];
  /** (07/12/2026, utente) Lucchetto della legenda: residenze e produttori da mettere almeno in
   *  questo numero (le copie in città; collegate se si può, altrimenti staccate). */
  minimi?: Record<string, number>;
  /** (07/12/2026) Al massimo questo numero (lucchetto senza la casella: né tolti né nuovi). */
  massimi?: Record<string, number>;
  /** Tempo massimo (ms); il banco di prova lo usa, il worker anche. */
  tempoMs: number;
  seme?: number;
  /** Solo queste posizioni dell'Ambasciata (per dividere il lavoro fra i worker). */
  posizioni?: Array<{ row: number; col: number }>;
  /** (28/11/2026) "Blocca l'Ambasciata" acceso: l'Ambasciata resta qui (spostarla nel gioco è
   *  un'operazione lunga e complessa). Senza `posizioni` si cerca solo da questa. */
  ambasciataFissa?: { row: number; col: number };
  /** Strade massime da provare. (28/11/2026) Il planner ci mette le strade già costruite più
   *  quelle che le rupie permettono di comprare: i tentativi oltre non si registrano. */
  maxStrade?: number;
  /** Strade già costruite: non si eliminano mai, quindi in un tentativo che ne usa meno quelle
   *  in più vanno parcheggiate in caselle vuote (se non ci stanno, il tentativo non vale). */
  stradeEsistenti?: number;
  /** (28/11/2026) Dove sono adesso le strade: quelle in più si parcheggiano prima lì (ferme, niente
   *  lavoro), poi nelle altre caselle vuote. */
  stradeOra?: Array<{ row: number; col: number }>;
  /** (02/12/2026, utente) Edifici sulla mappa adesso (strade escluse): il riempimento preferisce
   *  i loro posti a parità di resa e ogni soluzione rimette al posto di prima gli edifici della
   *  stessa misura scambiati (`rimettiAlPosto`): meno lavori, stesse rupie. */
  edificiOra?: Array<{ id: string; row: number; col: number }>;
  /** (07/12/2026, utente) Dove è adesso l'Ambasciata: se la soluzione la sposta e al suo posto mette
   *  un edificio della stessa misura, i due si rimettono com'erano (`rimettiAmbasciata`). */
  ambasciataOra?: { row: number; col: number };
  /** (30/11/2026) Insediamento senza strade (Polinesia): tutti collegati, nessuna rete da cercare. */
  senzaStrade?: boolean;
  /** (08/12/2026, utente) Senza strade: i lavori di ogni soluzione si contano rispetto a questa mappa
   *  (quella del gioco, come la colonna Lavori); senza, rispetto a `edificiOra` e `ambasciataOra`. */
  rifLavori?: { edifici: Array<{ id: string; row: number; col: number }>; ambasciata?: { row: number; col: number } };
  /** Ripresa dalla pausa (26/11/2026): reti dei tentativi già trovati, da cui la ricerca riparte. */
  partenze?: Array<{ ambasciata: { row: number; col: number }; strade: Array<{ row: number; col: number }> }>;
}

interface EdificioPiazzato {
  id: string;
  row: number;
  col: number;
  w: number;
  h: number;
  collegato: boolean;
}

export interface Tentativo {
  strade: number;
  /** Valuta all'ora delle residenze e dei produttori collegati. */
  valutaOra: number;
  ambasciata: { row: number; col: number };
  celleStrada: Array<{ row: number; col: number }>;
  edifici: EdificioPiazzato[];
  /** Popolazione data − richiesta. */
  popolazione: number;
  /** Residenze e produttori collegati per tipo. */
  collegate: Record<string, number>;
  /** Strade già costruite in più, parcheggiate in caselle vuote (non collegano niente). */
  parcheggiate: Array<{ row: number; col: number }>;
  /** (08/12/2026, utente) Senza strade: lavori rispetto a `rifLavori` (nuovi, spostati, tolti,
   *  Ambasciata spostata compresa). C'è un tentativo per numero di lavori. */
  lavori?: number;
}

// ── utilità ────────────────────────────────────────────────────────────────

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Posizioni valide dell'Ambasciata, ridotte a metà (o a un quarto) se l'area è simmetrica. */
export function posizioniAmbasciata(req: Pick<RichiestaOttimizzatore, "righe" | "colonne" | "libere" | "ambasciata" | "edificiOra" | "stradeOra">): Array<{ row: number; col: number }> {
  const { righe: R, colonne: C, libere: L, ambasciata: A } = req;
  // (20/12/2026) con una città sulla mappa le posizioni gemelle non si equivalgono (gli edifici e le
  // strade di adesso danno lavori diversi): niente riduzione per simmetria
  const conCitta = !!(req.edificiOra?.length || req.stradeOra?.length);
  const ok = (r: number, c: number) => {
    for (let i = 0; i < A.h; i++) for (let j = 0; j < A.w; j++) if (!L[(r + i) * C + c + j]) return false;
    return true;
  };
  // simmetrie dell'area utilizzabile
  let simV = !conCitta, simO = !conCitta; // V: sopra/sotto, O: destra/sinistra
  for (let r = 0; r < R && (simV || simO); r++) for (let c = 0; c < C; c++) {
    if (L[r * C + c] !== L[(R - 1 - r) * C + c]) simV = false;
    if (L[r * C + c] !== L[r * C + (C - 1 - c)]) simO = false;
  }
  const visti = new Set<string>();
  const out: Array<{ row: number; col: number }> = [];
  for (let r = 0; r + A.h <= R; r++) for (let c = 0; c + A.w <= C; c++) {
    if (!ok(r, c)) continue;
    const gemelle = [[r, c]];
    if (simV) gemelle.push([R - A.h - r, c]);
    if (simO) gemelle.push([r, C - A.w - c]);
    if (simV && simO) gemelle.push([R - A.h - r, C - A.w - c]);
    if (gemelle.some(([a, b]) => visti.has(a + ":" + b))) continue;
    visti.add(r + ":" + c);
    out.push({ row: r, col: c });
  }
  return out;
}

// ── valutazione di una rete di strade ──────────────────────────────────────

interface Valutazione {
  valido: boolean;
  valutaOra: number;
  /** Per orientare la ricerca quando non è ancora valida (manifatture non collegabili). */
  bordo: number;
  edifici?: EdificioPiazzato[];
  popolazione?: number;
  /** Produttori messi (collegati) nel riempimento goloso. */
  produttori?: number;
  /** Valuta che darebbero gli edifici rimasti staccati, se collegati. */
  staccata?: number;
}

/** Somme su rettangoli in O(1) (tabella delle somme cumulative, (R+1)×(C+1)). */
class Somme {
  readonly t: Int32Array; private C1: number;
  constructor(R: number, C: number) { this.C1 = C + 1; this.t = new Int32Array((R + 1) * (C + 1)); }
  /** Ricalcola da una griglia R×C. */
  carica(g: Uint8Array, R: number, C: number) {
    const t = this.t, C1 = this.C1;
    for (let r = 0; r < R; r++) {
      let riga = 0;
      for (let c = 0; c < C; c++) { riga += g[r * C + c]!; t[(r + 1) * C1 + c + 1] = t[r * C1 + c + 1]! + riga; }
    }
  }
  /** Somma nel rettangolo [r, r+h) × [c, c+w) (deve stare nella griglia). */
  somma(r: number, c: number, w: number, h: number) {
    const t = this.t, C1 = this.C1;
    return t[(r + h) * C1 + c + w]! - t[r * C1 + c + w]! - t[(r + h) * C1 + c]! + t[r * C1 + c]!;
  }
}

class Valutatore {
  readonly R: number; readonly C: number; readonly N: number;
  private base: Uint8Array;          // 1 = occupata (non utilizzabile o Ambasciata)
  private occ: Uint8Array;
  private adj: Uint8Array;
  /** (28/11/2026) somme cumulative di occ e adj: libero/tocca/coperte in O(1) invece che per casella */
  private sOcc: Somme; private sAdj: Somme;
  /** Candidati del riempimento goloso: per tipo, indice del candidato con l'angolo in quella
   *  casella (−1 se nessuno) e somme cumulative degli angoli, per contare le sovrapposizioni. */
  private angolo: Int32Array[]; private angoli: Uint8Array; private sAngoli: Somme[];
  private req: RichiestaOttimizzatore; private amb: { row: number; col: number };
  /** Residenze poi produttori: i candidati collegati del riempimento goloso. */
  private tipi: TipoOttimizzatore[]; private nRes: number;
  /** (07/12/2026) minimo e massimo per tipo (indici di `tipi`) e quanti ne sono messi. */
  private minT: Int32Array; private maxT: Int32Array; private conto: Int32Array;
  /** (30/11/2026, senza strade) seme del disturbo del riempimento goloso; 0 = nessun disturbo.
   *  Lo stesso seme dà sempre la stessa disposizione (anche nella bisezione dei produttori). */
  seme = 0;
  /** (23/12/2026) Con le strade il disturbo dipende da tipo e casella (tabella del seme), non
   *  dall'ordine dei candidati: spostando una strada il resto della disposizione resta uguale. */
  private tabella: Float32Array; private semeTabella = 0;
  /** (08/12/2026, utente) quanto vale tenere un edificio al posto di adesso: 1,005 = solo a parità;
   *  di più nei giri "prudenti" (senza strade), per trovare disposizioni con pochi lavori. */
  pesoOra = 1.005;
  /** (02/12/2026) caselle degli edifici di adesso (`edificiOra`), per tipo: 1 dove ce n'è uno con
   *  l'angolo lì. (20/12/2026: prima un Set di stringhe "id:casella" costruite a ogni candidato) */
  private ora: Map<string, Uint8Array>;
  constructor(req: RichiestaOttimizzatore, amb: { row: number; col: number }) {
    this.req = req; this.amb = amb;
    this.ora = new Map();
    for (const e of req.edificiOra ?? []) {
      let m = this.ora.get(e.id);
      if (!m) this.ora.set(e.id, (m = new Uint8Array(req.righe * req.colonne)));
      if (e.row >= 0 && e.col >= 0 && e.row < req.righe && e.col < req.colonne) m[e.row * req.colonne + e.col] = 1;
    }
    this.tipi = [...req.residenze, ...(req.produttori ?? [])]; this.nRes = req.residenze.length;
    this.minT = Int32Array.from(this.tipi, (t) => req.minimi?.[t.id] ?? 0);
    this.maxT = Int32Array.from(this.tipi, (t) => req.massimi?.[t.id] ?? 1e9);
    this.conto = new Int32Array(this.tipi.length);
    this.R = req.righe; this.C = req.colonne; this.N = this.R * this.C;
    this.base = new Uint8Array(this.N);
    for (let i = 0; i < this.N; i++) this.base[i] = req.libere[i] ? 0 : 1;
    for (let i = 0; i < req.ambasciata.h; i++) for (let j = 0; j < req.ambasciata.w; j++) this.base[(amb.row + i) * this.C + amb.col + j] = 1;
    this.tabella = new Float32Array(req.senzaStrade ? 0 : this.N * (req.fisse.length + this.tipi.length));
    this.occ = new Uint8Array(this.N);
    this.adj = new Uint8Array(this.N);
    this.sOcc = new Somme(this.R, this.C); this.sAdj = new Somme(this.R, this.C);
    this.angolo = this.tipi.map(() => new Int32Array(this.N));
    this.angoli = new Uint8Array(this.N);
    this.sAngoli = this.tipi.map(() => new Somme(this.R, this.C));
  }
  libera(i: number) { return this.base[i] === 0; }
  /** Caselle rimaste vuote dopo l'ultima valutazione. */
  vuote(): number[] { const out: number[] = []; for (let i = 0; i < this.N; i++) if (!this.occ[i]) out.push(i); return out; }
  /** Casella dell'Ambasciata? */
  ambasciata(i: number) {
    const r = Math.floor(i / this.C), c = i % this.C;
    return r >= this.amb.row && r < this.amb.row + this.req.ambasciata.h && c >= this.amb.col && c < this.amb.col + this.req.ambasciata.w;
  }

  private libero(r: number, c: number, w: number, h: number) {
    if (r < 0 || c < 0 || r + h > this.R || c + w > this.C) return false;
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (this.occ[(r + i) * this.C + c + j]) return false;
    return true;
  }
  private occupa(r: number, c: number, w: number, h: number) {
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) this.occ[(r + i) * this.C + c + j] = 1;
  }

  /** Valuta una rete. Con i produttori la popolazione può non bastare: allora si cerca (per
   *  bisezione) il numero massimo di produttori con cui il risultato è valido; i posti lasciati
   *  liberi vanno alle residenze, collegate o staccate. */
  valuta(strade: Int32Array | number[], completa: boolean): Valutazione {
    const tutto = this.prova(strade, completa, Infinity);
    const messi = tutto.produttori ?? 0;
    if (tutto.valido || messi === 0) return tutto;
    let lo = 0, hi = messi - 1, migliore = -1, ultima = -1, ris: Valutazione | null = null;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      const v = this.prova(strade, false, m);
      ultima = m;
      if (v.valido) { migliore = m; ris = v; lo = m + 1; } else hi = m - 1;
    }
    if (migliore < 0) return this.prova(strade, completa, 0);
    // completa, o stato interno (caselle vuote) da allineare all'ultima prova
    return completa || ultima !== migliore ? this.prova(strade, completa, migliore) : ris!;
  }

  /** `staccate`: (07/12/2026) copie col lucchetto da mettere staccate prima del riempimento (seconda
   *  prova, quando dopo il riempimento non c'è più posto per loro). */
  private prova(strade: Int32Array | number[], completa: boolean, limite: number, staccate?: Int32Array): Valutazione {
    const { R, C } = this;
    const occ = this.occ, adj = this.adj, sOcc = this.sOcc, sAdj = this.sAdj;
    occ.set(this.base);
    for (const s of strade) occ[s] = 1;
    adj.fill(0);
    let bordo = 0;
    for (const s of strade) {
      const r = Math.floor(s / C), c = s % C;
      if (r > 0 && !occ[s - C] && !adj[s - C]) { adj[s - C] = 1; bordo++; }
      if (r < R - 1 && !occ[s + C] && !adj[s + C]) { adj[s + C] = 1; bordo++; }
      if (c > 0 && !occ[s - 1] && !adj[s - 1]) { adj[s - 1] = 1; bordo++; }
      if (c < C - 1 && !occ[s + 1] && !adj[s + 1]) { adj[s + 1] = 1; bordo++; }
    }
    // senza strade: ogni casella libera è "accanto alla strada" (tutti collegati)
    if (this.req.senzaStrade) for (let i = 0; i < this.N; i++) adj[i] = occ[i] ? 0 : 1;
    // disturbo (senza strade): stessa sequenza a ogni prova con lo stesso seme
    const rnd = this.seme && this.req.senzaStrade ? mulberry32(this.seme) : null;
    const tab = this.seme && !this.req.senzaStrade ? this.tabella : null;
    if (tab && this.semeTabella !== this.seme) {
      const caso = mulberry32(this.seme);
      for (let i = 0; i < tab.length; i++) tab[i] = caso();
      this.semeTabella = this.seme;
    }
    sAdj.carica(adj, R, C);
    sOcc.carica(occ, R, C);
    const edifici: EdificioPiazzato[] = [];
    let pop = 0;
    // 1. manifatture: la posizione che copre meno caselle di bordo strada (lascia il bordo
    //    alle residenze) e, a parità, tocca più bordi della mappa/Ambasciata/strade
    for (let f = 0; f < this.req.fisse.length; f++) {
      const { tipo, quante, senzaStrada } = this.req.fisse[f]!;
      if (senzaStrada) continue;
      const oraT = this.ora.get(tipo.id), bonusOra = 3 + (this.pesoOra - 1.005) * 200;
      // (20/12/2026) il punteggio più basso possibile per un numero di caselle coperte: senza disturbo,
      // un posto che anche così non batte il migliore si salta senza contare i contatti
      const ampiezza = tab ? tipo.w + tipo.h : 0;
      const sconto = 2 * (tipo.w + tipo.h) + (oraT ? bonusOra : 0) + ampiezza;
      for (let k = 0; k < quante; k++) {
        let best = -1, bestScore = Infinity;
        for (let r = 0; r + tipo.h <= R; r++) for (let c = 0; c + tipo.w <= C; c++) {
          if (sOcc.somma(r, c, tipo.w, tipo.h)) continue;
          const coperte = sAdj.somma(r, c, tipo.w, tipo.h);
          if (!coperte) continue;   // non tocca la strada
          if (!rnd && coperte * 10 - sconto >= bestScore) continue;
          let contatto = 0;
          for (let i = 0; i < tipo.h; i++) {
            if (c === 0 || occ[(r + i) * C + c - 1]) contatto++;
            if (c + tipo.w === C || occ[(r + i) * C + c + tipo.w]) contatto++;
          }
          for (let j = 0; j < tipo.w; j++) {
            if (r === 0 || occ[(r - 1) * C + c + j]) contatto++;
            if (r + tipo.h === R || occ[(r + tipo.h) * C + c + j]) contatto++;
          }
          // (02/12/2026) a parità (meno di una casella coperta) vince il posto di adesso
          const score = coperte * 10 - contatto - (rnd ? rnd() * (tipo.w + tipo.h) : tab ? tab[f * this.N + r * C + c]! * ampiezza : 0) - (oraT && oraT[r * C + c] ? bonusOra : 0);
          if (score < bestScore) { bestScore = score; best = r * C + c; }
        }
        if (best < 0) return { valido: false, valutaOra: 0, bordo };
        const r = Math.floor(best / C), c = best % C;
        this.occupa(r, c, tipo.w, tipo.h);
        sOcc.carica(occ, R, C);
        pop += tipo.pop;
        if (completa) edifici.push({ id: tipo.id, row: r, col: c, w: tipo.w, h: tipo.h, collegato: true });
      }
    }
    // 2. residenze e produttori collegati: insieme indipendente pesato, scelta golosa
    //    valore/(1+sovrapposizioni); al massimo `limite` produttori.
    //    (28/11/2026) Le sovrapposizioni si contano con le somme cumulative degli angoli dei
    //    candidati di ogni tipo (due rettangoli si toccano se l'angolo dell'altro cade in una
    //    finestra): stesso risultato del conteggio casella per casella, molto più veloce.
    const res = this.tipi, T = res.length;
    const conto = this.conto, minT = this.minT, maxT = this.maxT;
    conto.fill(0);
    let nProd = 0;
    // 1b. (07/12/2026) copie col lucchetto che lungo la strada non ci stanno: staccate, nei posti che
    //     toccano meno bordo strada (lo lasciano al riempimento)
    if (staccate) for (let t = 0; t < T; t++) {
      const tp = res[t]!;
      for (let k = 0; k < staccate[t]!; k++) {
        let posto = -1, postoAdj = Infinity;
        for (let r = 0; r + tp.h <= R && postoAdj > 0; r++) for (let c = 0; c + tp.w <= C; c++) {
          if (sOcc.somma(r, c, tp.w, tp.h)) continue;
          const a = sAdj.somma(r, c, tp.w, tp.h);
          if (a < postoAdj) { postoAdj = a; posto = r * C + c; if (a === 0) break; }
        }
        if (posto < 0) return { valido: false, valutaOra: 0, bordo, produttori: 0 };
        const r = Math.floor(posto / C), c = posto % C;
        this.occupa(r, c, tp.w, tp.h);
        sOcc.carica(occ, R, C);
        pop += tp.pop; conto[t]!++;
        if (t >= this.nRes) nProd++;
        if (completa) edifici.push({ id: tp.id, row: r, col: c, w: tp.w, h: tp.h, collegato: false });
      }
    }
    const cT: number[] = [], cR: number[] = [], cC: number[] = [];
    for (let t = 0; t < T; t++) {
      const tp = res[t]!, ang = this.angolo[t]!, angoli = this.angoli;
      ang.fill(-1); angoli.fill(0);
      for (let r = 0; r + tp.h <= R; r++) for (let c = 0; c + tp.w <= C; c++) {
        if (sOcc.somma(r, c, tp.w, tp.h) || !sAdj.somma(r, c, tp.w, tp.h)) continue;
        ang[r * C + c] = cT.length; angoli[r * C + c] = 1;
        cT.push(t); cR.push(r); cC.push(c);
      }
      this.sAngoli[t]!.carica(angoli, R, C);
    }
    const nC = cT.length;
    // un rettangolo di tipo t in (r, c) si sovrappone ai candidati di tipo u con l'angolo nella
    // finestra [r − h_u + 1, r + h_t − 1] × [c − w_u + 1, c + w_t − 1] (dentro la mappa)
    const grado = new Int32Array(nC);
    for (let a = 0; a < nC; a++) {
      const tp = res[cT[a]!]!, r = cR[a]!, c = cC[a]!;
      let n = -1;   // sé stesso
      for (let u = 0; u < T; u++) {
        const tu = res[u]!;
        const r0 = r - tu.h + 1 > 0 ? r - tu.h + 1 : 0, c0 = c - tu.w + 1 > 0 ? c - tu.w + 1 : 0;
        const r1 = Math.min(R - tu.h, r + tp.h - 1), c1 = Math.min(C - tu.w, c + tp.w - 1);
        if (r1 >= r0 && c1 >= c0) n += this.sAngoli[u]!.somma(r0, c0, c1 - c0 + 1, r1 - r0 + 1);
      }
      grado[a] = n;
    }
    const disturbo = new Float64Array(nC).fill(1);
    if (rnd) for (let a = 0; a < nC; a++) disturbo[a] = 0.85 + rnd() * 0.3;
    else if (tab) for (let a = 0; a < nC; a++) disturbo[a] = 0.85 + tab[(this.req.fisse.length + cT[a]!) * this.N + cR[a]! * C + cC[a]!]! * 0.3;
    // (02/12/2026) spinta minima (+0,5%) per i posti di adesso: decide solo i casi quasi alla pari
    if (this.ora.size) for (let a = 0; a < nC; a++) { const m = this.ora.get(res[cT[a]!]!.id); if (m && m[cR[a]! * C + cC[a]!]) disturbo[a] *= this.pesoOra; }
    const vivo = new Uint8Array(nC).fill(1);
    const morti: number[] = [];
    let rupie = 0;
    for (;;) {
      // (07/12/2026) prima le copie col lucchetto che mancano (collegate), poi il resto fino ai massimi
      let best = -1, bestS = -Infinity, bestM = -1, bestMS = -Infinity;
      for (let a = 0; a < nC; a++) {
        if (!vivo[a]) continue;
        const t = cT[a]!;
        if (conto[t]! >= maxT[t]!) continue;
        const manca = conto[t]! < minT[t]!;
        if (!manca && nProd >= limite && t >= this.nRes) continue;
        const s = res[t]!.valutaOra * disturbo[a]! / (1 + grado[a]! * 0.5) - a * 1e-9;
        if (manca && s > bestMS) { bestMS = s; bestM = a; }
        if (s > bestS) { bestS = s; best = a; }
      }
      if (bestM >= 0) best = bestM;
      if (best < 0) break;
      const tp = res[cT[best]!]!, kr = cR[best]!, kc = cC[best]!;
      this.occupa(kr, kc, tp.w, tp.h);
      rupie += tp.valutaOra; pop += tp.pop;
      conto[cT[best]!]!++;
      if (cT[best]! >= this.nRes) nProd++;
      if (completa) edifici.push({ id: tp.id, row: kr, col: kc, w: tp.w, h: tp.h, collegato: true });
      // togli i candidati sovrapposti (lui compreso) e aggiorna i gradi dei loro vicini (stesse
      // finestre del grado; ogni coppia si visita una volta sola, come casella per casella)
      morti.length = 0;
      for (let u = 0; u < T; u++) {
        const tu = res[u]!, ang = this.angolo[u]!;
        const r0 = kr - tu.h + 1 > 0 ? kr - tu.h + 1 : 0, c0 = kc - tu.w + 1 > 0 ? kc - tu.w + 1 : 0;
        const r1 = Math.min(R - tu.h, kr + tp.h - 1), c1 = Math.min(C - tu.w, kc + tp.w - 1);
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
          const b = ang[r * C + c]!;
          if (b >= 0 && vivo[b]) { vivo[b] = 0; morti.push(b); }
        }
      }
      for (const m of morti) {
        const tm = res[cT[m]!]!, mr = cR[m]!, mc = cC[m]!;
        for (let u = 0; u < T; u++) {
          const tu = res[u]!, ang = this.angolo[u]!;
          const r0 = mr - tu.h + 1 > 0 ? mr - tu.h + 1 : 0, c0 = mc - tu.w + 1 > 0 ? mc - tu.w + 1 : 0;
          const r1 = Math.min(R - tu.h, mr + tm.h - 1), c1 = Math.min(C - tu.w, mc + tm.w - 1);
          for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
            const b = ang[r * C + c]!;
            if (b >= 0 && vivo[b]) grado[b]!--;
          }
        }
      }
    }
    // 3. edifici senza strada (Canale, Vialetto): nel primo posto libero lontano dalla strada
    for (const { tipo, quante, senzaStrada } of this.req.fisse) {
      if (!senzaStrada) continue;
      for (let k = 0; k < quante; k++) {
        let posto = -1, postoAdj = Infinity;
        for (let r = 0; r + tipo.h <= R && postoAdj > 0; r++) for (let c = 0; c + tipo.w <= C; c++) {
          if (!this.libero(r, c, tipo.w, tipo.h)) continue;
          const a = sAdj.somma(r, c, tipo.w, tipo.h);
          if (a < postoAdj) { postoAdj = a; posto = r * C + c; if (a === 0) break; }
        }
        if (posto < 0) return { valido: false, valutaOra: 0, bordo, produttori: nProd };
        const r = Math.floor(posto / C), c = posto % C;
        this.occupa(r, c, tipo.w, tipo.h);
        pop += tipo.pop;
        if (completa) edifici.push({ id: tipo.id, row: r, col: c, w: tipo.w, h: tipo.h, collegato: false });
      }
    }
    // 3b. (07/12/2026) copie col lucchetto che non hanno trovato posto lungo la strada: staccate
    const collegate = conto.slice();
    for (let t = 0; t < T; t++) {
      const tp = res[t]!;
      for (let r = 0; r + tp.h <= R && conto[t]! < minT[t]!; r++) for (let c = 0; c + tp.w <= C && conto[t]! < minT[t]!; c++) {
        if (!this.libero(r, c, tp.w, tp.h)) continue;
        this.occupa(r, c, tp.w, tp.h);
        pop += tp.pop; conto[t]!++;
        if (completa) edifici.push({ id: tp.id, row: r, col: c, w: tp.w, h: tp.h, collegato: false });
      }
      if (conto[t]! < minT[t]!) {
        // senza posto: si riprova mettendo prima, staccate, le copie che lungo la strada non ci stavano
        if (staccate) return { valido: false, valutaOra: rupie, bordo, produttori: nProd };
        return this.prova(strade, completa, limite, Int32Array.from(minT, (m, u) => Math.max(0, m - collegate[u]!)));
      }
    }
    // 4. popolazione: residenze staccate dove c'è posto (quella con più pop per casella)
    // solo quante ne servono: se la popolazione basta, il buco resta vuoto (richiesta utente)
    let staccata = 0;
    for (let t = 0; t < T; t++) staccata += (conto[t]! - collegate[t]!) * res[t]!.valutaOra;
    if (pop < 0) {
      const ordinate = res.slice(0, this.nRes).map((tp, t) => ({ tp, t })).sort((a, b) => b.tp.pop / (b.tp.w * b.tp.h) - a.tp.pop / (a.tp.w * a.tp.h));
      for (const { tp, t } of ordinate) {
        for (let r = 0; r + tp.h <= R && pop < 0 && conto[t]! < maxT[t]!; r++) for (let c = 0; c + tp.w <= C && pop < 0 && conto[t]! < maxT[t]!; c++) {
          if (!this.libero(r, c, tp.w, tp.h)) continue;
          this.occupa(r, c, tp.w, tp.h);
          pop += tp.pop; conto[t]!++; staccata += tp.valutaOra;
          if (completa) edifici.push({ id: tp.id, row: r, col: c, w: tp.w, h: tp.h, collegato: false });
        }
      }
    }
    if (pop < 0) return { valido: false, valutaOra: rupie, bordo, produttori: nProd };
    return { valido: true, valutaOra: rupie, bordo, edifici: completa ? edifici : undefined, popolazione: pop, produttori: nProd, staccata };
  }
}

// ── ricerca per una posizione dell'Ambasciata ──────────────────────────────

class Rete {
  readonly C: number; readonly R: number;
  strade: number[] = [];
  isStrada: Uint8Array;
  private v: Valutatore;
  /** (28/11/2026) vicini precalcolati (4 per casella, −1 fuori mappa), caselle attaccate
   *  all'Ambasciata, strade vicine per casella e un segno a generazioni per la visita: niente
   *  array creati a ogni mossa. */
  private vic: Int32Array; private suAmb: Uint8Array; private nStrade: Uint8Array;
  private visto: Int32Array; private gen = 0; private coda: Int32Array;
  constructor(v: Valutatore) {
    this.v = v; this.R = v.R; this.C = v.C;
    const N = v.N, C = this.C;
    this.isStrada = new Uint8Array(N);
    this.vic = new Int32Array(N * 4).fill(-1);
    this.suAmb = new Uint8Array(N);
    this.nStrade = new Uint8Array(N);
    this.visto = new Int32Array(N);
    this.coda = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      const r = Math.floor(i / C), c = i % C;
      if (r > 0) this.vic[i * 4] = i - C;
      if (r < this.R - 1) this.vic[i * 4 + 1] = i + C;
      if (c > 0) this.vic[i * 4 + 2] = i - 1;
      if (c < C - 1) this.vic[i * 4 + 3] = i + 1;
      for (let d = 0; d < 4; d++) { const n = this.vic[i * 4 + d]!; if (n >= 0 && v.ambasciata(n)) this.suAmb[i] = 1; }
    }
  }
  clona(): number[] { return this.strade.slice(); }
  imposta(s: number[]) {
    for (const x of this.strade) this.segna(x, 0);
    this.strade = s.slice();
    for (const x of s) this.segna(x, 1);
  }
  private segna(i: number, si: 0 | 1) {
    this.isStrada[i] = si;
    for (let d = 0; d < 4; d++) { const n = this.vic[i * 4 + d]!; if (n >= 0) this.nStrade[n] += si ? 1 : -1; }
  }
  /** Caselle libere dove si può aggiungere una strada (attaccate a una strada o all'Ambasciata). */
  frontiera(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.v.N; i++) {
      if (this.isStrada[i] || !this.v.libera(i)) continue;
      if (this.nStrade[i] || this.suAmb[i]) out.push(i);
    }
    return out;
  }
  /** Tutte le strade restano collegate all'Ambasciata senza `tolta`? */
  collegataSenza(tolta: number): boolean {
    const g = ++this.gen, visto = this.visto, coda = this.coda;
    let n = 0, fine = 0;
    for (const s of this.strade) if (s !== tolta && this.suAmb[s]) { visto[s] = g; coda[fine++] = s; n++; }
    while (fine) {
      const x = coda[--fine]!;
      for (let d = 0; d < 4; d++) {
        const y = this.vic[x * 4 + d]!;
        if (y >= 0 && y !== tolta && this.isStrada[y] && visto[y] !== g) { visto[y] = g; n++; coda[fine++] = y; }
      }
    }
    return n === this.strade.length - 1;
  }
  aggiungi(i: number) { this.strade.push(i); this.segna(i, 1); }
  togli(i: number) { this.strade.splice(this.strade.indexOf(i), 1); this.segna(i, 0); }
}

const punteggio = (v: Valutazione) => (v.valido ? v.valutaOra : -1e6 + v.bordo);

/** Migliore rete trovata per ogni numero di strade (solo le caselle: il resto si ricalcola). */
/** (02/12/2026, utente) Rimette al posto di adesso gli edifici della stessa misura che il
 *  riempimento ha scambiato (es. un Baldacchino e uno Shanti 3×3 invertiti): due lavori inutili.
 *  Si scambiano solo edifici con lo stesso stato di collegamento, quindi valuta e popolazione
 *  restano identiche. Si ripete finché serve (giri a tre o più edifici). */
function rimettiAlPosto(edifici: EdificioPiazzato[], ora: Array<{ id: string; row: number; col: number }> | undefined): void {
  if (!ora?.length) return;
  const qui = new Map(ora.map((o) => [o.row + ":" + o.col, o.id]));
  const giusto = (e: EdificioPiazzato) => qui.get(e.row + ":" + e.col) === e.id;
  for (let giro = 0, cambiato = true; cambiato && giro < 50; giro++) {
    cambiato = false;
    for (const a of edifici) {
      if (giusto(a)) continue;
      const voluto = qui.get(a.row + ":" + a.col);
      if (!voluto) continue;
      const b = edifici.find((x) => x !== a && x.id === voluto && x.w === a.w && x.h === a.h && x.collegato === a.collegato && !giusto(x));
      if (!b) continue;
      [a.row, b.row] = [b.row, a.row];
      [a.col, b.col] = [b.col, a.col];
      cambiato = true;
    }
  }
}

/** (07/12/2026, utente) L'Ambasciata spostata per mettere al suo posto un edificio della stessa misura
 *  (Polinesia: Area di cottura e Ambasciata, 4×3) è un lavoro in più per niente: si scambiano di
 *  nuovo. Con le strade solo se l'edificio è collegato e la rete resta tutta attaccata all'Ambasciata
 *  nel posto di prima (così chi era collegato lo resta, e l'edificio lo è dove stava l'Ambasciata).
 *  Restituisce la posizione dell'Ambasciata (quella di prima se lo scambio si fa). */
function rimettiAmbasciata(req: Pick<RichiestaOttimizzatore, "righe" | "colonne" | "ambasciata" | "ambasciataOra" | "senzaStrade">, amb: { row: number; col: number }, strade: number[], edifici: EdificioPiazzato[]): { row: number; col: number } {
  const o = req.ambasciataOra, A = req.ambasciata;
  if (!o || (o.row === amb.row && o.col === amb.col)) return amb;
  const e = edifici.find((x) => x.row === o.row && x.col === o.col && x.w === A.w && x.h === A.h);
  if (!e) return amb;
  if (!req.senzaStrade) {
    if (!e.collegato) return amb;
    // ogni strada raggiungibile, di strada in strada, da quelle accanto all'Ambasciata rimessa a posto
    const R = req.righe, C = req.colonne;
    const su = new Set(strade);
    const accanto = (k: number) => {
      const r = Math.floor(k / C), c = k % C;
      return (r >= o.row - 1 && r <= o.row + A.h && c >= o.col && c < o.col + A.w && (r === o.row - 1 || r === o.row + A.h))
        || (c >= o.col - 1 && c <= o.col + A.w && r >= o.row && r < o.row + A.h && (c === o.col - 1 || c === o.col + A.w));
    };
    const visti = new Set(strade.filter(accanto));
    const coda = [...visti];
    while (coda.length) {
      const k = coda.pop()!, r = Math.floor(k / C), c = k % C;
      for (const v of [r > 0 ? k - C : -1, r < R - 1 ? k + C : -1, c > 0 ? k - 1 : -1, c < C - 1 ? k + 1 : -1]) {
        if (v >= 0 && su.has(v) && !visti.has(v)) { visti.add(v); coda.push(v); }
      }
    }
    if (visti.size !== su.size) return amb;
  }
  e.row = amb.row; e.col = amb.col;
  return { row: o.row, col: o.col };
}

/** (03/12/2026, utente) Potatura delle strade a fine ricerca, come fa il Planner della città: la
 *  rete è scelta col riempimento goloso, che a volte lascia una strada servita a un solo edificio
 *  (es. uno Shanti all'angolo) mentre spostando quell'edificio di una casella toccherebbe già
 *  un'altra strada. Per ogni strada che si può togliere tenendo la rete collegata all'Ambasciata:
 *  si toglie e gli edifici collegati che restano senza strada si rimettono nel posto più vicino
 *  che tocca una strada (anche sulla casella liberata); se non c'è, si prova prima a spostare di
 *  una casella un edificio vicino. Gli stessi edifici restano collegati, quindi valuta e
 *  popolazione non cambiano: una strada in meno (ognuna costa 200 rupie) a parità di resa.
 *  Si ripete finché si toglie qualcosa. Modifica `edifici` e restituisce le strade rimaste. */
function potaStrade(req: Pick<RichiestaOttimizzatore, "righe" | "colonne" | "libere" | "ambasciata">, amb: { row: number; col: number }, strade: number[], edifici: EdificioPiazzato[]): number[] {
  const R = req.righe, C = req.colonne, N = R * C;
  const VUOTA = -1, BLOCCO = -2, STRADA = -3;
  const g = new Int32Array(N);
  const suAmb = new Uint8Array(N);
  const inAmb = (r: number, c: number) => r >= amb.row && r < amb.row + req.ambasciata.h && c >= amb.col && c < amb.col + req.ambasciata.w;
  for (let i = 0; i < N; i++) {
    const r = Math.floor(i / C), c = i % C;
    g[i] = !req.libere[i] || inAmb(r, c) ? BLOCCO : VUOTA;
    if (!inAmb(r, c) && ((r > 0 && inAmb(r - 1, c)) || (r < R - 1 && inAmb(r + 1, c)) || (c > 0 && inAmb(r, c - 1)) || (c < C - 1 && inAmb(r, c + 1)))) suAmb[i] = 1;
  }
  const rete = strade.slice();
  for (const x of rete) g[x] = STRADA;
  const metti = (k: number, v: number) => { const e = edifici[k]!; for (let i = 0; i < e.h; i++) for (let j = 0; j < e.w; j++) g[(e.row + i) * C + e.col + j] = v; };
  edifici.forEach((_, k) => metti(k, k));
  /** Il rettangolo w×h in (r, c) è tutto vuoto? */
  const vuoto = (r: number, c: number, w: number, h: number) => {
    if (r < 0 || c < 0 || r + h > R || c + w > C) return false;
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (g[(r + i) * C + c + j] !== VUOTA) return false;
    return true;
  };
  /** Il rettangolo tocca (di lato) una strada? */
  const tocca = (r: number, c: number, w: number, h: number) => {
    for (let i = 0; i < h; i++) {
      if (c > 0 && g[(r + i) * C + c - 1] === STRADA) return true;
      if (c + w < C && g[(r + i) * C + c + w] === STRADA) return true;
    }
    for (let j = 0; j < w; j++) {
      if (r > 0 && g[(r - 1) * C + c + j] === STRADA) return true;
      if (r + h < R && g[(r + h) * C + c + j] === STRADA) return true;
    }
    return false;
  };
  /** Le strade restano tutte collegate all'Ambasciata senza `via`? */
  const collegataSenza = (via: number) => {
    const visto = new Uint8Array(N), coda: number[] = [];
    for (const x of rete) if (x !== via && suAmb[x]) { visto[x] = 1; coda.push(x); }
    let n = coda.length;
    while (coda.length) {
      const x = coda.pop()!, r = Math.floor(x / C), c = x % C;
      for (const y of [r > 0 ? x - C : -1, r < R - 1 ? x + C : -1, c > 0 ? x - 1 : -1, c < C - 1 ? x + 1 : -1]) {
        if (y >= 0 && y !== via && !visto[y] && g[y] === STRADA) { visto[y] = 1; n++; coda.push(y); }
      }
    }
    return n === rete.length - 1;
  };
  /** Rimette gli edifici `k` (già tolti dalla griglia) nel posto vuoto più vicino che tocca una
   *  strada; se uno non trova posto annulla tutto e restituisce false. */
  const rimetti = (ks: number[]): boolean => {
    const fatti: Array<{ k: number; row: number; col: number }> = [];
    for (const k of [...ks].sort((a, b) => edifici[b]!.w * edifici[b]!.h - edifici[a]!.w * edifici[a]!.h)) {
      const e = edifici[k]!;
      let best = -1, bestD = Infinity;
      for (let r = 0; r + e.h <= R; r++) for (let c = 0; c + e.w <= C; c++) {
        const d = Math.abs(r - e.row) + Math.abs(c - e.col);
        if (d >= bestD || !vuoto(r, c, e.w, e.h) || !tocca(r, c, e.w, e.h)) continue;
        best = r * C + c; bestD = d;
      }
      if (best < 0) {
        for (const f of fatti.reverse()) { metti(f.k, VUOTA); edifici[f.k]!.row = f.row; edifici[f.k]!.col = f.col; }
        return false;
      }
      fatti.push({ k, row: e.row, col: e.col });
      e.row = Math.floor(best / C); e.col = best % C;
      metti(k, k);
    }
    return true;
  };
  for (let giro = 0, tolta = true; tolta && giro < 200; giro++) {
    tolta = false;
    // prima le punte (una sola strada vicina): sono quelle che di solito servono a un edificio solo
    const vicine = (x: number) => { const r = Math.floor(x / C), c = x % C; let n = 0;
      if (r > 0 && g[x - C] === STRADA) n++; if (r < R - 1 && g[x + C] === STRADA) n++;
      if (c > 0 && g[x - 1] === STRADA) n++; if (c < C - 1 && g[x + 1] === STRADA) n++; return n; };
    for (const via of [...rete].sort((a, b) => vicine(a) - vicine(b))) {
      if (!collegataSenza(via)) continue;
      g[via] = VUOTA;
      const orfani = edifici.map((e, k) => (e.collegato && !tocca(e.row, e.col, e.w, e.h) ? k : -1)).filter((k) => k >= 0);
      let ok = !orfani.length;
      if (!ok) {
        for (const k of orfani) metti(k, VUOTA);
        ok = rimetti(orfani);
        if (!ok) {
          // spostare di una casella un edificio vicino alla strada tolta per fare posto
          const vr = Math.floor(via / C), vc = via % C;
          for (let k = 0; k < edifici.length && !ok; k++) {
            const e = edifici[k]!;
            if (orfani.includes(k) || e.row > vr + 4 || e.row + e.h < vr - 4 || e.col > vc + 4 || e.col + e.w < vc - 4) continue;
            for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
              metti(k, VUOTA);
              if (!vuoto(e.row + dr, e.col + dc, e.w, e.h) || (e.collegato && !tocca(e.row + dr, e.col + dc, e.w, e.h))) { metti(k, k); continue; }
              e.row += dr; e.col += dc; metti(k, k);
              if (rimetti(orfani)) { ok = true; break; }
              metti(k, VUOTA); e.row -= dr; e.col -= dc; metti(k, k);
            }
          }
        }
        if (!ok) for (const k of orfani) metti(k, k);
      }
      if (ok) { rete.splice(rete.indexOf(via), 1); tolta = true; break; }
      g[via] = STRADA;
    }
  }
  return rete;
}


/** (23/12/2026, utente) Collega gli edifici rimasti staccati: il riempimento goloso li mette alla
 *  fine, solo per la popolazione. Per ognuno si prova a portargli accanto una strada della rete
 *  (stesso numero di strade), spostando l'edificio che sta su quella casella e quelli che
 *  restano senza strada. Modifica `edifici`; restituisce rete e valuta in più. */
function collegaStaccati(req: RichiestaOttimizzatore, amb: { row: number; col: number }, strade: number[], edifici: EdificioPiazzato[]): { strade: number[]; inPiu: number } {
  const valore = new Map([...req.residenze, ...(req.produttori ?? [])].map((t) => [t.id, t.valutaOra]));
  const R = req.righe, C = req.colonne, N = R * C, VUOTA = -1, BLOCCO = -2, STRADA = -3;
  const g = new Int32Array(N), suAmb = new Uint8Array(N);
  const vic: number[][] = [];
  const inAmb = (i: number) => { const r = Math.floor(i / C), c = i % C; return r >= amb.row && r < amb.row + req.ambasciata.h && c >= amb.col && c < amb.col + req.ambasciata.w; };
  for (let i = 0; i < N; i++) {
    const c = i % C;
    vic.push([i - C, i + C, c > 0 ? i - 1 : -1, c < C - 1 ? i + 1 : -1].filter((x) => x >= 0 && x < N));
    g[i] = !req.libere[i] || inAmb(i) ? BLOCCO : VUOTA;
    if (!inAmb(i) && vic[i]!.some(inAmb)) suAmb[i] = 1;
  }
  let rete = strade.slice(), inPiu = 0;
  for (const x of rete) g[x] = STRADA;
  const metti = (k: number, v: number) => { const e = edifici[k]!; for (let i = 0; i < e.h; i++) for (let j = 0; j < e.w; j++) g[(e.row + i) * C + e.col + j] = v; };
  edifici.forEach((_, k) => metti(k, k));
  const vuoto = (r: number, c: number, w: number, h: number) => { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (g[(r + i) * C + c + j] !== VUOTA) return false; return true; };
  const bordo = (r: number, c: number, w: number, h: number) => {
    const out: number[] = [];
    for (let i = 0; i < h; i++) { if (c > 0) out.push((r + i) * C + c - 1); if (c + w < C) out.push((r + i) * C + c + w); }
    for (let j = 0; j < w; j++) { if (r > 0) out.push((r - 1) * C + c + j); if (r + h < R) out.push((r + h) * C + c + j); }
    return out;
  };
  const tocca = (r: number, c: number, w: number, h: number) => {
    for (let i = 0; i < h; i++) { if (c > 0 && g[(r + i) * C + c - 1] === STRADA) return true; if (c + w < C && g[(r + i) * C + c + w] === STRADA) return true; }
    for (let j = 0; j < w; j++) { if (r > 0 && g[(r - 1) * C + c + j] === STRADA) return true; if (r + h < R && g[(r + h) * C + c + j] === STRADA) return true; }
    return false;
  };
  const visto = new Int32Array(N); let gen = 0; const coda = new Int32Array(N);
  const tuttaCollegata = (ss: number[]) => {
    gen++; let n = 0, i = 0;
    for (const x of ss) if (suAmb[x]) { visto[x] = gen; coda[n++] = x; }
    while (i < n) for (const y of vic[coda[i++]!]!) if (g[y] === STRADA && visto[y] !== gen) { visto[y] = gen; coda[n++] = y; }
    return n === ss.length;
  };
  /** Porta una strada in `x` togliendo `via`; false (e tutto com'era) se non si può. */
  const prova = (d: number, x: number, via: number): boolean => {
    const chi = g[x]!;
    if (chi >= 0) metti(chi, VUOTA);
    g[via] = VUOTA; g[x] = STRADA;
    const nuova = rete.map((s) => (s === via ? x : s));
    const tolti: number[] = chi >= 0 ? [chi] : [];
    const fatti: Array<{ k: number; row: number; col: number }> = [];
    let ok = tuttaCollegata(nuova);
    if (ok) {
      edifici.forEach((e, k) => { if (k !== chi && k !== d && e.collegato && !tocca(e.row, e.col, e.w, e.h)) tolti.push(k); });
      for (const k of tolti) if (k !== chi) metti(k, VUOTA);
      for (const k of tolti.slice().sort((a, b) => edifici[b]!.w * edifici[b]!.h - edifici[a]!.w * edifici[a]!.h)) {
        const e = edifici[k]!;
        let best = -1, bestD = Infinity;
        for (let r = 0; r + e.h <= R; r++) for (let c = 0; c + e.w <= C; c++) {
          const dist = Math.abs(r - e.row) + Math.abs(c - e.col);
          if (dist >= bestD || !vuoto(r, c, e.w, e.h) || (e.collegato && !tocca(r, c, e.w, e.h))) continue;
          best = r * C + c; bestD = dist;
        }
        if (best < 0) { ok = false; break; }
        fatti.push({ k, row: e.row, col: e.col });
        e.row = Math.floor(best / C); e.col = best % C; metti(k, k);
      }
    }
    if (ok) { rete = nuova; return true; }
    for (const f of fatti) { metti(f.k, VUOTA); edifici[f.k]!.row = f.row; edifici[f.k]!.col = f.col; }
    g[x] = VUOTA; g[via] = STRADA;
    for (const k of tolti) metti(k, k);
    return false;
  };
  for (let fatto = true; fatto;) {
    fatto = false;
    const staccati = edifici.map((_, k) => k).filter((k) => !edifici[k]!.collegato && (valore.get(edifici[k]!.id) ?? 0) > 0)
      .sort((a, b) => valore.get(edifici[b]!.id)! - valore.get(edifici[a]!.id)!);
    cerca: for (const d of staccati) {
      const e = edifici[d]!;
      if (tocca(e.row, e.col, e.w, e.h)) { e.collegato = true; inPiu += valore.get(e.id)!; fatto = true; break; }
      for (const x of bordo(e.row, e.col, e.w, e.h)) {
        if (g[x] === BLOCCO || g[x] === STRADA || (!suAmb[x] && !vic[x]!.some((y) => g[y] === STRADA))) continue;
        for (const via of rete) if (prova(d, x, via)) { e.collegato = true; inPiu += valore.get(e.id)!; fatto = true; break cerca; }
      }
    }
  }
  return { strade: rete, inPiu };
}

/** `pronta`: (23/12/2026) disposizione già completa (edifici staccati collegati da
 *  `collegaStaccati`), da non ricalcolare col riempimento goloso. */
type VoceArchivio = { valutaOra: number; amb: { row: number; col: number }; strade: number[]; seme?: number; pesoOra?: number; pronta?: Valutazione };
/** (23/12/2026) Quanto spesso la ricottura cambia la disposizione degli edifici invece delle strade. */
const PROB_SEME = 0.05;
type Archivio = Map<number, VoceArchivio>;
/** (20/12/2026) Conti già fatti per una voce dell'archivio (ogni miglioramento è un oggetto nuovo):
 *  i risultati parziali, mandati ogni AVVISO_MS, rifacevano da capo valutazione completa e potatura
 *  di tutte le voci, anche di quelle rimaste uguali. */
type Elaborata = { amb: { row: number; col: number }; strade: number[]; val: Valutazione; vuote: number[] } | null;
type CacheTentativi = WeakMap<VoceArchivio, Elaborata>;
type CacheSenzaStrade = WeakMap<VoceArchivio, ReturnType<typeof disposizioneSenzaStrade>>;

/** (08/12/2026, utente) Senza strade: una disposizione completa, già ritoccata come quelle mostrate
 *  (Ambasciata e edifici della stessa misura rimessi al loro posto), e i suoi lavori. */
function disposizioneSenzaStrade(req: RichiestaOttimizzatore, amb: { row: number; col: number }, seme: number, pesoOra: number) {
  const v = new Valutatore(req, amb);
  v.seme = seme; v.pesoOra = pesoOra;
  const val = v.valuta([], true);
  if (!val.valido) return null;
  const ambF = rimettiAmbasciata(req, amb, [], val.edifici!);
  rimettiAlPosto(val.edifici!, req.edificiOra);
  return { val, amb: ambF, lavori: contaLavori(req, ambF, val.edifici!) };
}

/** Lavori rispetto a `rifLavori` (o alla mappa di adesso): come la colonna Lavori del planner. */
function contaLavori(req: RichiestaOttimizzatore, amb: { row: number; col: number }, edifici: ReadonlyArray<{ id: string; row: number; col: number }>): number {
  const rif = req.rifLavori ?? { edifici: req.edificiOra ?? [], ambasciata: req.ambasciataOra };
  const prima = new Map<string, Set<number>>(), dopo = new Map<string, number[]>();
  for (const p of rif.edifici) { let x = prima.get(p.id); if (!x) prima.set(p.id, (x = new Set())); x.add(p.row * req.colonne + p.col); }
  for (const e of edifici) { let x = dopo.get(e.id); if (!x) dopo.set(e.id, (x = [])); x.push(e.row * req.colonne + e.col); }
  let n = 0;
  for (const id of new Set([...prima.keys(), ...dopo.keys()])) {
    const a = prima.get(id) ?? new Set<number>(), b = dopo.get(id) ?? [];
    const fermi = b.filter((k) => a.has(k)).length;
    n += Math.max(a.size, b.length) - fermi;
  }
  const o = rif.ambasciata;
  if (o && (o.row !== amb.row || o.col !== amb.col)) n++;
  return n;
}

function registra(archivi: Archivio[], amb: { row: number; col: number }, strade: number[], s: number, seme?: number, pronta?: Valutazione) {
  if (s <= -1e5) return;
  const k = strade.length;
  for (const archivio of archivi) {
    const prec = archivio.get(k);
    if (!prec || s > prec.valutaOra + 1e-9) archivio.set(k, { valutaOra: s, amb, strade: strade.slice(), ...(seme ? { seme } : {}), ...(pronta ? { pronta } : {}) });
  }
}

/** Prima esplorazione di una posizione: le strade crescono una casella alla volta (la
 *  migliore di frontiera) e per ogni numero di strade una breve ricottura sposta pezzi. */
function cresci(req: RichiestaOttimizzatore, amb: { row: number; col: number }, iterPerK: number, rng: () => number, scadenza: number, archivio: Archivio[]): number {
  const v = new Valutatore(req, amb);
  const rete = new Rete(v);
  const maxK = req.maxStrade ?? 60;
  let senzaMiglioramento = 0, migliorePrec = -Infinity, qualita = 0;
  for (let k = 1; k <= maxK; k++) {
    if (Date.now() > scadenza) break;
    const fr = rete.frontiera();
    if (!fr.length) break;
    let bestI = -1, bestS = -Infinity;
    for (const i of fr) {
      rete.aggiungi(i);
      const s = punteggio(v.valuta(rete.strade, false));
      rete.togli(i);
      if (s > bestS || (s === bestS && rng() < 0.3)) { bestS = s; bestI = i; }
    }
    rete.aggiungi(bestI);
    let cur = bestS, best = bestS, bestRete = rete.clona();
    for (let it = 0; it < iterPerK; it++) {
      const T = 6 * (1 - it / iterPerK) + 0.05;
      const via = rete.strade[Math.floor(rng() * rete.strade.length)]!;
      if (!rete.collegataSenza(via)) continue;
      rete.togli(via);
      const f = rete.frontiera().filter((x) => x !== via);
      if (!f.length) { rete.aggiungi(via); continue; }
      const su = f[Math.floor(rng() * f.length)]!;
      rete.aggiungi(su);
      const s = punteggio(v.valuta(rete.strade, false));
      if (s >= cur || rng() < Math.exp((s - cur) / T)) {
        cur = s;
        if (s > best) { best = s; bestRete = rete.clona(); }
      } else { rete.togli(su); rete.aggiungi(via); }
    }
    rete.imposta(bestRete);
    registra(archivio, amb, rete.strade, best);
    if (best > -1e5) {
      // qualità della posizione: rupie meno un costo indicativo delle strade
      qualita = Math.max(qualita, best - 4 * k);
      if (best > migliorePrec + 1e-9) { migliorePrec = best; senzaMiglioramento = 0; }
      else if (++senzaMiglioramento >= 4) break;
    }
  }
  return qualita;
}

/** Ricottura con numero di strade libero: obiettivo rupie − λ·strade; ogni stato valido
 *  visitato aggiorna l'archivio del suo numero di strade. (23/12/2026) Lo stato è la rete più il
 *  seme del riempimento (`seme0` alla partenza): ogni tanto si cambia il seme invece delle strade,
 *  così la stessa rete si prova con più disposizioni degli edifici (prima sempre la stessa). */
function ricuoci(req: RichiestaOttimizzatore, amb: { row: number; col: number }, partenza: number[], lambda: number, seme0: number, iter: number, rng: () => number, scadenza: number, archivio: Archivio[]) {
  const v = new Valutatore(req, amb);
  const rete = new Rete(v);
  rete.imposta(partenza);
  v.seme = seme0;
  const f = (s: number, k: number) => s - lambda * k;
  /** Disposizioni su cui `collegaStaccati` è già stato provato. */
  const provate = new Set<string>();
  /** Registra la rete; se collegando gli edifici staccati può battere la migliore, ci prova. */
  const tieni = (val: Valutazione, s: number) => {
    registra(archivio, amb, rete.strade, s, v.seme);
    const st = val.staccata ?? 0;
    if (!val.valido || !st || !(s + st > (archivio[archivio.length - 1]!.get(rete.strade.length)?.valutaOra ?? -Infinity) + 1e-9)) return;
    const chiave = v.seme + ':' + rete.strade.slice().sort((a, b) => a - b).join();
    if (provate.has(chiave)) return;
    provate.add(chiave);
    const piena = v.valuta(rete.strade, true);
    const col = collegaStaccati(req, amb, rete.strade, piena.edifici!);
    if (!col.inPiu) return;
    piena.valutaOra += col.inPiu;
    registra(archivio, amb, col.strade, piena.valutaOra, v.seme, piena);
  };
  let cur = f(punteggio(v.valuta(rete.strade, false)), rete.strade.length);
  for (let it = 0; it < iter; it++) {
    if ((it & 255) === 0 && Date.now() > scadenza) return;
    const T = 12 * (1 - it / iter) + 0.1;
    if (rng() < PROB_SEME) {
      // altra disposizione degli edifici sulla stessa rete
      const prima = v.seme;
      v.seme = rng() < 0.1 ? 0 : 1 + Math.floor(rng() * 2147483646);
      const val = v.valuta(rete.strade, false), s = punteggio(val), n = f(s, rete.strade.length);
      if (n >= cur || rng() < Math.exp((n - cur) / T)) { cur = n; tieni(val, s); } else v.seme = prima;
      continue;
    }
    const m = rng();
    if (m < 0.25 || rete.strade.length < 2) {
      // aggiungi (non oltre le strade che si possono pagare)
      if (req.maxStrade !== undefined && rete.strade.length >= req.maxStrade) continue;
      const fr = rete.frontiera();
      if (!fr.length) continue;
      const su = fr[Math.floor(rng() * fr.length)]!;
      rete.aggiungi(su);
      const val = v.valuta(rete.strade, false), s = punteggio(val), n = f(s, rete.strade.length);
      if (n >= cur || rng() < Math.exp((n - cur) / T)) { cur = n; tieni(val, s); }
      else rete.togli(su);
    } else if (m < 0.5) {
      // togli
      const via = rete.strade[Math.floor(rng() * rete.strade.length)]!;
      if (!rete.collegataSenza(via)) continue;
      rete.togli(via);
      const val = v.valuta(rete.strade, false), s = punteggio(val), n = f(s, rete.strade.length);
      if (n >= cur || rng() < Math.exp((n - cur) / T)) { cur = n; tieni(val, s); }
      else rete.aggiungi(via);
    } else {
      // sposta
      const via = rete.strade[Math.floor(rng() * rete.strade.length)]!;
      if (!rete.collegataSenza(via)) continue;
      rete.togli(via);
      const fr = rete.frontiera().filter((x) => x !== via);
      if (!fr.length) { rete.aggiungi(via); continue; }
      const su = fr[Math.floor(rng() * fr.length)]!;
      rete.aggiungi(su);
      const val = v.valuta(rete.strade, false), s = punteggio(val), n = f(s, rete.strade.length);
      if (n >= cur || rng() < Math.exp((n - cur) / T)) { cur = n; tieni(val, s); }
      else { rete.togli(su); rete.aggiungi(via); }
    }
  }
}

/** Dall'archivio ai tentativi completi (edifici ricalcolati), solo quelli utili.
 *  (03/12/2026) Ogni rete passa da `potaStrade`: un tentativo può scendere di numero di strade a
 *  parità di resa, quindi prima si potano tutti, poi per ogni numero di strade si tiene il
 *  migliore e infine solo quelli che producono più di tutti i tentativi con meno strade. */
function tentativi(req: RichiestaOttimizzatore, archivio: Archivio, cache?: CacheTentativi, cacheSS?: CacheSenzaStrade): Tentativo[] {
  if (req.senzaStrade) return tentativiSenzaStrade(req, archivio, cacheSS);
  const elabora = (a: VoceArchivio): Elaborata => {
    const vt = new Valutatore(req, a.amb);
    vt.seme = a.seme ?? 0;
    const val = a.pronta ? { ...a.pronta, edifici: a.pronta.edifici!.map((e) => ({ ...e })) } : vt.valuta(a.strade, true);
    if (!val.valido) return null;
    const col = collegaStaccati(req, a.amb, potaStrade(req, a.amb, a.strade, val.edifici!), val.edifici!);
    const strade = col.strade;
    val.valutaOra += col.inPiu;
    // caselle vuote: né edifici né strade (né Ambasciata, né bloccate)
    const pieno = new Uint8Array(req.righe * req.colonne);
    for (const s of strade) pieno[s] = 1;
    for (const e of val.edifici!) for (let i = 0; i < e.h; i++) for (let j = 0; j < e.w; j++) pieno[(e.row + i) * req.colonne + e.col + j] = 1;
    const vuote: number[] = [];
    for (let i = 0; i < pieno.length; i++) {
      const r = Math.floor(i / req.colonne), c = i % req.colonne;
      if (!pieno[i] && req.libere[i] && !(r >= a.amb.row && r < a.amb.row + req.ambasciata.h && c >= a.amb.col && c < a.amb.col + req.ambasciata.w)) vuote.push(i);
    }
    return { amb: a.amb, strade, val, vuote };
  };
  const potati = new Map<number, NonNullable<Elaborata>>();
  for (const [k, a] of archivio) {
    if (req.maxStrade !== undefined && k > req.maxStrade) continue;   // troppe strade per le rupie
    let el = cache?.get(a);
    if (el === undefined) { el = elabora(a); cache?.set(a, el); }
    if (!el) continue;
    const prec = potati.get(el.strade.length);
    if (prec && prec.val.valutaOra >= el.val.valutaOra - 1e-9) continue;
    potati.set(el.strade.length, el);
  }
  const out: Tentativo[] = [];
  for (const [k, { amb, strade, val, vuote }] of [...potati.entries()].sort((x, y) => x[0] - y[0])) {
    if (out.length && val.valutaOra <= out[out.length - 1]!.valutaOra + 1e-9) continue;
    // (20/12/2026) i ritocchi spostano gli edifici: su una copia, i conti in cache restano quelli di partenza
    const edifici = val.edifici!.map((e) => ({ ...e }));
    const ambF = rimettiAmbasciata(req, amb, strade, edifici);
    rimettiAlPosto(edifici, req.edificiOra);
    // strade già costruite in più: in caselle vuote, prima dove sono adesso (restano ferme)
    const daParcheggiare = Math.max(0, (req.stradeEsistenti ?? 0) - k);
    if (vuote.length < daParcheggiare) continue;
    const libera = new Set(vuote);
    const ferme = (req.stradeOra ?? []).map((s) => s.row * req.colonne + s.col).filter((s) => libera.has(s));
    const prese = new Set(ferme.slice(0, daParcheggiare));
    const scelte = [...prese, ...vuote.filter((s) => !prese.has(s))].slice(0, daParcheggiare);
    const parcheggiate = scelte.map((s) => ({ row: Math.floor(s / req.colonne), col: s % req.colonne }));
    const collegate: Record<string, number> = {};
    const conRupie = [...req.residenze, ...(req.produttori ?? [])];
    for (const e of edifici) if (e.collegato && conRupie.some((r) => r.id === e.id)) collegate[e.id] = (collegate[e.id] ?? 0) + 1;
    out.push({
      strade: k, valutaOra: val.valutaOra, ambasciata: ambF,
      celleStrada: strade.map((s) => ({ row: Math.floor(s / req.colonne), col: s % req.colonne })),
      edifici, popolazione: val.popolazione!, collegate, parcheggiate,
    });
  }
  return out;
}

/** (08/12/2026, utente) Senza strade l'archivio è per numero di lavori: per ognuno la disposizione
 *  ricostruita (stesso seme e stesso peso dei posti di adesso), poi solo quelle che producono più di
 *  tutte quelle con meno lavori. */
function tentativiSenzaStrade(req: RichiestaOttimizzatore, archivio: Archivio, cache?: CacheSenzaStrade): Tentativo[] {
  const out: Tentativo[] = [];
  for (const [k, a] of [...archivio.entries()].sort((x, y) => x[0] - y[0])) {
    if (out.length && a.valutaOra <= out[out.length - 1]!.valutaOra + 1e-9) continue;
    let d = cache?.get(a);
    if (d === undefined) { d = disposizioneSenzaStrade(req, a.amb, a.seme ?? 0, a.pesoOra ?? 1.005); cache?.set(a, d); }
    if (!d || d.lavori !== k) continue;
    const collegate: Record<string, number> = {};
    const conRupie = [...req.residenze, ...(req.produttori ?? [])];
    for (const e of d.val.edifici!) if (conRupie.some((r) => r.id === e.id)) collegate[e.id] = (collegate[e.id] ?? 0) + 1;
    out.push({ strade: 0, lavori: k, valutaOra: d.val.valutaOra, ambasciata: d.amb, celleStrada: [], edifici: d.val.edifici!, popolazione: d.val.popolazione!, collegate, parcheggiate: [] });
  }
  return out;
}

/** Ogni quanto (ms) al massimo si mandano i risultati parziali. */
const AVVISO_MS = 400;

/** Ricerca completa (banco di prova o un worker con le sue posizioni). `progresso` riceve i
 *  tentativi man mano, al massimo ogni AVVISO_MS: (28/11/2026) si calcolano solo quando si
 *  mandano davvero (prima a ogni posizione e a ogni giro, anche se il worker li scartava). */
export function ottimizza(req: RichiestaOttimizzatore, progresso?: (t: Tentativo[]) => void): Tentativo[] {
  const rng = mulberry32(req.seme ?? 1);
  const pos = req.posizioni ?? (req.ambasciataFissa ? [req.ambasciataFissa] : posizioniAmbasciata(req));
  const archivio: Archivio = new Map();
  const scadenza = Date.now() + req.tempoMs;
  const cache: CacheTentativi = new WeakMap(), cacheSS: CacheSenzaStrade = new WeakMap();
  let ultimoAvviso = 0;
  const avvisa = () => {
    if (!progresso) return;
    const ora = Date.now();
    if (ora - ultimoAvviso < AVVISO_MS) return;
    ultimoAvviso = ora;
    progresso(tentativi(req, archivio, cache, cacheSS));
  };
  if (req.senzaStrade) { senzaStrade(req, pos, rng, scadenza, archivio, avvisa); return tentativi(req, archivio, cache, cacheSS); }
  // 1. tutte le posizioni, veloce: quali promettono
  const perPos = new Map<{ row: number; col: number }, Archivio>();
  const qualita = pos.map((p) => {
    perPos.set(p, new Map());
    const q = cresci(req, p, 120, rng, scadenza, [archivio, perPos.get(p)!]);
    avvisa();
    return { p, q };
  });
  qualita.sort((a, b) => b.q - a.q);
  // ripresa: le reti già trovate entrano nell'archivio della loro posizione e quelle
  // posizioni passano davanti alle altre
  const daPartenze: Array<{ row: number; col: number }> = [];
  for (const pt of req.partenze ?? []) {
    const p = pos.find((x) => x.row === pt.ambasciata.row && x.col === pt.ambasciata.col);
    if (!p) continue;
    const strade = pt.strade.map((c) => c.row * req.colonne + c.col);
    const val = new Valutatore(req, p).valuta(strade, false);
    registra([archivio, perPos.get(p)!], p, strade, punteggio(val));
    if (!daPartenze.includes(p)) daPartenze.push(p);
  }
  // 2. le migliori, a giri, con ricottura a strade libere e pesi diversi finché c'è tempo
  const migliori = [...daPartenze, ...qualita.slice(0, Math.max(3, Math.ceil(pos.length / 4))).map((x) => x.p).filter((p) => !daPartenze.includes(p))];
  const lambdas = [2, 5, 9, 14, 0.5];
  let giro = 0;
  while (Date.now() < scadenza && migliori.length) {
    const p = migliori[giro % migliori.length]!;
    const lambda = lambdas[Math.floor(giro / migliori.length) % lambdas.length]!;
    // parte dalla migliore rete già trovata per questa posizione (o da una crescita veloce)
    let partenza: number[] | null = null, seme0 = 0, ps = -Infinity;
    for (const a of perPos.get(p)!.values()) if (a.valutaOra - lambda * a.strade.length > ps) { ps = a.valutaOra - lambda * a.strade.length; partenza = a.strade; seme0 = a.seme ?? 0; }
    if (!partenza) { giro++; continue; }
    ricuoci(req, p, partenza, lambda, seme0, 20000, rng, scadenza, [archivio, perPos.get(p)!]);
    giro++;
    avvisa();
  }
  return tentativi(req, archivio, cache, cacheSS);
}

/** (30/11/2026) Ricerca senza strade (Polinesia): stesse due fasi di `ottimizza`. 1. ogni posizione
 *  dell'Ambasciata col riempimento goloso puro; 2. le migliori (e quelle delle soluzioni da cui si
 *  riprende), a giri, col riempimento disturbato da semi sempre nuovi, finché c'è tempo. */
function senzaStrade(req: RichiestaOttimizzatore, pos: Array<{ row: number; col: number }>, rng: () => number, scadenza: number, archivio: Archivio, avvisa: () => void): void {
  // (08/12/2026, utente) archivio per numero di lavori: la migliore produzione per ognuno
  const prova = (p: { row: number; col: number }, seme: number, pesoOra: number) => {
    const d = disposizioneSenzaStrade(req, p, seme, pesoOra);
    if (!d) return -1e9;
    const prec = archivio.get(d.lavori);
    if (!prec || d.val.valutaOra > prec.valutaOra + 1e-9) archivio.set(d.lavori, { valutaOra: d.val.valutaOra, amb: p, strade: [], seme, pesoOra });
    return d.val.valutaOra;
  };
  const qualita = pos.map((p) => {
    const s = prova(p, 0, 1.005);
    avvisa();
    return { p, q: s };
  });
  qualita.sort((a, b) => b.q - a.q);
  const daPartenze = (req.partenze ?? []).map((pt) => pos.find((x) => x.row === pt.ambasciata.row && x.col === pt.ambasciata.col))
    .filter((p): p is { row: number; col: number } => !!p);
  // (08/12/2026, utente) la posizione di adesso dell'Ambasciata sempre fra quelle approfondite
  const ora = req.ambasciataOra ? pos.find((x) => x.row === req.ambasciataOra!.row && x.col === req.ambasciataOra!.col) : undefined;
  const migliori = [...new Set([...daPartenze, ...(ora ? [ora] : []), ...qualita.slice(0, Math.max(3, Math.ceil(pos.length / 4))).map((x) => x.p)])];
  // giri normali (i posti di adesso contano solo a parità) e "prudenti" (tenerli vale qualcosa)
  const PESI = [1.005, 1.005, 1.03, 1.1, 1.3, 2];
  let giro = 0;
  while (Date.now() < scadenza && migliori.length) {
    const p = migliori[giro % migliori.length]!;
    const peso = PESI[Math.floor(rng() * PESI.length)]!;
    prova(p, 1 + Math.floor(rng() * 2147483646), peso);
    // prudente senza disturbo: la disposizione più vicina a quella di adesso
    if (peso > 1.005 && rng() < 0.1) prova(p, 0, peso);
    giro++;
    avvisa();
  }
}

/** Unisce i tentativi di più worker: per ogni numero di strade il migliore, poi solo quelli
 *  che producono più di tutti i tentativi con meno strade. */
export function unisciTentativi(liste: Tentativo[][]): Tentativo[] {
  // (08/12/2026) senza strade la chiave è il numero di lavori
  const chiave = (t: Tentativo) => t.lavori ?? t.strade;
  const perK = new Map<number, Tentativo>();
  for (const l of liste) for (const t of l) {
    const p = perK.get(chiave(t));
    if (!p || t.valutaOra > p.valutaOra + 1e-9) perK.set(chiave(t), t);
  }
  const out: Tentativo[] = [];
  for (const t of [...perK.values()].sort((a, b) => chiave(a) - chiave(b))) {
    if (!out.length || t.valutaOra > out[out.length - 1]!.valutaOra + 1e-9) out.push(t);
  }
  return out;
}
