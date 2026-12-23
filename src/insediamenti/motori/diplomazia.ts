/**
 * Ottimizzatore della diplomazia degli insediamenti (28/11/2026, nato per i Mughal; ricerca riscritta
 * il 23/12/2026).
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
 * alla soglia, si toglie il superfluo. La mossa si accetta come in una ricottura simulata sul numero
 * di lavori più il peso, diverso a ogni giro, di grandi tolti, attesa e ricostruzione: così escono
 * tutti i compromessi.
 * Modulo puro (nessun React): gira nel worker e nel banco di prova (node).
 */
import { AVVISO_MS, MAX_COLONNE, contaBit, mulberry32 } from "./comuni";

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
  tempoMs: number;
  seme?: number;
  /** Solo queste posizioni dell'Ambasciata (per dividere il lavoro fra i worker). */
  posizioni?: Array<{ row: number; col: number }>;
  /** (28/11/2026) "Blocca l'Ambasciata" acceso: l'Ambasciata resta in `ambasciataOra`. Più worker
   *  lavorano sulla stessa posizione con semi diversi. */
  ambasciataFissa?: boolean;
  /** Ripresa dalla pausa: le soluzioni già trovate, da cui la ricerca riparte. */
  partenze?: TentativoDipl[];
  /** Disposizione di adesso, strade comprese (Ambasciata esclusa): per contare i lavori e
   *  come punto di partenza della ricerca. `pop` e `dipl` servono anche per le manifatture. */
  ora?: Array<PezzoDipl & { pop: number; dipl: number }>;
  /** Id della strada (nella disposizione di adesso). */
  idStrada?: string;
  /** (07/12/2026, utente) Tipi col lucchetto della legenda: tutte le copie di adesso (`ora`) restano,
   *  anche spostate. */
  tenuti?: string[];
  /** (05/12/2026) Solo per chi lancia la ricerca (il motore non li usa): gradino dei costruibili
   *  (0 = solo i più rapidi da costruire) e quanti gradini ci sono. */
  gradino?: number;
  gradini?: number;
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
  diplomazia: number;
  popolazione: number;
  ambasciata: { row: number; col: number };
  /** Tutti gli edifici tranne l'Ambasciata e le strade. */
  edifici: PezzoDipl[];
  strade: Array<{ row: number; col: number }>;
  /** Edifici per tipo (strade escluse). */
  conti: Record<string, number>;
  /** Edifici tolti, nuovi e spostati (strade e Ambasciata comprese) rispetto ad adesso. */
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

/** Una disposizione in corso. Righe e colonne hanno la cornice (+1 rispetto alla mappa). Le strade non
 *  sono pezzi: quelle di adesso contano come ferme finché nessun edificio copre la loro casella, le
 *  altre basta che trovino caselle vuote. */
class Stato {
  /** Edifici: tipo, riga, colonna. */
  n = 0;
  t: Int16Array; r: Int16Array; c: Int16Array;
  /** Quanti edifici per tipo. */
  conto: Int32Array;
  /** Righe di bit: caselle senza edifici (con o senza strada). */
  vuote: Int32Array;
  pop = 0; dipl = 0; lavori = 0; pesanti = 0; medi = 0; attesa = 0; ricostr = 0;
  /** Punteggio secondo il giro in corso (lavori e penalità: più basso è meglio) e se arriva alla soglia. */
  punti = 0; valido = false;
  constructor(righe: number, tipi: number, massimo: number) {
    this.t = new Int16Array(massimo); this.r = new Int16Array(massimo); this.c = new Int16Array(massimo);
    this.conto = new Int32Array(tipi); this.vuote = new Int32Array(righe + 2);
  }
  copia(o: Stato) {
    const n = (this.n = o.n);
    for (let i = 0; i < n; i++) { this.t[i] = o.t[i]!; this.r[i] = o.r[i]!; this.c[i] = o.c[i]!; }
    this.conto.set(o.conto); this.vuote.set(o.vuote); this.pop = o.pop;
  }
}

/** Mosse di un giro intero e di un assaggio di una posizione dell'Ambasciata. */
const MOSSE_GIRO = 20000, MOSSE_ASSAGGIO = 3000;

/** La ricerca (worker o banco di prova), fino alla scadenza: ogni disposizione valida va a `salva`.
 *  `avvisa` alla fine di ogni giro. */
function ricerca(req: RichiestaDiplomazia, posizioni: Array<{ row: number; col: number }>, scadenza: number, salva: (t: TentativoDipl) => void, trovati: () => TentativoDipl[], avvisa: () => void): void {
  const R = req.righe, C = req.colonne, A = req.ambasciata;
  if (C > MAX_COLONNE) throw new Error(`mappa troppo larga: ${C} colonne`);
  if (!posizioni.length) return;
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
  const largo = Int32Array.from(tipi, (t) => t.w), alto = Int32Array.from(tipi, (t) => t.h);
  const popT = Float64Array.from(tipi, (t) => t.pop), diplT = Float64Array.from(tipi, (t) => t.dipl);
  const maschera = Int32Array.from(tipi, (t) => (1 << t.w) - 1);
  const pesoT = Int32Array.from(tipi, (t) => pesoDi.get(t.id) ?? 0);
  const tempoT = Float64Array.from(tipi, (t) => req.tempi?.[t.id] ?? 0), faseT = Int32Array.from(tipi, (t) => req.ricostruzione?.[t.id] ?? 0);
  // disposizione di adesso: quanti per tipo e, per tipo, i bit degli angoli
  const quantiOra = new Int32Array(T), ora = tipi.map(() => new Int32Array(R + 2));
  const suMappa = (o: { row: number; col: number; w: number; h: number }) => o.row >= 0 && o.col >= 0 && o.row + o.h <= R && o.col + o.w <= C;
  for (const o of edificiOra) { const t = indice.get(o.id)!; quantiOra[t]!++; if (suMappa(o)) ora[t]![o.row + 1]! |= 1 << (o.col + 1); }
  const tenuti = new Set(req.tenuti ?? []);
  /** Copie che non si possono togliere (lucchetto) e copie al massimo. */
  const minT = Int32Array.from(tipi, (t, i) => (tenuti.has(t.id) ? quantiOra[i]! : 0));
  const maxT = Int32Array.from(tipi, (_, i) => (i < nCostr ? 1e9 : quantiOra[i]!));
  const rimettibili = edificiOra.filter(suMappa).map((o) => ({ t: indice.get(o.id)!, r: o.row + 1, c: o.col + 1 }));

  // mappa a righe di bit
  const libere = new Int32Array(R + 2), base = new Int32Array(R + 2), stradeOra = new Int32Array(R + 2);
  let celle = 0;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (req.libere[r * C + c]) { libere[r + 1]! |= 1 << (c + 1); celle++; }
  const casaStrade = tuttiOra.filter((o) => o.id === req.idStrada && suMappa(o));
  let amb = posizioni[0]!, ambSpostata = 0;
  /** Catene dell'Ambasciata: tipo e posti con bonus (angoli con la cornice). */
  let catene: Array<{ t: number; bonus: number[]; posti: Array<{ r: number; c: number }> }> = [];
  const poniAmbasciata = (p: { row: number; col: number }) => {
    amb = p; base.set(libere);
    ambSpostata = req.ambasciataOra && (req.ambasciataOra.row !== p.row || req.ambasciataOra.col !== p.col) ? 1 : 0;
    const m = ((1 << A.w) - 1) << (p.col + 1);
    for (let i = 0; i < A.h; i++) base[p.row + 1 + i]! &= ~m;
    stradeOra.fill(0);
    for (const o of casaStrade) stradeOra[o.row + 1]! |= (1 << (o.col + 1)) & base[o.row + 1]!;
    catene = [];
    for (const ct of req.catene) {
      const t = indice.get(ct.id);
      if (t === undefined) continue;
      const posti: Array<{ r: number; c: number }> = [];
      for (let i = 0, r = p.row + 1 + ct.r, c = p.col + 1 + ct.c; i < ct.bonus.length && r >= 1 && c >= 1 && r + alto[t]! <= R + 1 && c + largo[t]! <= C + 1; i++, r += ct.dr, c += ct.dc) posti.push({ r, c });
      catene.push({ t, bonus: ct.bonus, posti });
    }
  };

  const angoli = new Int32Array(R + 2);
  /** Angoli dove il tipo t ci sta (in `angoli`); con `senzaStrade` non sopra le strade di adesso. */
  const posti = (s: Stato, t: number, senzaStrade: boolean) => {
    const w = largo[t]!, h = alto[t]!, V = s.vuote;
    let n = 0;
    for (let r = 1; r + h <= R + 1; r++) {
      let x = V[r]!;
      if (senzaStrade) { x &= ~stradeOra[r]!; for (let i = 1; i < h; i++) x &= V[r + i]! & ~stradeOra[r + i]!; }
      else for (let i = 1; i < h; i++) x &= V[r + i]!;
      for (let j = 1; j < w && x; j++) x &= x >>> 1;
      angoli[r] = x;
      if (x) n += contaBit(x);
    }
    return n;
  };
  const ciSta = (s: Stato, t: number, r: number, c: number) => {
    const m = maschera[t]! << c;
    for (let i = 0; i < alto[t]!; i++) if ((s.vuote[r + i]! & m) !== m) return false;
    return true;
  };
  const metti = (s: Stato, t: number, r: number, c: number) => {
    const m = maschera[t]! << c, n = s.n++;
    for (let i = 0; i < alto[t]!; i++) s.vuote[r + i]! &= ~m;
    s.t[n] = t; s.r[n] = r; s.c[n] = c;
    s.conto[t]!++; s.pop += popT[t]!;
  };
  const leva = (s: Stato, i: number) => {
    const t = s.t[i]!, m = maschera[t]! << s.c[i]!, u = --s.n;
    for (let j = 0; j < alto[t]!; j++) s.vuote[s.r[i]! + j]! |= m;
    s.conto[t]!--; s.pop -= popT[t]!;
    if (i !== u) { s.t[i] = s.t[u]!; s.r[i] = s.r[u]!; s.c[i] = s.c[u]!; }
  };
  /** Un edificio al suo posto di adesso? */
  const fermo = (s: Stato, i: number) => (ora[s.t[i]!]![s.r[i]!]! >>> s.c[i]!) & 1;
  /** Edifici tolti dalla mossa (tipi), da rimettere altrove se conviene. */
  const tolti = new Int16Array(celle + 1);
  let nTolti = 0;
  const togli = (s: Stato, i: number) => { if (s.t[i]! >= nCostr) tolti[nTolti++] = s.t[i]!; leva(s, i); };
  const sgombra = (s: Stato, r0: number, c0: number, w: number, h: number) => {
    for (let q = s.n - 1; q >= 0; q--) {
      const t = s.t[q]!;
      if (s.r[q]! < r0 + h && s.r[q]! + alto[t]! > r0 && s.c[q]! < c0 + w && s.c[q]! + largo[t]! > c0) togli(s, q);
    }
  };
  const pezzoIn = (s: Stato, t: number, r: number, c: number) => {
    for (let i = 0; i < s.n; i++) if (s.t[i] === t && s.r[i] === r && s.c[i] === c) return true;
    return false;
  };
  /** Un posto con bonus di una catena? */
  const inCatena = (t: number, r: number, c: number) => catene.some((ct) => ct.t === t && ct.posti.some((p) => p.r === r && p.c === c));
  /** Diplomazia: basi più i bonus delle catene. */
  const diplomazia = (s: Stato) => {
    let d = 0;
    for (let t = 0; t < T; t++) d += s.conto[t]! * diplT[t]!;
    for (const ct of catene) if (s.conto[ct.t]) for (let i = 0; i < ct.posti.length && pezzoIn(s, ct.t, ct.posti[i]!.r, ct.posti[i]!.c); i++) d += ct.bonus[i]!;
    return d;
  };
  /** Mette t nel migliore di qualche posto a caso, prima senza coprire strade. false se non ci sta. */
  const piazza = (s: Stato, t: number): boolean => {
    let n = posti(s, t, true);
    if (!n && !(n = posti(s, t, false))) return false;
    const w = largo[t]!, h = alto[t]!, V = s.vuote;
    let mr = 0, mc = 0, mv = -Infinity;
    for (let k = Math.min(3, n); k > 0; k--) {
      let j = caso(n), r = 1;
      for (;; r++) { const x = angoli[r]!; if (!x) continue; const q = contaBit(x); if (j < q) break; j -= q; }
      let x = angoli[r]!;
      while (j--) x &= x - 1;
      const c = 31 - Math.clz32(x & -x), m = maschera[t]! << c, lati = (1 << (c - 1)) | (1 << (c + w));
      let contatti = contaBit(~V[r - 1]! & m) + contaBit(~V[r + h]! & m), sopra = 0;
      for (let i = 0; i < h; i++) { contatti += contaBit(~V[r + i]! & lati); sopra += contaBit(stradeOra[r + i]! & m); }
      const v = contatti - 4 * sopra + rnd() * 2;
      if (v > mv) { mv = v; mr = r; mc = c; }
    }
    metti(s, t, mr, mc);
    return true;
  };
  /** Primo posto libero di una catena a caso; false se non ce n'è. */
  const allungaCatena = (s: Stato): boolean => {
    if (!catene.length) return false;
    const ct = catene[caso(catene.length)]!;
    if (ct.t >= nCostr) return false;
    for (const p of ct.posti) {
      if (pezzoIn(s, ct.t, p.r, p.c)) continue;
      if (!ciSta(s, ct.t, p.r, p.c)) return false;
      metti(s, ct.t, p.r, p.c);
      return true;
    }
    return false;
  };

  // pesi del giro: quanti lavori vale togliere una residenza pesante o media, un'ora di attesa o di ricostruzione
  let limiteTempo = Infinity;
  /** Probabilità che un edificio di adesso torni da solo al suo posto quando ci sta: 1 per restare vicini
   *  alla mappa di adesso, meno per le disposizioni più compatte. */
  let ritorno = 1;
  let pesoPesante = 0, pesoMedio = 0, pesoAttesa = 0, pesoRicostr = 0;
  const diplUnita = Math.max(1, ...req.costruibili.map((t) => t.dipl)), densita = Math.max(0, ...req.costruibili.map((t) => t.dipl / (t.w * t.h)));
  /** Penalità per ogni copia col lucchetto che manca: più di quanto varrebbe il suo spazio riempito. */
  const pesoManca = Float64Array.from(tipi, (t) => 3 + (2.5 * t.w * t.h * densita + 2 * t.dipl) / diplUnita);
  const nStradeMappa = casaStrade.length;
  const conti = (s: Stato) => {
    s.dipl = diplomazia(s);
    let lavori = ambSpostata, attesa = 0, fase1 = 0, fase2 = 0, pesanti = 0, medi = 0, manca = 0;
    for (let i = 0; i < s.n; i++) lavori -= fermo(s, i);
    for (let t = 0; t < T; t++) {
      const a = quantiOra[t]!, b = s.conto[t]!;
      lavori += a > b ? a : b;
      if (b < minT[t]!) manca += (minT[t]! - b) * pesoManca[t]!;
      if (b > a) { if (tempoT[t]! > attesa) attesa = tempoT[t]!; }
      else if (b < a) {
        if (pesoT[t] === 2) pesanti += a - b; else if (pesoT[t] === 1) medi += a - b;
        if (faseT[t] === 1) { if (tempoT[t]! > fase1) fase1 = tempoT[t]!; } else if (faseT[t] === 2 && tempoT[t]! > fase2) fase2 = tempoT[t]!;
      }
    }
    // strade: ferme quelle di adesso non coperte (al massimo quante ne servono), le altre in caselle vuote
    let vuote = 0, ferme = 0;
    for (let r = 1; r <= R; r++) { vuote += contaBit(s.vuote[r]!); ferme += contaBit(s.vuote[r]! & stradeOra[r]!); }
    if (vuote < req.strade) manca += (req.strade - vuote) * 1.5;
    lavori += Math.max(nStradeMappa, req.strade) - Math.min(ferme, req.strade);
    const sotto = s.dipl < req.soglia ? 1 + (req.soglia - s.dipl) / diplUnita : 0;
    s.lavori = lavori; s.attesa = attesa; s.ricostr = fase1 + fase2; s.pesanti = pesanti; s.medi = medi;
    s.valido = !manca && !sotto && s.pop >= 0;
    s.punti = lavori + pesoPesante * pesanti + pesoMedio * medi + (pesoAttesa * attesa + pesoRicostr * s.ricostr) / 3600
      + manca + 2 * sotto + (s.pop < 0 ? 2 - s.pop / 20 : 0);
  };
  const ordine = new Int16Array(celle + 1), giriRimessa = rimettibili.length;
  /** Dopo una mossa: si costruisce finché si arriva alla soglia, si toglie il superfluo, gli edifici di
   *  adesso che ci stanno tornano al loro posto e i tolti che contano si rimettono altrove. */
  const sistema = (s: Stato) => {
    // edifici di adesso al loro posto (da un punto a caso)
    if (giriRimessa && (ritorno === 1 || rnd() < 2 * ritorno)) for (let k = 0, j = caso(giriRimessa); k < giriRimessa; k++, j = j + 1 === giriRimessa ? 0 : j + 1) {
      const e = rimettibili[j]!;
      if (s.pop + popT[e.t]! < 0 || !ciSta(s, e.t, e.r, e.c)) continue;
      if (ritorno < 1 && rnd() > ritorno) continue;
      // uno dello stesso tipo fuori posto torna qui, altrimenti si rimette quello tolto
      if (s.conto[e.t]! >= (e.t < nCostr ? quantiOra[e.t]! : maxT[e.t]!)) {
        let q = -1;
        for (let i = 0; i < s.n; i++) if (s.t[i] === e.t && !fermo(s, i) && !inCatena(e.t, s.r[i]!, s.c[i]!)) { q = i; break; }
        if (q < 0) continue;
        leva(s, q);
      }
      metti(s, e.t, e.r, e.c);
    }
    // tolti con un peso o col lucchetto, e a volte gli altri: in un altro posto, se ci stanno
    for (let k = 0; k < nTolti; k++) {
      const t = tolti[k]!;
      if (s.conto[t]! >= maxT[t]! || s.pop + popT[t]! < 0) continue;
      if (s.conto[t]! < minT[t]! || rnd() < (pesoT[t] ? 0.8 : 0.3)) piazza(s, t);
    }
    for (let t = nCostr; t < T; t++) while (s.conto[t]! < minT[t]! && piazza(s, t));
    for (let d = diplomazia(s), k = 0; d < req.soglia && nCostr && k < celle; k++) {
      if (!(rnd() < 0.5 && allungaCatena(s))) {
        // quello con più diplomazia a caso fra quelli che ci stanno; di solito basta il primo tentativo
        let ok = false;
        const da = caso(nCostr);
        for (let q = 0; q < nCostr && !ok; q++) { const t = (da + q) % nCostr; if (s.pop + popT[t]! >= 0 && (pesoAttesa === 0 || tempoT[t]! <= limiteTempo)) ok = piazza(s, t); }
        if (!ok) break;
      }
      d = diplomazia(s);
    }
    // popolazione sotto zero: via chi la consuma (non i tenuti)
    for (let i = s.n - 1; i >= 0 && s.pop < 0; i--) { const t = s.t[i]!; if (popT[t]! < 0 && s.conto[t]! > minT[t]!) leva(s, i); }
    // via i nuovi che non servono, in ordine casuale
    let nuovi = 0;
    for (let i = 0; i < s.n; i++) if (s.t[i]! < nCostr && s.conto[s.t[i]!]! > quantiOra[s.t[i]!]! && !fermo(s, i)) ordine[nuovi++] = i;
    let margine = nuovi ? diplomazia(s) - req.soglia : 0;
    if (nuovi && margine > 0) {
      for (let k = nuovi - 1; k > 0; k--) { const j = caso(k + 1), x = ordine[k]!; ordine[k] = ordine[j]!; ordine[j] = x; }
      for (let k = 0; k < nuovi; k++) {
        const i = ordine[k]!, t = s.t[i]!;
        if (diplT[t]! > margine || s.pop - popT[t]! < 0 || s.conto[t]! <= quantiOra[t]!) continue;
        const r = s.r[i]!, c = s.c[i]!;
        leva(s, i);
        const m = diplomazia(s) - req.soglia;
        if (m < 0) { metti(s, t, r, c); const u = s.n - 1; if (i !== u) { const a = s.t[i]!, b = s.r[i]!, d = s.c[i]!; s.t[i] = t; s.r[i] = r; s.c[i] = c; s.t[u] = a; s.r[u] = b; s.c[u] = d; } continue; }
        margine = m;
        // chi era in fondo è venuto al posto i: gli indici in `ordine` si aggiornano
        for (let q = k + 1; q < nuovi; q++) if (ordine[q] === s.n) ordine[q] = i;
      }
    }
    conti(s);
  };

  /** Da uno stato a un tentativo completo, strade comprese. */
  const completa = (s: Stato): TentativoDipl => {
    const edifici: PezzoDipl[] = [], contiT: Record<string, number> = {};
    for (let i = 0; i < s.n; i++) { const t = s.t[i]!, id = tipi[t]!.id; edifici.push({ id, row: s.r[i]! - 1, col: s.c[i]! - 1, w: largo[t]!, h: alto[t]! }); contiT[id] = (contiT[id] ?? 0) + 1; }
    const strade = posaStrade(s);
    return { pesantiTolti: s.pesanti, mediTolti: s.medi, diplomazia: s.dipl, popolazione: s.pop, ambasciata: amb, edifici, strade, conti: contiT,
      lavori: lavoriTra(tuttiOra, C, req.idStrada, req.ambasciataOra, amb, edifici, strade), attesa: s.attesa, ricostr: s.ricostr };
  };
  /** Strade: prima dove sono adesso (ferme), poi nelle caselle vuote più chiuse (spazi più puliti). */
  const posaStrade = (s: Stato): Array<{ row: number; col: number }> => {
    const V = s.vuote, ferme: Array<{ row: number; col: number }> = [], altre: Array<{ row: number; col: number; s: number }> = [];
    for (let r = 1; r <= R; r++) for (let c = 1; c <= C; c++) {
      if (!((V[r]! >>> c) & 1)) continue;
      if ((stradeOra[r]! >>> c) & 1) ferme.push({ row: r - 1, col: c - 1 });
      else altre.push({ row: r - 1, col: c - 1, s: 4 - ((V[r - 1]! >>> c) & 1) - ((V[r + 1]! >>> c) & 1) - ((V[r]! >>> (c - 1)) & 1) - ((V[r]! >>> (c + 1)) & 1) });
    }
    altre.sort((a, b) => b.s - a.s);
    return [...ferme, ...altre.map(({ row, col }) => ({ row, col }))].slice(0, req.strade);
  };

  /** Già trovati (stessi tolti, lavori e tempi) con la loro diplomazia. */
  const visti = new Map<number, number>();
  /** I tempi possibili sono pochi: un numero progressivo per ognuno. */
  const tempiVisti = new Map<number, number>();
  const numero = (sec: number) => { let n = tempiVisti.get(sec); if (n === undefined) tempiVisti.set(sec, (n = tempiVisti.size)); return n; };
  const registra = (s: Stato) => {
    if (!s.valido) return;
    const k = (((s.pesanti * 128 + s.medi) * 1024 + s.lavori) * 256 + numero(s.attesa)) * 256 + numero(s.ricostr), d = visti.get(k);
    if (d !== undefined && d >= s.dipl) return;
    visti.set(k, s.dipl);
    salva(completa(s));
  };

  let cur = new Stato(R, T, celle + 1), pr = new Stato(R, T, celle + 1);
  const carica = (s: Stato, p: { row: number; col: number }, edifici: ReadonlyArray<{ id: string; row: number; col: number }>) => {
    poniAmbasciata(p);
    s.n = 0; s.pop = 0; s.conto.fill(0); s.vuote.set(base);
    for (const e of edifici) {
      const t = indice.get(e.id);
      if (t !== undefined && s.conto[t]! < maxT[t]! && suMappa({ ...e, w: largo[t]!, h: alto[t]! }) && ciSta(s, t, e.row + 1, e.col + 1)) metti(s, t, e.row + 1, e.col + 1);
    }
  };
  /** Voto (più basso è meglio) delle posizioni dell'Ambasciata provate. */
  const voti = new Map<{ row: number; col: number }, number>();
  const oraQui = req.ambasciataOra && posizioni.find((p) => p.row === req.ambasciataOra!.row && p.col === req.ambasciataOra!.col);

  for (let giro = 0; Date.now() < scadenza; giro++) {
    // pesi: i primi giri quelli estremi, poi a caso (così si coprono tutti i compromessi)
    pesoPesante = pesoMedio = pesoAttesa = pesoRicostr = 0; limiteTempo = Infinity;
    const g = giro < 4 ? giro : caso(6);
    if (g === 1 || g >= 3) { pesoPesante = Math.pow(20, rnd()); pesoMedio = pesoPesante * (0.2 + 0.4 * rnd()); }
    if (g === 3) { pesoPesante = 40; pesoMedio = 10 + 20 * rnd(); }   // tenere tutte le grandi
    if (g === 2 || g === 4) pesoRicostr = 5 * rnd();
    if (g === 0 || g === 5) { pesoAttesa = 10 * rnd(); if (rnd() < 0.7) limiteTempo = tempoT[caso(Math.max(1, nCostr))] ?? Infinity; }
    // da dove: la mappa di adesso, una soluzione già trovata, un'altra posizione dell'Ambasciata
    const buoni = trovati(), x = rnd();
    let caldo = 1.2;
    ritorno = giro < 3 || rnd() < 0.4 ? 1 : 0.6 * rnd();
    nTolti = 0;
    let mosse = MOSSE_GIRO, posto = posizioni[0]!;
    if (buoni.length && giro > 3 && x < 0.45) { const b = buoni[caso(buoni.length)]!; carica(cur, b.ambasciata, b.edifici); caldo = 0.7; }
    else {
      if (oraQui && (posizioni.length === 1 || giro < 4 || x < (buoni.length ? 0.7 : 0.2))) posto = oraQui;
      else if (voti.size < 8 || rnd() < 0.7) { posto = posizioni[caso(posizioni.length)]!; if (posizioni.length > 1) mosse = MOSSE_ASSAGGIO; }
      else { const o = [...voti].sort((a, b) => a[1] - b[1]); posto = o[Math.floor(o.length * 0.25 * rnd() * rnd())]![0]; }
      carica(cur, posto, edificiOra);
    }
    sistema(cur); registra(cur);

    if (ritorno < 1) caldo *= 1 + Math.min(10, pesoMedio) * 0.2;
    const raffredda = Math.log(0.12 / caldo) / mosse;
    let temperatura = caldo;
    for (let i = 0; i < mosse; i++) {
      if ((i & 63) === 0) { temperatura = caldo * Math.exp(raffredda * i); if (Date.now() > scadenza) break; }
      pr.copia(cur); nTolti = 0;
      const m = rnd();
      if (m < 0.4 && nCostr) {
        // un edificio da costruire in un posto a caso, togliendo quello che c'è sotto
        const t = caso(nCostr), r = 1 + caso(R - alto[t]! + 1), c = 1 + caso(C - largo[t]! + 1), mm = maschera[t]! << c;
        let ok = tempoT[t]! <= limiteTempo;
        for (let q = 0; q < alto[t]! && ok; q++) if ((base[r + q]! & mm) !== mm) ok = false;
        if (!ok) continue;
        sgombra(pr, r, c, largo[t]!, alto[t]!);
        metti(pr, t, r, c);
      } else if (m < 0.5 && catene.length) {
        // il prossimo posto di una catena, togliendo quello che c'è sotto
        const ct = catene[caso(catene.length)]!;
        if (ct.t >= nCostr) continue;
        const p = ct.posti.find((q) => !pezzoIn(pr, ct.t, q.r, q.c)), mm = maschera[ct.t]! << (p?.c ?? 0);
        let ok = !!p;
        for (let q = 0; q < alto[ct.t]! && ok; q++) if ((base[p!.r + q]! & mm) !== mm) ok = false;
        if (!ok || !p) continue;
        sgombra(pr, p.r, p.c, largo[ct.t]!, alto[ct.t]!);
        metti(pr, ct.t, p.r, p.c);
      } else if (m < 0.8) {
        for (let q = 1 + caso(3); q > 0 && pr.n; q--) togli(pr, caso(pr.n));
      } else if (m < 0.9 && rimettibili.length) {
        // un edificio di adesso torna al suo posto, togliendo quello che c'è sotto
        const e = rimettibili[caso(rimettibili.length)]!, mm = maschera[e.t]! << e.c;
        let ok = pr.conto[e.t]! < maxT[e.t]!;
        for (let q = 0; q < alto[e.t]! && ok; q++) if ((base[e.r + q]! & mm) !== mm) ok = false;
        if (!ok) continue;
        sgombra(pr, e.r, e.c, largo[e.t]!, alto[e.t]!);
        if (pr.conto[e.t]! < maxT[e.t]!) metti(pr, e.t, e.r, e.c);
      } else {
        const h = 2 + caso(3), w = 2 + caso(3);
        sgombra(pr, 1 + caso(Math.max(1, R - h + 1)), 1 + caso(Math.max(1, C - w + 1)), w, h);
      }
      sistema(pr);
      if (pr.punti <= cur.punti || rnd() < Math.exp((cur.punti - pr.punti) / temperatura)) { const s = cur; cur = pr; pr = s; registra(cur); }
    }
    // voto della posizione: i lavori, senza i pesi del giro (chi non arriva alla soglia resta dietro)
    if (posizioni.length > 1 && posto === amb) voti.set(amb, Math.min(voti.get(amb) ?? Infinity, cur.valido ? cur.lavori : 1000 + req.soglia - cur.dipl));
    avvisa();
  }
}

/** Ricerca completa (worker o banco): i compromessi migliori fra grandi tolti, lavori, attesa e
 *  ricostruzione. `progresso` riceve le righe man mano, al massimo ogni AVVISO_MS. */
export function ottimizzaDiplomazia(req: RichiestaDiplomazia, progresso?: (t: TentativoDipl[]) => void): TentativoDipl[] {
  const posizioni = req.posizioni ?? (req.ambasciataFissa && req.ambasciataOra ? [req.ambasciataOra] : posizioniAmbasciataDipl(req));
  const migliori = new Map<string, TentativoDipl>();
  for (const t of req.partenze ?? []) tieni(migliori, t);
  let ultimoAvviso = 0;
  ricerca(req, posizioni, Date.now() + req.tempoMs, (t) => tieni(migliori, t), () => risultato(migliori), () => {
    if (!progresso || Date.now() - ultimoAvviso < AVVISO_MS) return;
    ultimoAvviso = Date.now();
    progresso(risultato(migliori));
  });
  return risultato(migliori);
}

/** Tiene un tentativo se è il primo con gli stessi tolti, lavori e tempi, o ha più diplomazia. */
function tieni(m: Map<string, TentativoDipl>, t: TentativoDipl) {
  const k = [t.pesantiTolti, t.mediTolti, totaleLavori(t.lavori), t.attesa, t.ricostr].join(":");
  const p = m.get(k);
  if (!p || t.diplomazia > p.diplomazia) m.set(k, t);
}

/** Righe della tabella Soluzioni (28/11/2026, utente), dai meno lavori: tutti i tentativi non
 *  dominati (nessun altro arriva alla soglia togliendo meno o uguali Haveli e Shanti con meno o
 *  uguali lavori); se sono meno di 10 si completano con gli altri, dai più leggeri. */
const RIGHE_DIPL = 10;
function risultato(m: Map<string, TentativoDipl>): TentativoDipl[] {
  const tutti = [...m.values()].sort((a, b) => a.pesantiTolti - b.pesantiTolti || a.mediTolti - b.mediTolti
    || totaleLavori(a.lavori) - totaleLavori(b.lavori) || b.diplomazia - a.diplomazia);
  const scelti: TentativoDipl[] = [];
  for (const t of tutti) {
    // (05/12/2026) dominato solo se l'altro non fa nemmeno aspettare o ricostruire di più
    if (!scelti.some(o => o.pesantiTolti <= t.pesantiTolti && o.mediTolti <= t.mediTolti && totaleLavori(o.lavori) <= totaleLavori(t.lavori)
      && o.attesa <= t.attesa && o.ricostr <= t.ricostr)) scelti.push(t);
  }
  const perLavori = (a: TentativoDipl, b: TentativoDipl) => totaleLavori(a.lavori) - totaleLavori(b.lavori)
    || a.pesantiTolti - b.pesantiTolti || a.mediTolti - b.mediTolti || b.diplomazia - a.diplomazia;
  scelti.sort(perLavori);
  if (scelti.length < RIGHE_DIPL) {
    const presi = new Set(scelti);
    scelti.push(...tutti.filter((t) => !presi.has(t)).sort((a, b) => 2 * (a.pesantiTolti - b.pesantiTolti) + (a.mediTolti - b.mediTolti) || perLavori(a, b)).slice(0, RIGHE_DIPL - scelti.length));
    scelti.sort(perLavori);
  }
  return scelti;
}

/** Unisce i risultati di più worker. */
export function unisciDiplomazia(liste: TentativoDipl[][]): TentativoDipl[] {
  const m = new Map<string, TentativoDipl>();
  for (const l of liste) for (const t of l) tieni(m, t);
  return risultato(m);
}
