/**
 * Confronto fra la disposizione attuale (l'insediamento come nel gioco, ultimo import) e
 * quella nuova del planner (26/11/2026, solo Mughal, richiesta utente).
 *
 * - `confrontaDisposizioni`: per ogni edificio di prima e di dopo dice se resta dov'è, se si
 *   sposta, se si toglie (prima) o se è nuovo (dopo). Lavora in coordinate ASSOLUTE (blocco
 *   minimo × 4 + cella), perché le due disposizioni possono avere espansioni diverse e quindi
 *   ancore diverse. Gli spostamenti si accoppiano per tipo, il più vicino per primo.
 * - `MappaSolaLettura`: la mappa di sinistra, uguale nell'aspetto a quella del planner ma
 *   senza interazioni, con il bordo rosso sugli edifici da togliere (gli spostati senza bordo:
 *   l'ottimizzatore sposta quasi tutto), gli staccati dalla strada sbiaditi e gli ostacoli tolti
 *   in verde.
 * - `RiepilogoConfronto`: la freccia e l'elenco delle variazioni fra le due mappe.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { buildingColorStyle, CELL_SIZE_PX, type BuildingType, type Placement } from "../griglia";
import { t, type UiLang } from "../../data/ui-strings";
import { formatInt } from "../../utils/format";
import { Pastiglia, cx } from "./comuni";
import type { RigaSoluzione } from "./componenti/righeSoluzioni";

export type StatoConfronto = "uguale" | "spostato" | "tolto" | "nuovo";

/** Piazzamento con l'origine assoluta (per confrontare mappe con espansioni diverse). */
export interface PiazzamentoAssoluto { p: Placement; r: number; c: number }

/**
 * `fermiPrima` / `fermiDopo`: edifici staccati dalla strada (non producono). (24/12/2026, utente) Se fra quelli
 * dello stesso tipo qualcuno va demolito, si demolisce uno staccato: quelli che stanno producendo si spostano nei
 * posti su strada, anche al posto di uno staccato che sarebbe rimasto fermo (uno spostamento in più, `scambi`).
 * `lunghi`: tipi che non si costruiscono in pochi secondi. Se ne servono altri, i nuovi vanno nei posti su strada
 * (staccati non si costruiscono) e in quelli staccati si sposta chi c'è già.
 * `salvaTutti` (30/12/2026, utente; Ottimizza diplomazia): chi produce si salva anche in un posto staccato: la
 * produzione va in pausa ma non si perde. Lo conta così anche il motore.
 */
export function confrontaDisposizioni(prima: PiazzamentoAssoluto[], dopo: PiazzamentoAssoluto[], fermiPrima: ReadonlySet<Placement>, fermiDopo: ReadonlySet<Placement>, lunghi: ReadonlySet<string>, salvaTutti = false) {
  const statoPrima = new Map<Placement, StatoConfronto>();
  const statoDopo = new Map<Placement, StatoConfronto>();
  let scambi = 0;
  const perTipo = (l: PiazzamentoAssoluto[]) => { const m = new Map<string, PiazzamentoAssoluto[]>(); for (const x of l) { const q = m.get(x.p.buildingId); if (q) q.push(x); else m.set(x.p.buildingId, [x]); } return m; };
  const primaDi = perTipo(prima), dopoDi = perTipo(dopo);
  for (const id of new Set([...primaDi.keys(), ...dopoDi.keys()])) {
    // 1. stessi edifici nello stesso posto
    const restano = [...(primaDi.get(id) ?? [])], posti: PiazzamentoAssoluto[] = [], uguali: Array<{ x: PiazzamentoAssoluto; y: PiazzamentoAssoluto }> = [];
    for (const x of dopoDi.get(id) ?? []) {
      const i = restano.findIndex((y) => y.r === x.r && y.c === x.c);
      if (i >= 0) uguali.push({ x, y: restano.splice(i, 1)[0]! }); else posti.push(x);
    }
    // 2. chi produce prima, e nei posti su strada; poi gli altri. Sempre il più vicino
    const sposta = (chi: (y: PiazzamentoAssoluto) => boolean, dove: (x: PiazzamentoAssoluto) => boolean) => {
      for (const x of posti.filter(dove)) {
        let y: PiazzamentoAssoluto | null = null, bd = Infinity;
        for (const z of restano) { const d = Math.abs(z.r - x.r) + Math.abs(z.c - x.c); if (chi(z) && d < bd) { bd = d; y = z; } }
        if (!y) continue;
        restano.splice(restano.indexOf(y), 1); posti.splice(posti.indexOf(x), 1);
        statoPrima.set(y.p, "spostato"); statoDopo.set(x.p, "spostato");
      }
    };
    const produce = (y: PiazzamentoAssoluto) => !fermiPrima.has(y.p), suStrada = (x: PiazzamentoAssoluto) => !fermiDopo.has(x.p), tutti = () => true;
    if (posti.length > restano.length && lunghi.has(id)) {
      sposta(tutti, (x) => !suStrada(x)); sposta(tutti, tutti);
      for (const x of posti.filter((q) => !suStrada(q))) {
        const i = uguali.findIndex((u) => suStrada(u.x));
        if (i < 0) break;
        const [u] = uguali.splice(i, 1);
        scambi++;
        posti[posti.indexOf(x)] = u!.x;
        statoPrima.set(u!.y.p, "spostato"); statoDopo.set(x.p, "spostato");
      }
    }
    sposta(produce, suStrada); sposta(produce, tutti); sposta(tutti, tutti);
    // 3. al posto di uno staccato che resterebbe fermo su strada: si demolisce lui
    for (const y of restano.filter(produce)) {
      let i = uguali.findIndex((u) => !produce(u.y) && suStrada(u.x));
      if (i < 0 && salvaTutti) i = uguali.findIndex((u) => !produce(u.y));
      if (i < 0) break;
      const [u] = uguali.splice(i, 1);
      scambi++;
      restano[restano.indexOf(y)] = u!.y;
      statoPrima.set(y.p, "spostato"); statoDopo.set(u!.x.p, "spostato");
    }
    for (const { x, y } of uguali) { statoPrima.set(y.p, "uguale"); statoDopo.set(x.p, "uguale"); }
    for (const y of restano) statoPrima.set(y.p, "tolto");
    for (const x of posti) statoDopo.set(x.p, "nuovo");
  }
  return { statoPrima, statoDopo, scambi };
}

/**
 * (28/11/2026, utente) Gli ostacoli del gioco sono sempre 2×1 o 1×2, al massimo uno per blocco 4×4:
 * si disegnano come un pezzo solo. Per ogni casella ostacolo: "destra" / "sotto" = prima casella
 * di una coppia (orizzontale / verticale), "coda" = seconda casella (non si disegna), "sola" =
 * senza compagna (ostacolo segnato a mano). Le coppie si cercano solo dentro lo stesso blocco.
 */
export function accoppiaOstacoli(righe: number, colonne: number, ostacolo: (r: number, c: number) => boolean, blocco = 4) {
  const ruolo = new Map<string, "destra" | "sotto" | "coda" | "sola">();
  const stessoBlocco = (r1: number, c1: number, r2: number, c2: number) =>
    Math.floor(r1 / blocco) === Math.floor(r2 / blocco) && Math.floor(c1 / blocco) === Math.floor(c2 / blocco);
  for (let r = 0; r < righe; r++) for (let c = 0; c < colonne; c++) {
    const k = `${r},${c}`;
    if (!ostacolo(r, c) || ruolo.has(k)) continue;
    if (c + 1 < colonne && ostacolo(r, c + 1) && !ruolo.has(`${r},${c + 1}`) && stessoBlocco(r, c, r, c + 1)) {
      ruolo.set(k, "destra"); ruolo.set(`${r},${c + 1}`, "coda");
    } else if (r + 1 < righe && ostacolo(r + 1, c) && !ruolo.has(`${r + 1},${c}`) && stessoBlocco(r, c, r + 1, c)) {
      ruolo.set(k, "sotto"); ruolo.set(`${r + 1},${c}`, "coda");
    } else ruolo.set(k, "sola");
  }
  return ruolo;
}

/** (24/12/2026, utente) Edificio da togliere: scurito e a righe rosse a 45°, oltre al bordo rosso. */
const RIGHE_TOLTO = "repeating-linear-gradient(135deg, rgba(200,10,10,.8) 0 2px, transparent 2px 9px), linear-gradient(rgba(15,5,10,.45), rgba(15,5,10,.45))";

interface PropsMappa {
  righe: number;
  colonne: number;
  /** [riga][colonna] = casella sbloccata */
  maschera: boolean[][];
  /** chiavi "riga,colonna" degli ostacoli */
  ostacoli: Set<string>;
  piazzamenti: Placement[];
  edificio: (id: string) => BuildingType | undefined;
  stato: Map<Placement, StatoConfronto>;
  titolo: string;
  uiLang: UiLang;
  /** (28/11/2026) Edifici non collegati alla strada, segnati come nella mappa del planner:
   *  tratteggiati e spenti. */
  staccati?: Set<Placement>;
  /** (28/11/2026) Ostacoli che nella disposizione nuova sono tolti: in verde. */
  ostacoliTolti?: Set<string>;
  /** (23/12/2026) Case provvisorie del primo passo: bordo ambra. */
  provvisorie?: Set<Placement>;
}

/** Mappa di sola lettura (quella di sinistra e il primo passo a destra): rosso = da togliere, bianco =
 *  nuovo, ambra = casa provvisoria. */
export function MappaSolaLettura({ righe, colonne, maschera, ostacoli, piazzamenti, edificio, stato, titolo, uiLang, staccati, ostacoliTolti, provvisorie }: PropsMappa) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [dim, setDim] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e!.contentRect;
      if (width > 0 && height > 0) setDim({ width, height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const coppie = useMemo(() => accoppiaOstacoli(righe, colonne, (r, c) => !!maschera[r]?.[c] && ostacoli.has(`${r},${c}`)), [righe, colonne, maschera, ostacoli]);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {titolo && <div className="mb-1 min-h-5 text-center text-[11px] font-bold uppercase tracking-wide text-slate-400">{titolo}</div>}
      <div ref={ref} className="flex min-h-[200px] min-w-0 flex-1 items-start justify-center">
        <div data-mappa
          className="pointer-events-none relative grid select-none gap-1 rounded border border-slate-800 bg-slate-900 p-2 opacity-90"
          style={{
            gridTemplateRows: `repeat(${righe}, minmax(0, 1fr))`,
            gridTemplateColumns: `repeat(${colonne}, minmax(0, 1fr))`,
            aspectRatio: `${colonne} / ${righe}`,
            ...(dim
              ? { width: Math.min(CELL_SIZE_PX * colonne, dim.width, dim.height * (colonne / righe)), maxHeight: dim.height }
              : { maxWidth: `${CELL_SIZE_PX * colonne}px`, width: "100%" }),
          }}
        >
          {Array.from({ length: righe }, (_, r) => Array.from({ length: colonne }, (_, c) => {
            const valida = !!maschera[r]?.[c];
            const ostacolo = valida && ostacoli.has(`${r},${c}`);
            const ruolo = ostacolo ? coppie.get(`${r},${c}`) : undefined;
            if (ruolo === "coda") return null;
            const tolto = ostacolo && !!ostacoliTolti?.has(`${r},${c}`);
            return (
              <div key={`${r},${c}`} style={{ gridRow: `${r + 1} / span ${ruolo === "sotto" ? 2 : 1}`, gridColumn: `${c + 1} / span ${ruolo === "destra" ? 2 : 1}` }}
                className={valida ? (ostacolo
                  ? tolto
                    ? "rounded-sm border-2 border-emerald-400 bg-emerald-900/40 text-[10px] flex items-center justify-center"
                    : "rounded-sm border border-red-500/50 bg-red-950/50 text-[10px] flex items-center justify-center"
                  : "rounded-sm border border-slate-700/40 bg-slate-900/50") : ""}>
                {ostacolo && <span className={tolto ? "opacity-40" : ""}>❌</span>}
              </div>
            );
          }))}
          {piazzamenti.map((p) => {
            const b = edificio(p.buildingId);
            if (!b) return null;
            const s = stato.get(p);
            const staccato = !!staccati?.has(p);
            const daTogliere = s === "tolto" && !provvisorie?.has(p);
            return (
              <div key={`${p.buildingId}-${p.row}-${p.col}`}
                className={[
                  "relative z-10 flex flex-col items-center justify-center rounded border",
                  // (28/11/2026, utente) niente bordo sugli spostati: l'ottimizzatore sposta quasi tutto
                  provvisorie?.has(p) ? "outline outline-[3px] outline-amber-400" : daTogliere ? "outline outline-[3px] outline-red-500" : s === "nuovo" ? "outline outline-[3px] outline-white" : "",
                  staccato ? "!border-dashed saturate-50 opacity-70" : "",
                ].join(" ")}
                style={{ gridRow: `${p.row + 1} / span ${p.h}`, gridColumn: `${p.col + 1} / span ${p.w}`, padding: "2px", ...buildingColorStyle(b), ...(daTogliere ? { backgroundImage: RIGHE_TOLTO } : {}) }}>
                {b.icon && <span className="text-lg md:text-xl drop-shadow-md">{b.icon}</span>}
                {b.icon && (
                  <span className={cx("overflow-hidden whitespace-nowrap px-1 text-center text-[8px] font-black uppercase tracking-tighter md:text-[10px]", daTogliere ? "" : "text-black/60")}
                    // bianco fisso: nel tema chiaro text-white diventa scuro
                    style={daTogliere ? { color: "rgba(255,255,255,.92)" } : undefined}>
                    {t(b.shortNameKey, uiLang)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface DatiRiepilogo {
  /** (23/12/2026) Primo passo di una soluzione in due passi, e quante case provvisorie ha. */
  primoPasso: boolean;
  provvisorie: number;
  /** Differenza di numero per tipo (solo quelli che cambiano), con nomi e colore. */
  numeri: Array<{ id: string; breve: string; nome: string; colore: string; diff: number }>;
  stradeNuove: number;
  stradeSpostate: number;
  costoStrada: number;
  /** edifici (non strade) da spostare, Ambasciata compresa */
  daSpostare: number;
  ambasciataSpostata: boolean;
  /** (30/11/2026, utente) popolazione libera della disposizione nuova */
  popolazioneDopo: number;
  /** ostacoli (pezzi 2×1 / 1×2) da togliere */
  ostacoliTolti: number;
  rupiePrima: number;
  rupieDopo: number;
}

/**
 * La freccia e, su schermi larghi, le Variazioni fra le due mappe. (24/12/2026, utente) Il riquadro è centrato in
 * verticale sulle mappe, che partono dall'alto e non riempiono la colonna: si misurano (`data-mappa`). Se non
 * c'è posto per la freccia sopra, il riquadro scende.
 */
export function ColonnaConfronto(props: PropsRiepilogo) {
  const ref = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const colonna = ref.current, riga = colonna?.parentElement;
    if (!colonna || !riga) return;
    const freccia = colonna.firstElementChild as HTMLElement, riquadro = colonna.lastElementChild as HTMLElement;
    const mappe = [...riga.querySelectorAll<HTMLElement>("[data-mappa]")];
    const centra = () => {
      const r = mappe.map((m) => m.getBoundingClientRect()).filter((x) => x.height > 0);
      if (!r.length) return;
      const centro = (Math.min(...r.map((x) => x.top)) + Math.max(...r.map((x) => x.bottom))) / 2 - colonna.getBoundingClientRect().top;
      // riquadro nascosto (schermi stretti): si centra la freccia
      const alto = riquadro.offsetHeight ? riquadro.offsetHeight / 2 + freccia.offsetHeight + 8 : freccia.offsetHeight / 2;
      colonna.style.paddingTop = `${Math.max(0, Math.round(centro - alto))}px`;
    };
    centra();
    const ro = new ResizeObserver(centra);
    for (const x of [...mappe, riga, riquadro]) ro.observe(x);
    return () => ro.disconnect();
  });
  return (
    <div ref={ref} className="flex shrink-0 flex-col items-center gap-2 lg:w-[190px]">
      <div><ArrowRight size={56} strokeWidth={2.5} className="text-violet-300" aria-hidden="true" /></div>
      <div className="hidden w-full lg:flex lg:justify-center"><RiepilogoConfronto {...props} /></div>
    </div>
  );
}

interface PropsRiepilogo { d: DatiRiepilogo; valuta: string; riga: RigaSoluzione | null; uiLang: UiLang }

/** Il riepilogo delle variazioni (sotto la freccia su schermi larghi, sotto le mappe sugli altri), con lo stile
 *  del riquadro Soluzioni (23/12/2026, utente). `valuta`: nome della valuta dell'insediamento (Rupie,
 *  Conchiglie…); `riga`: la soluzione scelta (per i tempi), null se la mappa non è più la sua. */
export function RiepilogoConfronto({ d, valuta, riga, uiLang }: PropsRiepilogo) {
  const L = (k: Parameters<typeof t>[0], ...a: unknown[]) => t(k, uiLang, ...a) as string;
  const segno = (n: number) => (n > 0 ? `+${formatInt(n)}` : `−${formatInt(-n)}`);
  const diffValuta = Math.round(d.rupieDopo) - Math.round(d.rupiePrima);
  const voce = (nome: string, valore: string, colore = "text-slate-100", nota = "") => (
    <li key={nome} className="flex justify-between gap-2">
      <span className="text-slate-300">{nome}</span>
      <span className={cx("whitespace-nowrap font-semibold", colore)}>{valore}{nota && <span className="font-normal text-slate-400"> ({nota})</span>}</span>
    </li>
  );
  const voceTempo = (nome: string, testo: string, colore: string, titolo: string) => (
    <li key={nome} className="flex items-baseline justify-between gap-2" title={titolo}>
      <span className="text-slate-300">{nome}</span>
      <span className={cx("whitespace-nowrap text-[13px] font-bold", colore)}>{testo}</span>
    </li>
  );
  const colori = (classe: string, testo: string) => <span><span className={cx("mr-1 inline-block h-2 w-2 rounded-sm align-middle", classe)} />{testo}</span>;
  return (
    <div className="w-full max-w-[260px] rounded border border-slate-700 bg-slate-900/60 p-2 text-[11px] tabular-nums text-slate-200">
      <h2 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-100">{L("confrontoTitolo")}</h2>
      {d.numeri.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {d.numeri.map((n) => <Pastiglia key={n.id} testo={`${segno(n.diff)} ${n.breve}`} nome={n.nome} colore={n.colore} />)}
        </div>
      )}
      <ul className="space-y-0.5">
        {riga && voceTempo(L("confrontoTempo"), riga.tempoTesto, riga.coloreTempo, riga.tempoTitolo)}
        {riga?.ricostruzione && voceTempo(L("insRicostruzione"), riga.ricostruzione.testo, riga.ricostruzione.colore, riga.ricostruzione.titolo)}
        {d.stradeNuove > 0 && voce(L("confrontoStradeNuove"), formatInt(d.stradeNuove), undefined, `${formatInt(d.stradeNuove * d.costoStrada)} ${valuta.toLowerCase()}`)}
        {d.stradeSpostate > 0 && voce(L("confrontoStradeSpostate"), formatInt(d.stradeSpostate))}
        {d.daSpostare > 0 && voce(L("confrontoDaSpostare"), formatInt(d.daSpostare))}
        {d.ostacoliTolti > 0 && voce(L("confrontoOstacoliTolti"), formatInt(d.ostacoliTolti))}
        {/* (28/11/2026, utente) sempre, con SÌ / NO */}
        {voce(L("confrontoAmbasciata"), L(d.ambasciataSpostata ? "confrontoSi" : "confrontoNo"), d.ambasciataSpostata ? undefined : "text-slate-400")}
        {voce(L(d.primoPasso ? "confrontoPopLiberaSubito" : "confrontoPopLibera"), formatInt(d.popolazioneDopo), d.popolazioneDopo < 0 ? "text-red-300" : undefined)}
      </ul>
      <div className="mt-2 border-t border-slate-700 pt-1.5">
        <div className="text-slate-400">{L("confrontoValuta", valuta)}</div>
        <div className="flex flex-wrap items-baseline gap-x-1.5 leading-[21px]">
          <span className="whitespace-nowrap text-slate-400">{formatInt(Math.round(d.rupiePrima))} →</span>
          <span className="text-[15px] font-bold text-slate-100">{formatInt(Math.round(d.rupieDopo))}</span>
          {diffValuta !== 0 && Math.round(d.rupiePrima) > 0 && <span className={cx("ml-auto font-semibold", diffValuta > 0 ? "text-amber-300" : "text-red-300")}>{segno(diffValuta)}</span>}
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 border-t border-slate-700 pt-1.5 text-[10px] text-slate-400">
        {colori("bg-red-500", L("confrontoLegTolto"))}
        {colori("bg-white", L("confrontoLegNuovo"))}
        {d.provvisorie > 0 && colori("bg-amber-400", L("confrontoLegProvvisorio"))}
        {d.ostacoliTolti > 0 && colori("bg-emerald-400", L("confrontoLegOstacolo"))}
      </div>
    </div>
  );
}
