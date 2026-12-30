/**
 * Ottimizzatore della diplomazia degli insediamenti (28/11/2026, nato per i Mughal; ricerca riscritta
 * il 23/12/2026 e il 30/12/2026).
 *
 * Generico: niente nomi di edifici qui dentro. Cosa si costruisce (`costruibili`), le catene
 * dell'Ambasciata (`catene`) e quanto pesa togliere ogni residenza (`peso`) arrivano con la richiesta,
 * dalla configurazione dell'insediamento (insediamenti/registro.ts). Gli esempi qui sotto sono quelli
 * dei Mughal.
 *
 * Per sbloccare i livelli dell'incursione serve una diplomazia totale ≥ una soglia (102 … 1260).
 * Regole (dall'utente):
 * - si possono togliere senza penalità le manifatture e le Bhavan; togliere uno Shanti costa,
 *   togliere un Haveli costa di più (gli edifici grandi sono lunghi da ricostruire);
 * - nessuna residenza nuova: la popolazione viene solo da quelle che restano (anche staccate
 *   dalla strada) e non deve mai essere negativa;
 * - si costruiscono solo i `costruibili`; ogni altro edificio si tiene, anche spostato, o si toglie.
 *   Danno diplomazia anche senza strada;
 * - le strade non si tolgono mai: si mettono dove capita negli spazi che avanzano;
 * - l'Ambasciata e tutto il resto si possono spostare;
 * - l'obiettivo è il minimo indispensabile: una volta sbloccato il livello si demolisce tutto, quindi
 *   niente margine. A parità di Haveli e Shanti tolti vince chi fa meno lavori (edifici tolti + nuovi +
 *   spostati, strade e Ambasciata comprese); la tabella mostra ogni compromesso non dominato fra
 *   grandi tolti, lavori, attesa e ricostruzione.
 *
 * Catene dei Mughal (dalle definizioni del gioco, ChainStartAbility / ChainLinkAbility "chain_mughals"):
 * l'Ambasciata (6×9) ha tre attacchi: sopra (Canale 3×2 sopra le colonne 2–4), sotto (Canale
 * 3×2 sotto le colonne 2–4) e a destra (Vialetto 2×3 accanto alle righe 4–6). I Canali si
 * impilano in verticale, i Vialetti si mettono in fila verso destra. Bonus per posizione nella
 * catena: Canale +10/+20/+30, Vialetto +5/+10/+15/+20/+25; oltre, la catena si allunga senza
 * bonus (resta la diplomazia base).
 *
 * Ricerca «togli e riempi» (come quella della produzione): si tiene una disposizione completa, di
 * solito a partire dalla mappa di adesso, e a ogni mossa se ne cambia un pezzo (un edificio da
 * costruire sopra quello che c'è, qualche edificio tolto o rimesso, un riquadro sgombrato); poi si
 * sistema: gli edifici di adesso che ci stanno tornano al loro posto, si costruisce finché si arriva
 * alla soglia, si toglie il superfluo. Strade ed edifici da una casella (rune, lanterne, sculture…)
 * non si piazzano: stanno in qualunque casella vuota, basta contarli. La mossa si accetta come in una
 * ricottura simulata sul numero di lavori, più quanto si passano i limiti del giro.
 * (30/12/2026) Ogni giro ha i suoi limiti, da cui escono le righe della tabella: una combinazione di
 * attesa e ricostruzione (i tempi possibili sono pochi), spesso una che batterebbe la ★; oppure quelli
 * di una soluzione già trovata, per farla con meno lavori, o uno più stretto, per trovarne una nuova.
 * I worker cercano tutti dappertutto, con semi diversi, e si passano le soluzioni (`semina`).
 * Modulo puro (nessun React): gira nel worker e nel banco di prova (node).
 */
import { MAX_COLONNE, contaBit, mulberry32 } from "./comuni";

export interface TipoDipl {
  id: string;
  w: number;
  h: number;
  /** Popolazione data (>0, residenze) o richiesta (<0, diplomatici). */
  pop: number;
  /** Diplomazia base. */
  dipl: number;
}

export interface RichiestaDiplomazia {
  righe: number;
  colonne: number;
  /** righe×colonne, 1 = casella utilizzabile. */
  libere: Uint8Array | number[];
  ambasciata: { w: number; h: number };
  /** Diplomazia da raggiungere. */
  soglia: number;
  /** Strade da rimettere tutte (1×1). */
  strade: number;
  /** Residenze presenti, con le loro posizioni di adesso. `peso`:
   *  costo di toglierne una (0 = libera, 1 = media, 2 = pesante; Mughal: Bhavan, Shanti, Haveli). */
  residenze: Array<{ tipo: TipoDipl; peso: 0 | 1 | 2; posizioni: Array<{ row: number; col: number }> }>;
  /** Diplomatici già costruiti (Chhatri, Baldacchino, Chahar bagh) con le loro posizioni: se ne
   *  tengono al massimo tanti quanti sono adesso (mai nuovi). */
  diplomatici: Array<{ tipo: TipoDipl; posizioni: Array<{ row: number; col: number }> }>;
  /** Edifici che si possono costruire (Mughal: Canale d'acqua e Vialetto, se sbloccati), in ordine
   *  di preferenza a parità di diplomazia. */
  costruibili: TipoDipl[];
  /** Catene che partono dall'Ambasciata (anche di tipi non sbloccati: valgono per quelli che ci sono). */
  catene: CatenaDipl[];
  /** Posizione dell'Ambasciata adesso (si prova per prima). */
  ambasciataOra?: { row: number; col: number };
  seme?: number;
  /** (28/11/2026) "Blocca l'Ambasciata" acceso: l'Ambasciata resta in `ambasciataOra`. */
  ambasciataFissa?: boolean;
  /** Ripresa dalla pausa: le soluzioni già trovate, da cui la ricerca riparte. */
  partenze?: TentativoDipl[];
  /** Disposizione di adesso, strade comprese (Ambasciata esclusa): per contare i lavori e
   *  come punto di partenza della ricerca. `pop` e `dipl` servono anche per le manifatture. (30/12/2026, utente)
   *  `staccato`: vuole la strada e non la tocca, quindi non produce: fra le copie uguali si demolisce prima lui. */
  ora?: Array<PezzoDipl & { pop: number; dipl: number; staccato?: boolean }>;
  /** Id della strada (nella disposizione di adesso). */
  idStrada?: string;
  /** (07/12/2026, utente) Tipi col lucchetto della legenda: tutte le copie di adesso (`ora`) restano,
   *  anche spostate. */
  tenuti?: string[];
  /** (05/12/2026, utente) Secondi di costruzione per tipo e fase di ricostruzione dopo la missione
   *  (1 = residenze, 2 = produttori e manifatture, che aspettano la popolazione; assente = non si
   *  ricostruisce): per Attesa e Ricostruzione di ogni tentativo. */
  tempi?: Record<string, number>;
  ricostruzione?: Record<string, 1 | 2>;
}

/** Lavori per passare dalla disposizione di adesso a quella del tentativo. */
export interface Lavori { tolti: number; nuovi: number; spostati: number }
export const totaleLavori = (l: Lavori) => l.tolti + l.nuovi + l.spostati;

interface PezzoDipl { id: string; row: number; col: number; w: number; h: number }

export interface TentativoDipl {
  /** Residenze di peso 2 tolte (Mughal: Haveli). */
  pesantiTolti: number;
  /** Residenze di peso 1 tolte (Mughal: Shanti). */
  mediTolti: number;
  /** Manifatture tolte. */
  manifTolte: number;
  diplomazia: number;
  popolazione: number;
  ambasciata: { row: number; col: number };
  /** Tutti gli edifici tranne l'Ambasciata e le strade. */
  edifici: PezzoDipl[];
  strade: Array<{ row: number; col: number }>;
  /** Edifici per tipo (strade escluse). */
  conti: Record<string, number>;
  /** Edifici tolti, nuovi e spostati (strade e Ambasciata comprese) rispetto ad adesso. Negli spostati anche chi
   *  produce e prende il posto di uno staccato uguale, demolito al suo posto. */
  lavori: Lavori;
  /** (05/12/2026, utente) Secondi: attesa = costruzione più lunga fra i tipi che aumentano;
   *  ricostruzione = residenze tolte (la più lunga) + produttori e manifatture tolti (il più lungo). */
  attesa: number;
  ricostr: number;
}

/**
 * Catena che parte dall'Ambasciata: il primo pezzo (tipo `id`) ha l'angolo in (r, c) rispetto
 * all'angolo dell'Ambasciata, ognuno dei successivi si sposta di (dr, dc). `bonus`: diplomazia in
 * più per posizione (1°, 2°, …); oltre, la catena continua senza bonus.
 */
export interface CatenaDipl { id: string; r: number; c: number; dr: number; dc: number; bonus: number[] }

/** Chiave numerica di una casella (anche fuori mappa: le catene possono uscire dai bordi). */
const chiavePos = (r: number, c: number) => (r + 2048) * 8192 + c + 2048;

/**
 * Diplomazia di una disposizione qualsiasi: base di ogni edificio + bonus delle catene che
 * partono dall'Ambasciata. Usata anche dal planner per la pillola DIPL.
 */
export function diplomaziaDisposizione(
  pezzi: Array<{ id: string; row: number; col: number; w: number; h: number }>,
  ambasciata: { row: number; col: number } | null,
  base: (id: string) => number,
  catene: CatenaDipl[],
): number {
  let tot = 0;
  const pos = new Map<number, string>();
  for (const p of pezzi) { tot += base(p.id); pos.set(chiavePos(p.row, p.col), p.id); }
  if (!ambasciata) return tot;
  for (const ct of catene) {
    let r = ambasciata.row + ct.r, c = ambasciata.col + ct.c;
    for (let i = 0; pos.get(chiavePos(r, c)) === ct.id; i++, r += ct.dr, c += ct.dc) tot += ct.bonus[i] ?? 0;
  }
  return tot;
}

/** Posizioni valide dell'Ambasciata (tutte: le catene non sono simmetriche). */
export function posizioniAmbasciataDipl(req: Pick<RichiestaDiplomazia, "righe" | "colonne" | "libere" | "ambasciata">): Array<{ row: number; col: number }> {
  const { righe: R, colonne: C, libere: L, ambasciata: A } = req;
  const out: Array<{ row: number; col: number }> = [];
  for (let r = 0; r + A.h <= R; r++) for (let c = 0; c + A.w <= C; c++) {
    let ok = true;
    for (let i = 0; i < A.h && ok; i++) for (let j = 0; j < A.w; j++) if (!L[(r + i) * C + c + j]) { ok = false; break; }
    if (ok) out.push({ row: r, col: c });
  }
  return out;
}

/** (08/12/2026, bug dell'utente) chiave di una soluzione nella lista: oltre a residenze tolte e lavori
 *  anche i conti per tipo e la posizione dell'Ambasciata (due soluzioni con gli stessi tolti e lavori
 *  ma un'attesa diversa avevano la stessa chiave: due ★ e due righe evidenziate insieme). */
export function chiaveTentativoDipl(tt: { pesantiTolti: number; mediTolti: number; lavori: Lavori; conti: Record<string, number>; ambasciata: { row: number; col: number } }): string {
  const conti = Object.entries(tt.conti).filter(([, n]) => n).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, n]) => id + "=" + n).join(",");
  return `${tt.pesantiTolti}:${tt.mediTolti}:${totaleLavori(tt.lavori)}:${tt.ambasciata.row},${tt.ambasciata.col}:${conti}`;
}

/** (08/12/2026) Lavori fra la disposizione di adesso (`ora`, strade comprese, Ambasciata a `ambOra`) e
 *  una nuova (`pezzi` + `strade`, Ambasciata ad `amb`): anche per l'Ultima missione. */
export function lavoriTra(ora: ReadonlyArray<{ id: string; row: number; col: number }>, C: number, idStrada: string | undefined, ambOra: { row: number; col: number } | undefined,
  amb: { row: number; col: number }, pezzi: ReadonlyArray<{ id: string; row: number; col: number }>, strade: ReadonlyArray<{ row: number; col: number }>): Lavori {
  const prima = new Map<string, Set<number>>(), dopo = new Map<string, number[]>();
  for (const p of ora) { let x = prima.get(p.id); if (!x) prima.set(p.id, (x = new Set())); x.add(p.row * C + p.col); }
  const metti = (id: string, k: number) => { let x = dopo.get(id); if (!x) dopo.set(id, (x = [])); x.push(k); };
  for (const p of pezzi) metti(p.id, p.row * C + p.col);
  for (const s of strade) metti(idStrada ?? "strada", s.row * C + s.col);
  const l: Lavori = { tolti: 0, nuovi: 0, spostati: 0 };
  for (const id of new Set([...prima.keys(), ...dopo.keys()])) {
    const a = prima.get(id) ?? new Set<number>(), b = dopo.get(id) ?? [];
    const fermi = b.filter((k) => a.has(k)).length;
    l.tolti += Math.max(0, a.size - b.length);
    l.nuovi += Math.max(0, b.length - a.size);
    l.spostati += Math.min(a.size, b.length) - fermi;
  }
  const o = ambOra;
  if (o && (o.row !== amb.row || o.col !== amb.col)) l.spostati++;
  return l;
}

// ── ricerca ──────────────────────────────────────────────────────────────

/** Mosse di un giro intero e di un assaggio di una posizione dell'Ambasciata. */
const MOSSE_GIRO = 10000, MOSSE_ASSAGGIO = 3000;
/** Temperatura all'inizio di un giro, all'inizio di uno che riparte da una soluzione, e alla fine. */
const CALDO = 1.2, CALDO_RIPRESA = 0.7, FREDDO = 0.12;
/** Quando si vuole restare entro i limiti di una soluzione: lavori che costa ogni edificio tolto in più. */
const PESO_PESANTE = 8, PESO_MEDIO = 5, PESO_MANIF = 3;
/** Costo di una copia tolta che il giro vuole tenere, e di ogni casella che manca all'edificio da una casella (poi per `pesoVincoli`). */
const PESO_COPIA = 4, PESO_CASELLA = 0.5;

/** Una posizione dell'Ambasciata: caselle libere senza di lei, strade ed edifici da una casella di adesso che restano
 *  scoperti (righe di bit; `coperte` = tutti e due), posti con bonus delle catene (angoli con la cornice; `somma[k]` =
 *  bonus dei primi k). */
interface Posto { row: number; col: number; spostata: number; celle: number; base: Int32Array; strade: Int32Array; unita: Int32Array; coperte: Int32Array;
  catene: Array<{ t: number; n: number; r: number[]; c: number[]; somma: number[] }> }

/** Una disposizione in corso. Righe e colonne hanno la cornice (+1 rispetto alla mappa). Strade ed edifici da una
 *  casella non sono pezzi: basta che trovino caselle vuote, e quelli di adesso sono fermi finché nessuno li copre.
 *  I conti si aggiornano a ogni pezzo messo o tolto. */
class Stato {
  n = 0;
  t: Int16Array; r: Int16Array; c: Int16Array;
  conto: Int32Array; vuote: Int32Array;
  /** Per tipo: edifici staccati dalla strada rimasti al loro posto di adesso. */
  staccati: Int32Array;
  /** Posti occupati di ogni catena (bit). */
  occ: Int32Array;
  libere = 0; ferme = 0; fermeU = 0; fermi = 0; pop = 0; base = 0; bonus = 0;
  dipl = 0; manca = 0; lavori = 0; scambi = 0; pesanti = 0; medi = 0; manif = 0; attesa = 0; ricostr = 0; punti = 0; valido = false;
  constructor(righe: number, tipi: number, massimo: number, catene: number, public amb: Posto) {
    this.t = new Int16Array(massimo); this.r = new Int16Array(massimo); this.c = new Int16Array(massimo);
    this.conto = new Int32Array(tipi); this.staccati = new Int32Array(tipi); this.vuote = new Int32Array(righe + 2); this.occ = new Int32Array(catene);
  }
  copia(o: Stato) {
    const n = (this.n = o.n), T = this.conto.length, R = this.vuote.length, K = this.occ.length;
    for (let i = 0; i < n; i++) { this.t[i] = o.t[i]!; this.r[i] = o.r[i]!; this.c[i] = o.c[i]!; }
    for (let i = 0; i < T; i++) { this.conto[i] = o.conto[i]!; this.staccati[i] = o.staccati[i]!; }
    for (let i = 0; i < R; i++) this.vuote[i] = o.vuote[i]!;
    for (let i = 0; i < K; i++) this.occ[i] = o.occ[i]!;
    this.libere = o.libere; this.ferme = o.ferme; this.fermeU = o.fermeU; this.fermi = o.fermi; this.pop = o.pop; this.base = o.base; this.bonus = o.bonus; this.amb = o.amb;
  }
}

/** Ricerca, un pezzo alla volta (worker e banco di prova): `avanza` va avanti per `ms` e dà le soluzioni se sono
 *  cambiate; `semina` riceve quelle degli altri worker. null = l'Ambasciata non sta da nessuna parte. */
export function cercatoreDiplomazia(req: RichiestaDiplomazia): { avanza: (ms: number) => TentativoDipl[] | null; semina: (l: ReadonlyArray<TentativoDipl>) => void } | null {
  const R = req.righe, C = req.colonne, A = req.ambasciata;
  if (Math.max(R, C) > MAX_COLONNE) throw new Error(`mappa troppo grande: ${R}×${C}`);
  const posizioni = req.ambasciataFissa && req.ambasciataOra ? [req.ambasciataOra] : posizioniAmbasciataDipl(req);
  if (!posizioni.length) return null;
  const rnd = mulberry32(req.seme ?? 1);
  const caso = (n: number) => Math.floor(rnd() * n);
  const tuttiOra = req.ora ?? [], edificiOra = tuttiOra.filter((o) => o.id !== req.idStrada);

  // tipi: quelli costruibili (quanti si vuole) e quelli che ci sono (mai più di adesso)
  const pesoDi = new Map(req.residenze.map((x) => [x.tipo.id, x.peso]));
  const tipi: TipoDipl[] = [...req.costruibili];
  const aggiungiTipo = (t: TipoDipl) => { if (!tipi.some((x) => x.id === t.id)) tipi.push(t); };
  for (const x of [...req.residenze, ...req.diplomatici]) aggiungiTipo(x.tipo);
  for (const o of edificiOra) aggiungiTipo({ id: o.id, w: o.w, h: o.h, pop: o.pop, dipl: o.dipl });
  const T = tipi.length, nCostr = req.costruibili.length;
  const indice = new Map(tipi.map((t, i) => [t.id, i]));
  const largo = Int32Array.from(tipi, (t) => t.w), alto = Int32Array.from(tipi, (t) => t.h), area = Int32Array.from(tipi, (t) => t.w * t.h);
  const popT = Float64Array.from(tipi, (t) => t.pop), diplT = Float64Array.from(tipi, (t) => t.dipl);
  const maschera = Int32Array.from(tipi, (t) => (1 << t.w) - 1);
  const pesoT = Int32Array.from(tipi, (t) => pesoDi.get(t.id) ?? 0);
  const tempoT = Float64Array.from(tipi, (t) => req.tempi?.[t.id] ?? 0), faseT = Int32Array.from(tipi, (t) => req.ricostruzione?.[t.id] ?? 0);
  const manifT = Uint8Array.from(tipi, (t, i) => (faseT[i] === 2 && !t.dipl ? 1 : 0));
  /** L'edificio da costruire che occupa una casella (runa, lanterna, totem…; −1 = non c'è): non si piazza, si conta. */
  const U = tipi.findIndex((t, i) => i < nCostr && t.w === 1 && t.h === 1 && !t.pop && t.dipl > 0), diplU = U < 0 ? 0 : diplT[U]!;
  /** Gli altri costruibili, prima chi dà più diplomazia. */
  const grandi = Array.from({ length: nCostr }, (_, i) => i).filter((i) => i !== U).sort((a, b) => diplT[b]! - diplT[a]!);
  const haCatena = Uint8Array.from(tipi, (t) => (req.catene.some((c) => c.id === t.id) ? 1 : 0));
  // disposizione di adesso: quanti per tipo e, per tipo, i bit degli angoli
  const quantiOra = new Int32Array(T), ora = tipi.map(() => new Int32Array(R + 2));
  const suMappa = (o: { row: number; col: number; w: number; h: number }) => o.row >= 0 && o.col >= 0 && o.row + o.h <= R && o.col + o.w <= C;
  for (const o of edificiOra) { const t = indice.get(o.id)!; quantiOra[t]!++; if (suMappa(o)) ora[t]![o.row + 1]! |= 1 << (o.col + 1); }
  // quelli staccati dalla strada: quanti per tipo e i bit degli angoli
  const staccatiOra = new Int32Array(T), oraStaccati = tipi.map(() => new Int32Array(R + 2));
  for (const o of edificiOra) if (o.staccato) { const t = indice.get(o.id)!; staccatiOra[t]!++; if (suMappa(o)) oraStaccati[t]![o.row + 1]! |= 1 << (o.col + 1); }
  const tenuti = new Set(req.tenuti ?? []);
  /** Copie che non si possono togliere (lucchetto) e copie al massimo. */
  const minT = Int32Array.from(tipi, (t, i) => (tenuti.has(t.id) ? quantiOra[i]! : 0));
  const maxT = Int32Array.from(tipi, (_, i) => (i < nCostr ? 1e9 : quantiOra[i]!));
  const rimettibili = edificiOra.filter((o) => suMappa(o) && indice.get(o.id) !== U).map((o) => ({ t: indice.get(o.id)!, r: o.row + 1, c: o.col + 1 }));
  /** Quale edificio di adesso c'è in ogni casella (−1 nessuno). */
  const chiSta = new Int16Array((R + 2) * 32).fill(-1);
  rimettibili.forEach((e, k) => { for (let i = 0; i < alto[e.t]!; i++) for (let j = 0; j < largo[e.t]!; j++) chiSta[((e.r + i) << 5) | (e.c + j)] = k; });

  // mappa a righe di bit
  const libere = new Int32Array(R + 2);
  let celle = 0;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (req.libere[r * C + c]) { libere[r + 1]! |= 1 << (c + 1); celle++; }
  const casaStrade = tuttiOra.filter((o) => o.id === req.idStrada && suMappa(o)), casaUnita = edificiOra.filter((o) => suMappa(o) && indice.get(o.id) === U);
  const cateneT = req.catene.filter((ct) => indice.has(ct.id));
  const posti = new Map<string, Posto>();
  const postoDi = (p: { row: number; col: number }): Posto => {
    const k = p.row + ":" + p.col, gia = posti.get(k);
    if (gia) return gia;
    const base = libere.slice(), m = ((1 << A.w) - 1) << (p.col + 1), strade = new Int32Array(R + 2), unita = new Int32Array(R + 2);
    for (let i = 0; i < A.h; i++) base[p.row + 1 + i]! &= ~m;
    for (const o of casaStrade) strade[o.row + 1]! |= (1 << (o.col + 1)) & base[o.row + 1]!;
    for (const o of casaUnita) unita[o.row + 1]! |= (1 << (o.col + 1)) & base[o.row + 1]!;
    const catene = cateneT.map((ct) => {
      const t = indice.get(ct.id)!, rr: number[] = [], cc: number[] = [], somma = [0];
      for (let i = 0, r = p.row + 1 + ct.r, c = p.col + 1 + ct.c; i < ct.bonus.length && r >= 1 && c >= 1 && r + alto[t]! <= R + 1 && c + largo[t]! <= C + 1; i++, r += ct.dr, c += ct.dc) { rr.push(r); cc.push(c); somma.push(somma[i]! + ct.bonus[i]!); }
      return { t, n: rr.length, r: rr, c: cc, somma };
    });
    const q: Posto = { row: p.row, col: p.col, spostata: req.ambasciataOra && (req.ambasciataOra.row !== p.row || req.ambasciataOra.col !== p.col) ? 1 : 0, celle: celle - A.w * A.h,
      base, strade, unita, coperte: strade.map((x, i) => x | unita[i]!), catene };
    posti.set(k, q);
    return q;
  };

  // ── limiti del giro ──
  /** Copie al massimo: i costruibili più lunghi dell'attesa voluta restano quelli di adesso. */
  const maxG = new Int32Array(T);
  /** Copie da tenere, per non superare la ricostruzione voluta. */
  const minG = new Int32Array(T);
  /** Residenze pesanti, medie e manifatture che si possono togliere, e quanti lavori vale ognuna in più. */
  let maxPesanti = 0, maxMedi = 0, maxManif = 0, pesoPesante = 0, pesoMedio = 0, pesoManif = 0;
  /** Quanto pesano la diplomazia che manca e gli altri vincoli (`pesaVincoli`). */
  let pesoVincoli = 1;
  /** Probabilità che un edificio di adesso torni da solo al suo posto quando ci sta. */
  let ritorno = 1;
  /** Si costruiscono gli edifici grandi finché basta con le unità di adesso (o una in più): meno lavori. Se no le unità
   *  riempiono quello che manca appena ci stanno: meno spazio. */
  let pocheUnita = true;

  // ── pezzi ──
  const angoli = new Int32Array(R + 2), puliti = new Int32Array(R + 2);
  let nPuliti = 0;
  /** Angoli dove il tipo t ci sta (in `angoli`) e quelli che non coprono strade e unità di adesso (in `puliti`): valgono le
   *  righe 1 … R+1−h. */
  const contaPosti = (s: Stato, t: number) => {
    nPuliti = 0;
    if (s.libere < area[t]!) return 0;
    const w = largo[t]!, h = alto[t]!, V = s.vuote, P = s.amb.coperte;
    let n = 0;
    for (let r = 1; r + h <= R + 1; r++) {
      let x = V[r]!;
      for (let i = 1; i < h && x; i++) x &= V[r + i]!;
      for (let j = 1; j < w && x; j++) x &= x >>> 1;
      angoli[r] = x;
      if (!x) { puliti[r] = 0; continue; }
      n += contaBit(x);
      let y = P[r]!;
      for (let i = 1; i < h; i++) y |= P[r + i]!;
      for (let j = 1, z = y; j < w; j++) y |= z >>>= 1;
      puliti[r] = y = x & ~y;
      if (y) nPuliti += contaBit(y);
    }
    return n;
  };
  const staIn = (V: Int32Array, t: number, r: number, c: number) => {
    const m = maschera[t]! << c;
    for (let i = 0; i < alto[t]!; i++) if ((V[r + i]! & m) !== m) return false;
    return true;
  };
  /** Il posto con bonus di una catena occupato o liberato da un pezzo. */
  const segnaCatena = (s: Stato, t: number, r: number, c: number, su: boolean) => {
    const K = s.amb.catene;
    for (let k = 0; k < K.length; k++) {
      const ct = K[k]!;
      if (ct.t !== t) continue;
      for (let i = 0; i < ct.n; i++) if (ct.r[i] === r && ct.c[i] === c) {
        const prima = s.occ[k]!, dopo = su ? prima | (1 << i) : prima & ~(1 << i);
        // bonus dei posti occupati di fila dal primo (= il primo bit spento)
        s.occ[k] = dopo; s.bonus += ct.somma[31 - Math.clz32(~dopo & (dopo + 1))]! - ct.somma[31 - Math.clz32(~prima & (prima + 1))]!;
      }
    }
  };
  /** Caselle liberate dalla mossa. */
  const liberate = new Int32Array(R + 2);
  const metti = (s: Stato, t: number, r: number, c: number) => {
    const m = maschera[t]! << c, n = s.n++, S = s.amb.strade, N = s.amb.unita;
    for (let i = 0; i < alto[t]!; i++) { s.vuote[r + i]! &= ~m; const a = S[r + i]! & m, b = N[r + i]! & m; if (a) s.ferme -= contaBit(a); if (b) s.fermeU -= contaBit(b); }
    s.t[n] = t; s.r[n] = r; s.c[n] = c;
    s.conto[t]!++; s.pop += popT[t]!; s.base += diplT[t]!; s.libere -= area[t]!;
    if ((ora[t]![r]! >>> c) & 1) { s.fermi++; s.staccati[t]! += (oraStaccati[t]![r]! >>> c) & 1; }
    if (haCatena[t]) segnaCatena(s, t, r, c, true);
  };
  const leva = (s: Stato, i: number) => {
    const t = s.t[i]!, r = s.r[i]!, c = s.c[i]!, m = maschera[t]! << c, u = --s.n, S = s.amb.strade, N = s.amb.unita;
    for (let j = 0; j < alto[t]!; j++) { s.vuote[r + j]! |= m; liberate[r + j]! |= m; const a = S[r + j]! & m, b = N[r + j]! & m; if (a) s.ferme += contaBit(a); if (b) s.fermeU += contaBit(b); }
    s.conto[t]!--; s.pop -= popT[t]!; s.base -= diplT[t]!; s.libere += area[t]!;
    if ((ora[t]![r]! >>> c) & 1) { s.fermi--; s.staccati[t]! -= (oraStaccati[t]![r]! >>> c) & 1; }
    if (haCatena[t]) segnaCatena(s, t, r, c, false);
    if (i !== u) { s.t[i] = s.t[u]!; s.r[i] = s.r[u]!; s.c[i] = s.c[u]!; }
  };
  /** Un edificio al suo posto di adesso? */
  const fermo = (s: Stato, i: number) => (ora[s.t[i]!]![s.r[i]!]! >>> s.c[i]!) & 1;
  /** Edifici tolti dalla mossa (tipi), da rimettere altrove se conviene. */
  const tolti = new Int16Array(4 * celle + 16);
  let nTolti = 0;
  const togli = (s: Stato, i: number) => { if (s.t[i]! >= nCostr) tolti[nTolti++] = s.t[i]!; leva(s, i); };
  const sgombra = (s: Stato, r0: number, c0: number, w: number, h: number) => {
    for (let q = s.n - 1; q >= 0; q--) {
      const t = s.t[q]!;
      if (s.r[q]! < r0 + h && s.r[q]! + alto[t]! > r0 && s.c[q]! < c0 + w && s.c[q]! + largo[t]! > c0) togli(s, q);
    }
  };
  /** Un posto con bonus di una catena? */
  const inCatena = (s: Stato, t: number, r: number, c: number) => haCatena[t]! > 0 && s.amb.catene.some((ct) => ct.t === t && ct.r.some((x, i) => x === r && ct.c[i] === c));
  /** Mette t nel migliore di qualche posto a caso, prima senza coprire strade. false se non ci sta. */
  const piazza = (s: Stato, t: number): boolean => {
    let n = contaPosti(s, t);
    if (!n) return false;
    const w = largo[t]!, h = alto[t]!, V = s.vuote, P = s.amb.coperte, dove = nPuliti ? puliti : angoli;
    if (nPuliti) n = nPuliti;
    let mr = 0, mc = 0, mv = -Infinity;
    for (let k = Math.min(3, n); k > 0; k--) {
      let j = caso(n), r = 1;
      for (;; r++) { const x = dove[r]!; if (!x) continue; const q = contaBit(x); if (j < q) break; j -= q; }
      let x = dove[r]!;
      while (j--) x &= x - 1;
      const c = 31 - Math.clz32(x & -x), m = maschera[t]! << c, lati = (1 << (c - 1)) | (1 << (c + w));
      let contatti = contaBit(~V[r - 1]! & m) + contaBit(~V[r + h]! & m), sopra = 0;
      for (let i = 0; i < h; i++) { contatti += contaBit(~V[r + i]! & lati); sopra += contaBit(P[r + i]! & m); }
      const v = contatti - 4 * sopra + rnd() * 2;
      if (v > mv) { mv = v; mr = r; mc = c; }
    }
    metti(s, t, mr, mc);
    return true;
  };

  // ── conti ──
  const diplMassima = Math.max(1, ...req.costruibili.map((t) => t.dipl)), densita = Math.max(0, ...req.costruibili.map((t) => t.dipl / (t.w * t.h)));
  /** Penalità per ogni copia col lucchetto che manca: più di quanto varrebbe il suo spazio riempito. */
  const pesoManca = Float64Array.from(tipi, (t) => 3 + (2.5 * t.w * t.h * densita + 2 * t.dipl) / diplMassima);
  const nStradeMappa = casaStrade.length;
  /** Quante unità possono stare nella disposizione. */
  const maxUnita = (s: Stato) => Math.max(0, Math.min(s.libere - req.strade, maxG[U]!));
  const conti = (s: Stato) => {
    const dipl = s.base + s.bonus;
    let manca = s.libere < req.strade ? 1.5 * (req.strade - s.libere) : 0, inMeno = 0, d = dipl;
    if (U >= 0) {
      // quante ne servono (anche se non ci stanno tutte); quelle di adesso restano dove ci stanno
      const serve = Math.max(minT[U]!, dipl < req.soglia ? Math.ceil((req.soglia - dipl) / diplU) : 0), max = maxUnita(s);
      if (serve > max) manca += 1 + PESO_CASELLA * (serve - max);
      d += (s.conto[U] = Math.max(serve, Math.min(quantiOra[U]!, max))) * diplU;
    } else if (d < req.soglia) manca += 2 + 2 * (req.soglia - d) / diplMassima;
    if (s.pop < 0) manca += 2 - s.pop / 20;
    let lavori = s.amb.spostata - s.fermi, attesa = 0, fase1 = 0, fase2 = 0, pesanti = 0, medi = 0, manif = 0, scambi = 0;
    if (U >= 0) lavori -= Math.min(s.fermeU, s.conto[U]!);
    for (let t = 0; t < T; t++) {
      const a = quantiOra[t]!, b = s.conto[t]!;
      lavori += a > b ? a : b;
      if (b < minT[t]!) manca += (minT[t]! - b) * pesoManca[t]!;
      else if (b < minG[t]!) inMeno += minG[t]! - b;
      if (b > a) { if (tempoT[t]! > attesa) attesa = tempoT[t]!; }
      else if (b < a) {
        // si demoliscono prima gli staccati: se ne sono rimasti troppi al loro posto, chi produce prende il posto di uno di loro
        const st = s.staccati[t]!;
        if (st) scambi += Math.max(0, Math.min(st, a - b - staccatiOra[t]! + st));
        if (pesoT[t] === 2) pesanti += a - b; else if (pesoT[t] === 1) medi += a - b;
        if (manifT[t]) manif += a - b;
        if (faseT[t] === 1) { if (tempoT[t]! > fase1) fase1 = tempoT[t]!; } else if (faseT[t] === 2 && tempoT[t]! > fase2) fase2 = tempoT[t]!;
      }
    }
    // strade: ferme quelle di adesso non coperte (al massimo quante ne servono), le altre in caselle vuote
    lavori += Math.max(nStradeMappa, req.strade) - Math.min(s.ferme, req.strade) + scambi;
    s.scambi = scambi; s.dipl = d; s.lavori = lavori; s.attesa = attesa; s.ricostr = fase1 + fase2; s.pesanti = pesanti; s.medi = medi; s.manif = manif;
    s.valido = !manca;
    s.manca = manca + inMeno;
    s.punti = lavori + pesoPesante * Math.max(0, pesanti - maxPesanti) + pesoMedio * Math.max(0, medi - maxMedi) + pesoManif * Math.max(0, manif - maxManif)
      + pesoVincoli * (manca + PESO_COPIA * inMeno);
  };
  /** Dopo aver messo un pezzo di tipo t le caselle bastano ancora per le strade e per le unità che servono? */
  const restaPosto = (s: Stato, t: number) => {
    const dipl = s.base + s.bonus + diplT[t]!;
    return s.libere - area[t]! >= req.strade + (U < 0 || dipl >= req.soglia ? 0 : Math.ceil((req.soglia - dipl) / diplU));
  };
  /** Diplomazia oltre la soglia, con `unita` edifici da una casella al massimo. */
  const inPiu = (s: Stato, unita: number) => s.base + s.bonus + (U < 0 ? 0 : Math.min(unita, maxUnita(s)) * diplU) - req.soglia;

  // ── sistemare una disposizione dopo una mossa ──
  const ordine = new Int16Array(celle + 1), candidati = new Int16Array(rimettibili.length + 1), visto = new Int32Array(rimettibili.length + 1);
  /** Mossa in cui un edificio di adesso è stato tolto apposta: torna solo alla fine, se il posto non è servito. */
  const vietato = new Int32Array(rimettibili.length + 1);
  let segno = 0, nMossa = 1;
  /** Caselle da riguardare alla fine della mossa. */
  const dopo = new Int32Array(R + 2);
  /** Gli edifici di adesso tornano al loro posto dove si è liberato qualcosa; `tutti`: anche quelli tolti apposta. */
  const rimetti = (s: Stato, tutti: boolean) => {
    for (let passata = 0; passata < 3; passata++) {
      let n = 0;
      segno++;
      for (let r = 1; r <= R; r++) {
        let x = liberate[r]! & s.vuote[r]!;
        liberate[r] = 0;
        for (; x; x &= x - 1) { const e = chiSta[(r << 5) | (31 - Math.clz32(x & -x))]!; if (e >= 0 && visto[e] !== segno) { visto[e] = segno; candidati[n++] = e; } }
      }
      if (!n) return;
      for (let k = 0, j = caso(n); k < n; k++, j = j + 1 === n ? 0 : j + 1) {
        const e = rimettibili[candidati[j]!]!;
        if (!tutti && vietato[candidati[j]!] === nMossa) { for (let q = 0; q < alto[e.t]!; q++) dopo[e.r + q]! |= maschera[e.t]! << e.c; continue; }
        if (s.pop + popT[e.t]! < 0 || !staIn(s.vuote, e.t, e.r, e.c) || (ritorno < 1 && rnd() > ritorno)) continue;
        // uno dello stesso tipo fuori posto torna qui, altrimenti si rimette quello tolto
        if (s.conto[e.t]! >= quantiOra[e.t]!) {
          let q = -1;
          for (let i = 0; i < s.n; i++) if (s.t[i] === e.t && !fermo(s, i) && !inCatena(s, e.t, s.r[i]!, s.c[i]!)) { q = i; break; }
          if (q < 0) continue;
          leva(s, q);
        } else if (!restaPosto(s, e.t)) continue;
        metti(s, e.t, e.r, e.c);
      }
    }
  };
  /** Primo posto libero di una catena a caso; false se non ce n'è. */
  const allungaCatena = (s: Stato): boolean => {
    const K = s.amb.catene;
    if (!K.length) return false;
    const k = caso(K.length), ct = K[k]!;
    if (ct.t >= nCostr || s.conto[ct.t]! >= maxG[ct.t]!) return false;
    for (let i = 0; i < ct.n; i++) {
      if ((s.occ[k]! >>> i) & 1) continue;
      if (!staIn(s.vuote, ct.t, ct.r[i]!, ct.c[i]!)) return false;
      metti(s, ct.t, ct.r[i]!, ct.c[i]!);
      return true;
    }
    return false;
  };
  /** Costruibili che non ci stanno più (bit): finché si aggiunge e basta non si riprovano. */
  let pieni = 0;
  const costruisci = (s: Stato, t: number): boolean => {
    if ((pieni >>> t) & 1 || s.conto[t]! >= maxG[t]! || s.pop + popT[t]! < 0) return false;
    if (piazza(s, t)) return true;
    pieni |= 1 << t;
    return false;
  };
  /** Dopo una mossa: gli edifici di adesso che ci stanno tornano al loro posto, i tolti che contano si rimettono
   *  altrove, si costruisce finché si arriva alla soglia, si toglie il superfluo. */
  const sistema = (s: Stato) => {
    for (let r = 1; r <= R; r++) dopo[r] = 0;
    if (ritorno === 1 || rnd() < 2 * ritorno) rimetti(s, false);
    // tolti con un peso o col lucchetto, e a volte gli altri: in un altro posto, se ci stanno
    for (let k = 0; k < nTolti; k++) {
      const t = tolti[k]!;
      if (s.conto[t]! >= maxT[t]! || s.pop + popT[t]! < 0) continue;
      if (s.conto[t]! < minT[t]! || (rnd() < (pesoT[t] || s.conto[t]! < minG[t]! ? 0.8 : 0.3) && restaPosto(s, t))) piazza(s, t);
    }
    for (let t = nCostr; t < T; t++) while (s.conto[t]! < minT[t]! && piazza(s, t));
    // si costruisce: spesso il prossimo di una catena, se no di solito quello con più diplomazia che ci sta
    pieni = 0;
    const adesso = U < 0 ? 0 : quantiOra[U]!, conUnita = pocheUnita ? adesso + caso(2) : Infinity;
    while (grandi.length && inPiu(s, conUnita) < 0) {
      if (rnd() < 0.5 && allungaCatena(s)) continue;
      const da = rnd() < 0.6 ? 0 : caso(grandi.length);
      let ok = false;
      for (let q = 0; q < grandi.length && !ok; q++) ok = costruisci(s, grandi[(da + q) % grandi.length]!);
      if (!ok) break;
    }
    // popolazione sotto zero: via chi la consuma (non i tenuti)
    for (let i = s.n - 1; i >= 0 && s.pop < 0; i--) { const t = s.t[i]!; if (popT[t]! < 0 && s.conto[t]! > minT[t]!) leva(s, i); }
    // via i nuovi che non servono, in ordine casuale (le unità di adesso restano, quelle nuove no)
    let margine = inPiu(s, adesso);
    if (margine > 0) {
      let nuovi = 0;
      for (let i = 0; i < s.n; i++) { const t = s.t[i]!; if (t < nCostr && s.conto[t]! > quantiOra[t]! && diplT[t]! <= margine && !fermo(s, i)) ordine[nuovi++] = i; }
      for (let k = nuovi - 1; k > 0; k--) { const j = caso(k + 1), x = ordine[k]!; ordine[k] = ordine[j]!; ordine[j] = x; }
      for (let k = 0; k < nuovi; k++) {
        const i = ordine[k]!, t = s.t[i]!;
        if (diplT[t]! > margine || s.pop - popT[t]! < 0 || s.conto[t]! <= quantiOra[t]!) continue;
        const r = s.r[i]!, c = s.c[i]!;
        leva(s, i);
        const m = inPiu(s, adesso);
        // serviva (il bonus di una catena): torna, allo stesso indice
        if (m < 0) { metti(s, t, r, c); const u = s.n - 1; if (i !== u) { s.t[u] = s.t[i]!; s.r[u] = s.r[i]!; s.c[u] = s.c[i]!; s.t[i] = t; s.r[i] = r; s.c[i] = c; } continue; }
        margine = m;
        // chi era in fondo è venuto al posto i: gli indici in `ordine` si aggiornano
        for (let q = k + 1; q < nuovi; q++) if (ordine[q] === s.n) ordine[q] = i;
      }
    }
    for (let r = 1; r <= R; r++) liberate[r]! |= dopo[r]!;
    rimetti(s, true);
    // quelli che mancano e contano: altrove, se c'è posto
    if (rnd() < 0.3) for (let t = 0; t < T; t++) if (t !== U && s.conto[t]! < quantiOra[t]! && (pesoT[t] || s.conto[t]! < minG[t]!) && s.pop + popT[t]! >= 0 && restaPosto(s, t)) piazza(s, t);
    conti(s);
  };

  // ── mosse (false = impossibile) ──
  /** Un edificio da costruire messo per forza, togliendo quello che c'è sotto: fra qualche posto quello che costa meno. */
  const forza = (s: Stato): boolean => {
    const t = grandi[caso(grandi.length)]!, w = largo[t]!, h = alto[t]!;
    if (s.conto[t]! >= maxG[t]!) return false;
    let r = 0, c = 0, minimo = Infinity;
    for (let prove = 0, buoni = 0; prove < 12 && buoni < 3; prove++) {
      const y = 1 + caso(R - h + 1), x = 1 + caso(C - w + 1);
      if (!staIn(s.amb.base, t, y, x)) continue;
      let costo = rnd(), gia = false;
      for (let q = 0; q < s.n && !gia; q++) {
        const u = s.t[q]!, ur = s.r[q]!, uc = s.c[q]!;
        if (ur >= y + h || ur + alto[u]! <= y || uc >= x + w || uc + largo[u]! <= x) continue;
        gia = u === t && ur === y && uc === x;
        costo += (fermo(s, q) ? 1 : 0) + diplT[u]! / diplMassima + (pesoT[u] ? 0.5 : 0);
      }
      if (gia) continue;
      buoni++;
      if (costo < minimo) { minimo = costo; r = y; c = x; }
    }
    if (!r) return false;
    sgombra(s, r, c, w, h);
    metti(s, t, r, c);
    return true;
  };
  /** Il prossimo posto di una catena, togliendo quello che c'è sotto. */
  const forzaCatena = (s: Stato): boolean => {
    const k = caso(s.amb.catene.length), ct = s.amb.catene[k]!;
    if (ct.t >= nCostr || s.conto[ct.t]! >= maxG[ct.t]!) return false;
    let j = 0;
    while (j < ct.n && (s.occ[k]! >>> j) & 1) j++;
    if (j === ct.n || !staIn(s.amb.base, ct.t, ct.r[j]!, ct.c[j]!)) return false;
    sgombra(s, ct.r[j]!, ct.c[j]!, largo[ct.t]!, alto[ct.t]!);
    metti(s, ct.t, ct.r[j]!, ct.c[j]!);
    return true;
  };
  /** Un edificio di adesso torna al suo posto, togliendo quello che c'è sotto. */
  const forzaRitorno = (s: Stato): boolean => {
    const e = rimettibili[caso(rimettibili.length)]!;
    if (s.conto[e.t]! >= maxG[e.t]! || !staIn(s.amb.base, e.t, e.r, e.c)) return false;
    sgombra(s, e.r, e.c, largo[e.t]!, alto[e.t]!);
    metti(s, e.t, e.r, e.c);
    return true;
  };
  const chiavi = new Set(posizioni.map((p) => p.row + ":" + p.col));
  /** L'Ambasciata scivola di una casella (a volte due o tre) insieme ai pezzi sui suoi posti con bonus. */
  const scivola = (s: Stato): boolean => {
    const d = (rnd() < 0.7 ? 1 : 2 + caso(2)) * (rnd() < 0.5 ? 1 : -1), inRiga = rnd() < 0.5;
    const col = s.amb.col + (inRiga ? d : 0), row = s.amb.row + (inRiga ? 0 : d);
    if (!chiavi.has(row + ":" + col)) return false;
    const p = postoDi({ row, col }), prima = s.amb, occ = Array.from(s.occ);
    // via i pezzi sui posti con bonus, poi chi sta sotto l'Ambasciata nuova
    prima.catene.forEach((ct, k) => { for (let i = 0; i < ct.n; i++) if ((occ[k]! >>> i) & 1) for (let q = 0; q < s.n; q++) if (s.t[q] === ct.t && s.r[q] === ct.r[i] && s.c[q] === ct.c[i]) { leva(s, q); break; } });
    sgombra(s, row + 1, col + 1, A.w, A.h);
    for (let r = 1; r <= R; r++) {
      const via = prima.base[r]! & ~p.base[r]!, torna = p.base[r]! & ~prima.base[r]!;
      s.vuote[r] = (s.vuote[r]! | torna) & ~via; liberate[r] = (liberate[r]! | torna) & ~via;
    }
    s.amb = p; s.ferme = s.fermeU = s.bonus = 0; s.occ.fill(0);
    for (let r = 1; r <= R; r++) { s.ferme += contaBit(s.vuote[r]! & p.strade[r]!); s.fermeU += contaBit(s.vuote[r]! & p.unita[r]!); }
    // chi è già su un posto con bonus della posizione nuova, poi i pezzi di prima
    for (let q = 0; q < s.n; q++) if (haCatena[s.t[q]!]) segnaCatena(s, s.t[q]!, s.r[q]!, s.c[q]!, true);
    p.catene.forEach((ct, k) => {
      for (let i = 0; i < ct.n && (occ[k]! >>> i) & 1; i++) {
        if (!staIn(p.base, ct.t, ct.r[i]!, ct.c[i]!)) return;
        sgombra(s, ct.r[i]!, ct.c[i]!, largo[ct.t]!, alto[ct.t]!);
        if (s.conto[ct.t]! >= maxG[ct.t]!) return;
        metti(s, ct.t, ct.r[i]!, ct.c[i]!);
      }
    });
    return true;
  };
  const mossa = (s: Stato): boolean => {
    if (posizioni.length > 1 && rnd() < 0.03) return scivola(s);
    const m = rnd();
    if (m < 0.4 && grandi.length) return forza(s);
    if (m < 0.5 && s.amb.catene.length) return forzaCatena(s);
    if (m >= 0.8 && m < 0.9 && rimettibili.length) return forzaRitorno(s);
    if (m >= 0.8) {
      // un riquadro sgombrato
      const h = 2 + caso(3), w = 2 + caso(3);
      sgombra(s, 1 + caso(Math.max(1, R - h + 1)), 1 + caso(Math.max(1, C - w + 1)), w, h);
      return true;
    }
    // da uno a tre edifici tolti: il loro posto prima lo può prendere qualcun altro
    for (let q = 1 + caso(3); q > 0 && s.n; q--) { const j = caso(s.n); if (fermo(s, j)) vietato[chiSta[(s.r[j]! << 5) | s.c[j]!]!] = nMossa; togli(s, j); }
    return true;
  };

  // ── soluzioni ──
  /** Da uno stato a un tentativo completo, strade e unità comprese: prima quelle di adesso scoperte, poi le caselle
   *  vuote più chiuse (spazi più puliti). */
  const completa = (s: Stato): TentativoDipl => {
    const edifici: PezzoDipl[] = [], contiT: Record<string, number> = {}, V = s.vuote;
    for (let i = 0; i < s.n; i++) { const t = s.t[i]!, id = tipi[t]!.id; edifici.push({ id, row: s.r[i]! - 1, col: s.c[i]! - 1, w: largo[t]!, h: alto[t]! }); contiT[id] = (contiT[id] ?? 0) + 1; }
    const strade: Array<{ row: number; col: number }> = [], unita: Array<{ row: number; col: number }> = [], altre: Array<{ row: number; col: number; s: number }> = [];
    const nU = U < 0 ? 0 : s.conto[U]!;
    for (let r = 1; r <= R; r++) for (let c = 1; c <= C; c++) {
      if (!((V[r]! >>> c) & 1)) continue;
      if (((s.amb.strade[r]! >>> c) & 1) && strade.length < req.strade) strade.push({ row: r - 1, col: c - 1 });
      else if (((s.amb.unita[r]! >>> c) & 1) && unita.length < nU) unita.push({ row: r - 1, col: c - 1 });
      else altre.push({ row: r - 1, col: c - 1, s: 4 - ((V[r - 1]! >>> c) & 1) - ((V[r + 1]! >>> c) & 1) - ((V[r]! >>> (c - 1)) & 1) - ((V[r]! >>> (c + 1)) & 1) });
    }
    altre.sort((a, b) => b.s - a.s);
    let k = 0;
    while (strade.length < req.strade && k < altre.length) { const { row, col } = altre[k++]!; strade.push({ row, col }); }
    while (unita.length < nU && k < altre.length) { const { row, col } = altre[k++]!; unita.push({ row, col }); }
    if (nU) { const id = tipi[U]!.id; for (const q of unita) edifici.push({ id, row: q.row, col: q.col, w: 1, h: 1 }); contiT[id] = unita.length; }
    const amb = { row: s.amb.row, col: s.amb.col }, lavori = lavoriTra(tuttiOra, C, req.idStrada, req.ambasciataOra, amb, edifici, strade);
    lavori.spostati += s.scambi;
    return { pesantiTolti: s.pesanti, mediTolti: s.medi, manifTolte: s.manif, diplomazia: s.dipl, popolazione: s.pop, ambasciata: amb, edifici, strade, conti: contiT,
      lavori, attesa: s.attesa, ricostr: s.ricostr };
  };
  const migliori = new Map<string, TentativoDipl>();
  /** Già trovati (stessi tolti, lavori e tempi) con la loro diplomazia. */
  const visti = new Map<number, number>();
  /** I tempi possibili sono pochi: un numero progressivo per ognuno. */
  const tempiVisti = new Map<number, number>();
  const numero = (sec: number) => { let n = tempiVisti.get(sec); if (n === undefined) tempiVisti.set(sec, (n = tempiVisti.size)); return n; };
  let trovate = 0;
  const registra = (s: Stato) => {
    if (!s.valido) return;
    const k = ((((s.pesanti * 128 + s.medi) * 64 + s.manif) * 1024 + s.lavori) * 256 + numero(s.attesa)) * 256 + numero(s.ricostr), d = visti.get(k);
    if (d !== undefined && d >= s.dipl) return;
    visti.set(k, s.dipl);
    if (tieni(migliori, completa(s))) trovate++;
  };
  let lista: TentativoDipl[] = [], listaAl = -1;
  const trovati = () => { if (listaAl !== trovate) { lista = risultato(migliori); listaAl = trovate; } return lista; };

  // ── giri ──
  const vuota = (s: Stato, p: Posto) => {
    s.amb = p; s.n = s.pop = s.base = s.bonus = s.fermi = s.ferme = s.fermeU = 0; s.libere = p.celle;
    s.conto.fill(0); s.staccati.fill(0); s.occ.fill(0); s.vuote.set(p.base);
    for (let r = 1; r <= R; r++) { s.ferme += contaBit(p.strade[r]!); s.fermeU += contaBit(p.unita[r]!); }
  };
  const p0 = postoDi(posizioni[0]!);
  let cur = new Stato(R, T, celle + 1, cateneT.length, p0), pr = new Stato(R, T, celle + 1, cateneT.length, p0);
  const carica = (p: { row: number; col: number }, edifici: ReadonlyArray<{ id: string; row: number; col: number }>) => {
    vuota(cur, postoDi(p));
    for (const e of edifici) {
      const t = indice.get(e.id);
      if (t !== undefined && t !== U && cur.conto[t]! < maxG[t]! && suMappa({ ...e, w: largo[t]!, h: alto[t]! }) && staIn(cur.vuote, t, e.row + 1, e.col + 1)) metti(cur, t, e.row + 1, e.col + 1);
    }
    for (let r = 1; r <= R; r++) liberate[r] = cur.amb.base[r]!;
  };
  /** Tempi di costruzione possibili, e di ricostruzione (residenze, poi produttori e manifatture; 0 = nessuno tolto). */
  const tempiC = [...new Set(req.costruibili.map((t) => req.tempi?.[t.id] ?? 0))].sort((a, b) => a - b);
  const tempiR = [1, 2].map((f) => [0, ...new Set(tipi.flatMap((_, t) => (faseT[t] === f && quantiOra[t] ? [tempoT[t]!] : [])))].sort((a, b) => a - b));
  const prima = (l: number[], x: number) => l.filter((q) => q < x).at(-1);
  /** Una combinazione di attesa e ricostruzione, con la disposizione migliore trovata entro quei limiti (anche se non
   *  arriva ancora alla soglia; pezzi = tipo, riga, colonna) e quanto le manca. */
  interface Combinazione { attesa: number; fasi: [number, number]; amb: { row: number; col: number }; pezzi: number[]; male: number }
  /** Solo quelle che possono arrivare alla soglia (per eccesso: chi non si può togliere resta, il resto pieno del più denso). */
  const combinazioni: Combinazione[] = [];
  const bonusCatene = cateneT.reduce((q, c) => q + c.bonus.reduce((x, y) => x + y, 0), 0);
  for (const attesa of tempiC) for (const f1 of tempiR[0]!) for (const f2 of tempiR[1]!) {
    const dens = Math.max(0, ...req.costruibili.map((t) => ((req.tempi?.[t.id] ?? 0) <= attesa ? t.dipl / (t.w * t.h) : 0)));
    let c = celle - A.w * A.h - req.strade, d = bonusCatene;
    for (let t = 0; t < T; t++) if (minT[t] || (faseT[t] && tempoT[t]! > (faseT[t] === 1 ? f1 : f2)) || diplT[t]! > dens * area[t]!) { c -= quantiOra[t]! * area[t]!; d += quantiOra[t]! * diplT[t]!; }
    if (c >= 0 && d + c * dens >= req.soglia) combinazioni.push({ attesa, fasi: [f1, f2], amb: posizioni[0]!, pezzi: [], male: Infinity });
  }
  /** Limiti del giro: attesa e fasi di ricostruzione. */
  const limita = (attesa: number, fasi: [number, number]) => {
    for (let t = 0; t < T; t++) {
      maxG[t] = tempoT[t]! > attesa ? quantiOra[t]! : maxT[t]!;
      minG[t] = faseT[t] && tempoT[t]! > fasi[faseT[t]! - 1]! ? quantiOra[t]! : 0;
    }
  };
  /** Il peso dei vincoli: più di quanto costa far posto togliendo l'edificio più caro fra quelli che il giro lascia togliere
   *  (se no la ricerca resta sotto la soglia pur di non toglierlo). */
  const pesaVincoli = () => {
    let dens = 0.001;
    for (let t = 0; t < nCostr; t++) if (maxG[t]! > quantiOra[t]!) dens = Math.max(dens, diplT[t]! / area[t]!);
    pesoVincoli = 3;
    for (let t = nCostr; t < T; t++) {
      const guadagno = area[t]! * dens - diplT[t]!;
      if (!quantiOra[t] || minT[t] || minG[t] || guadagno <= 0) continue;
      const costo = 1 + (pesoT[t] === 2 ? pesoPesante : pesoT[t] === 1 ? pesoMedio : 0);
      pesoVincoli = Math.max(pesoVincoli, 1.2 * costo * (U < 0 ? diplMassima / 2 : diplU / PESO_CASELLA) / guadagno);
    }
  };
  /** Voto (più basso è meglio) delle posizioni dell'Ambasciata provate. */
  const voti = new Map<{ row: number; col: number }, number>();
  const oraQui = req.ambasciataOra && posizioni.find((p) => p.row === req.ambasciataOra!.row && p.col === req.ambasciataOra!.col);
  let giro = -1, mosse = 0, i = 0, caldo = 0, raffredda = 0, temperatura = 0, combinazione: Combinazione | null = null, votata: { row: number; col: number } | null = null;

  /** Riparte da una riga della tabella, spesso la ★, entro i suoi stessi limiti per fare meno lavori; `stretto`: con un
   *  limite più basso, per trovarne una nuova. */
  const daSoluzione = (buoni: TentativoDipl[], su: TentativoDipl, stretto: boolean) => {
    const b = rnd() < 0.25 ? su : buoni[caso(buoni.length)]!, fasi: [number, number] = [0, 0];
    for (let t = 0; t < T; t++) if (faseT[t] && (b.conti[tipi[t]!.id] ?? 0) < quantiOra[t]!) fasi[faseT[t]! - 1] = Math.max(fasi[faseT[t]! - 1]!, tempoT[t]!);
    let attesa = b.attesa;
    maxPesanti = b.pesantiTolti; maxMedi = b.mediTolti; pesoPesante = PESO_PESANTE; pesoMedio = PESO_MEDIO;
    if (b === su) { maxManif = b.manifTolte; pesoManif = PESO_MANIF; }
    if (stretto) {
      const m = b === su && rnd() < 0.5 ? 4 : caso(4);
      if (m === 0) attesa = prima(tempiC, attesa) ?? attesa;
      else if (m < 3) fasi[m - 1] = prima(tempiR[m - 1]!, fasi[m - 1]!) ?? 0;
      else if (m === 4) { if (maxPesanti) maxPesanti--; else if (maxMedi) maxMedi--; else if (maxManif) maxManif--; }
      else if (maxPesanti && (!maxMedi || rnd() < 0.6)) maxPesanti = Math.max(0, maxPesanti - 1 - caso(2));
      else maxMedi = Math.max(0, maxMedi - 1 - caso(2));
    }
    limita(Math.max(attesa, tempiC[0] ?? 0), fasi);
    if (rnd() < 0.8) { carica(b.ambasciata, b.edifici); caldo = CALDO_RIPRESA; } else carica(oraQui ?? b.ambasciata, edificiOra);
  };
  /** Una combinazione di attesa e ricostruzione, dalla mappa di adesso o da dove era arrivata, con pesi a caso per gli edifici
   *  tolti: spesso una che batterebbe la ★. I primi giri provano ogni attesa con tutte le ricostruzioni. */
  const daCombinazione = (su: TentativoDipl | null) => {
    const tempo = su ? su.attesa + su.ricostr : Infinity;
    if (giro < tempiC.length) combinazione = combinazioni.filter((q) => q.attesa === tempiC[giro]).at(-1) ?? null;
    else {
      const meglio = rnd() < 0.6 ? combinazioni.filter((q) => q.attesa + q.fasi[0] + q.fasi[1] < tempo) : [], fra = meglio.length ? meglio : combinazioni;
      combinazione = fra[caso(fra.length)] ?? null;
    }
    const g = caso(3);
    if (g === 1) { pesoPesante = Math.pow(20, rnd()); pesoMedio = pesoPesante * (0.2 + 0.4 * rnd()); }
    if (g === 2) { pesoPesante = 40; pesoMedio = 10 + 20 * rnd(); }
    if (combinazione) limita(combinazione.attesa, combinazione.fasi); else limita(Infinity, [Infinity, Infinity]);
    if (combinazione?.pezzi.length && rnd() < 0.65) {
      vuota(cur, postoDi(combinazione.amb));
      for (const e of combinazione.pezzi) metti(cur, e >> 10, (e >> 5) & 31, e & 31);
      for (let r = 1; r <= R; r++) liberate[r] = cur.amb.base[r]!;
      caldo = CALDO_RIPRESA;
      return;
    }
    if (oraQui && (posizioni.length === 1 || giro < 4 || rnd() < 0.5)) votata = oraQui;
    else if (voti.size < 8 || rnd() < 0.7) { votata = posizioni[caso(posizioni.length)]!; if (posizioni.length > 1) mosse = MOSSE_ASSAGGIO; }
    else { const o = [...voti].sort((a, b) => a[1] - b[1]); votata = o[Math.floor(o.length * 0.25 * rnd() * rnd())]![0]; }
    carica(votata, edificiOra);
  };
  const nuovoGiro = () => {
    giro++;
    pesoPesante = pesoMedio = pesoManif = maxPesanti = maxMedi = maxManif = 0; combinazione = null; votata = null;
    caldo = CALDO; mosse = MOSSE_GIRO; nTolti = 0;
    const buoni = trovati(), su = migliorTentativo(buoni), x = rnd();
    ritorno = giro < 3 || rnd() < 0.4 ? 1 : 0.6 * rnd(); pocheUnita = rnd() < 0.6;
    if (su && giro > 3 && x < 0.65) daSoluzione(buoni, su, x >= 0.45); else daCombinazione(su);
    pesaVincoli();
    nMossa++;
    sistema(cur); registra(cur);
    if (ritorno < 1) caldo *= 1 + Math.min(10, pesoMedio) * 0.1;
    raffredda = Math.log(FREDDO / caldo) / mosse; i = 0;
  };
  /** Fine del giro: la combinazione tiene la disposizione che ci va più vicino (o con meno lavori), la posizione
   *  dell'Ambasciata il suo voto (i lavori, senza i pesi del giro; chi non arriva alla soglia resta dietro). */
  const chiudiGiro = () => {
    if (combinazione) {
      const male = 1000 * cur.manca + cur.lavori;
      if (male <= combinazione.male) {
        combinazione.male = male; combinazione.amb = { row: cur.amb.row, col: cur.amb.col }; combinazione.pezzi = [];
        for (let k = 0; k < cur.n; k++) combinazione.pezzi.push((cur.t[k]! << 10) | (cur.r[k]! << 5) | cur.c[k]!);
      }
    }
    if (votata && posizioni.length > 1) voti.set(votata, Math.min(voti.get(votata) ?? Infinity, cur.valido ? cur.lavori : 1000 + cur.manca));
  };

  const avanza = (ms: number): TentativoDipl[] | null => {
    const scadenza = Date.now() + ms, prima = trovati();
    lavora: while (Date.now() < scadenza) {
      if (i >= mosse) nuovoGiro();
      for (; i < mosse; i++) {
        if ((i & 63) === 0) { temperatura = caldo * Math.exp(raffredda * i); if (Date.now() > scadenza) break lavora; }
        pr.copia(cur); nTolti = 0; nMossa++;
        for (let r = 1; r <= R; r++) liberate[r] = 0;
        if (!mossa(pr)) continue;
        sistema(pr);
        if (pr.punti <= cur.punti || rnd() < Math.exp((cur.punti - pr.punti) / temperatura)) { const s = cur; cur = pr; pr = s; registra(cur); }
      }
      chiudiGiro();
    }
    const dopo = trovati();
    return dopo.length === prima.length && dopo.every((t, j) => t === prima[j]) ? null : dopo;
  };
  const semina = (l: ReadonlyArray<TentativoDipl>) => { for (const t of l) if (tieni(migliori, t)) trovate++; };
  semina(req.partenze ?? []);
  return { avanza, semina };
}

/** Tiene un tentativo se è il primo con gli stessi tolti, lavori e tempi, o ha più diplomazia. */
function tieni(m: Map<string, TentativoDipl>, t: TentativoDipl): boolean {
  const k = [t.pesantiTolti, t.mediTolti, t.manifTolte, totaleLavori(t.lavori), t.attesa, t.ricostr].join(":"), p = m.get(k);
  if (p && t.diplomazia <= p.diplomazia) return false;
  m.set(k, t);
  return true;
}

/** Il tentativo con la ★ (05/12/2026, utente): meno Attesa + Ricostruzione, poi meno residenze grandi e medie tolte, meno
 *  manifatture e meno lavori (come `righeDiplomazia`). null se non ce ne sono. */
function migliorTentativo(l: ReadonlyArray<TentativoDipl>): TentativoDipl | null {
  const voto = (t: TentativoDipl) => [t.attesa + t.ricostr, t.pesantiTolti, t.mediTolti, t.manifTolte, totaleLavori(t.lavori)];
  let m: TentativoDipl | null = null, vm: number[] = [];
  for (const t of l) { const v = voto(t), i = v.findIndex((x, j) => x !== vm[j]); if (!m || (i >= 0 && v[i]! < vm[i]!)) { m = t; vm = v; } }
  return m;
}

/** Righe della tabella Soluzioni (28/11/2026, utente), dai meno lavori: tutti i tentativi non
 *  dominati (nessun altro arriva alla soglia togliendo meno o uguali Haveli e Shanti con meno o
 *  uguali lavori) e la ★; se sono meno di 10 si completano con gli altri, dai più leggeri. */
const RIGHE_DIPL = 10;
function risultato(m: Map<string, TentativoDipl>): TentativoDipl[] {
  const tutti = [...m.values()].sort((a, b) => a.pesantiTolti - b.pesantiTolti || a.mediTolti - b.mediTolti
    || totaleLavori(a.lavori) - totaleLavori(b.lavori) || a.manifTolte - b.manifTolte || b.diplomazia - a.diplomazia);
  const scelti: TentativoDipl[] = [];
  for (const t of tutti) {
    // (05/12/2026) dominato solo se l'altro non fa nemmeno aspettare o ricostruire di più
    if (!scelti.some(o => o.pesantiTolti <= t.pesantiTolti && o.mediTolti <= t.mediTolti && totaleLavori(o.lavori) <= totaleLavori(t.lavori)
      && o.attesa <= t.attesa && o.ricostr <= t.ricostr)) scelti.push(t);
  }
  // la ★ guarda anche le manifatture tolte: può essere dominata negli altri criteri
  const su = migliorTentativo(tutti);
  if (su && !scelti.includes(su)) scelti.push(su);
  const perLavori = (a: TentativoDipl, b: TentativoDipl) => totaleLavori(a.lavori) - totaleLavori(b.lavori)
    || a.pesantiTolti - b.pesantiTolti || a.mediTolti - b.mediTolti || b.diplomazia - a.diplomazia;
  if (scelti.length < RIGHE_DIPL) {
    const presi = new Set(scelti);
    scelti.push(...tutti.filter((t) => !presi.has(t)).sort((a, b) => 2 * (a.pesantiTolti - b.pesantiTolti) + (a.mediTolti - b.mediTolti) || perLavori(a, b)).slice(0, RIGHE_DIPL - scelti.length));
  }
  return scelti.sort(perLavori);
}

/** Unisce i risultati di più worker. */
export function unisciDiplomazia(liste: ReadonlyArray<ReadonlyArray<TentativoDipl>>): TentativoDipl[] {
  const m = new Map<string, TentativoDipl>();
  for (const l of liste) for (const t of l) tieni(m, t);
  return risultato(m);
}
