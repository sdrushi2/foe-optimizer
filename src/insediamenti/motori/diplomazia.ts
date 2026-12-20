/**
 * Ottimizzatore della diplomazia degli insediamenti (28/11/2026, nato per i Mughal).
 *
 * (28/11/2026) Generico: niente nomi di edifici qui dentro. Cosa si costruisce (`costruibili`), le
 * catene dell'Ambasciata (`catene`) e quanto pesa togliere ogni residenza (`peso`) arrivano con la
 * richiesta, dalla configurazione dell'insediamento (insediamenti/registro.ts). Gli esempi qui sotto
 * sono quelli dei Mughal.
 *
 * Per sbloccare i livelli dell'incursione serve una diplomazia totale ≥ una soglia (102 … 1260).
 * Regole (dall'utente):
 * - si possono togliere senza penalità le manifatture e le Bhavan; togliere uno Shanti costa,
 *   togliere un Haveli costa di più (gli edifici grandi sono lunghi da ricostruire);
 * - nessuna residenza nuova: la popolazione viene solo da quelle che restano (anche staccate
 *   dalla strada) e non deve mai essere negativa;
 * - si costruiscono solo Canali d'acqua e Vialetti (sbloccati). I diplomatici (Chhatri,
 *   Baldacchino, Chahar bagh) MAI nuovi: costruirli richiede almeno un'ora (28/11/2026); quelli
 *   che ci sono si tengono, anche spostati, o si tolgono. Danno diplomazia anche senza strada;
 * - le strade non si tolgono mai: si mettono dove capita negli spazi che avanzano;
 * - l'Ambasciata e tutto il resto si possono spostare;
 * - (28/11/2026, utente) l'obiettivo è il minimo indispensabile: una volta sbloccato il livello
 *   si demolisce tutto, quindi niente margine. A parità di Haveli e Shanti tolti vince chi fa
 *   meno lavori (edifici tolti + nuovi + spostati, strade e Ambasciata comprese); la tabella
 *   mostra ogni compromesso non dominato fra grandi tolti e lavori.
 *
 * Catene dei Mughal (dalle definizioni del gioco, ChainStartAbility / ChainLinkAbility "chain_mughals"):
 * l'Ambasciata (6×9) ha tre attacchi: sopra (Canale 3×2 sopra le colonne 2–4), sotto (Canale
 * 3×2 sotto le colonne 2–4) e a destra (Vialetto 2×3 accanto alle righe 4–6). I Canali si
 * impilano in verticale, i Vialetti si mettono in fila verso destra. Bonus per posizione nella
 * catena: Canale +10/+20/+30, Vialetto +5/+10/+15/+20/+25; oltre, la catena si allunga senza
 * bonus (resta la diplomazia base).
 *
 * Ricerca a intervento minimo (prima di tutto, con l'Ambasciata dov'è): tutto resta al suo posto,
 * si aggiungono Canali e Vialetti negli spazi vuoti e, se non basta, si toglie un edificio alla volta
 * (manifatture, Bhavan, poi Shanti e Haveli nei limiti della combinazione) scegliendo sempre la
 * mossa con più diplomazia per lavoro; arrivati alla soglia si tolgono le aggiunte che non servono e
 * si rimettono gli edifici tolti che ci stanno ancora. (28/11/2026) Si prova anche spostando le
 * strade che stanno sotto un posto (un lavoro ciascuna).
 *
 * Ricerca completa (riorganizza tutto): per ogni posizione dell'Ambasciata e per ogni combinazione di
 * residenze tenute (Haveli, Shanti, Bhavan) si dispone tutto con un riempimento goloso: si prenotano
 * le caselle delle catene, si mettono le residenze tenute (prima nei loro posti di adesso, se
 * liberi), poi i diplomatici più densi che la popolazione regge, le catene, e si riempie il resto con
 * Canali e Vialetti, lasciando sempre abbastanza caselle libere per tutte le strade (anche con le
 * strade di adesso ferme dove sono). Poi si tolgono le aggiunte che non servono (`pota`), gli
 * edifici di adesso che ci stanno tornano al loro posto (`ripristina`) e le strade vanno prima dove
 * sono adesso (`posaStrade`). Il risultato: i compromessi migliori fra Haveli e Shanti tolti e
 * lavori.
 * Modulo puro (nessun React): gira nel worker e nel banco di prova (node).
 */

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
  /** Residenze presenti, con le loro posizioni di adesso (si prova a lasciarle lì). `peso`:
   *  costo di toglierne una (0 = libera, 1 = media, 2 = pesante; Mughal: Bhavan, Shanti, Haveli).
   *  Al massimo un tipo di peso 1 e uno di peso 2. */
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
   *  lavorano sulla stessa posizione con semi diversi; l'intervento minimo solo nel primo. */
  ambasciataFissa?: boolean;
  /** (28/11/2026) Ripresa dalla pausa: solo le ripartenze casuali (le passate deterministiche,
   *  intervento minimo compreso, le ha già fatte la prima corsa). */
  ripresa?: boolean;
  /** Disposizione di adesso, strade comprese (Ambasciata esclusa): per contare i lavori e per la
   *  ricerca a intervento minimo. `pop` e `dipl` servono anche per le manifatture. */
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

// ── disposizione golosa per una posizione dell'Ambasciata e un insieme di residenze ──

interface Esito { dipl: number; pop: number; pezzi: PezzoDipl[]; strade: number[] }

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

/** Disposizione golosa. `neiPostiDiAdesso`: residenze e diplomatici prima nei loro posti di adesso;
 *  `stradeFerme` (28/11/2026): le strade di adesso restano dove sono (ogni strada spostata è un
 *  lavoro) e il resto si dispone intorno. Le strade le posa poi `posaStrade` (dopo `pota`): qui si
 *  controlla solo che ci stiano. */
function disponi(req: RichiestaDiplomazia, amb: { row: number; col: number }, tenute: number[], rng: (() => number) | null, neiPostiDiAdesso: boolean, stradeFerme: boolean): Esito | null {
  const R = req.righe, C = req.colonne, N = R * C;
  const occ = new Uint8Array(N);       // 1 = occupata / non utilizzabile
  const pren = new Uint8Array(N);      // 1 = prenotata per una catena
  for (let i = 0; i < N; i++) occ[i] = req.libere[i] ? 0 : 1;
  let libere = 0;
  for (let i = 0; i < N; i++) if (!occ[i]) libere++;
  const A = req.ambasciata;
  for (let i = 0; i < A.h; i++) for (let j = 0; j < A.w; j++) occ[(amb.row + i) * C + amb.col + j] = 1;
  libere -= A.w * A.h;
  const pezzi: PezzoDipl[] = [];
  // strade ancora da posare (quelle ferme occupano già la loro casella)
  let daPosare = req.strade;
  if (stradeFerme) for (const o of req.ora ?? []) {
    if (o.id !== req.idStrada || o.row < 0 || o.col < 0 || o.row >= R || o.col >= C || daPosare <= 0) continue;
    const k = o.row * C + o.col;
    if (occ[k]) continue;
    occ[k] = 1; libere--; daPosare--;
  }

  /** Rettangolo dentro la mappa, né occupato né prenotato per una catena. */
  const vuoto = (r: number, c: number, w: number, h: number) => {
    if (r < 0 || c < 0 || r + h > R || c + w > C) return false;
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
      const k = (r + i) * C + c + j;
      if (occ[k] || pren[k]) return false;
    }
    return true;
  };
  const metti = (t: TipoDipl, r: number, c: number) => {
    for (let i = 0; i < t.h; i++) for (let j = 0; j < t.w; j++) { const k = (r + i) * C + c + j; occ[k] = 1; pren[k] = 0; }
    libere -= t.w * t.h;
    pezzi.push({ id: t.id, row: r, col: c, w: t.w, h: t.h });
  };
  /** Posto per un rettangolo: quello che tocca più bordi e caselle occupate (lascia meno buchi). */
  const cerca = (t: TipoDipl, origini: Array<{ row: number; col: number }> | null): { r: number; c: number; fermo: boolean } | null => {
    if (origini) for (const o of origini) if (vuoto(o.row, o.col, t.w, t.h)) return { r: o.row, c: o.col, fermo: true };
    let best = -1, bestS = -Infinity;
    for (let r = 0; r + t.h <= R; r++) for (let c = 0; c + t.w <= C; c++) {
      if (!vuoto(r, c, t.w, t.h)) continue;
      let s = 0;
      for (let i = 0; i < t.h; i++) {
        if (c === 0 || occ[(r + i) * C + c - 1] || pren[(r + i) * C + c - 1]) s++;
        if (c + t.w === C || occ[(r + i) * C + c + t.w] || pren[(r + i) * C + c + t.w]) s++;
      }
      for (let j = 0; j < t.w; j++) {
        if (r === 0 || occ[(r - 1) * C + c + j] || pren[(r - 1) * C + c + j]) s++;
        if (r + t.h === R || occ[(r + t.h) * C + c + j] || pren[(r + t.h) * C + c + j]) s++;
      }
      if (rng) s += rng() * 1.5;
      if (s > bestS) { bestS = s; best = r * C + c; }
    }
    return best < 0 ? null : { r: Math.floor(best / C), c: best % C, fermo: false };
  };
  /** Si può mettere un pezzo di quest'area lasciando posto a tutte le strade? */
  const ciStaConStrade = (area: number) => libere - area >= daPosare;

  // 1. prenota le catene (fino all'ultimo bonus): la prima casella occupata le ferma
  const catene: Array<{ tipo: TipoDipl; posti: Array<{ r: number; c: number }>; bonus: number[] }> = [];
  const prenota = (tipo: TipoDipl | undefined, r0: number, c0: number, dr: number, dc: number, bonus: number[]) => {
    if (!tipo) return;
    const posti: Array<{ r: number; c: number }> = [];
    for (let i = 0, r = r0, c = c0; i < bonus.length; i++, r += dr, c += dc) {
      if (!vuoto(r, c, tipo.w, tipo.h)) break;
      posti.push({ r, c });
      for (let a = 0; a < tipo.h; a++) for (let b = 0; b < tipo.w; b++) pren[(r + a) * C + c + b] = 1;
    }
    catene.push({ tipo, posti, bonus });
  };
  for (const ct of req.catene) prenota(req.costruibili.find((t) => t.id === ct.id), amb.row + ct.r, amb.col + ct.c, ct.dr, ct.dc, ct.bonus);

  // 2. residenze tenute (prima le grandi), nei loro posti se liberi
  let pop = 0;
  const ordine = tenute.map((n, i) => ({ i, n })).sort((a, b) => req.residenze[b.i]!.tipo.w * req.residenze[b.i]!.tipo.h - req.residenze[a.i]!.tipo.w * req.residenze[a.i]!.tipo.h);
  for (const { i, n } of ordine) {
    const res = req.residenze[i]!;
    const origini = neiPostiDiAdesso ? res.posizioni.slice() : null;
    for (let k = 0; k < n; k++) {
      // le caselle prenotate per le catene restano libere: se non ci sta altrove, la catena si accorcia
      let p = cerca(res.tipo, origini);
      if (!p) { pren.fill(0); for (const ct of catene) ct.posti = []; p = cerca(res.tipo, origini); }
      if (!p) return null;
      if (!ciStaConStrade(res.tipo.w * res.tipo.h)) return null;
      metti(res.tipo, p.r, p.c);
      if (p.fermo && origini) origini.splice(origini.findIndex(o => o.row === p.r && o.col === p.c), 1);
      pop += res.tipo.pop;
    }
  }
  // 2b. (07/12/2026, utente) le copie col lucchetto degli altri tipi (manifatture, Canali, Vialetti…):
  //     tutte, prima nei loro posti di adesso
  let dipl = 0;
  const tenuti = new Set(req.tenuti ?? []);
  const residenzeId = new Set(req.residenze.map((r) => r.tipo.id)), diplomaticiId = new Set(req.diplomatici.map((d) => d.tipo.id));
  for (const id of tenuti) {
    // i costruibili (casella accesa) li mettono catene e riempimento, e la potatura non scende sotto
    // il numero di adesso: qui solo quelli che non si costruiscono più
    if (residenzeId.has(id) || diplomaticiId.has(id) || id === req.idStrada || req.costruibili.some((t) => t.id === id)) continue;
    const copie = (req.ora ?? []).filter((o) => o.id === id);
    if (!copie.length) continue;
    const t: TipoDipl = { id, w: copie[0]!.w, h: copie[0]!.h, pop: copie[0]!.pop, dipl: copie[0]!.dipl };
    const origini = neiPostiDiAdesso ? copie.map((o) => ({ row: o.row, col: o.col })) : null;
    for (let k = 0; k < copie.length; k++) {
      let p = cerca(t, origini);
      if (!p) { pren.fill(0); for (const ct of catene) ct.posti = []; p = cerca(t, origini); }
      if (!p || !ciStaConStrade(t.w * t.h)) return null;
      metti(t, p.r, p.c);
      if (p.fermo && origini) origini.splice(origini.findIndex(o => o.row === p.r && o.col === p.c), 1);
      pop += t.pop; dipl += t.dipl;
    }
  }
  // la popolazione non scende mai sotto zero (le manifatture tenute ne consumano)
  if (pop < 0) return null;
  // le catene prenotate devono restare possibili anche con le strade
  const areaCatene = () => catene.reduce((s, ct) => s + ct.posti.length * ct.tipo.w * ct.tipo.h, 0);

  // 3. diplomatici dal più denso, finché la popolazione e lo spazio reggono (catene comprese).
  //    (28/11/2026, utente) MAI diplomatici nuovi: costruirli richiede almeno un'ora. Si
  //    tengono (anche spostati) al massimo quelli che ci sono adesso.
  //    (07/12/2026) quelli col lucchetto per primi, e tutti: se non ci stanno la disposizione non vale
  const densita = (d: { tipo: TipoDipl }) => d.tipo.dipl / (d.tipo.w * d.tipo.h);
  const dipls = [...req.diplomatici].sort((a, b) => Number(tenuti.has(b.tipo.id)) - Number(tenuti.has(a.tipo.id)) || densita(b) - densita(a));
  const posiDip = new Map(dipls.map(d => [d.tipo.id, neiPostiDiAdesso ? d.posizioni.slice() : null]));
  for (const d of dipls) {
    const obbligo = tenuti.has(d.tipo.id);
    for (let n = 0; n < d.posizioni.length; n++) {
      if (pop + d.tipo.pop < 0) { if (obbligo) return null; break; }
      const area = d.tipo.w * d.tipo.h;
      if (libere - area - areaCatene() < daPosare) { if (obbligo) return null; break; }
      const orig = posiDip.get(d.tipo.id) ?? null;
      const p = cerca(d.tipo, orig);
      if (!p) { if (obbligo) return null; break; }
      metti(d.tipo, p.r, p.c);
      if (p.fermo && orig) orig.splice(orig.findIndex(o => o.row === p.r && o.col === p.c), 1);
      pop += d.tipo.pop; dipl += d.tipo.dipl;
    }
  }
  // 4. catene nelle caselle prenotate (se le strade ci stanno ancora)
  for (const ct of catene) {
    for (let i = 0; i < ct.posti.length; i++) {
      const { r, c } = ct.posti[i]!;
      if (!ciStaConStrade(ct.tipo.w * ct.tipo.h)) { ct.posti.length = i; break; }
      metti(ct.tipo, r, c);
      dipl += ct.tipo.dipl + (ct.bonus[i] ?? 0);
    }
  }
  pren.fill(0);
  // 5. riempimento: Canali e Vialetti (anche in coda alle catene, stessa diplomazia base);
  //    niente diplomatici (vedi sopra)
  const riempitivi = req.costruibili;
  for (let giro = true; giro;) {
    giro = false;
    for (const t of riempitivi) {
      if (t.pop < 0 && pop + t.pop < 0) continue;
      if (!ciStaConStrade(t.w * t.h)) continue;
      const p = cerca(t, null);
      if (!p) continue;
      metti(t, p.r, p.c);
      pop += t.pop; dipl += t.dipl;
      giro = true;
    }
  }
  // 6. le strade devono starci (le posa posaStrade, dopo pota)
  let vuote = 0;
  for (let k = 0; k < N; k++) if (!occ[k]) vuote++;
  if (vuote < daPosare) return null;
  return { dipl, pop, pezzi, strade: [] };
}

/**
 * Strade nelle caselle rimaste libere (28/11/2026): prima dove sono adesso (una strada ferma è un
 * lavoro in meno), poi nelle caselle più chiuse (lasciano spazi più puliti). null se non ci stanno.
 */
function posaStrade(req: RichiestaDiplomazia, amb: { row: number; col: number }, pezzi: PezzoDipl[]): number[] | null {
  const R = req.righe, C = req.colonne, N = R * C, A = req.ambasciata;
  const occ = new Uint8Array(N);
  for (let i = 0; i < N; i++) occ[i] = req.libere[i] ? 0 : 1;
  for (let i = 0; i < A.h; i++) for (let j = 0; j < A.w; j++) occ[(amb.row + i) * C + amb.col + j] = 1;
  for (const p of pezzi) for (let i = 0; i < p.h; i++) for (let j = 0; j < p.w; j++) occ[(p.row + i) * C + p.col + j] = 1;
  const strade: number[] = [];
  const presa = new Uint8Array(N);
  for (const o of req.ora ?? []) {
    if (strade.length >= req.strade) break;
    if (o.id !== req.idStrada || o.row < 0 || o.col < 0 || o.row >= R || o.col >= C) continue;
    const k = o.row * C + o.col;
    if (!occ[k] && !presa[k]) { presa[k] = 1; strade.push(k); }
  }
  if (strade.length < req.strade) {
    const vuote: Array<{ k: number; s: number }> = [];
    for (let k = 0; k < N; k++) if (!occ[k] && !presa[k]) {
      const r = Math.floor(k / C), c = k % C;
      let s = 0;
      if (r === 0 || occ[k - C]) s++;
      if (r === R - 1 || occ[k + C]) s++;
      if (c === 0 || occ[k - 1]) s++;
      if (c === C - 1 || occ[k + 1]) s++;
      vuote.push({ k, s });
    }
    if (strade.length + vuote.length < req.strade) return null;
    vuote.sort((a, b) => b.s - a.s || a.k - b.k);
    for (const v of vuote.slice(0, req.strade - strade.length)) strade.push(v.k);
  }
  return strade;
}

// ── lavori ───────────────────────────────────────────────────────────────

/** Tolti / nuovi / spostati rispetto a `req.ora` (stesso tipo nello stesso posto = fermo). */
function contaLavori(req: RichiestaDiplomazia, amb: { row: number; col: number }, pezzi: PezzoDipl[], strade: Array<{ row: number; col: number }>): Lavori {
  return lavoriTra(req.ora ?? [], req.colonne, req.idStrada, req.ambasciataOra, amb, pezzi, strade);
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

/** Diplomazia base per id (residenze 0). */
function basi(req: RichiestaDiplomazia): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of req.ora ?? []) m.set(p.id, p.dipl);
  for (const d of req.diplomatici) m.set(d.tipo.id, d.tipo.dipl);
  for (const t of req.costruibili) m.set(t.id, t.dipl);
  return m;
}

/**
 * Ricerca completa: toglie gli edifici aggiunti che non servono per stare sopra la soglia (prima
 * quelli che non sono al loro posto di adesso, dai meno diplomatici): meno lavori, stesso scopo.
 * (28/11/2026) Senza un pezzo che non sta su una casella delle catene la diplomazia cala solo della
 * sua base: il ricalcolo completo serve solo per quelli sulle catene.
 */
function pota(req: RichiestaDiplomazia, amb: { row: number; col: number }, e: Esito, base: Map<string, number>): Esito {
  const C = req.colonne;
  const prima = new Map<string, number>(), qui = new Set<string>();
  for (const p of req.ora ?? []) { prima.set(p.id, (prima.get(p.id) ?? 0) + 1); qui.add(p.id + ":" + (p.row * C + p.col)); }
  const residenze = new Set(req.residenze.map((r) => r.tipo.id));
  const suCatena = caselleCatene(req, amb);
  const baseDi = (id: string) => base.get(id) ?? 0;
  let pezzi = e.pezzi.slice();
  const conto = new Map<string, number>();
  for (const p of pezzi) conto.set(p.id, (conto.get(p.id) ?? 0) + 1);
  const candidati = pezzi
    .filter((p) => !residenze.has(p.id))
    .sort((a, b) => Number(qui.has(a.id + ":" + (a.row * C + a.col))) - Number(qui.has(b.id + ":" + (b.row * C + b.col))) || baseDi(a.id) - baseDi(b.id));
  let dipl = diplomaziaDisposizione(pezzi, amb, baseDi, req.catene);
  const via = new Set<PezzoDipl>();
  for (const c of candidati) {
    if ((conto.get(c.id) ?? 0) <= (prima.get(c.id) ?? 0)) continue;   // non è un edificio in più
    const d = suCatena.has(chiavePos(c.row, c.col))
      ? diplomaziaDisposizione(pezzi.filter((p) => p !== c && !via.has(p)), amb, baseDi, req.catene)
      : dipl - baseDi(c.id);
    if (d < req.soglia) continue;
    via.add(c); dipl = d; conto.set(c.id, conto.get(c.id)! - 1);
  }
  if (!via.size) return e;
  pezzi = pezzi.filter((p) => !via.has(p));
  const popDi = new Map<string, number>();
  for (const p of req.ora ?? []) popDi.set(p.id, p.pop);
  for (const r of req.residenze) popDi.set(r.tipo.id, r.tipo.pop);
  for (const d of req.diplomatici) popDi.set(d.tipo.id, d.tipo.pop);
  return { ...e, pezzi, dipl, pop: pezzi.reduce((s, p) => s + (popDi.get(p.id) ?? 0), 0) };
}

/**
 * (28/11/2026) Dopo la potatura restano caselle libere: gli edifici di adesso che ci stanno tornano
 * al loro posto. Uno dello stesso tipo spostato altrove torna indietro (uno spostamento in meno),
 * altrimenti si rimette quello tolto (una demolizione in meno), se la popolazione regge. Non si toccano i pezzi sulle caselle delle
 * catene (darebbero meno bonus) né le strade (le posa `posaStrade`).
 */
function ripristina(req: RichiestaDiplomazia, amb: { row: number; col: number }, e: Esito): Esito {
  if (!req.ora) return e;
  const R = req.righe, C = req.colonne, N = R * C, A = req.ambasciata;
  const occ = new Uint8Array(N);
  for (let i = 0; i < N; i++) occ[i] = req.libere[i] ? 0 : 1;
  for (let i = 0; i < A.h; i++) for (let j = 0; j < A.w; j++) occ[(amb.row + i) * C + amb.col + j] = 1;
  const segna = (p: PezzoDipl, v: 0 | 1) => { for (let i = 0; i < p.h; i++) for (let j = 0; j < p.w; j++) occ[(p.row + i) * C + p.col + j] = v; };
  const libero = (p: PezzoDipl) => {
    if (p.row < 0 || p.col < 0 || p.row + p.h > R || p.col + p.w > C) return false;
    for (let i = 0; i < p.h; i++) for (let j = 0; j < p.w; j++) if (occ[(p.row + i) * C + p.col + j]) return false;
    return true;
  };
  const pezzi = e.pezzi.slice();
  for (const p of pezzi) segna(p, 1);
  const suCatena = caselleCatene(req, amb);
  const k = (id: string, row: number, col: number) => id + ":" + (row * C + col);
  const giusti = new Set(req.ora.map((o) => k(o.id, o.row, o.col)));
  const fermi = new Set<string>();
  for (const p of pezzi) if (giusti.has(k(p.id, p.row, p.col))) fermi.add(k(p.id, p.row, p.col));
  const peso = new Map(req.residenze.map((r) => [r.tipo.id, r.peso]));
  // prima le demolizioni che contano (Haveli, Shanti), poi i diplomatici, le altre residenze (danno
  // popolazione) e per ultime le manifatture (ne consumano)
  const priorita = (id: string, dipl: number) => (peso.get(id) === 2 ? 0 : peso.get(id) === 1 ? 1 : dipl > 0 ? 2 : peso.has(id) ? 3 : 4);
  const daRimettere = req.ora
    .filter((o) => o.id !== req.idStrada && !fermi.has(k(o.id, o.row, o.col)))
    .sort((a, b) => priorita(a.id, a.dipl) - priorita(b.id, b.dipl));
  let pop = e.pop, cambiato = false;
  for (const o of daRimettere) {
    if (!libero(o)) continue;
    // uno dello stesso tipo fuori posto (e non su una catena) torna qui
    const i = pezzi.findIndex((p) => p.id === o.id && !fermi.has(k(p.id, p.row, p.col)) && !suCatena.has(chiavePos(p.row, p.col)));
    if (i >= 0) segna(pezzi[i]!, 0);
    else if (pop + o.pop < 0) continue;
    else pop += o.pop;
    const nuovo: PezzoDipl = { id: o.id, row: o.row, col: o.col, w: o.w, h: o.h };
    if (i >= 0) pezzi[i] = nuovo; else pezzi.push(nuovo);
    segna(nuovo, 1);
    fermi.add(k(o.id, o.row, o.col));
    cambiato = true;
  }
  if (!cambiato) return e;
  const base = basi(req);
  return { ...e, pezzi, pop, dipl: diplomaziaDisposizione(pezzi, amb, (id) => base.get(id) ?? 0, req.catene) };
}

/** Caselle (chiavePos) dove un pezzo di catena dà un bonus. */
function caselleCatene(req: RichiestaDiplomazia, amb: { row: number; col: number }): Set<number> {
  const out = new Set<number>();
  for (const ct of req.catene) for (let i = 0; i < ct.bonus.length; i++) out.add(chiavePos(amb.row + ct.r + i * ct.dr, amb.col + ct.c + i * ct.dc));
  return out;
}

// ── ricerca a intervento minimo ──────────────────────────────────────────

interface Pezzo extends PezzoDipl { pop: number; dipl: number; classe: number; nuovo: boolean; vivo: boolean }

/** Tutto resta dov'è; si aggiunge e, se serve, si toglie il minimo. `hMax`/`sMax`: Haveli e Shanti
 *  che si possono togliere. (28/11/2026) Con `spostaStrade` le strade sotto un posto si possono
 *  spostare in una casella libera (un lavoro ciascuna), altrimenti bloccano ogni mossa che le tocca:
 *  si provano tutte e due, la scelta golosa non è sempre migliore con più mosse. null se non si
 *  arriva alla soglia. */
function intervento(req: RichiestaDiplomazia, hMax: number, sMax: number, base: Map<string, number>, spostaStrade: boolean): { e: Esito; h: number; s: number; lavori: Lavori } | null {
  const amb = req.ambasciataOra;
  if (!amb || !req.ora) return null;
  const R = req.righe, C = req.colonne, N = R * C, A = req.ambasciata;
  // -1 non utilizzabile / Ambasciata, STRADA strada, 0 libera, k+1 pezzo k
  const STRADA = -2;
  const occ = new Int32Array(N);
  for (let i = 0; i < N; i++) occ[i] = req.libere[i] ? 0 : -1;
  for (let i = 0; i < A.h; i++) for (let j = 0; j < A.w; j++) occ[(amb.row + i) * C + amb.col + j] = -1;
  const pesi = new Map(req.residenze.map((r) => [r.tipo.id, r.peso]));
  const fissi = new Set([...req.diplomatici.map((d) => d.tipo.id), ...req.catene.map((ct) => ct.id), ...req.costruibili.map((t) => t.id)]);
  const pezzi: Pezzo[] = [];
  const dentro = (r: number, c: number) => r >= 0 && c >= 0 && r < R && c < C;
  const segna = (p: Pezzo, v: number) => { for (let i = 0; i < p.h; i++) for (let j = 0; j < p.w; j++) { const r = p.row + i, c = p.col + j; if (dentro(r, c)) occ[r * C + c] = v; } };
  let pop = 0, sommaBase = 0;
  const baseDi = (id: string) => base.get(id) ?? 0;
  const stradeOra: number[] = [];
  for (const o of req.ora) {
    if (o.id === req.idStrada) { if (dentro(o.row, o.col)) { stradeOra.push(o.row * C + o.col); occ[o.row * C + o.col] = STRADA; } continue; }
    // classe: 0 manifattura, 1 residenza libera, 2 Shanti, 3 Haveli, 9 non si toglie (diplomazia)
    const peso = pesi.get(o.id);
    // (07/12/2026) col lucchetto non si toglie
    const p: Pezzo = { ...o, classe: fissi.has(o.id) || req.tenuti?.includes(o.id) ? 9 : peso === undefined ? 0 : peso === 0 ? 1 : peso + 1, nuovo: false, vivo: true };
    pezzi.push(p); segna(p, pezzi.length); pop += o.pop; sommaBase += baseDi(o.id);
  }
  const vivi = () => pezzi.filter((p) => p.vivo);
  // (28/11/2026) diplomazia tenuta aggiornata a ogni mossa: somma delle basi più le catene lette
  // dalla griglia (prima si ricalcolava tutto, mappa delle posizioni compresa, a ogni prova)
  const totale = () => {
    let t = sommaBase;
    for (const ct of req.catene) {
      for (let i = 0, r = amb.row + ct.r, c = amb.col + ct.c; i < ct.bonus.length && dentro(r, c); i++, r += ct.dr, c += ct.dc) {
        const v = occ[r * C + c]!;
        const p = v > 0 ? pezzi[v - 1]! : null;
        if (!p || !p.vivo || p.row !== r || p.col !== c || p.id !== ct.id) break;
        t += ct.bonus[i]!;
      }
    }
    return t;
  };
  let dipl = totale();
  // si costruiscono solo i costruibili (Mughal: Canali e Vialetti): i diplomatici richiedono almeno
  // un'ora (utente)
  const tipi = req.costruibili;
  // caselle d'attacco delle catene: solo lì l'aggiunta può valere più della base
  const catene = caselleCatene(req, amb);
  const vuoto = (r: number, c: number, w: number, h: number) => {
    if (r < 0 || c < 0 || r + h > R || c + w > C) return false;
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (occ[(r + i) * C + c + j]) return false;
    return true;
  };
  const aggiungi = (t: TipoDipl, r: number, c: number): Pezzo => {
    const p: Pezzo = { id: t.id, row: r, col: c, w: t.w, h: t.h, pop: t.pop, dipl: t.dipl, classe: 9, nuovo: true, vivo: true };
    pezzi.push(p); segna(p, pezzi.length); pop += t.pop; sommaBase += baseDi(t.id);
    return p;
  };
  const togli = (p: Pezzo) => { p.vivo = false; segna(p, 0); pop -= p.pop; sommaBase -= baseDi(p.id); };
  const rimetti = (p: Pezzo) => { p.vivo = true; segna(p, pezzi.indexOf(p) + 1); pop += p.pop; sommaBase += baseDi(p.id); };
  /** (20/12/2026) quante caselle libere (per sapere se le strade spostate ci stanno basta contarle) */
  const contaLibere = () => { let n = 0; for (let k = 0; k < N; k++) if (!occ[k]) n++; return n; };
  /** Caselle libere, dalla più chiusa (una strada lì non toglie spazio utile). */
  const caselleLibere = () => {
    const out: Array<{ k: number; s: number }> = [];
    for (let k = 0; k < N; k++) if (!occ[k]) {
      const r = Math.floor(k / C), c = k % C;
      out.push({ k, s: (r === 0 || occ[k - C] ? 1 : 0) + (r === R - 1 || occ[k + C] ? 1 : 0) + (c === 0 || occ[k - 1] ? 1 : 0) + (c === C - 1 || occ[k + 1] ? 1 : 0) });
    }
    return out.sort((a, b) => b.s - a.s || a.k - b.k);
  };
  /** Miglior aggiunta (più diplomazia; a parità, il posto che lascia meno buchi), dentro `zona` se data. */
  const migliore = (zona: { row: number; col: number; w: number; h: number } | null): { t: TipoDipl; r: number; c: number; g: number } | null => {
    let best: { t: TipoDipl; r: number; c: number; g: number } | null = null, bestS = -1;
    for (const t of tipi) {
      if (pop + t.pop < 0) continue;
      const r0 = zona ? Math.max(0, zona.row - t.h + 1) : 0, r1 = zona ? Math.min(R - t.h, zona.row + zona.h - 1) : R - t.h;
      const c0 = zona ? Math.max(0, zona.col - t.w + 1) : 0, c1 = zona ? Math.min(C - t.w, zona.col + zona.w - 1) : C - t.w;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        if (!vuoto(r, c, t.w, t.h)) continue;
        let g = t.dipl;
        if (catene.has(chiavePos(r, c))) { const p = aggiungi(t, r, c); g = totale() - dipl; togli(p); pezzi.pop(); }
        if (best && g < best.g) continue;
        let sc = 0;
        for (let i = 0; i < t.h; i++) { if (c === 0 || occ[(r + i) * C + c - 1]) sc++; if (c + t.w === C || occ[(r + i) * C + c + t.w]) sc++; }
        for (let j = 0; j < t.w; j++) { if (r === 0 || occ[(r - 1) * C + c + j]) sc++; if (r + t.h === R || occ[(r + t.h) * C + c + j]) sc++; }
        if (!best || g > best.g || sc > bestS) { best = { t, r, c, g }; bestS = sc; }
      }
    }
    return best;
  };
  let h = 0, s = 0;
  for (let giri = 0; dipl < req.soglia && giri < 500; giri++) {
    // A: aggiungere e basta (1 lavoro)
    const a = migliore(null);
    let scelta: { rapporto: number; fai: () => void } | null = null;
    if (a && a.g > 0) {
      // se una sola aggiunta basta, è la mossa giusta
      if (dipl + a.g >= req.soglia) { aggiungi(a.t, a.r, a.c); dipl = totale(); break; }
      scelta = { rapporto: a.g, fai: () => { aggiungi(a.t, a.r, a.c); } };
    }
    // B: togliere gli edifici sotto un posto (anche più d'uno, es. due Bhavan per un Vialetto) e
    //    spostare le strade che ci sono, costruirci e riempire il resto dello spazio liberato
    //    (tolti + strade spostate + 1 + k lavori)
    for (const t of tipi) for (let r = 0; r + t.h <= R; r++) for (let c = 0; c + t.w <= C; c++) {
      const sotto = new Set<Pezzo>();
      const strade: number[] = [];
      let ok = true;
      for (let i = 0; i < t.h && ok; i++) for (let j = 0; j < t.w; j++) {
        const k = (r + i) * C + c + j, v = occ[k]!;
        if (v === -1 || (v === STRADA && !spostaStrade)) { ok = false; break; }
        if (v === STRADA) strade.push(k);
        else if (v > 0) sotto.add(pezzi[v - 1]!);
      }
      if (!ok || (sotto.size === 0 && strade.length === 0)) continue;
      let dh = 0, ds = 0, dpop = 0;
      for (const p of sotto) {
        if (p.nuovo || p.classe === 9) { ok = false; break; }
        if (p.classe === 2) ds++;
        if (p.classe === 3) dh++;
        dpop += p.pop;
      }
      if (!ok || s + ds > sMax || h + dh > hMax || pop - dpop + t.pop < 0) continue;
      const tolti = [...sotto];
      for (const p of tolti) togli(p);
      for (const k of strade) occ[k] = 0;
      const messi: Pezzo[] = [aggiungi(t, r, c)];
      let g = totale() - dipl;
      // riquadro dello spazio liberato (il posto stesso compreso)
      const zona = { row: r, col: c, w: t.w, h: t.h };
      for (const p of tolti) {
        const r1 = Math.max(zona.row + zona.h, p.row + p.h), c1 = Math.max(zona.col + zona.w, p.col + p.w);
        zona.row = Math.min(zona.row, p.row); zona.col = Math.min(zona.col, p.col);
        zona.h = r1 - zona.row; zona.w = c1 - zona.col;
      }
      while (dipl + g < req.soglia) {
        const m = migliore(zona);
        if (!m || m.g <= 0) break;
        messi.push(aggiungi(m.t, m.r, m.c)); g = totale() - dipl;
      }
      // le strade spostate devono trovare posto nelle caselle che restano libere
      const ciStanno = strade.length === 0 || contaLibere() >= strade.length;
      const rapporto = g / (tolti.length + strade.length + messi.length) - tolti.reduce((x, p) => x + p.classe, 0) * 0.01;
      const piano = messi.map((x) => ({ t: tipi.find((tt) => tt.id === x.id)!, r: x.row, c: x.col }));
      for (const x of messi.reverse()) { togli(x); pezzi.splice(pezzi.indexOf(x), 1); }
      for (const k of strade) occ[k] = STRADA;
      for (const p of tolti) rimetti(p);
      if (ciStanno && g > 0 && (!scelta || rapporto > scelta.rapporto)) {
        scelta = { rapporto, fai: () => {
          for (const p of tolti) { togli(p); if (p.classe === 2) s++; if (p.classe === 3) h++; }
          for (const k of strade) occ[k] = 0;
          for (const x of piano) aggiungi(x.t, x.r, x.c);
          for (const v of caselleLibere().slice(0, strade.length)) occ[v.k] = STRADA;
        } };
      }
    }
    if (!scelta) return null;
    scelta.fai();
    dipl = totale();
  }
  if (dipl < req.soglia) return null;
  // pulizia: via le aggiunte che non servono (dalle meno utili), poi si rimette ciò che ci sta ancora
  for (const p of pezzi.filter((x) => x.nuovo && x.vivo).sort((x, y) => x.dipl - y.dipl)) {
    if (pop - p.pop < 0) continue;
    togli(p);
    const d = totale();
    if (d >= req.soglia) dipl = d; else rimetti(p);
  }
  for (const p of pezzi.filter((x) => !x.nuovo && !x.vivo).sort((x, y) => y.classe - x.classe)) {
    if (!vuoto(p.row, p.col, p.w, p.h) || pop + p.pop < 0) continue;
    rimetti(p);
    if (p.classe === 2) s--; if (p.classe === 3) h--;
  }
  // le strade spostate tornano al loro posto se è di nuovo libero
  const ora = new Set(stradeOra);
  const fuori: number[] = [];
  for (let k = 0; k < N; k++) if (occ[k] === STRADA && !ora.has(k)) fuori.push(k);
  for (const k of stradeOra) if (occ[k] === 0 && fuori.length) { occ[fuori.pop()!] = 0; occ[k] = STRADA; }
  dipl = totale();
  const strade: number[] = [];
  for (let k = 0; k < N; k++) if (occ[k] === STRADA) strade.push(k);
  const restano = vivi().map(({ id, row, col, w, h: hh }) => ({ id, row, col, w, h: hh }));
  const e: Esito = { dipl, pop, pezzi: restano, strade };
  const lavori = contaLavori(req, amb, restano, strade.map((k) => ({ row: Math.floor(k / C), col: k % C })));
  return { e, h, s, lavori };
}

// ── ricerca ──────────────────────────────────────────────────────────────

/** Chiave di un tentativo: Haveli e Shanti tolti e lavori. */
const chiave = (h: number, s: number, l: number, a = 0, r = 0) => h + ":" + s + ":" + l + ":" + a + ":" + r;

/** (05/12/2026) Attesa e ricostruzione di una disposizione rispetto ad adesso (vedi TentativoDipl). */
function tempiTentativo(req: RichiestaDiplomazia, conti: Record<string, number>): { attesa: number; ricostr: number } {
  const ora: Record<string, number> = {};
  for (const p of req.ora ?? []) ora[p.id] = (ora[p.id] ?? 0) + 1;
  const tempo = (id: string) => req.tempi?.[id] ?? 0;
  let attesa = 0, fase1 = 0, fase2 = 0;
  for (const id of new Set([...Object.keys(ora), ...Object.keys(conti)])) {
    const d = (conti[id] ?? 0) - (ora[id] ?? 0);
    if (id === req.idStrada) continue;
    if (d > 0) attesa = Math.max(attesa, tempo(id));
    else if (d < 0) {
      const f = req.ricostruzione?.[id];
      if (f === 1) fase1 = Math.max(fase1, tempo(id)); else if (f === 2) fase2 = Math.max(fase2, tempo(id));
    }
  }
  return { attesa, ricostr: fase1 + fase2 };
}

/** Ogni quanto (ms) al massimo si mandano i risultati parziali. */
const AVVISO_MS = 400;

/** Ricerca completa (worker o banco): i compromessi migliori fra grandi tolti e lavori. `progresso`
 *  riceve le righe man mano, al massimo ogni AVVISO_MS. */
export function ottimizzaDiplomazia(req: RichiestaDiplomazia, progresso?: (t: TentativoDipl[]) => void): TentativoDipl[] {
  const rng = mulberry32(req.seme ?? 1);
  const scadenza = Date.now() + req.tempoMs;
  let ultimoAvviso = 0;
  const avvisa = (subito = false) => {
    if (!progresso) return;
    const ora = Date.now();
    if (!subito && ora - ultimoAvviso < AVVISO_MS) return;
    ultimoAvviso = ora;
    progresso(risultato(migliori));
  };
  const base = basi(req);
  let pos = req.posizioni ?? (req.ambasciataFissa && req.ambasciataOra ? [req.ambasciataOra] : posizioniAmbasciataDipl(req));
  // la posizione di adesso per prima (meno spostamenti)
  let haOra = false;
  if (req.ambasciataOra) {
    const o = req.ambasciataOra;
    const i = pos.findIndex(p => p.row === o.row && p.col === o.col);
    if (i >= 0) { haOra = true; pos = [pos[i]!, ...pos.slice(0, i), ...pos.slice(i + 1)]; }
  }
  const res = req.residenze;
  const iH = res.findIndex(r => r.peso === 2), iS = res.findIndex(r => r.peso === 1);
  const nH = iH >= 0 ? res[iH]!.posizioni.length : 0, nS = iS >= 0 ? res[iS]!.posizioni.length : 0;
  // residenze libere (Bhavan): poche varianti del numero tenuto
  const libereIdx = res.map((r, i) => (r.peso === 0 ? i : -1)).filter(i => i >= 0);
  // (07/12/2026, utente) col lucchetto si tengono tutte
  const tenutiSet = new Set(req.tenuti ?? []);
  const variantiLibere = (i: number, n: number) => (tenutiSet.has(res[i]!.tipo.id) ? [n] : [...new Set([0, Math.round(n / 4), Math.round(n / 2), Math.round((3 * n) / 4), n])]);
  const hMassimo = iH >= 0 && tenutiSet.has(res[iH]!.tipo.id) ? 0 : nH, sMassimo = iS >= 0 && tenutiSet.has(res[iS]!.tipo.id) ? 0 : nS;
  // conteggi di adesso dei tipi col lucchetto: nessuna disposizione può averne di meno
  const minimiTenuti = new Map<string, number>();
  for (const o of req.ora ?? []) if (tenutiSet.has(o.id) && o.id !== req.idStrada) minimiTenuti.set(o.id, (minimiTenuti.get(o.id) ?? 0) + 1);

  const migliori = new Map<string, TentativoDipl>();
  const salva = (h: number, s: number, amb: { row: number; col: number }, e: Esito, lavori: Lavori) => {
    if (e.dipl < req.soglia) return;
    const conti: Record<string, number> = {};
    for (const x of e.pezzi) conti[x.id] = (conti[x.id] ?? 0) + 1;
    for (const [id, n] of minimiTenuti) if ((conti[id] ?? 0) < n) return;
    const { attesa, ricostr } = tempiTentativo(req, conti);
    const k = chiave(h, s, totaleLavori(lavori), attesa, ricostr);
    const p = migliori.get(k);
    if (p && p.diplomazia >= e.dipl) return;
    migliori.set(k, {
      pesantiTolti: h, mediTolti: s, diplomazia: e.dipl, popolazione: e.pop, ambasciata: amb,
      edifici: e.pezzi, strade: e.strade.map(x => ({ row: Math.floor(x / req.colonne), col: x % req.colonne })),
      conti, lavori, attesa, ricostr,
    });
  };
  const registra = (amb: { row: number; col: number }, e0: Esito) => {
    if (e0.dipl < req.soglia) return;
    // via le aggiunte inutili, poi al loro posto gli edifici che ci stanno di nuovo, poi ancora via
    // quello che quei ritorni rendono inutile
    const e = pota(req, amb, ripristina(req, amb, pota(req, amb, e0, base)), base);
    // Haveli e Shanti tolti: dal risultato (ripristina può rimetterne qualcuno)
    let h = nH, s = nS;
    for (const p of e.pezzi) { if (iH >= 0 && p.id === res[iH]!.tipo.id) h--; if (iS >= 0 && p.id === res[iS]!.tipo.id) s--; }
    // le strade dopo la potatura: più caselle libere, più strade restano dove sono
    const sk = posaStrade(req, amb, e.pezzi);
    if (!sk) return;
    const strade = sk.map(x => ({ row: Math.floor(x / req.colonne), col: x % req.colonne }));
    salva(h, s, amb, { ...e, strade: sk }, contaLavori(req, amb, e.pezzi, strade));
  };
  const prova = (h: number, s: number, bh: number[], amb: { row: number; col: number }, casuale: boolean, fermi: boolean, stradeFerme: boolean) => {
    const tenute = res.map((r, i) => (i === iH ? nH - h : i === iS ? nS - s : r.peso === 0 ? 0 : r.posizioni.length));
    libereIdx.forEach((i, j) => { tenute[i] = bh[j]!; });
    const e = disponi(req, amb, tenute, casuale ? rng : null, fermi, stradeFerme);
    if (e) registra(amb, e);
  };
  // combinazioni dalla più leggera (meno Haveli, poi meno Shanti)
  const combinazioni: Array<[number, number]> = [];
  for (let h = 0; h <= hMassimo; h++) for (let s = 0; s <= sMassimo; s++) combinazioni.push([h, s]);
  const varianti = libereIdx.length ? cartesiano(libereIdx.map(i => variantiLibere(i, res[i]!.posizioni.length))) : [[]];

  // le passate deterministiche (0 e 1) le fa un worker solo: con l'Ambasciata bloccata tutti hanno la
  // stessa posizione e rifarebbero gli stessi conti (28/11/2026: prima la passata 1 la rifacevano
  // tutti); alla ripresa sono già state fatte
  const deterministiche = !req.ripresa && (!req.ambasciataFissa || (req.seme ?? 1) === 1);
  // 0. intervento minimo (solo il worker che ha la posizione di adesso dell'Ambasciata)
  if (deterministiche && haOra && req.ora) {
    for (const [hMax, sMax] of combinazioni) for (const spostaStrade of [false, true]) {
      const r = intervento(req, hMax, sMax, base, spostaStrade);
      if (r) salva(r.h, r.s, req.ambasciataOra!, r.e, r.lavori);
    }
    avvisa(true);
  }
  // 1. passata deterministica, a giri sulle posizioni (la posizione di adesso per prima): a ogni
  //    giro tutte le combinazioni, così anche quelle con più demolizioni vengono provate presto.
  //    Nei posti di adesso solo con l'Ambasciata dove è ora (altrimenti di rado restano liberi).
  outer: for (const amb of deterministiche ? pos : []) {
    const ora = !!req.ambasciataOra && req.ambasciataOra.row === amb.row && req.ambasciataOra.col === amb.col;
    for (const [h, s] of combinazioni) {
      if (Date.now() > scadenza) break outer;
      // (28/11/2026) anche con le strade ferme dove sono: ogni strada spostata è un lavoro
      for (const bh of varianti) for (const ferme of [false, true]) {
        prova(h, s, bh, amb, false, false, ferme);
        if (ora) prova(h, s, bh, amb, false, true, ferme);
      }
    }
    avvisa();
  }
  // 2. con il tempo che resta: ripartenze casuali (combinazione, posizione, Bhavan tenute e varianti a caso)
  while (Date.now() < scadenza && combinazioni.length) {
    const [h, s] = combinazioni[Math.floor(rng() * combinazioni.length)]!;
    const amb = rng() < 0.3 && req.ambasciataOra && haOra ? req.ambasciataOra : pos[Math.floor(rng() * pos.length)]!;
    const bh = varianti[Math.floor(rng() * varianti.length)]!;
    // (20/12/2026) i posti di adesso solo con l'Ambasciata dove è ora, come nella passata deterministica
    // (altrove di rado restano liberi: metà dei tentativi casuali andava quasi persa)
    const qui = !!req.ambasciataOra && amb.row === req.ambasciataOra.row && amb.col === req.ambasciataOra.col;
    const neiPosti = rng() < 0.5;
    prova(h, s, bh, amb, true, qui && neiPosti, rng() < 0.5);
    avvisa();
  }
  return risultato(migliori);
}

function cartesiano(liste: number[][]): number[][] {
  let out: number[][] = [[]];
  for (const l of liste) out = out.flatMap(a => l.map(x => [...a, x]));
  return out;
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
      && (o.attesa ?? 0) <= (t.attesa ?? 0) && (o.ricostr ?? 0) <= (t.ricostr ?? 0))) scelti.push(t);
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
  for (const l of liste) for (const t of l) {
    const k = chiave(t.pesantiTolti, t.mediTolti, totaleLavori(t.lavori), t.attesa ?? 0, t.ricostr ?? 0);
    const p = m.get(k);
    if (!p || t.diplomazia > p.diplomazia) m.set(k, t);
  }
  return risultato(m);
}
