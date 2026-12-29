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
 * riempie subito il vuoto; il resto resta dov'è. (29/12/2026) Oppure si mette per forza un edificio, togliendo
 * quelli che trova, o si copia un riquadro da un'altra soluzione. La mossa si accetta come in una ricottura
 * simulata.
 * Un giro parte da vuoto, dalla mappa di adesso o da una soluzione già trovata, con un tetto o un
 * costo delle strade diverso ogni volta (così si coprono tutti i numeri di strade), e su una posizione
 * dell'Ambasciata: prima un assaggio di tante, poi di più quelle che promettono (`chePromette`). Ogni posizione
 * tiene le sue soluzioni e riparte anche da quelle. I worker cercano tutti dappertutto, con semi diversi, e si
 * passano le soluzioni (`semina`).
 * «Togli un ostacolo» (`ostacoli`): al massimo uno, quello che rende di più. Per la ricerca un posto è la
 * coppia posizione dell'Ambasciata + ostacolo tolto (o nessuno).
 * Modulo puro (nessun React): gira nel worker e nel banco di prova (node).
 */
import { MAX_COLONNE, contaBit, mulberry32 } from "./comuni";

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
  seme?: number;
  /** (28/11/2026) "Blocca l'Ambasciata" acceso: l'Ambasciata resta qui (spostarla nel gioco è
   *  un'operazione lunga e complessa). */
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
  partenze?: Partenza[];
}

/** Quello che serve di una soluzione per ripartire da lei. */
export type Partenza = Pick<Tentativo, "ambasciata" | "celleStrada" | "edifici" | "ostacolo">;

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
function posizioniAmbasciata(req: RichiestaOttimizzatore): Array<{ row: number; col: number }> {
  if (req.ambasciataFissa) return [req.ambasciataFissa];
  const { righe: R, colonne: C, libere: L, ambasciata: A, ambasciataOra: o } = req;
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
  // (08/12/2026, utente) quella di adesso c'è sempre (la riduzione per simmetria poteva toglierla)
  if (o && !out.some((p) => p.row === o.row && p.col === o.col)) out.push({ row: o.row, col: o.col });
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
 *  (`base`, e quante sono), caselle libere accanto (righe di bit). Poi le soluzioni migliori trovate lì, quanti giri
 *  ci sono partiti da vuoto e la somma delle loro rese (1 = come la migliore di tutte con le stesse strade). */
interface Posto { row: number; col: number; ostacolo: number; base: Int32Array; suAmb: Int32Array; celle: number; archivio: Archivio; giri: number; resa: number }

/** Una disposizione in corso. Righe e colonne hanno la cornice (+1 rispetto alla mappa). I conti (valuta,
 *  collegati, popolazione…) si aggiornano a ogni edificio messo o tolto, non si rifanno da capo. */
class Stato {
  /** Edifici: tipo, riga, colonna, collegato (0/1; chi non vuole la strada conta come collegato). */
  n = 0;
  t: Int16Array; r: Int16Array; c: Int16Array; coll: Uint8Array;
  /** Quanti edifici per tipo. */
  conto: Int32Array;
  /** Righe di bit: caselle vuote, strade e caselle accanto alle strade. */
  vuote: Int32Array; strade: Int32Array; accanto: Int32Array;
  nStrade = 0; pop = 0; valuta = 0; lavori = 0;
  /** Edifici che stanno dove sono adesso, e caselle occupate da strade ed edifici. */
  fermi = 0; occupate = 0;
  /** Cose che mancano perché la disposizione valga (edifici obbligati, popolazione, posto per le strade). */
  manca = 0;
  /** Punteggio secondo il giro in corso. */
  punti = 0;
  constructor(righe: number, tipi: number, massimo: number, public amb: Posto) {
    this.t = new Int16Array(massimo); this.r = new Int16Array(massimo); this.c = new Int16Array(massimo); this.coll = new Uint8Array(massimo);
    this.conto = new Int32Array(tipi);
    this.vuote = new Int32Array(righe + 2); this.strade = new Int32Array(righe + 2); this.accanto = new Int32Array(righe + 2);
  }
  /** (array corti: un ciclo costa meno di `set`) */
  copia(o: Stato) {
    const n = (this.n = o.n), T = this.conto.length, R = this.vuote.length;
    for (let i = 0; i < n; i++) { this.t[i] = o.t[i]!; this.r[i] = o.r[i]!; this.c[i] = o.c[i]!; this.coll[i] = o.coll[i]!; }
    for (let i = 0; i < T; i++) this.conto[i] = o.conto[i]!;
    for (let i = 0; i < R; i++) { this.vuote[i] = o.vuote[i]!; this.strade[i] = o.strade[i]!; this.accanto[i] = o.accanto[i]!; }
    this.nStrade = o.nStrade; this.pop = o.pop; this.valuta = o.valuta; this.fermi = o.fermi; this.occupate = o.occupate; this.amb = o.amb;
  }
  /** Solo l'Ambasciata. */
  vuota(p: Posto) {
    this.amb = p; this.n = this.nStrade = this.pop = this.valuta = this.fermi = this.occupate = 0;
    this.vuote.set(p.base); for (const x of [this.strade, this.accanto, this.conto]) x.fill(0);
  }
}

/** Soluzione di un archivio: la migliore per numero di strade (senza strade: per numero di lavori). `strade` =
 *  caselle, `edifici` = tipo, collegato, riga e colonna in un numero solo (gli archivi sono tanti, uno per posto). */
interface Voce { valutaOra: number; lavori: number; ostacolo: number; amb: { row: number; col: number }; strade: number[]; edifici: number[] }
type Archivio = Map<number, Voce>;

/** Dove può stare un edificio nuovo: accanto a una strada collegata, lontano dalle strade, ovunque. */
const ACCANTO = 1, LONTANO = 2, OVUNQUE = 0;

/** Mosse di un giro intero e di un assaggio di una posizione dell'Ambasciata. */
const MOSSE_GIRO = 12000, MOSSE_ASSAGGIO = 6000;
/** Posizioni dell'Ambasciata assaggiate prima di approfondire le migliori. */
const ASSAGGI = 20;
/** Quanto spesso, se si può, una mossa sposta l'Ambasciata, copia un riquadro da un'altra soluzione, mette
 *  per forza un edificio. */
const SPOSTA = 0.03, TRAPIANTA = 0.05, INSERISCI = 0.3;
/** Quanto vale, durante la ricerca, la popolazione che avanza rispetto al produttore che ne rende di più. */
const PREMIO_POPOLAZIONE = 0.3;
/** Temperatura a fine giro: una quota della valuta del tipo che rende di più, ma mai sotto una quota di quello che
 *  rende di meno. (30/12/2026) Con una casa sola sbloccata la prima congelava tutto: nessuna casa si toglieva più. */
const FREDDO = 0.02, FREDDO_MINIMO = 0.25;

/** Ricerca della disposizione (worker o banco di prova), un pezzo alla volta: `avanza` va avanti per `ms` e dà i
 *  tentativi, se ne ha trovati di migliori; `semina` riceve le soluzioni degli altri worker. */
export function cercatore(req: RichiestaOttimizzatore): { avanza: (ms: number) => Tentativo[] | null; semina: (partenze: ReadonlyArray<Partenza>) => void } | null {
  const R = req.righe, C = req.colonne, A = req.ambasciata;
  // (anche le righe stanno in una parola: `righeT`, `con2x2`)
  if (Math.max(R, C) > MAX_COLONNE) throw new Error(`mappa troppo grande: ${R}×${C}`);
  const rnd = mulberry32(req.seme ?? 1);
  const caso = (n: number) => Math.floor(rnd() * n);
  const conStrade = !req.senzaStrade;
  const archivio: Archivio = new Map();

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
  /** Tipi della stessa misura (indice): il posto si cerca una volta sola. */
  const misure = [...new Set(tipi.map((t) => t.w + "×" + t.h))], misura = Int32Array.from(tipi, (t) => misure.indexOf(t.w + "×" + t.h)), G = misure.length;
  const indice = new Map(tipi.map((t, i) => [t.id, i]));
  /** Valuta del tipo che rende di più e valuta per casella: le unità di misura di temperature e costi. */
  const valMax = Math.max(0, ...valT) || 1, densita = Math.max(0, ...tipi.map((t) => t.valutaOra / (t.w * t.h))) || 0.1;
  /** Temperatura a fine giro rispetto a `valMax`. */
  const freddo = Math.max(FREDDO, (FREDDO_MINIMO * Math.min(valMax, ...valT.filter((v) => v > 0))) / valMax);
  /** Quanto costa una cosa che manca: sempre più di quello che si può mettere al posto di una manifattura. */
  const multa = 1.5 * Math.max(valMax, densita * Math.max(0, ...req.fisse.map((f) => f.tipo.w * f.tipo.h)));
  /** Valore di un abitante che avanza, fino a una volta e mezza quelli del produttore che ne vuole di più. */
  const premioPop = PREMIO_POPOLAZIONE * Math.max(0, ...tipi.map((t) => (t.pop < 0 && !t.fissa ? -t.valutaOra / t.pop : 0))), popUtile = 1.5 * Math.max(0, ...tipi.map((t) => -t.pop));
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
    return { row, col, ostacolo, base, suAmb, celle: base.reduce((s, x) => s + contaBit(x), 0), archivio: new Map(), giri: 0, resa: 0 };
  };
  const posti: Posto[] = [], posizioni = posizioniAmbasciata(req);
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
  if (!posti.length) return null;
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

  /** Un bit a caso fra gli n accesi di `m`; `bitR` = la sua riga. */
  let bitR = 0;
  const bitACaso = (m: Int32Array, n: number) => {
    let j = caso(n);
    for (bitR = 1; ; bitR++) { const q = contaBit(m[bitR]!); if (j < q) break; j -= q; }
    let x = m[bitR]!;
    while (j--) x &= x - 1;
    return x & -x;
  };
  /** Posto del primo bit acceso: colonna in una riga di caselle, riga in una parola di righe. */
  const primo = (b: number) => 31 - Math.clz32(b & -b);

  const tocca = (s: Stato, t: number, r: number, c: number) => {
    if (!conStrade) return true;
    const m = maschera[t]! << c, W = s.accanto;
    for (let i = 0; i < alto[t]!; i++) if (W[r + i]! & m) return true;
    return false;
  };

  /** La mossa in corso ha cambiato le strade. */
  let stradeCambiate = false;
  const V = new Int32Array(R + 2);
  /** Dopo un cambio delle strade: toglie quelle staccate dall'Ambasciata, calcola le caselle accanto e chi è
   *  collegato. */
  const rete = (s: Stato) => {
    if (!conStrade) return;
    const S = s.strade, W = s.accanto, suAmb = s.amb.suAmb;
    const riga = (r: number) => {
      const v = V[r]!;
      let x = v | (S[r]! & (V[r - 1]! | V[r + 1]!)), y;
      do { y = x; x |= S[r]! & ((x << 1) | (x >>> 1)); } while (x !== y);
      V[r] = x;
      return x !== v;
    };
    for (let r = 1; r <= R; r++) V[r] = S[r]! & suAmb[r]!;
    for (let cambia = true; cambia;) {
      cambia = false;
      for (let r = 1; r <= R; r++) if (S[r] && riga(r)) cambia = true;
      for (let r = R; r >= 1; r--) if (S[r] && riga(r)) cambia = true;
    }
    for (let r = 1; r <= R; r++) {
      const via = S[r]! & ~V[r]!;
      if (via) { const q = contaBit(via); S[r]! ^= via; s.vuote[r]! |= via; s.nStrade -= q; s.occupate -= q; }
    }
    for (let r = 1; r <= R; r++) W[r] = (S[r]! << 1) | (S[r]! >>> 1) | S[r - 1]! | S[r + 1]!;
    for (let i = 0; i < s.n; i++) {
      const t = s.t[i]!, c = !vuoleStrada[t] || tocca(s, t, s.r[i]!, s.c[i]!) ? 1 : 0;
      if (c !== s.coll[i]) { s.coll[i] = c; s.valuta += c ? valT[t]! : -valT[t]!; }
    }
  };

  // ── posti liberi ──
  /** Righe (bit) dove può stare l'angolo di un edificio del tipo t. */
  const righeT = Int32Array.from(tipi, (t) => (t.h <= R ? ((2 << (R - t.h)) - 1) << 1 : 0));
  /** Righe (bit) già guardate in questo riempimento e, di queste, quelle con un quadrato 2×2 libero: nelle altre
   *  non ci sta quasi niente. */
  let guardate = 0, con2x2 = 0;
  /** Misure rimaste senza posto in questo riempimento, accanto alle strade o lontano: non si guardano più. */
  const pienoA = new Uint8Array(G), pienoL = new Uint8Array(G);
  /** Angoli possibili dell'ultimo `contaAngoli`, e le righe (bit) che ne hanno. */
  const angoli = new Int32Array(R + 2);
  let righeAngoli = 0;
  /** Angoli dove il tipo t ci sta (in `angoli`); restituisce quanti sono. */
  const contaAngoli = (s: Stato, t: number, dove: 0 | 1 | 2) => {
    const w = largo[t]!, h = alto[t]!, g = misura[t]!, F = s.vuote, W = s.accanto;
    righeAngoli = 0;
    if (dove === ACCANTO ? pienoA[g] : dove === LONTANO ? pienoL[g] : 0) return 0;
    let n = 0;
    if (area[t]! <= s.amb.celle - s.occupate) {
      let righe = righeT[t]!;
      if (w > 1 && h > 1) {
        for (let m = righe & ~guardate; m; m &= m - 1) { const r = primo(m), x = F[r]! & F[r + 1]!; if (x & (x >>> 1)) con2x2 |= 1 << r; }
        guardate |= righe; righe &= con2x2;
      }
      for (; righe; righe &= righe - 1) {
        const r = primo(righe);
        let x = F[r]!;
        for (let i = 1; x && i < h; i++) x &= F[r + i]!;
        for (let j = 1; x && j < w; j++) x &= x >>> 1;
        if (x && dove && conStrade) {
          let y = W[r]!;
          for (let i = 1; i < h; i++) y |= W[r + i]!;
          let z = y;
          for (let j = 1; j < w; j++) z |= y >>> j;
          x &= dove === ACCANTO ? z : ~z;
        }
        if (x) { angoli[r] = x; righeAngoli |= 1 << r; n += contaBit(x); }
      }
    }
    if (!n) { if (dove === ACCANTO) pienoA[g] = 1; else if (dove === LONTANO) pienoL[g] = 1; }
    return n;
  };
  const metti = (s: Stato, t: number, r: number, c: number) => {
    const m = maschera[t]! << c, n = s.n++, k = !vuoleStrada[t] || tocca(s, t, r, c) ? 1 : 0;
    for (let i = 0; i < alto[t]!; i++) s.vuote[r + i]! &= ~m;
    const cambiate = (((2 << alto[t]!) - 1) << (r - 1)) & con2x2;
    guardate &= ~cambiate; con2x2 &= ~cambiate;
    s.t[n] = t; s.r[n] = r; s.c[n] = c; s.coll[n] = k;
    if (k) s.valuta += valT[t]!;
    if (conOra) s.fermi += (ora[t]![r]! >>> c) & 1;
    s.conto[t]!++; s.pop += popT[t]!; s.occupate += area[t]!;
  };
  const leva = (s: Stato, i: number) => {
    const t = s.t[i]!, r = s.r[i]!, m = maschera[t]! << s.c[i]!, u = --s.n;
    for (let j = 0; j < alto[t]!; j++) s.vuote[r + j]! |= m;
    if (s.coll[i]) s.valuta -= valT[t]!;
    if (conOra) s.fermi -= (ora[t]![r]! >>> s.c[i]!) & 1;
    s.conto[t]!--; s.pop -= popT[t]!; s.occupate -= area[t]!;
    if (i !== u) { s.t[i] = s.t[u]!; s.r[i] = s.r[u]!; s.c[i] = s.c[u]!; s.coll[i] = s.coll[u]!; }
  };
  /** Toglie gli edifici che toccano il rettangolo. */
  const sgombra = (s: Stato, r0: number, c0: number, w: number, h: number) => {
    for (let q = s.n - 1; q >= 0; q--) {
      const t = s.t[q]!;
      if (s.r[q]! < r0 + h && s.r[q]! + alto[t]! > r0 && s.c[q]! < c0 + w && s.c[q]! + largo[t]! > c0) leva(s, q);
    }
  };
  /** Mette un edificio con l'angolo lì, se tutte le caselle sono vuote. */
  const mettiSePuoi = (s: Stato, t: number, r: number, c: number) => {
    if (r < 1 || c < 1 || r + alto[t]! > R + 1 || c + largo[t]! > C + 1 || s.conto[t]! >= maxT[t]!) return;
    const m = maschera[t]! << c;
    for (let i = 0; i < alto[t]!; i++) if ((s.vuote[r + i]! & m) !== m) return;
    metti(s, t, r, c);
  };

  /** Mette un edificio nel migliore di qualche posto a caso (più il suo posto di adesso, se è libero):
   *  quello che copre meno bordo strada e tocca più cose. false se non ci sta. */
  const piazza = (s: Stato, t: number, dove: 0 | 1 | 2): boolean => {
    const n = contaAngoli(s, t, dove);
    if (!n) return false;
    const w = largo[t]!, h = alto[t]!, F = s.vuote, W = s.accanto, qui = ora[t]!;
    let mr = 0, mc = 0, mv = -Infinity;
    const valuta = (r: number, c: number, bonus: number) => {
      const m = maschera[t]! << c, lati = (1 << (c - 1)) | (1 << (c + w));
      let bordo = 0, contatti = contaBit(~F[r - 1]! & m) + contaBit(~F[r + h]! & m);
      for (let i = 0; i < h; i++) { bordo += contaBit(W[r + i]! & m); contatti += contaBit(~F[r + i]! & lati); }
      const v = contatti - 1.5 * bordo + bonus + rnd() * 3;
      if (v > mv) { mv = v; mr = r; mc = c; }
    };
    if (conOra && quantiOra[t]) for (let m = righeAngoli; m; m &= m - 1) {
      const r = primo(m), x = angoli[r]! & qui[r]!;
      if (x) { valuta(r, primo(x), 2); break; }
    }
    for (let k = Math.min(3, n); k > 0; k--) {
      let j = caso(n), r: number;
      for (let m = righeAngoli; ; m &= m - 1) { r = primo(m); const q = contaBit(angoli[r]!); if (j < q) break; j -= q; }
      let x = angoli[r]!;
      while (j--) x &= x - 1;
      valuta(r, primo(x), 0);
    }
    metti(s, t, mr, mc);
    return true;
  };

  const ordine = new Int32Array(T), priorita = new Float64Array(T), quantiAngoli = new Int32Array(G);
  /** Riempie il vuoto lasciato da una mossa e rifà i conti. */
  const riempi = (s: Stato) => {
    // manifatture e produttori rimasti senza strada: via (i produttori col lucchetto restano)
    if (stradeCambiate) for (let i = s.n - 1; i >= 0; i--) { const t = s.t[i]!; if (!s.coll[i] && popT[t]! <= 0 && (fissa[t] || !minT[t])) leva(s, i); }
    guardate = con2x2 = 0;
    for (let g = 0; g < G; g++) { pienoA[g] = pienoL[g] = 0; quantiAngoli[g] = -1; }
    // chi ha posto, prima le fisse (le grandi davanti), poi gli altri per valuta o per valuta a casella, con un disturbo
    const perCasella = rnd() < 0.5;
    let quanti = 0;
    for (let t = 0; t < T; t++) {
      if (s.conto[t]! >= maxT[t]!) continue;
      if (vuoleStrada[t]) { const g = misura[t]!; if (quantiAngoli[g]! < 0) quantiAngoli[g] = contaAngoli(s, t, ACCANTO); if (!quantiAngoli[g]) continue; }
      const p = fissa[t] ? 1e9 * area[t]! * (0.7 + 0.6 * rnd()) : (valT[t]! * (0.4 + 1.2 * rnd())) / (perCasella ? area[t]! : 1);
      let j = quanti++ - 1;
      while (j >= 0 && priorita[j]! < p) { priorita[j + 1] = priorita[j]!; ordine[j + 1] = ordine[j]!; j--; }
      priorita[j + 1] = p; ordine[j + 1] = t;
    }
    for (let q = 0; q < quanti; q++) {
      const t = ordine[q]!;
      while (s.conto[t]! < maxT[t]!) {
        if (!vuoleStrada[t]) { if (!piazza(s, t, LONTANO) && !piazza(s, t, OVUNQUE)) break; continue; }
        if (!fissa[t] && popT[t]! < 0 && s.pop + popT[t]! < 0) {
          // manca popolazione: una residenza lontano dalle strade, se poi il produttore ci sta
          if (!contaAngoli(s, t, ACCANTO)) break;
          let ok = false;
          for (const x of residenze) if (s.conto[x]! < maxT[x]! && s.pop + popT[t]! + popT[x]! >= 0 && piazza(s, x, LONTANO)) { ok = true; break; }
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
  /** Cosa manca e quanti lavori. */
  const conti = (s: Stato) => {
    let manca = s.pop < 0 ? 1 : 0, lavori = altriOra - s.fermi + (rif.ambasciata && (rif.ambasciata.row !== s.amb.row || rif.ambasciata.col !== s.amb.col) ? 1 : 0);
    for (let t = 0; t < T; t++) { manca += Math.max(0, minT[t]! - s.conto[t]!); lavori += Math.max(quantiOra[t]!, s.conto[t]!); }
    // le strade già costruite in più vanno parcheggiate in caselle vuote
    if (esistenti > s.nStrade && s.amb.celle - s.occupate < esistenti - s.nStrade) manca++;
    s.manca = manca; s.lavori = lavori;
  };

  /** Edifici di una soluzione (riga e colonna con la cornice). */
  const edificiDi = (v: Voce) => v.edifici.map((e) => ({ t: e >> 11, coll: (e >> 10) & 1, r: (e >> 5) & 31, c: e & 31 }));
  /** Soluzioni entrate nell'archivio di tutte. */
  let trovate = 0;
  const registra = (s: Stato) => {
    if (s.manca || s.nStrade > maxStrade) return;
    const k = conStrade ? s.nStrade : s.lavori, qui = s.amb.archivio.get(k);
    if (qui && s.valuta < qui.valutaOra - 1e-6) return;
    // se le caselle dell'ostacolo restano vuote non serve toglierlo (se le strade da parcheggiare ci stanno lo stesso)
    let ostacolo = s.amb.ostacolo;
    if (ostacolo >= 0) {
      const b = bitOstacolo[ostacolo]!;
      let sopra = false;
      for (let r = 1; r <= R; r++) if (b[r]! & ~s.vuote[r]!) sopra = true;
      if (!sopra && s.amb.celle - s.occupate - ostacoli[ostacolo]!.length >= esistenti - s.nStrade) ostacolo = -1;
    }
    // a parità di valuta meglio senza togliere l'ostacolo, poi con meno lavori
    const batte = (v: Voce | undefined) => !v || (Math.abs(s.valuta - v.valutaOra) > 1e-6 ? s.valuta > v.valutaOra : (ostacolo >= 0) !== (v.ostacolo >= 0) ? ostacolo < 0 : s.lavori < v.lavori);
    if (!batte(qui)) return;
    const strade: number[] = [], edifici: number[] = [];
    if (conStrade) for (let r = 1; r <= R; r++) for (let c = 1; c <= C; c++) if ((s.strade[r]! >>> c) & 1) strade.push((r - 1) * C + c - 1);
    for (let i = 0; i < s.n; i++) edifici.push((((s.t[i]! << 1) | s.coll[i]!) << 10) | (s.r[i]! << 5) | s.c[i]!);
    const voce: Voce = { valutaOra: s.valuta, lavori: s.lavori, ostacolo, amb: { row: s.amb.row, col: s.amb.col }, strade, edifici };
    s.amb.archivio.set(k, voce);
    if (batte(archivio.get(k))) { trovate++; archivio.set(k, voce); }
  };

  // ── mosse ──
  const cambiaStrada = (s: Stato, r: number, b: number, su: boolean) => {
    if (su) { s.vuote[r]! &= ~b; s.strade[r]! |= b; } else { s.vuote[r]! |= b; s.strade[r]! &= ~b; }
    s.nStrade += su ? 1 : -1; s.occupate += su ? 1 : -1; stradeCambiate = true;
  };
  /** Toglie una strada a caso. */
  const levaStrada = (s: Stato) => {
    if (s.nStrade) { const b = bitACaso(s.strade, s.nStrade); cambiaStrada(s, bitR, b, false); }
  };
  const prossime = new Int32Array(R + 2);
  /** Aggiunge una strada accanto alla rete o all'Ambasciata, togliendo l'edificio che c'è sotto. */
  const mettiStrada = (s: Stato) => {
    const S = s.strade, { base, suAmb } = s.amb;
    let n = 0;
    for (let r = 1; r <= R; r++) { prossime[r] = ((((S[r]! << 1) | (S[r]! >>> 1) | S[r - 1]! | S[r + 1]!) & base[r]!) | suAmb[r]!) & ~S[r]!; n += contaBit(prossime[r]!); }
    if (!n) return;
    const b = bitACaso(prossime, n), r = bitR;
    if (!(s.vuote[r]! & b)) sgombra(s, r, primo(b), 1, 1);
    cambiaStrada(s, r, b, true);
  };
  /** Mette per forza un edificio di un tipo a caso accanto alla strada (le residenze a volte ovunque), togliendo
   *  quello che trova: fra due posti, quello che costa meno. */
  const inserisci = (s: Stato): boolean => {
    const t = caso(T);
    if (!vuoleStrada[t] || !maxT[t]) return false;
    if (s.conto[t]! >= maxT[t]!) { let j = caso(s.conto[t]!); for (let i = 0; i < s.n; i++) if (s.t[i] === t && j-- === 0) { leva(s, i); break; } }
    const w = largo[t]!, h = alto[t]!, base = s.amb.base, S = s.strade, W = s.accanto, m0 = maschera[t]!;
    const ovunque = !conStrade || (popT[t]! > 0 && rnd() < 0.3);
    let mr = 0, mc = 0, minimo = Infinity;
    for (let prove = 0, buoni = 0; prove < 24 && buoni < 2; prove++) {
      let r = 1 + caso(R), c = 1 + caso(C);
      if (!ovunque) {
        let x = W[r]! & base[r]! & ~S[r]!;
        if (!x) continue;
        for (let j = caso(contaBit(x)); j > 0; j--) x &= x - 1;
        c = primo(x) - caso(w); r -= caso(h);
      }
      if (r < 1 || c < 1 || r + h > R + 1 || c + w > C + 1) continue;
      let ok = true;
      for (let i = 0; i < h; i++) if ((base[r + i]! & ~S[r + i]! & (m0 << c)) !== m0 << c) { ok = false; break; }
      if (!ok) continue;
      let costo = 0;
      for (let q = 0; q < s.n; q++) {
        const u = s.t[q]!, ur = s.r[q]!, uc = s.c[q]!;
        if (ur >= r + h || ur + alto[u]! <= r || uc >= c + w || uc + largo[u]! <= c) continue;
        if (u === t && ur === r && uc === c) { ok = false; break; }
        costo += (s.coll[q] ? valT[u]! : 0) + 0.05 * valMax;
      }
      if (!ok) continue;
      buoni++;
      if (costo < minimo) { minimo = costo; mr = r; mc = c; }
    }
    if (!mr) return false;
    sgombra(s, mr, mc, w, h); metti(s, t, mr, mc);
    return true;
  };
  /** Copia un riquadro (strade ed edifici) da un'altra soluzione dello stesso posto. */
  const trapianta = (s: Stato): boolean => {
    let v: Voce | null = null, n = 0;
    for (const e of s.amb.archivio.values()) if (rnd() * ++n < 1) v = e;
    if (!v || n < 2) return false;
    const h = Math.min(R, 3 + caso(6)), w = Math.min(C, 3 + caso(6)), r0 = 1 + caso(R - h + 1), c0 = 1 + caso(C - w + 1);
    const dentro = (r: number, c: number, eh: number, ew: number) => r < r0 + h && r + eh > r0 && c < c0 + w && c + ew > c0;
    sgombra(s, r0, c0, w, h);
    if (conStrade) {
      for (let r = r0; r < r0 + h; r++) for (let x = s.strade[r]! & (((1 << w) - 1) << c0); x; x &= x - 1) cambiaStrada(s, r, x & -x, false);
      for (const q of v.strade) { const r = Math.floor(q / C) + 1, c = (q % C) + 1; if (dentro(r, c, 1, 1)) cambiaStrada(s, r, 1 << c, true); }
    }
    rete(s); stradeCambiate = true;
    for (const { t, r, c } of edificiDi(v)) if (dentro(r, c, alto[t]!, largo[t]!)) mettiSePuoi(s, t, r, c);
    return true;
  };
  /** Parte da una disposizione data (quello che non ci sta si salta). */
  const carica = (s: Stato, strade: number[], edifici: ReadonlyArray<{ t: number | undefined; r: number; c: number }>) => {
    for (const q of strade) { const r = Math.floor(q / C) + 1, b = 1 << ((q % C) + 1); if (s.vuote[r]! & b) cambiaStrada(s, r, b, true); }
    rete(s); stradeCambiate = true;
    for (const { t, r, c } of edifici) if (t !== undefined) mettiSePuoi(s, t, r, c);
  };
  const conTipo = (edifici: ReadonlyArray<{ id: string; row: number; col: number }>) => edifici.map((e) => ({ t: indice.get(e.id), r: e.row + 1, c: e.col + 1 }));

  /** Passa a un altro posto: via chi sta sotto l'Ambasciata nuova o sull'ostacolo che torna. */
  const vaiA = (s: Stato, p: Posto) => {
    if (p.row !== s.amb.row || p.col !== s.amb.col) sgombra(s, p.row + 1, p.col + 1, A.w, A.h);
    if (s.amb.ostacolo >= 0 && s.amb.ostacolo !== p.ostacolo) for (const q of ostacoli[s.amb.ostacolo]!) sgombra(s, q.row + 1, q.col + 1, 1, 1);
    for (let r = 1; r <= R; r++) {
      const via = contaBit(s.strade[r]! & ~p.base[r]!);
      s.nStrade -= via; s.occupate -= via;
      s.vuote[r]! |= p.base[r]! & ~s.amb.base[r]!; s.strade[r]! &= p.base[r]!; s.vuote[r]! &= p.base[r]!;
    }
    s.amb = p; stradeCambiate = true;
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

  let cur = new Stato(R, T, celle, posti[0]!), pr = new Stato(R, T, celle, posti[0]!);
  const stradeOra = (req.stradeOra ?? []).filter((q) => q.row >= 0 && q.col >= 0 && q.row < R && q.col < C).map((q) => q.row * C + q.col);
  const postiOra = rif.ambasciata ? posti.filter((p) => p.row === rif.ambasciata!.row && p.col === rif.ambasciata!.col) : [], posOra = postiOra[0];

  // ── giro in corso ──
  let giro = 0, mosse = 0, i = 0, caldo = 0, raffredda = 0, temperatura = 0;
  let tetto = maxStrade, costoStrada = 0, costoLavoro = 0;
  const punteggio = (s: Stato) => s.valuta - multa * s.manca - costoStrada * s.nStrade - costoLavoro * s.lavori + premioPop * Math.min(s.pop, popUtile);

  const semina = (partenze: ReadonlyArray<Partenza>) => {
    const s = new Stato(R, T, celle, posti[0]!);
    for (const pt of partenze) {
      const o = pt.ostacolo ? ostacoli.findIndex((x) => x.some((q) => q.row === pt.ostacolo![0]!.row && q.col === pt.ostacolo![0]!.col)) : -1;
      const p = postoIn.get(chiavePosto(pt.ambasciata.row, pt.ambasciata.col, o));
      if (!p) continue;
      s.vuota(p); carica(s, pt.celleStrada.map((q) => q.row * C + q.col), conTipo(pt.edifici));
      conti(s); registra(s);
    }
  };
  semina(req.partenze ?? []);

  /** Quanto si produce al massimo con `k` strade o meno (senza strade: lavori). */
  const valutaCon = (k: number) => { let m = 0; for (const [q, v] of archivio) if (q <= k && v.valutaOra > m) m = v.valutaOra; return m; };
  /** Un posto che promette e la sua soluzione, per un numero di strade (senza strade: di lavori): metà delle volte
   *  quello con cui si produce di più, se no uno a caso. (30/12/2026) Conta quanto produce la soluzione migliore del
   *  posto e, tre volte tanto, quanto rendono in media i giri partiti lì da vuoto: con poche case da mettere tante
   *  posizioni sono a pari merito, e quella giusta si riconosce solo dalla media. */
  const chePromette = () => {
    let k = 0, top = -1, giri = 0, resa = 0;
    for (const [q, v] of archivio) if (v.valutaOra > top + 1e-6 || (v.valutaOra > top - 1e-6 && q < k)) { top = v.valutaOra; k = q; }
    const numeri = [...archivio.keys()], o: Array<{ posto: Posto; voce: Voce; voto: number }> = [];
    if (rnd() >= 0.5) { k = numeri[caso(numeri.length)]!; top = valutaCon(k); }
    for (const p of posti) { giri += p.giri; resa += p.resa; }
    const media = resa / Math.max(1, giri);
    for (const posto of posti) {
      let voce: Voce | null = null;
      for (const [q, v] of posto.archivio) if (q <= k && (!voce || v.valutaOra > voce.valutaOra)) voce = v;
      // tre giri nella media in più a tutti: uno solo fortunato non basta. A pari merito, a caso
      if (voce) o.push({ posto, voce, voto: voce.valutaOra / (top || 1) + (3 * (posto.resa + 3 * media)) / (posto.giri + 3) + 1e-6 * rnd() });
    }
    o.sort((a, b) => b.voto - a.voto);
    return { ...o[Math.floor(o.length * 0.15 * rnd() * rnd())]!, k };
  };
  /** Da dove è partito il giro, se da vuoto: alla fine prende la resa. */
  let daVuoto: Posto | null = null;

  /** Da dove parte il prossimo giro, quanto dura, quanto costano strade e lavori. */
  const nuovoGiro = () => {
    giro++;
    // dove: un assaggio, una soluzione da riprendere, la mappa di adesso o un posto che promette (da vuoto o dalla
    // sua soluzione)
    let posto = posti[caso(posti.length)]!, ripresa: Voce | null = null, daOra = false, limite = 0;
    mosse = MOSSE_GIRO * (giro % 4 === 0 ? 3 : 1); caldo = 0.25;
    const x = rnd();
    if (posti.length > 1 && (giro <= Math.min(ASSAGGI, posti.length) || x < 0.12)) {
      if (giro === 1 && posOra) posto = posOra; else for (let q = 0; q < 5 && posto.archivio.size; q++) posto = posti[caso(posti.length)]!;
      mosse = MOSSE_ASSAGGIO;
    } else if (archivio.size > 3 && x < 0.42) {
      ripresa = [...archivio.values()][caso(archivio.size)]!;
      posto = postoIn.get(chiavePosto(ripresa.amb.row, ripresa.amb.col, ripresa.ostacolo))!; caldo = 0.15;
    } else if (posOra && conOra && x < (conStrade ? 0.47 : 0.65)) {
      posto = postiOra[caso(postiOra.length)]!; daOra = true; caldo = 0.1;
    } else if (posti.length > 1 && archivio.size) {
      const p = chePromette();
      posto = p.posto; limite = p.k + caso(4);
      if (rnd() < 0.5) { ripresa = p.voce; caldo = 0.15; }
    }
    // quante strade: un tetto (tutti i numeri di strade) o un costo (il compromesso lo trova lui). Senza strade
    // il costo è dei lavori (29/12/2026: anche negli insediamenti appena fondati, dove le soluzioni con pochi
    // edifici uscivano solo per caso)
    tetto = maxStrade; costoStrada = 0; costoLavoro = conOra || !conStrade ? 0.003 * valMax : 0;
    if (conStrade) {
      if (limite || ripresa || rnd() < 0.6) { costoStrada = 0.02 * densita; tetto = Math.min(maxStrade, limite || (ripresa ? ripresa.strade.length + caso(4) : 1 + caso(rnd() < 0.2 ? 4 : Math.max(3, ...archivio.keys()) + 3))); }
      else costoStrada = densita * 0.03 * Math.pow(40, rnd());
    } else if (rnd() < 0.7) costoLavoro = 0.01 * valMax * Math.pow(100, rnd());
    daVuoto = ripresa || daOra ? null : posto;
    cur.vuota(posto);
    if (ripresa) carica(cur, ripresa.strade, edificiDi(ripresa));
    else if (daOra) carica(cur, stradeOra, conTipo(rif.edifici));
    else if (conStrade) { mettiStrada(cur); rete(cur); }
    riempi(cur); cur.punti = punteggio(cur); registra(cur);
    caldo = Math.max(caldo, freddo); raffredda = Math.log(freddo / caldo) / mosse; i = 0;
  };

  /** Toglie un pezzo di `pr`. false = mossa impossibile. */
  const togli = (): boolean => {
    if (posti.length > 1 && rnd() < SPOSTA) return ostacoli.length && (posizioni.length === 1 || rnd() < 0.3) ? cambiaOstacolo(pr) : spostaAmbasciata(pr);
    if (rnd() < TRAPIANTA) return trapianta(pr);
    if (rnd() < INSERISCI) return inserisci(pr);
    const m = rnd();
    if (conStrade && m < 0.65) {
      // strade: sposta (0,35), aggiungi (0,15), togli (0,15)
      if (m < 0.35 || m >= 0.5 || pr.nStrade >= tetto) levaStrada(pr);
      if (m < 0.5) mettiStrada(pr);
    } else if (m < (conStrade ? 0.8 : 0.45)) {
      for (let q = rnd() < 0.5 ? 2 : 1; q > 0 && pr.n; q--) leva(pr, caso(pr.n));
    } else if (!conStrade && conOra && m < 0.6) {
      // un edificio di adesso torna al suo posto
      const e = rif.edifici[caso(rif.edifici.length)]!, t = indice.get(e.id);
      if (t === undefined) return false;
      sgombra(pr, e.row + 1, e.col + 1, largo[t]!, alto[t]!);
      mettiSePuoi(pr, t, e.row + 1, e.col + 1);
    } else {
      const h = 2 + caso(3), w = 2 + caso(3);
      sgombra(pr, 1 + caso(Math.max(1, R - h + 1)), 1 + caso(Math.max(1, C - w + 1)), w, h);
    }
    return true;
  };

  const edificiPiazzati = (v: Voce): EdificioPiazzato[] => edificiDi(v).map(({ t, coll, r, c }) => ({ id: tipi[t]!.id, row: r - 1, col: c - 1, w: largo[t]!, h: alto[t]!, collegato: vuoleStrada[t]! > 0 && coll > 0 }));
  const avanza = (ms: number) => {
    const scadenza = Date.now() + ms, prima = trovate;
    lavora: while (Date.now() < scadenza) {
      if (i >= mosse) nuovoGiro();
      for (; i < mosse; i++) {
        if ((i & 63) === 0) {
          temperatura = caldo * valMax * Math.exp(raffredda * i);
          if (Date.now() > scadenza) break lavora;
        }
        pr.copia(cur);
        stradeCambiate = false;
        if (!togli()) continue;
        // ogni tanto via una residenza staccata: forse la popolazione basta anche senza
        if (conStrade && rnd() < 0.2) for (let q = pr.n - 1; q >= 0; q--) if (!pr.coll[q] && popT[pr.t[q]!]! > 0) { leva(pr, q); break; }
        if (stradeCambiate) { rete(pr); if (pr.nStrade > tetto) continue; }
        riempi(pr);
        pr.punti = punteggio(pr);
        if (pr.punti >= cur.punti || rnd() < Math.exp((pr.punti - cur.punti) / temperatura)) { const s = cur; cur = pr; pr = s; registra(cur); }
      }
      if (daVuoto) {
        daVuoto.giri++;
        if (!cur.manca) daVuoto.resa += cur.valuta / (valutaCon(!conStrade ? cur.lavori : tetto < maxStrade ? tetto : cur.nStrade) || 1);
      }
    }
    return trovate > prima ? tentativi(req, archivio, edificiPiazzati) : null;
  };
  return { avanza, semina };
}

/** Dall'archivio ai tentativi: ritocchi (`rimettiAmbasciata`, `rimettiAlPosto`), residenze staccate
 *  inutili tolte, strade in più parcheggiate; solo quelli che producono più di tutti quelli con meno
 *  strade (senza strade: con meno lavori). */
function tentativi(req: RichiestaOttimizzatore, archivio: Archivio, edificiPiazzati: (v: Voce) => EdificioPiazzato[]): Tentativo[] {
  const C = req.colonne;
  const popDi = new Map([...req.fisse.map((f) => f.tipo), ...req.residenze, ...(req.produttori ?? [])].map((t) => [t.id, t.pop]));
  const conValuta = new Set([...req.residenze, ...(req.produttori ?? [])].map((t) => t.id));
  const casella = (s: number) => ({ row: Math.floor(s / C), col: s % C });
  const qui = new Set((req.edificiOra ?? []).map((e) => e.id + ":" + e.row + ":" + e.col));
  const out: Tentativo[] = [];
  for (const [, a] of [...archivio].sort((x, y) => x[0] - y[0])) {
    if (out.length && a.valutaOra <= out[out.length - 1]!.valutaOra + 1e-6) continue;
    let edifici = edificiPiazzati(a);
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
