/**
 * Ottimizzatore della disposizione degli insediamenti (25/11/2026, nato per i Mughal; ricerca
 * riscritta il 23/12/2026).
 *
 * Generico: niente nomi di edifici qui dentro, i tipi arrivano con la richiesta. `valutaOra` è la
 * valuta dell'insediamento all'ora (Mughal: rupie). Gli esempi qui sotto sono quelli dei Mughal.
 *
 * Regole (dall'utente, come la città principale):
 * - le strade (Sentiero 1×1) partono dai bordi dell'Ambasciata e ogni pezzo deve restare collegato
 *   all'Ambasciata attraverso altre strade;
 * - un edificio è collegato se almeno una sua casella tocca (di lato) una strada collegata;
 * - manifatture dei beni e diplomatici con popolazione: SEMPRE collegati;
 * - residenze: collegate producono valuta, staccate danno solo popolazione;
 * - produttori (Chhatri, Baldacchino, Chahar bagh): producono se collegati ma CONSUMANO
 *   popolazione; quanti metterne lo decide l'ottimizzatore;
 * - Canale d'acqua e Vialetto: niente strada (solo col lucchetto);
 * - popolazione mai negativa; nessuna rotazione; l'Ambasciata si può spostare.
 * Obiettivo: più valuta, meno strade. Le due cose si contraddicono, quindi il risultato è un elenco
 * di tentativi, il migliore per ogni numero di strade (solo quelli che producono più di tutti i
 * tentativi con meno strade); a parità di valuta quello con meno lavori.
 * Senza strade (Polinesia, Pirati: `senzaStrade`) ogni edificio conta come collegato e i tentativi
 * sono uno per numero di lavori.
 *
 * Ricerca «togli e riempi»: si tiene una disposizione completa e a ogni mossa se ne toglie un pezzo
 * (una strada aggiunta, tolta o spostata, uno o due edifici, tutto quello che tocca un riquadro) e si
 * riempie subito il vuoto; il resto resta dov'è. La mossa si accetta come in una ricottura simulata.
 * Un giro parte da vuoto, dalla mappa di adesso o da una soluzione già trovata, con un tetto o un
 * costo delle strade diverso ogni volta (così si coprono tutti i numeri di strade), e su una posizione
 * dell'Ambasciata: prima un assaggio di tante, poi di più quelle che promettono.
 * «Togli un ostacolo» (`ostacoli`): al massimo uno, quello che rende di più. Per la ricerca un posto è la
 * coppia posizione dell'Ambasciata + ostacolo tolto (o nessuno).
 * Modulo puro (nessun React): gira nel worker e nel banco di prova (node).
 */
import { AVVISO_MS, MAX_COLONNE, contaBit, mulberry32 } from "./comuni";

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
  /** (23/12/2026, utente) Ostacoli fra cui se ne può togliere uno, ognuno con le sue caselle (non `libere`). */
  ostacoli?: Array<Array<{ row: number; col: number }>>;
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
  /** (02/12/2026, utente) Edifici sulla mappa adesso (strade escluse): a parità di resa vince chi ne
   *  lascia di più al loro posto, e ogni soluzione rimette al posto di prima gli edifici della stessa
   *  misura scambiati (`rimettiAlPosto`): meno lavori, stesse rupie. */
  edificiOra?: Array<{ id: string; row: number; col: number }>;
  /** (07/12/2026, utente) Dove è adesso l'Ambasciata: se la soluzione la sposta e al suo posto mette
   *  un edificio della stessa misura, i due si rimettono com'erano (`rimettiAmbasciata`). */
  ambasciataOra?: { row: number; col: number };
  /** (30/11/2026) Insediamento senza strade (Polinesia): tutti collegati, nessuna rete da cercare. */
  senzaStrade?: boolean;
  /** (08/12/2026, utente) I lavori di ogni soluzione si contano rispetto a questa mappa (quella del
   *  gioco, come la colonna Lavori); senza, rispetto a `edificiOra` e `ambasciataOra`. */
  rifLavori?: { edifici: Array<{ id: string; row: number; col: number }>; ambasciata?: { row: number; col: number } };
  /** Ripresa dalla pausa (26/11/2026): i tentativi già trovati, da cui la ricerca riparte. */
  partenze?: Array<Pick<Tentativo, "ambasciata" | "celleStrada" | "edifici" | "ostacolo">>;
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
  /** Caselle dell'ostacolo da togliere (assente = nessuno). */
  ostacolo?: Array<{ row: number; col: number }>;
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

// ── ritocchi ────────────────────────────────────────────────────────────────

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

// ── ricerca ─────────────────────────────────────────────────────────────────

/** Una posizione dell'Ambasciata con un ostacolo tolto (indice, −1 nessuno): caselle libere senza di lei
 *  e caselle libere accanto (righe di bit). */
interface Posto { row: number; col: number; ostacolo: number; base: Int32Array; suAmb: Int32Array }

/** Una disposizione in corso. Righe e colonne hanno la cornice (+1 rispetto alla mappa). */
class Stato {
  /** Edifici: tipo, riga, colonna, collegato (0/1). */
  n = 0;
  t: Int16Array; r: Int16Array; c: Int16Array; coll: Uint8Array;
  /** Quanti edifici per tipo. */
  conto: Int32Array;
  /** Righe di bit: caselle vuote e strade. */
  vuote: Int32Array; strade: Int32Array;
  nStrade = 0; pop = 0; valuta = 0; lavori = 0;
  /** Cose che mancano perché la disposizione valga (edifici obbligati, popolazione, posto per le strade). */
  manca = 0;
  /** Punteggio secondo il giro in corso. */
  punti = 0;
  constructor(righe: number, tipi: number, massimo: number, public amb: Posto) {
    this.t = new Int16Array(massimo); this.r = new Int16Array(massimo); this.c = new Int16Array(massimo); this.coll = new Uint8Array(massimo);
    this.conto = new Int32Array(tipi); this.vuote = new Int32Array(righe + 2); this.strade = new Int32Array(righe + 2);
  }
  copia(o: Stato) {
    const n = (this.n = o.n);
    for (let i = 0; i < n; i++) { this.t[i] = o.t[i]!; this.r[i] = o.r[i]!; this.c[i] = o.c[i]!; this.coll[i] = o.coll[i]!; }
    this.conto.set(o.conto); this.vuote.set(o.vuote); this.strade.set(o.strade);
    this.nStrade = o.nStrade; this.pop = o.pop; this.amb = o.amb;
  }
}

/** Soluzione dell'archivio: la migliore per numero di strade (senza strade: per numero di lavori). */
interface Voce { valutaOra: number; lavori: number; ostacolo: number; amb: { row: number; col: number }; strade: number[]; edifici: EdificioPiazzato[] }
type Archivio = Map<number, Voce>;

/** Dove può stare un edificio nuovo: accanto a una strada collegata, lontano dalle strade, ovunque. */
const ACCANTO = 1, LONTANO = 2, OVUNQUE = 0;

/** Mosse di un giro intero e di un assaggio di una posizione dell'Ambasciata. */
const MOSSE_GIRO = 40000, MOSSE_ASSAGGIO = 6000;
/** Posizioni dell'Ambasciata assaggiate prima di approfondire le migliori. */
const ASSAGGI = 60;
/** Quanto spesso, se si può, una mossa sposta l'Ambasciata. */
const SPOSTA = 0.03;

/** La ricerca (worker o banco di prova), fino alla scadenza. `avvisa` alla fine di ogni giro. */
function ricerca(req: RichiestaOttimizzatore, posizioni: Array<{ row: number; col: number }>, scadenza: number, archivio: Archivio, avvisa: () => void): void {
  const R = req.righe, C = req.colonne, A = req.ambasciata;
  if (C > MAX_COLONNE) throw new Error(`mappa troppo larga: ${C} colonne`);
  const rnd = mulberry32(req.seme ?? 1);
  const caso = (n: number) => Math.floor(rnd() * n);
  const conStrade = !req.senzaStrade;

  // tipi: prima le fisse (numero esatto), poi residenze e produttori (fra minimo e massimo)
  const tipi = [
    ...req.fisse.map((f) => ({ ...f.tipo, valutaOra: 0, fissa: true, strada: !f.senzaStrada, min: f.quante, max: f.quante })),
    ...[...req.residenze, ...(req.produttori ?? [])].map((t) => ({ ...t, fissa: false, strada: true, min: req.minimi?.[t.id] ?? 0, max: req.massimi?.[t.id] ?? 1e9 })),
  ];
  const T = tipi.length;
  const largo = Int32Array.from(tipi, (t) => t.w), alto = Int32Array.from(tipi, (t) => t.h), area = Int32Array.from(tipi, (t) => t.w * t.h);
  const popT = Float64Array.from(tipi, (t) => t.pop), valT = Float64Array.from(tipi, (t) => t.valutaOra);
  const vuoleStrada = Uint8Array.from(tipi, (t) => (t.strada ? 1 : 0)), fissa = Uint8Array.from(tipi, (t) => (t.fissa ? 1 : 0));
  const minT = Int32Array.from(tipi, (t) => t.min), maxT = Int32Array.from(tipi, (t) => t.max);
  const maschera = Int32Array.from(tipi, (t) => (1 << t.w) - 1);
  const indice = new Map(tipi.map((t, i) => [t.id, i]));
  /** Valuta del tipo che rende di più e valuta per casella: le unità di misura di temperature e costi. */
  const valMax = Math.max(0, ...valT) || 1, densita = Math.max(0, ...tipi.map((t) => t.valutaOra / (t.w * t.h))) || 0.1;
  /** Residenze dalla più popolosa per casella. */
  const residenze = tipi.map((_, i) => i).filter((i) => popT[i]! > 0 && !fissa[i]).sort((a, b) => popT[b]! / area[b]! - popT[a]! / area[a]!);

  // mappa a righe di bit
  const libere = new Int32Array(R + 2);
  let celle = 0;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (req.libere[r * C + c]) { libere[r + 1]! |= 1 << (c + 1); celle++; }
  const ostacoli = req.ostacoli ?? [];
  if (ostacoli.length) celle += Math.max(...ostacoli.map((o) => o.length));
  /** Righe di bit delle caselle di ogni ostacolo. */
  const bitOstacolo = ostacoli.map((o) => { const b = new Int32Array(R + 2); for (const q of o) b[q.row + 1]! |= 1 << (q.col + 1); return b; });
  const crea = (row: number, col: number, ostacolo: number): Posto | null => {
    const base = libere.slice(), suAmb = new Int32Array(R + 2), m = ((1 << A.w) - 1) << (col + 1);
    if (ostacolo >= 0) for (let r = 0; r < R + 2; r++) base[r]! |= bitOstacolo[ostacolo]![r]!;
    for (let i = 0; i < A.h; i++) if ((base[row + 1 + i]! & m) !== m) return null;
    for (let i = 0; i < A.h; i++) { base[row + 1 + i]! &= ~m; suAmb[row + 1 + i]! |= (m << 1) | (m >>> 1); }
    suAmb[row]! |= m; suAmb[row + 1 + A.h]! |= m;
    for (let r = 0; r < R + 2; r++) suAmb[r]! &= base[r]!;
    return { row, col, ostacolo, base, suAmb };
  };
  const posti: Posto[] = [];
  for (const { row, col } of posizioni) for (let o = -1; o < ostacoli.length; o++) { const p = crea(row, col, o); if (p) posti.push(p); }
  // Ambasciata libera: anche le posizioni che si aprono solo togliendo l'ostacolo
  if (!req.ambasciataFissa) ostacoli.forEach((o, k) => {
    const visti = new Set<number>();
    for (const q of o) for (let row = Math.max(0, q.row - A.h + 1); row <= Math.min(R - A.h, q.row); row++) for (let col = Math.max(0, q.col - A.w + 1); col <= Math.min(C - A.w, q.col); col++) {
      if (visti.has(row * C + col)) continue;
      visti.add(row * C + col);
      const p = crea(row, col, k);
      if (p) posti.push(p);
    }
  });
  const chiavePosto = (row: number, col: number, ostacolo: number) => ((ostacolo + 1) * R + row) * C + col;
  const postoIn = new Map(posti.map((p) => [chiavePosto(p.row, p.col, p.ostacolo), p]));

  // disposizione di adesso: per tipo, bit accesi negli angoli degli edifici
  const rif = req.rifLavori ?? { edifici: req.edificiOra ?? [], ambasciata: req.ambasciataOra };
  const ora = tipi.map(() => new Int32Array(R + 2)), quantiOra = new Int32Array(T);
  let altriOra = 0;   // edifici di adesso di tipi non usati: sempre da togliere
  for (const e of rif.edifici) {
    const t = indice.get(e.id);
    if (t === undefined) { altriOra++; continue; }
    quantiOra[t]!++;
    if (e.row >= 0 && e.col >= 0 && e.row < R && e.col < C) ora[t]![e.row + 1]! |= 1 << (e.col + 1);
  }
  const conOra = rif.edifici.length > 0;

  const maxStrade = conStrade ? req.maxStrade ?? 60 : 0, esistenti = req.stradeEsistenti ?? 0;
  /** Caselle accanto alla rete di strade (senza strade: tutte). */
  const accanto = new Int32Array(R + 2);
  /** Angoli possibili dell'ultimo `contaAngoli`. */
  const angoli = new Int32Array(R + 2);

  /** Toglie le strade non collegate all'Ambasciata, le conta e calcola `accanto`. */
  const rete = (s: Stato) => {
    if (!conStrade) { accanto.fill(-1); return; }
    const S = s.strade, V = accanto, suAmb = s.amb.suAmb;
    const riga = (r: number) => {
      const v = V[r]!;
      let x = v | (S[r]! & (V[r - 1]! | V[r + 1]!)), y;
      do { y = x; x |= S[r]! & ((x << 1) | (x >>> 1)); } while (x !== y);
      V[r] = x;
      return x !== v;
    };
    V[0] = V[R + 1] = 0;
    for (let r = 1; r <= R; r++) V[r] = S[r]! & suAmb[r]!;
    for (let cambia = true; cambia;) {
      cambia = false;
      for (let r = 1; r <= R; r++) if (riga(r)) cambia = true;
      for (let r = R; r >= 1; r--) if (riga(r)) cambia = true;
    }
    s.nStrade = 0;
    for (let r = 1; r <= R; r++) { s.vuote[r]! |= S[r]! & ~V[r]!; S[r] = V[r]!; s.nStrade += contaBit(S[r]!); }
    for (let r = 1; r <= R; r++) V[r] = (S[r]! << 1) | (S[r]! >>> 1) | S[r - 1]! | S[r + 1]!;
  };

  /** Angoli dove il tipo t ci sta (in `angoli`); restituisce quanti sono. */
  const contaAngoli = (s: Stato, t: number, dove: 0 | 1 | 2) => {
    const w = largo[t]!, h = alto[t]!, V = s.vuote;
    let n = 0;
    for (let r = 1; r + h <= R + 1; r++) {
      let x = V[r]!;
      for (let i = 1; i < h; i++) x &= V[r + i]!;
      for (let j = 1; j < w && x; j++) x &= x >>> 1;
      if (x && dove && conStrade) {
        let y = accanto[r]!;
        for (let i = 1; i < h; i++) y |= accanto[r + i]!;
        let z = y;
        for (let j = 1; j < w; j++) z |= y >>> j;
        x &= dove === ACCANTO ? z : ~z;
      }
      angoli[r] = x;
      if (x) n += contaBit(x);
    }
    return n;
  };
  const metti = (s: Stato, t: number, r: number, c: number) => {
    const m = maschera[t]! << c, n = s.n++;
    for (let i = 0; i < alto[t]!; i++) s.vuote[r + i]! &= ~m;
    s.t[n] = t; s.r[n] = r; s.c[n] = c; s.coll[n] = 0;
    s.conto[t]!++; s.pop += popT[t]!;
  };
  const leva = (s: Stato, i: number) => {
    const t = s.t[i]!, m = maschera[t]! << s.c[i]!, u = --s.n;
    for (let j = 0; j < alto[t]!; j++) s.vuote[s.r[i]! + j]! |= m;
    s.conto[t]!--; s.pop -= popT[t]!;
    if (i !== u) { s.t[i] = s.t[u]!; s.r[i] = s.r[u]!; s.c[i] = s.c[u]!; s.coll[i] = s.coll[u]!; }
  };
  /** Toglie gli edifici che toccano il rettangolo. */
  const sgombra = (s: Stato, r0: number, c0: number, w: number, h: number) => {
    for (let q = s.n - 1; q >= 0; q--) {
      const t = s.t[q]!;
      if (s.r[q]! < r0 + h && s.r[q]! + alto[t]! > r0 && s.c[q]! < c0 + w && s.c[q]! + largo[t]! > c0) leva(s, q);
    }
  };
  const tocca = (t: number, r: number, c: number) => {
    const m = maschera[t]! << c;
    for (let i = 0; i < alto[t]!; i++) if (accanto[r + i]! & m) return true;
    return false;
  };

  /** Mette un edificio nel migliore di qualche posto a caso (più il suo posto di adesso, se è libero):
   *  quello che copre meno bordo strada e tocca più cose. false se non ci sta. */
  const piazza = (s: Stato, t: number, dove: 0 | 1 | 2): boolean => {
    const n = contaAngoli(s, t, dove);
    if (!n) return false;
    const w = largo[t]!, h = alto[t]!, V = s.vuote, qui = ora[t]!;
    let mr = 0, mc = 0, mv = -Infinity;
    const valuta = (r: number, c: number, bonus: number) => {
      const m = maschera[t]! << c, lati = (1 << (c - 1)) | (1 << (c + w));
      let bordo = 0, contatti = contaBit(~V[r - 1]! & m) + contaBit(~V[r + h]! & m);
      for (let i = 0; i < h; i++) { bordo += contaBit(accanto[r + i]! & m); contatti += contaBit(~V[r + i]! & lati); }
      const v = contatti - (conStrade ? 1.5 * bordo : 0) + bonus + rnd() * 3;
      if (v > mv) { mv = v; mr = r; mc = c; }
    };
    if (conOra && quantiOra[t]) for (let r = 1; r + h <= R + 1; r++) {
      const x = angoli[r]! & qui[r]!;
      if (x) { valuta(r, 31 - Math.clz32(x), 2); break; }
    }
    for (let k = Math.min(3, n); k > 0; k--) {
      let j = caso(n), r = 1;
      for (;; r++) { const x = angoli[r]!; if (!x) continue; const q = contaBit(x); if (j < q) break; j -= q; }
      let x = angoli[r]!;
      while (j--) x &= x - 1;
      valuta(r, 31 - Math.clz32(x & -x), 0);
    }
    metti(s, t, mr, mc);
    return true;
  };

  const ordine = new Int32Array(T), priorita = new Float64Array(T);
  /** Riempie il vuoto lasciato da una mossa e rifà i conti. */
  const riempi = (s: Stato) => {
    // manifatture e produttori rimasti senza strada: via (i produttori col lucchetto restano)
    for (let i = s.n - 1; i >= 0; i--) {
      const t = s.t[i]!;
      if (vuoleStrada[t] && popT[t]! <= 0 && (fissa[t] || !minT[t]) && !tocca(t, s.r[i]!, s.c[i]!)) leva(s, i);
    }
    // prima le fisse (le grandi davanti), poi gli altri per valuta o per valuta a casella, con un disturbo
    const perCasella = rnd() < 0.5;
    for (let t = 0; t < T; t++) {
      const p = fissa[t] ? 1e9 * area[t]! * (0.7 + 0.6 * rnd()) : (valT[t]! * (0.4 + 1.2 * rnd())) / (perCasella ? area[t]! : 1);
      let j = t - 1;
      while (j >= 0 && priorita[j]! < p) { priorita[j + 1] = priorita[j]!; ordine[j + 1] = ordine[j]!; j--; }
      priorita[j + 1] = p; ordine[j + 1] = t;
    }
    for (let q = 0; q < T; q++) {
      const t = ordine[q]!;
      while (s.conto[t]! < maxT[t]!) {
        if (!vuoleStrada[t]) { if (!piazza(s, t, LONTANO) && !piazza(s, t, OVUNQUE)) break; continue; }
        if (!fissa[t] && popT[t]! < 0 && s.pop + popT[t]! < 0) {
          // manca popolazione: una residenza lontano dalle strade, se poi il produttore ci sta
          let ok = false;
          for (const x of residenze) if (s.conto[x]! < maxT[x]! && s.pop + popT[t]! + popT[x]! >= 0 && contaAngoli(s, t, ACCANTO) && piazza(s, x, LONTANO)) { ok = true; break; }
          if (!ok) break;
        }
        if (!piazza(s, t, ACCANTO)) break;
      }
    }
    // copie col lucchetto che lungo la strada non ci stanno: staccate
    for (let t = 0; t < T; t++) if (!fissa[t]) while (s.conto[t]! < minT[t]! && (piazza(s, t, LONTANO) || piazza(s, t, OVUNQUE)));
    // popolazione: residenze staccate, e se non basta via i produttori
    if (s.pop < 0) for (const x of residenze) while (s.pop < 0 && s.conto[x]! < maxT[x]! && (piazza(s, x, LONTANO) || piazza(s, x, OVUNQUE)));
    for (let i = s.n - 1; i >= 0 && s.pop < 0; i--) { const t = s.t[i]!; if (popT[t]! < 0 && s.conto[t]! > minT[t]!) leva(s, i); }
    conti(s);
  };
  const conti = (s: Stato) => {
    let valuta = 0, fermi = 0;
    for (let i = 0; i < s.n; i++) {
      const t = s.t[i]!, c = !vuoleStrada[t] || tocca(t, s.r[i]!, s.c[i]!) ? 1 : 0;
      s.coll[i] = c;
      if (c) valuta += valT[t]!;
      if (conOra) fermi += (ora[t]![s.r[i]!]! >>> s.c[i]!) & 1;
    }
    s.valuta = valuta;
    let manca = s.pop < 0 ? 1 : 0, lavori = altriOra - fermi + (rif.ambasciata && (rif.ambasciata.row !== s.amb.row || rif.ambasciata.col !== s.amb.col) ? 1 : 0);
    for (let t = 0; t < T; t++) { manca += Math.max(0, minT[t]! - s.conto[t]!); lavori += Math.max(quantiOra[t]!, s.conto[t]!); }
    // le strade già costruite in più vanno parcheggiate in caselle vuote
    if (esistenti > s.nStrade) { let v = 0; for (let r = 1; r <= R; r++) v += contaBit(s.vuote[r]!); if (v < esistenti - s.nStrade) manca++; }
    s.manca = manca; s.lavori = lavori;
  };

  const registra = (s: Stato) => {
    if (s.manca || s.nStrade > maxStrade) return;
    const k = conStrade ? s.nStrade : s.lavori, prec = archivio.get(k);
    if (prec && s.valuta < prec.valutaOra - 1e-6) return;
    // se le caselle dell'ostacolo restano vuote non serve toglierlo (se le strade da parcheggiare ci stanno lo stesso)
    let ostacolo = s.amb.ostacolo;
    if (ostacolo >= 0) {
      const b = bitOstacolo[ostacolo]!;
      let vuote = -ostacoli[ostacolo]!.length, sopra = false;
      for (let r = 1; r <= R; r++) { vuote += contaBit(s.vuote[r]!); if (b[r]! & ~s.vuote[r]!) sopra = true; }
      if (!sopra && vuote >= esistenti - s.nStrade) ostacolo = -1;
    }
    // a parità di valuta meglio senza togliere l'ostacolo, poi con meno lavori
    if (prec && s.valuta < prec.valutaOra + 1e-6) {
      const conO = ostacolo >= 0, precO = prec.ostacolo >= 0;
      if (conO !== precO ? conO : s.lavori >= prec.lavori) return;
    }
    const strade: number[] = [];
    if (conStrade) for (let r = 1; r <= R; r++) for (let c = 1; c <= C; c++) if ((s.strade[r]! >>> c) & 1) strade.push((r - 1) * C + c - 1);
    const edifici: EdificioPiazzato[] = [];
    for (let i = 0; i < s.n; i++) { const t = s.t[i]!; edifici.push({ id: tipi[t]!.id, row: s.r[i]! - 1, col: s.c[i]! - 1, w: largo[t]!, h: alto[t]!, collegato: vuoleStrada[t]! > 0 && s.coll[i]! > 0 }); }
    archivio.set(k, { valutaOra: s.valuta, lavori: s.lavori, ostacolo, amb: { row: s.amb.row, col: s.amb.col }, strade, edifici });
  };

  /** Toglie una strada a caso. */
  const levaStrada = (s: Stato) => {
    if (!s.nStrade) return;
    let j = caso(s.nStrade), r = 1;
    for (;; r++) { const q = contaBit(s.strade[r]!); if (j < q) break; j -= q; }
    let x = s.strade[r]!;
    while (j--) x &= x - 1;
    const b = x & -x;
    s.strade[r]! &= ~b; s.vuote[r]! |= b; s.nStrade--;
  };
  /** Aggiunge una strada accanto alla rete o all'Ambasciata, togliendo l'edificio che c'è sotto. */
  const mettiStrada = (s: Stato) => {
    const S = s.strade, { base, suAmb } = s.amb;
    let n = 0;
    for (let r = 1; r <= R; r++) { angoli[r] = ((((S[r]! << 1) | (S[r]! >>> 1) | S[r - 1]! | S[r + 1]!) & base[r]!) | suAmb[r]!) & ~S[r]!; n += contaBit(angoli[r]!); }
    if (!n) return;
    let j = caso(n), r = 1;
    for (;; r++) { const q = contaBit(angoli[r]!); if (j < q) break; j -= q; }
    let x = angoli[r]!;
    while (j--) x &= x - 1;
    const b = x & -x;
    if (!(s.vuote[r]! & b)) sgombra(s, r, 31 - Math.clz32(b), 1, 1);
    s.vuote[r]! &= ~b; S[r]! |= b; s.nStrade++;
  };
  /** Parte da una disposizione data (quello che non ci sta si salta). */
  const carica = (s: Stato, strade: number[], edifici: ReadonlyArray<{ id: string; row: number; col: number }>) => {
    for (const q of strade) { const r = Math.floor(q / C) + 1, b = 1 << ((q % C) + 1); if (s.vuote[r]! & b) { s.vuote[r]! &= ~b; s.strade[r]! |= b; } }
    for (const e of edifici) {
      const t = indice.get(e.id);
      if (t === undefined || s.conto[t]! >= maxT[t]! || e.row < 0 || e.col < 0 || e.row + alto[t]! > R || e.col + largo[t]! > C) continue;
      const m = maschera[t]! << (e.col + 1);
      let ok = true;
      for (let i = 0; i < alto[t]!; i++) if ((s.vuote[e.row + 1 + i]! & m) !== m) { ok = false; break; }
      if (ok) metti(s, t, e.row + 1, e.col + 1);
    }
  };

  /** Passa a un altro posto: via chi sta sotto l'Ambasciata nuova o sull'ostacolo che torna. */
  const vaiA = (s: Stato, p: Posto) => {
    if (p.row !== s.amb.row || p.col !== s.amb.col) sgombra(s, p.row + 1, p.col + 1, A.w, A.h);
    if (s.amb.ostacolo >= 0 && s.amb.ostacolo !== p.ostacolo) for (const q of ostacoli[s.amb.ostacolo]!) sgombra(s, q.row + 1, q.col + 1, 1, 1);
    for (let r = 1; r <= R; r++) { s.vuote[r]! |= p.base[r]! & ~s.amb.base[r]!; s.strade[r]! &= p.base[r]!; s.vuote[r]! &= p.base[r]!; }
    s.amb = p;
  };
  /** L'Ambasciata scivola di una casella (a volte due o tre), togliendo quello che trova. */
  const spostaAmbasciata = (s: Stato): boolean => {
    const d = (rnd() < 0.7 ? 1 : 2 + caso(2)) * (rnd() < 0.5 ? 1 : -1), inRiga = rnd() < 0.5;
    const col = s.amb.col + (inRiga ? d : 0), row = s.amb.row + (inRiga ? 0 : d);
    const p = row >= 0 && col >= 0 && row < R && col < C ? postoIn.get(chiavePosto(row, col, s.amb.ostacolo)) : undefined;
    if (!p) return false;
    vaiA(s, p);
    return true;
  };
  /** Si toglie un altro ostacolo (o nessuno) con l'Ambasciata dov'è. */
  const cambiaOstacolo = (s: Stato): boolean => {
    const o = caso(ostacoli.length + 1) - 1, p = o === s.amb.ostacolo ? undefined : postoIn.get(chiavePosto(s.amb.row, s.amb.col, o));
    if (!p) return false;
    vaiA(s, p);
    return true;
  };

  if (!posti.length) return;
  let cur = new Stato(R, T, celle, posti[0]!), pr = new Stato(R, T, celle, posti[0]!);
  /** Voto di ogni posizione dell'Ambasciata provata: la migliore fine di giro. */
  const voti = new Map<Posto, number>();
  const stradeOra = (req.stradeOra ?? []).filter((q) => q.row >= 0 && q.col >= 0 && q.row < R && q.col < C).map((q) => q.row * C + q.col);
  const postiOra = rif.ambasciata ? posti.filter((p) => p.row === rif.ambasciata!.row && p.col === rif.ambasciata!.col) : [], posOra = postiOra[0];

  // ripresa: le soluzioni già trovate entrano nell'archivio
  const vuota = (p: Posto) => {
    cur.amb = p; cur.n = 0; cur.nStrade = 0; cur.pop = 0; cur.conto.fill(0); cur.vuote.set(p.base); cur.strade.fill(0);
  };
  for (const pt of req.partenze ?? []) {
    const o = pt.ostacolo ? ostacoli.findIndex((x) => x.some((q) => q.row === pt.ostacolo![0]!.row && q.col === pt.ostacolo![0]!.col)) : -1;
    const p = postoIn.get(chiavePosto(pt.ambasciata.row, pt.ambasciata.col, o));
    if (!p) continue;
    vuota(p); carica(cur, pt.celleStrada.map((q) => q.row * C + q.col), pt.edifici);
    rete(cur); conti(cur); registra(cur);
  }

  for (let giro = 1; Date.now() < scadenza; giro++) {
    // dove: un assaggio, una soluzione da riprendere, la mappa di adesso o una posizione che promette
    let posto = posti[caso(posti.length)]!, mosse = MOSSE_GIRO * (giro % 4 === 0 ? 3 : 1), caldo = 0.25;
    let ripresa: Voce | null = null, daOra = false;
    const x = rnd();
    if (posti.length > 1 && (giro <= Math.min(ASSAGGI, posti.length) || x < 0.12)) {
      if (giro === 1 && posOra) posto = posOra; else for (let q = 0; q < 5 && voti.has(posto); q++) posto = posti[caso(posti.length)]!;
      mosse = MOSSE_ASSAGGIO;
    } else if (archivio.size > 3 && x < 0.42) {
      ripresa = [...archivio.values()][caso(archivio.size)]!;
      posto = postoIn.get(chiavePosto(ripresa.amb.row, ripresa.amb.col, ripresa.ostacolo))!; caldo = 0.15;
    } else if (posOra && conOra && x < (conStrade ? 0.47 : 0.65)) {
      posto = postiOra[caso(postiOra.length)]!; daOra = true; caldo = 0.1;
    } else if (posti.length > 1) {
      const o = [...voti].sort((a, b) => b[1] - a[1]);
      posto = o[Math.floor(o.length * 0.25 * rnd() * rnd())]![0];
    }
    vuota(posto);
    // quante strade: un tetto (tutti i numeri di strade) o un costo (il compromesso lo trova lui)
    let tetto = maxStrade, costoStrada = 0, costoLavoro = conOra ? 0.003 * valMax : 0;
    if (conStrade) {
      if (ripresa || rnd() < 0.6) { costoStrada = 0.02 * densita; tetto = Math.min(maxStrade, ripresa ? ripresa.strade.length + caso(4) : 1 + caso(rnd() < 0.2 ? 4 : Math.max(3, ...archivio.keys()) + 3)); }
      else costoStrada = densita * 0.03 * Math.pow(40, rnd());
    } else if (conOra && rnd() < 0.7) costoLavoro = 0.01 * valMax * Math.pow(100, rnd());
    const punteggio = (s: Stato) => s.valuta - 1.5 * valMax * s.manca - costoStrada * s.nStrade - costoLavoro * s.lavori;
    if (ripresa) carica(cur, ripresa.strade, ripresa.edifici);
    else if (daOra) carica(cur, stradeOra, rif.edifici);
    else if (conStrade) mettiStrada(cur);
    rete(cur); riempi(cur); cur.punti = punteggio(cur); registra(cur);

    const raffredda = Math.log(0.02 / caldo) / mosse;
    let temperatura = 0;
    for (let i = 0; i < mosse; i++) {
      if ((i & 63) === 0) {
        temperatura = caldo * valMax * Math.exp(raffredda * i);
        if (Date.now() > scadenza) break;
      }
      pr.copia(cur);
      const m = rnd();
      if (posti.length > 1 && rnd() < SPOSTA) {
        if (!(ostacoli.length && (posizioni.length === 1 || rnd() < 0.3) ? cambiaOstacolo(pr) : spostaAmbasciata(pr))) continue;
      } else if (conStrade && m < 0.65) {
        // strade: sposta (0,35), aggiungi (0,15), togli (0,15)
        if (m < 0.35 || m >= 0.5 || pr.nStrade >= tetto) levaStrada(pr);
        if (m < 0.5) mettiStrada(pr);
      } else if (m < (conStrade ? 0.8 : 0.45)) {
        for (let q = rnd() < 0.5 ? 2 : 1; q > 0 && pr.n; q--) leva(pr, caso(pr.n));
      } else if (!conStrade && conOra && m < 0.6) {
        // un edificio di adesso torna al suo posto
        const e = rif.edifici[caso(rif.edifici.length)]!, t = indice.get(e.id);
        if (t === undefined) continue;
        sgombra(pr, e.row + 1, e.col + 1, largo[t]!, alto[t]!);
        carica(pr, [], [e]);
      } else {
        const h = 2 + caso(3), w = 2 + caso(3);
        sgombra(pr, 1 + caso(Math.max(1, R - h + 1)), 1 + caso(Math.max(1, C - w + 1)), w, h);
      }
      // ogni tanto via una residenza staccata: forse la popolazione basta anche senza
      if (conStrade && rnd() < 0.2) for (let q = pr.n - 1; q >= 0; q--) if (!pr.coll[q] && popT[pr.t[q]!]! > 0) { leva(pr, q); break; }
      rete(pr);
      if (pr.nStrade > tetto) continue;
      riempi(pr);
      pr.punti = punteggio(pr);
      if (pr.punti >= cur.punti || rnd() < Math.exp((pr.punti - cur.punti) / temperatura)) { const s = cur; cur = pr; pr = s; registra(cur); }
    }
    if (posti.length > 1) voti.set(cur.amb, Math.max(voti.get(cur.amb) ?? -Infinity, cur.manca ? -Infinity : cur.valuta - 0.3 * densita * cur.nStrade - costoLavoro * cur.lavori));
    avvisa();
  }
}

/** Dall'archivio ai tentativi: ritocchi (`rimettiAmbasciata`, `rimettiAlPosto`), residenze staccate
 *  inutili tolte, strade in più parcheggiate; solo quelli che producono più di tutti quelli con meno
 *  strade (senza strade: con meno lavori). */
function tentativi(req: RichiestaOttimizzatore, archivio: Archivio): Tentativo[] {
  const C = req.colonne;
  const popDi = new Map([...req.fisse.map((f) => f.tipo), ...req.residenze, ...(req.produttori ?? [])].map((t) => [t.id, t.pop]));
  const conValuta = new Set([...req.residenze, ...(req.produttori ?? [])].map((t) => t.id));
  const casella = (s: number) => ({ row: Math.floor(s / C), col: s % C });
  const qui = new Set((req.edificiOra ?? []).map((e) => e.id + ":" + e.row + ":" + e.col));
  const out: Tentativo[] = [];
  for (const [, a] of [...archivio].sort((x, y) => x[0] - y[0])) {
    if (out.length && a.valutaOra <= out[out.length - 1]!.valutaOra + 1e-6) continue;
    let edifici = a.edifici.map((e) => ({ ...e }));
    let popolazione = edifici.reduce((s, e) => s + popDi.get(e.id)!, 0);
    // (richiesta utente) se la popolazione basta il buco resta vuoto: via le residenze staccate che non
    // servono, tranne quelle che ci sono già (toglierle sarebbe un lavoro) e le copie col lucchetto
    if (!req.senzaStrade) edifici = edifici.filter((e) => {
      const p = popDi.get(e.id)!;
      if (e.collegato || p <= 0 || p > popolazione || req.minimi?.[e.id] || qui.has(e.id + ":" + e.row + ":" + e.col)) return true;
      popolazione -= p;
      return false;
    });
    const ambasciata = rimettiAmbasciata(req, a.amb, a.strade, edifici);
    rimettiAlPosto(edifici, req.edificiOra);
    const collegate: Record<string, number> = {};
    for (const e of edifici) if (e.collegato && conValuta.has(e.id)) collegate[e.id] = (collegate[e.id] ?? 0) + 1;
    const t: Tentativo = { strade: a.strade.length, valutaOra: a.valutaOra, ambasciata, celleStrada: a.strade.map(casella), edifici, popolazione, collegate, parcheggiate: [], ...(a.ostacolo >= 0 ? { ostacolo: req.ostacoli![a.ostacolo]! } : {}) };
    if (req.senzaStrade) {
      t.lavori = contaLavori(req, ambasciata, edifici);
      // i ritocchi possono togliere lavori: chi ora ne ha di più e non produce di più esce
      while (out.length && out[out.length - 1]!.lavori! >= t.lavori) out.pop();
    }
    // strade già costruite in più: in caselle vuote, prima dove sono adesso (restano ferme)
    const inPiu = (req.stradeEsistenti ?? 0) - a.strade.length;
    if (inPiu > 0) {
      const A = req.ambasciata, piene = new Set(a.strade);
      const segna = (e: { row: number; col: number; w: number; h: number }) => { for (let i = 0; i < e.h; i++) for (let j = 0; j < e.w; j++) piene.add((e.row + i) * C + e.col + j); };
      segna({ ...ambasciata, ...A }); edifici.forEach(segna);
      const tolto = new Set(t.ostacolo?.map((q) => q.row * C + q.col)), vuota = (s: number) => (!!req.libere[s] || tolto.has(s)) && !piene.has(s);
      const scelte = new Set((req.stradeOra ?? []).map((s) => s.row * C + s.col).filter(vuota).slice(0, inPiu));
      for (let s = 0; s < req.righe * C && scelte.size < inPiu; s++) if (vuota(s)) scelte.add(s);
      t.parcheggiate = [...scelte].map(casella);
    }
    out.push(t);
  }
  return out;
}

/** Ricerca completa (banco di prova o un worker con le sue posizioni). `progresso` riceve i
 *  tentativi man mano, al massimo ogni AVVISO_MS. */
export function ottimizza(req: RichiestaOttimizzatore, progresso?: (t: Tentativo[]) => void): Tentativo[] {
  const posizioni = req.posizioni ?? (req.ambasciataFissa ? [req.ambasciataFissa] : posizioniAmbasciata(req));
  const archivio: Archivio = new Map();
  let ultimoAvviso = 0;
  ricerca(req, posizioni, Date.now() + req.tempoMs, archivio, () => {
    if (!progresso || Date.now() - ultimoAvviso < AVVISO_MS) return;
    ultimoAvviso = Date.now();
    progresso(tentativi(req, archivio));
  });
  return tentativi(req, archivio);
}

/** Unisce i tentativi di più worker: per ogni numero di strade il migliore, poi solo quelli
 *  che producono più di tutti i tentativi con meno strade. A parità di valuta, come nel singolo worker:
 *  prima chi non toglie l'ostacolo, poi chi ha meno lavori (27/12/2026: prima vinceva il primo arrivato). */
export function unisciTentativi(liste: Tentativo[][], req: RichiestaOttimizzatore): Tentativo[] {
  // (08/12/2026) senza strade la chiave è il numero di lavori
  const chiave = (t: Tentativo) => t.lavori ?? t.strade;
  const lavori = (t: Tentativo) => contaLavori(req, t.ambasciata, t.edifici);
  const meglio = (t: Tentativo, p: Tentativo) => (Math.abs(t.valutaOra - p.valutaOra) > 1e-9 ? t.valutaOra > p.valutaOra
    : !!t.ostacolo !== !!p.ostacolo ? !t.ostacolo : t !== p && lavori(t) < lavori(p));
  const perK = new Map<number, Tentativo>();
  for (const l of liste) for (const t of l) {
    const p = perK.get(chiave(t));
    if (!p || meglio(t, p)) perK.set(chiave(t), t);
  }
  const out: Tentativo[] = [];
  for (const t of [...perK.values()].sort((a, b) => chiave(a) - chiave(b))) {
    if (!out.length || t.valutaOra > out[out.length - 1]!.valutaOra + 1e-9) out.push(t);
  }
  return out;
}
