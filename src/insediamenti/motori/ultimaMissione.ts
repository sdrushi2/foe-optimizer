/**
 * "Ultima missione" degli insediamenti (04/12/2026, utente; nata per i Mughal: 1500 di diplomazia).
 *
 * Regole (dall'utente):
 * - la città si rade al suolo, strade comprese; l'Ambasciata va dove serve;
 * - si può costruire tutto quello che dà diplomazia o popolazione, anche se non ancora sbloccato
 *   (Mughal: Chahar bagh, Baldacchino, Chhatri, Haveli, Shanti, Bhavan, Canale, Vialetto); niente
 *   manifatture; la popolazione non va mai sotto zero;
 * - diplomatici e residenze funzionano anche senza strada, ma per COSTRUIRLI la strada serve: con il
 *   margine sopra la soglia si posano sentieri dall'Ambasciata per collegare più edifici possibile,
 *   prima i "grandi" (Mughal: Chahar bagh, Haveli), togliendo se serve Canali e Vialetti;
 * - non si comprano espansioni: la mappa è quella di adesso;
 * - l'utente sceglie la soluzione con meno edifici grandi: una soluzione per ogni numero del primo
 *   grande (Chahar bagh), con il minimo del secondo (Haveli) che arriva alla soglia.
 *
 * Ricerca:
 * 1. Posizioni dell'Ambasciata: tutte, con le catene messe per prime finché ci stanno; per ognuna un
 *    riempimento veloce di soli riempitivi (Canali e Vialetti); si tengono le migliori.
 * 2. Combinazioni: k primi grandi, gli altri diplomatici convenienti (quelli che, contando lo spazio
 *    delle residenze che chiedono, rendono più dei riempitivi per casella), h secondi grandi e le
 *    altre residenze che coprono il resto della popolazione con meno area possibile. Una combinazione
 *    si prova solo se il suo limite superiore (diplomazia dei pezzi obbligati + catene + spazio che
 *    avanza pieno di riempitivi) arriva alla soglia.
 * 3. Incastro: ricerca in profondità sulla prima casella libera (in ordine di righe: o la copre
 *    l'angolo in alto a sinistra di un edificio, o resta vuota) con i pezzi obbligati da mettere tutti
 *    e i riempitivi dove resta posto, limite superiore per tagliare i rami, numero massimo di nodi.
 * 4. Sentieri: cammini più economici (Dijkstra) dalle caselle intorno all'Ambasciata e dalla rete già
 *    posata fino a un edificio che vuole strada; le caselle vuote costano quasi 0, quelle di un
 *    riempitivo la sua diplomazia (si toglie; quelli delle catene no), gli altri edifici non si
 *    attraversano. Si collega sempre il più economico, prima fra i grandi poi fra gli altri, finché
 *    il margine sopra la soglia basta.
 *
 * Modulo puro (nessun React): gira nel worker e nel banco di prova (node).
 */
import type { Passi } from "../passi";
import { diplomaziaDisposizione, posizioniAmbasciataDipl, type CatenaDipl, type Lavori } from "./diplomazia";

export interface TipoUltima {
  id: string;
  w: number;
  h: number;
  /** Popolazione data (>0) o richiesta (<0). */
  pop: number;
  dipl: number;
  /** Per costruirlo serve la strada. */
  strada: boolean;
  /** (14/12/2026) secondi di costruzione: per le soluzioni con l'attesa più corta */
  tempo?: number;
}

export interface RichiestaUltima {
  righe: number;
  colonne: number;
  /** righe×colonne, 1 = casella utilizzabile (espansioni comprate, senza ostacoli). */
  libere: Uint8Array | number[];
  ambasciata: { w: number; h: number };
  soglia: number;
  tipi: TipoUltima[];
  /** Edifici grandi: [primo (diplomatico: una soluzione per ogni numero), secondo (residenza: il
   *  meno possibile)]. Mughal: Chahar bagh, Haveli. */
  grandi: [string, string];
  catene: CatenaDipl[];
  tempoMs: number;
  /** (08/12/2026, utente) Blocca l'Ambasciata: resta dove è nel gioco (si prova solo quella posizione) */
  ambasciataFissa?: { row: number; col: number };
  /** (20/12/2026) Solo queste posizioni dell'Ambasciata (per dividere il lavoro fra i worker). */
  posizioni?: Array<{ row: number; col: number }>;
}

interface PezzoUltima { id: string; row: number; col: number; w: number; h: number }

export interface SoluzioneUltima {
  /** (14/12/2026) identifica la riga: numero di primi grandi, oppure "t<secondi>" per la soluzione
   *  costruita solo con edifici che richiedono al massimo quei secondi */
  chiave: string;
  /** Primo e secondo edificio grande. */
  primi: number;
  secondi: number;
  diplomazia: number;
  popolazione: number;
  ambasciata: { row: number; col: number };
  edifici: PezzoUltima[];
  strade: Array<{ row: number; col: number }>;
  conti: Record<string, number>;
  /** Edifici che vogliono strada: collegati e totale. */
  collegati: number;
  daCollegare: number;
  /** Grandi collegati e totale. */
  grandiCollegati: number;
  grandiTotale: number;
  /** (08/12/2026, utente) calcolati dall'interfaccia rispetto alla città nel gioco: secondi di attesa
   *  (la costruzione più lunga fra i tipi che aumentano) e lavori (tolti, nuovi, spostati) */
  attesa?: number;
  lavori?: Lavori;
  /** (24/12/2026, utente) come si costruisce partendo dalla città (passiUltima.ts, dal worker): null = tutto
   *  subito, `subito` null = non si riesce; assente senza una città importata */
  passi?: Passi | null;
}

const NODI_RIEMPITIVI = 3000;
/** Prima passata: nodi per incastro e posizioni dell'Ambasciata provate; poi, finché c'è tempo, altre
 *  passate con più nodi e più posizioni (tengono le soluzioni migliori). */
const NODI_INCASTRO = 30000, NODI_MASSIMI = 3_000_000;
const POSIZIONI_MIGLIORI = 6;
/** Soluzioni con più primi grandi oltre la prima che arriva alla soglia (più margine per i sentieri). */
const SOLUZIONI_OLTRE = 4;
/** Altri diplomatici (Mughal: Baldacchino): da 0 a questo numero per tipo. */
const ALTRI_MAX = 4;

function sta(occ: Uint8Array, R: number, C: number, r: number, c: number, w: number, h: number): boolean {
  if (r < 0 || c < 0 || r + h > R || c + w > C) return false;
  for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (occ[(r + i) * C + c + j]) return false;
  return true;
}
function segna(occ: Uint8Array, C: number, r: number, c: number, w: number, h: number, v: 0 | 1) {
  for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) occ[(r + i) * C + c + j] = v;
}

/** Griglia con l'Ambasciata e le catene già messe. */
interface Base { amb: { row: number; col: number }; occ: Uint8Array; catena: PezzoUltima[]; libere: number }

function preparaBase(req: RichiestaUltima, amb: { row: number; col: number }): Base {
  const { righe: R, colonne: C } = req;
  const occ = new Uint8Array(R * C);
  for (let i = 0; i < R * C; i++) occ[i] = req.libere[i] ? 0 : 1;
  segna(occ, C, amb.row, amb.col, req.ambasciata.w, req.ambasciata.h, 1);
  const tipi = new Map(req.tipi.map((t) => [t.id, t]));
  const catena: PezzoUltima[] = [];
  for (const ct of req.catene) {
    const t = tipi.get(ct.id);
    if (!t) continue;
    for (let k = 0; k < ct.bonus.length; k++) {
      const r = amb.row + ct.r + k * ct.dr, c = amb.col + ct.c + k * ct.dc;
      if (!sta(occ, R, C, r, c, t.w, t.h)) break;
      segna(occ, C, r, c, t.w, t.h, 1);
      catena.push({ id: t.id, row: r, col: c, w: t.w, h: t.h });
    }
  }
  let libere = 0;
  for (let i = 0; i < R * C; i++) libere += occ[i] ? 0 : 1;
  return { amb, occ, catena, libere };
}

type Obbligati = Array<{ t: TipoUltima; n: number }>;

/**
 * Incastro: mette tutti i pezzi `obbligati` e riempie con i `riempitivi`, cercando la diplomazia più
 * alta. null se gli obbligati non ci stanno (entro i nodi).
 */
function incastra(req: RichiestaUltima, b: Base, obbligati: Obbligati, riempitivi: TipoUltima[], maxNodi: number): PezzoUltima[] | null {
  const { righe: R, colonne: C } = req;
  const N = R * C, occ = b.occ.slice();
  const ob = obbligati.filter((o) => o.n > 0).map((o) => ({ t: o.t, n: o.n })).sort((a, z) => z.t.w * z.t.h - a.t.w * a.t.h);
  let areaOb = 0, diplOb = 0;
  for (const o of ob) { areaOb += o.n * o.t.w * o.t.h; diplOb += o.n * o.t.dipl; }
  const minArea = riempitivi.length ? Math.min(...riempitivi.map((t) => t.w * t.h)) : Infinity;
  const maxDipl = riempitivi.length ? Math.max(...riempitivi.map((t) => t.dipl)) : 0;
  const pila: Array<{ t: TipoUltima; i: number }> = [];
  let migliore: Array<{ t: TipoUltima; i: number }> | null = null, migliorDipl = -1, nodi = 0, stop = false;
  const dfs = (i: number, dipl: number, libere: number, restaArea: number, restaDipl: number) => {
    if (restaArea > libere) return;
    const limite = dipl + restaDipl + (minArea < Infinity ? Math.floor((libere - restaArea) / minArea) * maxDipl : 0);
    if (limite <= migliorDipl) return;
    if (++nodi > maxNodi) { stop = true; return; }
    while (i < N && occ[i]) i++;
    if (i >= N) {
      if (restaArea === 0 && dipl > migliorDipl) { migliorDipl = dipl; migliore = pila.slice(); }
      return;
    }
    const r = (i / C) | 0, c = i - r * C;
    for (const o of ob) {
      if (!o.n || !sta(occ, R, C, r, c, o.t.w, o.t.h)) continue;
      const a = o.t.w * o.t.h;
      segna(occ, C, r, c, o.t.w, o.t.h, 1); o.n--; pila.push({ t: o.t, i });
      dfs(i + 1, dipl + o.t.dipl, libere - a, restaArea - a, restaDipl - o.t.dipl);
      pila.pop(); o.n++; segna(occ, C, r, c, o.t.w, o.t.h, 0);
      if (stop) return;
    }
    for (const t of riempitivi) {
      if (!sta(occ, R, C, r, c, t.w, t.h)) continue;
      segna(occ, C, r, c, t.w, t.h, 1); pila.push({ t, i });
      dfs(i + 1, dipl + t.dipl, libere - t.w * t.h, restaArea, restaDipl);
      pila.pop(); segna(occ, C, r, c, t.w, t.h, 0);
      if (stop) return;
    }
    occ[i] = 1;
    dfs(i + 1, dipl, libere - 1, restaArea, restaDipl);
    occ[i] = 0;
  };
  dfs(0, 0, b.libere, areaOb, diplOb);
  const m = migliore as Array<{ t: TipoUltima; i: number }> | null;
  return m ? m.map(({ t, i }) => ({ id: t.id, row: (i / C) | 0, col: i % C, w: t.w, h: t.h })) : null;
}

/** Residenze che coprono `serve` di popolazione con meno area possibile (copertura illimitata). */
function coperturaMinima(serve: number, residenze: TipoUltima[]): Map<string, number> | null {
  const out = new Map<string, number>();
  if (serve <= 0) return out;
  if (!residenze.length) return null;
  const maxPop = Math.max(...residenze.map((t) => t.pop));
  const L = serve + maxPop;
  const area = new Float64Array(L + 1).fill(Infinity), scelta = new Int16Array(L + 1).fill(-1);
  area[0] = 0;
  for (let p = 1; p <= L; p++) residenze.forEach((t, j) => {
    const a = area[Math.max(0, p - t.pop)]! + t.w * t.h;
    if (a < area[p]!) { area[p] = a; scelta[p] = j; }
  });
  let p = serve;
  for (let x = serve; x <= L; x++) if (area[x]! < area[p]!) p = x;
  if (area[p] === Infinity) return null;
  while (p > 0) {
    const t = residenze[scelta[p]!]!;
    out.set(t.id, (out.get(t.id) ?? 0) + 1);
    p = Math.max(0, p - t.pop);
  }
  return out;
}

/** Sentieri: collega più edifici possibile spendendo al massimo `margine` di diplomazia. */
function posaSentieri(req: RichiestaUltima, amb: { row: number; col: number }, edifici: PezzoUltima[], tipi: Map<string, TipoUltima>, catena: Set<PezzoUltima>, margine: number) {
  const { righe: R, colonne: C } = req;
  const N = R * C;
  // a chi appartiene ogni casella: -1 libera, -2 bloccata (o Ambasciata), altrimenti indice dell'edificio
  const di = new Int32Array(N).fill(-2);
  for (let i = 0; i < N; i++) if (req.libere[i]) di[i] = -1;
  const AW = req.ambasciata.w, AH = req.ambasciata.h;
  const inAmb = (r: number, c: number) => r >= amb.row && r < amb.row + AH && c >= amb.col && c < amb.col + AW;
  for (let i = 0; i < AH; i++) for (let j = 0; j < AW; j++) di[(amb.row + i) * C + amb.col + j] = -2;
  edifici.forEach((e, k) => { for (let i = 0; i < e.h; i++) for (let j = 0; j < e.w; j++) di[(e.row + i) * C + e.col + j] = k; });
  const tolto = new Uint8Array(edifici.length), strada = new Uint8Array(N);
  const togliibile = edifici.map((e) => { const t = tipi.get(e.id)!; return !t.strada && t.pop === 0 && !catena.has(e); });
  const vicini = (i: number) => { const r = (i / C) | 0, c = i % C, v: number[] = []; if (r > 0) v.push(i - C); if (r < R - 1) v.push(i + C); if (c > 0) v.push(i - 1); if (c < C - 1) v.push(i + 1); return v; };
  /** Costo per entrare nella casella `i` venendo da `da` (-1 = dall'Ambasciata o dalla rete). */
  const costo = (i: number, da: number) => {
    if (strada[i]) return 0;
    const k = di[i]!;
    if (k === -1) return 0.001;
    if (k < 0) return Infinity;
    if (tolto[k] || (da >= 0 && di[da] === k)) return 0.001;
    return togliibile[k] ? tipi.get(edifici[k]!.id)!.dipl + 0.001 : Infinity;
  };
  const bordoAmb: number[] = [];
  for (let i = 0; i < AH; i++) for (let j = 0; j < AW; j++) for (const v of vicini((amb.row + i) * C + amb.col + j)) {
    if (!inAmb((v / C) | 0, v % C)) bordoAmb.push(v);
  }
  const vuole = edifici.map((e) => tipi.get(e.id)!.strada);
  const grande = edifici.map((e) => req.grandi.includes(e.id));
  const collegato = new Uint8Array(edifici.length);
  let speso = 0, faseGrandi = true;
  const dist = new Float64Array(N), prec = new Int32Array(N), fatto = new Uint8Array(N);
  for (;;) {
    // Dijkstra dalla rete (strade posate + caselle intorno all'Ambasciata)
    dist.fill(Infinity); prec.fill(-1); fatto.fill(0);
    for (const i of bordoAmb) { const d = costo(i, -1); if (d < dist[i]!) dist[i] = d; }
    for (let i = 0; i < N; i++) if (strada[i]) { dist[i] = 0; for (const v of vicini(i)) { const d = costo(v, -1); if (d < dist[v]!) { dist[v] = d; prec[v] = i; } } }
    for (;;) {
      let i = -1;
      for (let j = 0; j < N; j++) if (!fatto[j] && dist[j]! < Infinity && (i < 0 || dist[j]! < dist[i]!)) i = j;
      if (i < 0) break;
      fatto[i] = 1;
      for (const v of vicini(i)) { const d = dist[i]! + costo(v, i); if (d < dist[v]!) { dist[v] = d; prec[v] = i; } }
    }
    // l'edificio da collegare più economico: prima fra i grandi, poi fra gli altri
    let scelto = -1, arrivo = -1, migliore = Infinity;
    for (const fase of faseGrandi ? [true, false] : [false]) {
      edifici.forEach((e, k) => {
        if (!vuole[k] || collegato[k] || tolto[k] || grande[k] !== fase) return;
        for (let i = 0; i < e.h; i++) for (let j = 0; j < e.w; j++) for (const v of vicini((e.row + i) * C + e.col + j)) {
          if (di[v] === k) continue;
          if (dist[v]! < migliore) { migliore = dist[v]!; scelto = k; arrivo = v; }
        }
      });
      if (scelto >= 0) break;
    }
    if (scelto < 0) break;
    // quanto costa davvero: i riempitivi tolti lungo il cammino (ognuno una volta)
    const lungo: number[] = [];
    const nuovi = new Set<number>();
    for (let i = arrivo; i >= 0 && !strada[i]; i = prec[i]!) { lungo.push(i); const k = di[i]!; if (k >= 0 && !tolto[k]) nuovi.add(k); }
    const spesa = [...nuovi].reduce((s, k) => s + tipi.get(edifici[k]!.id)!.dipl, 0);
    if (speso + spesa > margine) {
      // troppo caro: se era un grande, si passa agli altri (più economici, magari ci stanno)
      if (grande[scelto] && faseGrandi) { faseGrandi = false; continue; }
      break;
    }
    speso += spesa;
    for (const k of nuovi) tolto[k] = 1;
    for (const i of lungo) strada[i] = 1;
    for (let i = 0; i < N; i++) if (strada[i]) for (const v of vicini(i)) { const k = di[v]!; if (k >= 0 && !tolto[k]) collegato[k] = 1; }
  }
  const strade: Array<{ row: number; col: number }> = [];
  for (let i = 0; i < N; i++) if (strada[i]) strade.push({ row: (i / C) | 0, col: i % C });
  return { edifici: edifici.filter((_, k) => !tolto[k]), strade };
}

/** Conteggi e collegati di una disposizione con i suoi sentieri. */
function completa(req: RichiestaUltima, amb: { row: number; col: number }, edifici: PezzoUltima[], strade: Array<{ row: number; col: number }>, tipi: Map<string, TipoUltima>): SoluzioneUltima {
  const C = req.colonne;
  const diplomazia = diplomaziaDisposizione(edifici, amb, (id) => tipi.get(id)?.dipl ?? 0, req.catene);
  const conti: Record<string, number> = {};
  let popolazione = 0;
  for (const e of edifici) { conti[e.id] = (conti[e.id] ?? 0) + 1; popolazione += tipi.get(e.id)?.pop ?? 0; }
  const s = new Set(strade.map((x) => x.row * C + x.col));
  let collegati = 0, daCollegare = 0, grandiCollegati = 0, grandiTotale = 0;
  for (const e of edifici) {
    if (!tipi.get(e.id)?.strada) continue;
    let ok = false;
    for (let i = 0; i < e.h && !ok; i++) if ((e.col > 0 && s.has((e.row + i) * C + e.col - 1)) || s.has((e.row + i) * C + e.col + e.w)) ok = true;
    for (let j = 0; j < e.w && !ok; j++) if ((e.row > 0 && s.has((e.row - 1) * C + e.col + j)) || s.has((e.row + e.h) * C + e.col + j)) ok = true;
    daCollegare++; if (ok) collegati++;
    if (req.grandi.includes(e.id)) { grandiTotale++; if (ok) grandiCollegati++; }
  }
  return { chiave: String(conti[req.grandi[0]] ?? 0), primi: conti[req.grandi[0]] ?? 0, secondi: conti[req.grandi[1]] ?? 0, diplomazia, popolazione, ambasciata: amb, edifici, strade, conti, collegati, daCollegare, grandiCollegati, grandiTotale };
}

/**
 * (14/12/2026, utente) Prima di tutto la soluzione con l'attesa più corta: si prova con i soli tipi che
 * si costruiscono entro 5 s, poi entro 30 min… (Polinesia: Totem mascherato, poi le Statue); la prima
 * che arriva alla soglia sta in cima. Poi le solite soluzioni per numero di primi grandi.
 */
export function ultimaMissione(req: RichiestaUltima, progresso?: (s: SoluzioneUltima[]) => void): SoluzioneUltima[] {
  if (!req.tipi.some((t) => (t.tempo ?? 0) > 0)) return nucleoUltima(req, progresso);
  const t0 = Date.now();
  const massimo = Math.max(...req.tipi.map((t) => t.tempo ?? 0));
  const tempi = [...new Set(req.tipi.filter((t) => t.dipl > 0).map((t) => t.tempo ?? 0))].sort((a, z) => a - z).filter((x) => x < massimo);
  const brevi: SoluzioneUltima[] = [];
  for (const T of tempi) {
    if (Date.now() - t0 > req.tempoMs * 0.4) break;
    const sol = nucleoUltima({ ...req, tipi: req.tipi.filter((t) => (t.tempo ?? 0) <= T), tempoMs: req.tempoMs * 0.12 })
      .filter((s) => s.diplomazia >= req.soglia).sort((a, z) => z.diplomazia - a.diplomazia);
    if (sol.length) { brevi.push({ ...sol[0]!, chiave: `t${T}` }); progresso?.(brevi.slice()); break; }
  }
  // senza doppioni: una soluzione per numero di grandi uguale a quella breve non si ripete
  const firma = (s: SoluzioneUltima) => JSON.stringify(Object.entries(s.conti).sort()) + s.diplomazia;
  const brevi1 = new Set(brevi.map(firma));
  const senzaDoppi = (l: SoluzioneUltima[]) => l.filter((s) => !brevi1.has(firma(s)));
  const resto = nucleoUltima({ ...req, tempoMs: Math.max(1000, req.tempoMs - (Date.now() - t0)) }, (s) => progresso?.([...brevi, ...senzaDoppi(s)]));
  return [...brevi, ...senzaDoppi(resto)];
}

function nucleoUltima(req: RichiestaUltima, progresso?: (s: SoluzioneUltima[]) => void): SoluzioneUltima[] {
  const t0 = Date.now();
  const scaduto = () => Date.now() - t0 > req.tempoMs;
  const tipi = new Map(req.tipi.map((t) => [t.id, t]));
  const valore = (id: string) => tipi.get(id)?.dipl ?? 0;
  // (14/12/2026) i più densi per primi: l'incastro prova prima quelli e trova subito la diplomazia alta
  // (prima, con il Totem mascherato 1×1 in testa, riempiva tutto di totem e non arrivava alle statue)
  const riempitivi = req.tipi.filter((t) => t.pop === 0 && t.dipl > 0).sort((a, z) => z.dipl / (z.w * z.h) - a.dipl / (a.w * a.h));
  const residenze = req.tipi.filter((t) => t.pop > 0 && t.id !== req.grandi[1]);
  const primo = tipi.get(req.grandi[0]), secondo = tipi.get(req.grandi[1]);
  const densRiemp = riempitivi.length ? Math.max(...riempitivi.map((t) => t.dipl / (t.w * t.h))) : 0;
  const tutteRes = req.tipi.filter((t) => t.pop > 0);
  const densPop = tutteRes.length ? Math.max(...tutteRes.map((t) => t.pop / (t.w * t.h))) : 0;
  // altri diplomatici con popolazione: solo se, contando lo spazio delle residenze, rendono più dei riempitivi
  const altri = req.tipi.filter((t) => t.pop < 0 && t.dipl > 0 && t.id !== req.grandi[0]
    && densPop > 0 && t.dipl / (t.w * t.h - t.pop / densPop) > densRiemp);
  const catenaMax = req.catene.reduce((s, c) => s + c.bonus.reduce((a, x) => a + x, 0), 0);
  const minRiemp = riempitivi.length ? Math.min(...riempitivi.map((t) => t.w * t.h)) : Infinity;
  const maxRiemp = riempitivi.length ? Math.max(...riempitivi.map((t) => t.dipl)) : 0;

  // 1) posizioni dell'Ambasciata: le migliori con i soli riempitivi
  const posizioni = req.posizioni ?? (req.ambasciataFissa ? [req.ambasciataFissa] : posizioniAmbasciataDipl(req));
  const valutate = posizioni.map((amb) => {
    const b = preparaBase(req, amb);
    const r = incastra(req, b, [], riempitivi, NODI_RIEMPITIVI) ?? [];
    return { b, pezzi: [...b.catena, ...r], dipl: diplomaziaDisposizione([...b.catena, ...r], amb, valore, req.catene) };
  }).sort((a, z) => z.dipl - a.dipl);
  if (!valutate.length) return [];
  let migliori = valutate.slice(0, POSIZIONI_MIGLIORI), nodiIncastro = NODI_INCASTRO;
  const libereTot = Math.max(...valutate.map((v) => v.b.libere));

  const soluzioni = new Map<number, SoluzioneUltima>();
  let massima: SoluzioneUltima | null = null;
  const risultato = () => {
    const l = [...soluzioni.values()].sort((a, z) => a.primi - z.primi);
    return l.length ? l : massima ? [massima] : [];
  };
  const avvisa = () => progresso?.(risultato());
  const conSentieri = (x: { b: Base; pezzi: PezzoUltima[]; dipl: number }) => {
    const s = posaSentieri(req, x.b.amb, x.pezzi, tipi, new Set(x.b.catena), Math.max(0, x.dipl - req.soglia));
    return completa(req, x.b.amb, s.edifici, s.strade, tipi);
  };
  const ricordaMassima = (x: { b: Base; pezzi: PezzoUltima[]; dipl: number }) => {
    if (!massima || x.dipl > massima.diplomazia) { massima = conSentieri(x); if (!soluzioni.size) avvisa(); }
  };
  ricordaMassima(migliori[0]!);
  /** Una combinazione su tutte le posizioni migliori: la disposizione con più diplomazia. */
  const prova = (ob: Obbligati) => {
    let best: { b: Base; pezzi: PezzoUltima[]; dipl: number } | null = null;
    for (const v of migliori) {
      if (scaduto()) break;
      const p = incastra(req, v.b, ob, riempitivi, nodiIncastro);
      if (!p) continue;
      const pezzi = [...v.b.catena, ...p];
      const dipl = diplomaziaDisposizione(pezzi, v.b.amb, valore, req.catene);
      if (!best || dipl > best.dipl) best = { b: v.b, pezzi, dipl };
    }
    return best;
  };
  // scelte degli altri diplomatici: da 0 a ALTRI_MAX per tipo
  let scelteAltri: Obbligati[] = [[]];
  for (const t of altri) scelteAltri = scelteAltri.flatMap((s) => Array.from({ length: ALTRI_MAX + 1 }, (_, n) => [...s, { t, n }]));

  // 2) k primi grandi; per ogni k il minimo di secondi grandi che arriva alla soglia. Una soluzione
  //    nuova sostituisce quella con lo stesso k se ha meno secondi grandi o, a parità, più diplomazia.
  const nPrimo = primo && primo.pop < 0 ? Math.floor(libereTot / (primo.w * primo.h)) : 0;
  const meglio = (a: SoluzioneUltima, b: SoluzioneUltima | undefined) => !b || a.secondi < b.secondi || (a.secondi === b.secondi && a.diplomazia > b.diplomazia);
  const passata = () => {
  let primoK = -1;
  for (let k = 0; k <= nPrimo && !scaduto(); k++) {
    if (primoK >= 0 && k > primoK + SOLUZIONI_OLTRE) break;
    const serveK = primo ? -primo.pop * k : 0;
    let trovata: SoluzioneUltima | null = null, possibile = false;
    const serveMax = serveK + altri.reduce((s, t) => s - t.pop * ALTRI_MAX, 0);
    const hMax = secondo && secondo.pop > 0 ? Math.ceil(serveMax / secondo.pop) : 0;
    for (let h = 0; h <= hMax && !trovata && !scaduto(); h++) {
      const combinazioni = scelteAltri.map((alt) => {
        const serve = serveK + alt.reduce((s, o) => s - o.t.pop * o.n, 0) - (secondo ? secondo.pop * h : 0);
        // con un secondo grande in meno basterebbe già: non è il minimo
        if (secondo && h && serve + secondo.pop <= 0) return null;
        const cop = coperturaMinima(serve, residenze);
        if (!cop) return null;
        const ob: Obbligati = [...(primo && k ? [{ t: primo, n: k }] : []), ...alt.filter((o) => o.n > 0)];
        if (secondo && h) ob.push({ t: secondo, n: h });
        for (const [id, n] of cop) ob.push({ t: tipi.get(id)!, n });
        const area = ob.reduce((s, o) => s + o.n * o.t.w * o.t.h, 0);
        if (area > libereTot) return null;
        const limite = ob.reduce((s, o) => s + o.n * o.t.dipl, 0) + catenaMax + (minRiemp < Infinity ? Math.floor((libereTot - area) / minRiemp) * maxRiemp : 0);
        return { ob, limite };
      }).filter((x): x is { ob: Obbligati; limite: number } => !!x).sort((a, z) => z.limite - a.limite);
      if (combinazioni.length) possibile = true;
      let best: { b: Base; pezzi: PezzoUltima[]; dipl: number } | null = null;
      for (const cb of combinazioni) {
        if (scaduto()) break;
        // sotto la soglia si prova solo se può battere la diplomazia massima trovata (nessuna soluzione ancora)
        if (cb.limite < req.soglia && (soluzioni.size || cb.limite <= (massima?.diplomazia ?? 0))) continue;
        if (best && cb.limite <= best.dipl) continue;
        const x = prova(cb.ob);
        if (x && (!best || x.dipl > best.dipl)) best = x;
      }
      if (best && best.dipl >= req.soglia) trovata = conSentieri(best);
      else if (best) ricordaMassima(best);
    }
    if (trovata) {
      if (meglio(trovata, soluzioni.get(k))) { soluzioni.set(k, trovata); avvisa(); }
      if (primoK < 0) primoK = k;
    } else if (soluzioni.has(k)) {
      if (primoK < 0) primoK = k;
    } else if (!possibile) break; // con k primi grandi non c'è più spazio
  }
  };
  // passate sempre più approfondite finché c'è tempo
  // (20/12/2026) arrivati al massimo dei nodi e di tutte le posizioni, una passata basta: le altre
  // sarebbero identiche (prima si rifaceva sempre la stessa fino allo scadere del tempo)
  for (let giro = 0; !scaduto(); giro++) {
    const ultima = nodiIncastro >= NODI_MASSIMI && migliori.length >= valutate.length;
    passata();
    if (ultima) break;
    nodiIncastro = Math.min(nodiIncastro * 3, NODI_MASSIMI);
    migliori = valutate.slice(0, Math.min(valutate.length, POSIZIONI_MIGLIORI * (giro + 2)));
  }
  return risultato();
}

/** (20/12/2026) Unisce le soluzioni di più worker (ognuno con una parte delle posizioni): per ogni
 *  numero di primi grandi quella con meno secondi grandi (a parità, più diplomazia), la soluzione con
 *  l'attesa più corta (la più corta fra quelle trovate) e, se nessuno arriva alla soglia, quella con
 *  più diplomazia. (24/12/2026) Prima di tutto quelle che si riescono a costruire. Come `ultimaMissione` per un worker solo. */
export function unisciUltima(liste: SoluzioneUltima[][], soglia: number): SoluzioneUltima[] {
  let breve: SoluzioneUltima | null = null, massima: SoluzioneUltima | null = null;
  const perK = new Map<string, SoluzioneUltima>();
  const secondiDi = (s: SoluzioneUltima) => Number(s.chiave.slice(1));
  const fattibile = (s: SoluzioneUltima) => !s.passi || !!s.passi.subito;
  for (const l of liste) for (const s of l) {
    if (s.chiave.startsWith("t")) {
      if (breve && fattibile(breve) !== fattibile(s)) { if (fattibile(s)) breve = s; continue; }
      if (!breve || secondiDi(s) < secondiDi(breve) || (secondiDi(s) === secondiDi(breve) && s.diplomazia > breve.diplomazia)) breve = s;
    } else if (s.diplomazia >= soglia) {
      const p = perK.get(s.chiave);
      if (p && fattibile(p) !== fattibile(s)) { if (fattibile(s)) perK.set(s.chiave, s); continue; }
      if (!p || s.secondi < p.secondi || (s.secondi === p.secondi && s.diplomazia > p.diplomazia)) perK.set(s.chiave, s);
    } else if (!massima || (fattibile(massima) !== fattibile(s) ? fattibile(s) : s.diplomazia > massima.diplomazia)) massima = s;
  }
  const altre = perK.size ? [...perK.values()].sort((a, z) => a.primi - z.primi) : massima ? [massima] : [];
  if (!breve) return altre;
  const firma = (s: SoluzioneUltima) => JSON.stringify(Object.entries(s.conti).sort()) + s.diplomazia;
  // un doppione resta solo se si riesce a costruire e la breve no
  const fb = firma(breve), nascosta = !fattibile(breve);
  return [breve, ...altre.filter((s) => firma(s) !== fb || (nascosta && fattibile(s)))];
}
