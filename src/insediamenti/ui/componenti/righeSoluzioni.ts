// Righe del riquadro Soluzioni (23/12/2026, utente: un riquadro uguale per tutti). Una funzione per
// ricerca (valuta, diplomazia, ultima missione) traduce le sue soluzioni in `RigaSoluzione`; il disegno sta in
// PannelloSoluzioni.tsx. Le regole sulla ★, sull'ordine e sui filtri sono qui.
import type { Baseline, BuildingType } from "../../griglia";
import { ID_MUNICIPIO } from "../../disposizione";
import { type Lavori, type TentativoDipl, chiaveTentativoDipl, totaleLavori } from "../../motori/diplomazia";
import type { Tentativo } from "../../motori/produzione";
import type { SoluzioneUltima } from "../../motori/ultimaMissione";
import type { Passi } from "../../passi";
import type { ConfigInsediamento } from "../../registro";
import { t, type UiLang } from "../../../data/ui-strings";
import { formatInt } from "../../../utils/format";
import { durata } from "../comuni";

export interface RigaSoluzione {
  chiave: string;
  /** Valuta ogni 5 ore o diplomazia. */
  valore: number;
  /** Sotto il valore: differenza con la mappa di partenza (valuta) o con la diplomazia richiesta. */
  piu?: number;
  piuTitolo?: string;
  /** Non arriva alla diplomazia richiesta (solo ultima missione). */
  insufficiente?: boolean;
  /** Edifici in più e in meno, col colore che hanno sulla mappa. */
  cambi: Array<{ id: string; testo: string; nome: string; colore: string }>;
  /** Seconda riga. (24/12/2026, utente) Strade solo se ce ne sono da costruire: quante ("+2", in rosso) e il resto. */
  strade?: { quante: string; testo: string; titolo: string };
  /** Seconda riga: ostacolo da togliere. */
  nota?: string;
  /** Quanto ci vuole a completare la soluzione. */
  tempoTesto: string;
  tempoTitolo: string;
  coloreTempo: string;
  /** (24/12/2026, utente) Diplomazia: quanto ci vorrà dopo a ricostruire quello che si toglie, a parte dal tempo. */
  ricostruzione?: { testo: string; titolo: string; colore: string };
  lavori: number | null;
  lavoriTitolo?: string;
  migliore: boolean;
  miglioreTitolo: string;
  scelta: boolean;
  titolo: string;
  applica: () => void;
}

/** (24/12/2026, utente) Semaforo fra i tempi che si vedono: verde il più breve, arancione il più lungo, giallo in
 *  mezzo; chiaro se sono tutti uguali. Sotto il minuto non c'è differenza. */
function semaforo(tempi: number[]) {
  const minuti = (sec: number) => Math.round(sec / 60);
  const min = Math.min(...tempi.map(minuti)), max = Math.max(...tempi.map(minuti));
  return (sec: number) => { const m = minuti(sec); return min === max ? "text-slate-200" : m === min ? "text-green-300" : m === max ? "text-orange-400" : "text-yellow-300"; };
}

type Conti = Record<string, number>;
interface Comuni {
  buildings: BuildingType[]; cfg: ConfigInsediamento; uiLang: UiLang;
  /** Spostamenti in più per demolire edifici staccati e non quelli che producono. */
  scambiDi: (s: Pick<TentativoDipl, "ambasciata" | "edifici" | "strade">) => number;
}

const conSegno = (n: number) => (n > 0 ? "+" : "−") + formatInt(Math.abs(n));
const minore = (a: number[], b: number[]) => { const i = a.findIndex((v, j) => v !== b[j]); return i >= 0 && a[i]! < b[i]!; };
const confronta = (a: number[], b: number[]) => { const i = a.findIndex((v, j) => v !== b[j]); return i < 0 ? 0 : a[i]! - b[i]!; };

/** Via le soluzioni che non sono migliori di un'altra in niente e sono peggiori in qualcosa (criteri: meno è
 *  meglio). Quella scelta resta sempre, per non farla sparire da sotto gli occhi.
 *  (25/12/2026, utente) Di quelle pari in tutto e con gli stessi edifici (`conti`), solo disposti in modo diverso,
 *  ne resta una: quella scelta o la prima della lista. */
function senzaDoppioni<T>(tutte: T[], criteri: (x: T) => number[], conti: (x: T) => Conti, scelta: (x: T) => boolean): T[] {
  const uniche = new Map<string, T>();
  for (const x of tutte) {
    const k = JSON.stringify([criteri(x), Object.entries(conti(x)).filter(([, n]) => n).sort(([a], [b]) => (a < b ? -1 : 1))]);
    if (!uniche.has(k) || scelta(x)) uniche.set(k, x);
  }
  const lista = [...uniche.values()], c = lista.map(criteri);
  const batte = (a: number[], b: number[]) => a.every((v, j) => v <= b[j]!) && a.some((v, j) => v < b[j]!);
  return lista.filter((x, i) => scelta(x) || !c.some((a) => batte(a, c[i]!)));
}

const contaEdifici = (edifici: ReadonlyArray<{ id: string }>): Conti => {
  const conti: Conti = {};
  for (const e of edifici) conti[e.id] = (conti[e.id] ?? 0) + 1;
  return conti;
};

function etichette({ buildings, uiLang }: Comuni) {
  const per = new Map(buildings.map((b) => [b.id, b]));
  const nome = (id: string) => per.get(id)?.nome[uiLang] ?? id;
  const cambio = (id: string, n: number, breve?: string, lungo?: string, colore?: string) => {
    const b = per.get(id);
    return { id, testo: `${conSegno(n)} ${breve ?? (b ? t(b.shortNameKey, uiLang) as string : id)}`, nome: lungo ?? nome(id), colore: colore ?? b?.fill ?? "#94a3b8" };
  };
  return { nome, cambio, elenco: (conti: Conti) => Object.entries(conti).map(([id, n]) => `${nome(id)}: ${n}`).join(" · ") };
}
/** (23/12/2026, utente) Quanto si supera la diplomazia richiesta, o quanto manca. */
const margine = (diplomazia: number, soglia: number, uiLang: UiLang) => {
  const d = diplomazia - soglia;
  return { piu: d, piuTitolo: t(d < 0 ? "insMargineManca" : "insMargineOltre", uiLang, formatInt(Math.abs(d)), formatInt(soglia)) as string };
};
const dettaglioLavori = (l: Lavori, uiLang: UiLang) => t("mughalLavoriDettaglio", uiLang, l.tolti, l.nuovi, l.spostati) as string;

interface DatiProduzione extends Comuni {
  tentativi: Tentativo[];
  baseline: Baseline;
  costiValuta: Conti;
  saldoValuta: number | null;
  /** La soluzione da mostrare e i suoi passi (null = si fa tutta subito). */
  versioneDi: (tt: Tentativo) => { tt: Tentativo; passi: Passi | null };
  partenzaOtt: { strade: number; valutaOra: number; perTipo: Conti; confrontabile: boolean; posizioni: Array<{ id: string; row: number; col: number }> } | null;
  tentativoScelto: number | null;
  applicaTentativo: (tt: Tentativo) => void;
}

function righeProduzione(d: DatiProduzione): RigaSoluzione[] {
  const { cfg, uiLang, buildings, partenzaOtt: partenza } = d;
  const opt = cfg.ottimizzatore;
  if (!opt) return [];
  const { nome, cambio } = etichette(d);
  const valuta = cfg.valuta ? t(cfg.valuta.etichetta, uiLang) as string : "";
  const saldo = d.saldoValuta ?? cfg.valuta?.iniziale ?? null;
  const giaFatte = d.baseline.buildings.find((b) => b.id === opt.strada)?.count ?? 0;
  const costo = (opt.strada ? d.costiValuta[opt.strada] : undefined) ?? buildings.find((b) => b.id === opt.strada)?.currency?.cost ?? 0;
  const prod5 = (valutaOra: number) => Math.round(valutaOra * 5);
  const nuove = (tt: Tentativo) => Math.max(0, tt.strade - giaFatte);
  // (02/12/2026, utente) lavori rispetto alla mappa di partenza, strade escluse (sono nella seconda riga)
  const posti = (l: Array<{ id: string; row: number; col: number }>) => {
    const m = new Map<string, Set<string>>();
    for (const p of l) { if (!m.has(p.id)) m.set(p.id, new Set()); m.get(p.id)!.add(p.row + ":" + p.col); }
    return m;
  };
  const prima = posti(partenza?.posizioni ?? []);
  const lavoriDi = (tt: Tentativo): Lavori => {
    const dopo = posti([{ id: ID_MUNICIPIO, ...tt.ambasciata }, ...tt.edifici]);
    const l = { tolti: 0, nuovi: 0, spostati: 0 };
    for (const id of new Set([...prima.keys(), ...dopo.keys()])) {
      const a = prima.get(id) ?? new Set<string>(), b = dopo.get(id) ?? new Set<string>();
      l.spostati += Math.min(a.size, b.size) - [...b].filter((k) => a.has(k)).length;
      l.nuovi += Math.max(0, b.size - a.size);
      l.tolti += Math.max(0, a.size - b.size);
    }
    l.spostati += d.scambiDi({ ambasciata: tt.ambasciata, edifici: tt.edifici, strade: [...tt.celleStrada, ...tt.parcheggiate] });
    return l;
  };
  // (24/12/2026, utente) tempo per finire tutto, non solo l'attesa delle case: se si costruisce tutto insieme è
  // l'edificio nuovo più lungo
  const secondi = new Map(buildings.map((b) => [b.id, b.tempo ?? 0]));
  const piuLungo = (tt: Tentativo) => {
    const n = contaEdifici(tt.edifici);
    return Math.max(0, ...Object.keys(n).filter((id) => n[id]! > (prima.get(id)?.size ?? 0)).map((id) => secondi.get(id) ?? 0));
  };
  // (28/11/2026, utente) mai quelle che costano più di quanto c'è, né (se la mappa di adesso è
  // confrontabile) quelle che non producono di più
  const tutte = d.tentativi
    .filter((tt) => (saldo === null || saldo - nuove(tt) * costo >= 0) && (!partenza?.confrontabile || prod5(tt.valutaOra) > prod5(partenza.valutaOra)))
    .map((originale) => {
      const { tt, passi } = d.versioneDi(originale);
      return { tt, passi, tempo: passi ? passi.totale : piuLungo(tt), demolire: !!passi && (!passi.subito || passi.demoliti > 0), spesa: nuove(tt) * costo, lavori: lavoriDi(tt), scelta: d.tentativoScelto === (tt.lavori ?? tt.strade) };
    });
  // (08/12/2026, utente) ★ = più valuta, a parità meno strade e meno lavori: è sempre la prima
  const righe = senzaDoppioni(tutte, (x) => [-prod5(x.tt.valutaOra), x.spesa, x.tempo, x.demolire ? 1 : 0, partenza ? totaleLavori(x.lavori) : 0, x.tt.ostacolo ? 1 : 0], (x) => contaEdifici(x.tt.edifici), (x) => x.scelta)
    .sort((x, y) => y.tt.valutaOra - x.tt.valutaOra || x.tt.strade - y.tt.strade || (x.tt.lavori ?? 0) - (y.tt.lavori ?? 0));
  const tipi = [...opt.residenze, ...opt.produttori];
  const colore = semaforo(righe.map((x) => x.tempo));
  return righe.map(({ tt, passi, tempo, demolire, spesa, lavori, scelta }, i) => {
    const conti = contaEdifici(tt.edifici);
    const daFare = opt.strada ? nuove(tt) : 0;
    return {
      chiave: tt.strade + ":" + (tt.lavori ?? ""),
      valore: prod5(tt.valutaOra),
      // partendo da zero sarebbe lo stesso numero ripetuto
      ...(partenza?.valutaOra ? { piu: prod5(tt.valutaOra) - prod5(partenza.valutaOra) } : {}),
      cambi: tipi.map((id) => ({ id, n: (conti[id] ?? 0) - (partenza?.perTipo[id] ?? 0) })).filter((x) => x.n).map((x) => cambio(x.id, x.n)),
      ...(tt.ostacolo ? { nota: t("insNotaOstacolo", uiLang) as string } : {}),
      ...(daFare ? { strade: {
        quante: conSegno(daFare),
        testo: t("insNotaStrade", uiLang, daFare, spesa ? `${formatInt(spesa)} ${valuta.toLowerCase()}` : null) as string,
        titolo: t("mughalCostoStrade", uiLang, daFare, formatInt(costo), valuta.toLowerCase(), saldo === null ? null : formatInt(saldo - spesa)) as string,
      } } : {}),
      coloreTempo: colore(tempo),
      tempoTesto: tempo ? durata(tempo) + (demolire ? "+" : "") : t("insTempoSubito", uiLang) as string,
      tempoTitolo: [passi ? t("insTempoProdTitle", uiLang, durata(tempo), durata(passi.attesa)) : t(tempo ? "insColAttesaTitle" : "insTempoSubitoTitle", uiLang),
        demolire ? t("insAttesaPiuTitle", uiLang) : ""].filter(Boolean).join("\n"),
      lavori: partenza ? totaleLavori(lavori) : null,
      lavoriTitolo: dettaglioLavori(lavori, uiLang),
      migliore: i === 0,
      miglioreTitolo: t("mughalProdMigliore", uiLang, valuta) as string,
      scelta,
      titolo: [tipi.filter((id) => conti[id]).map((id) => t("mughalTipoCollegati", uiLang, nome(id), conti[id]!, tt.collegate[id] ?? 0) as string).join(" · "),
        `${t("mughalColPopTitle", uiLang)}: ${formatInt(tt.popolazione)}`,
        tt.parcheggiate.length ? t("mughalParcheggiate", uiLang, tt.parcheggiate.length) as string : ""].filter(Boolean).join("\n"),
      applica: () => d.applicaTentativo(tt),
    };
  });
}

interface DatiDiplomazia extends Comuni {
  tentativiDipl: TentativoDipl[];
  partenzaDipl: { perTipo: Conti; diplomazia: number; soglia: number } | null;
  sceltoDipl: string | null;
  applicaDiplomazia: (tt: TentativoDipl) => void;
}

function righeDiplomazia(d: DatiDiplomazia): RigaSoluzione[] {
  const { cfg, uiLang, buildings } = d;
  const opt = cfg.ottimizzatore;
  if (!opt) return [];
  const { cambio, elenco } = etichette(d);
  const ora = d.partenzaDipl?.perTipo ?? {};
  const manifatture = buildings.filter((b) => b.id !== ID_MUNICIPIO && b.id !== opt.strada && !opt.residenze.includes(b.id) && !opt.soloDiplomazia.includes(b.id));
  const conta = (m: Conti, id: string) => (id === "manif" ? manifatture.reduce((a, b) => a + (m[b.id] ?? 0), 0) : m[id] ?? 0);
  // prima le residenze che pesano di più. (01/12/2026, utente) niente edifici di sola diplomazia senza
  // valuta (Canale, Vialetto, Totem…): si vedono nelle Variazioni e non servono a scegliere. Solo se
  // non cambia altro compaiono loro, se no la riga sembrerebbe senza modifiche
  const pesi = opt.diplomazia.pesi;
  const tipi = [...[...opt.residenze].sort((a, b) => (pesi[b] ?? 0) - (pesi[a] ?? 0)), "manif", ...opt.soloDiplomazia.filter((id) => opt.produttori.includes(id))];
  const soloDipl = opt.soloDiplomazia.filter((id) => !opt.produttori.includes(id));
  const variazioni = (tt: TentativoDipl, ids: string[]) => ids.map((id) => ({ id, n: conta(tt.conti, id) - conta(ora, id) })).filter((x) => x.n);
  const tolti = (tt: TentativoDipl, id: string) => Math.max(0, conta(ora, id) - conta(tt.conti, id));
  const lavori = (tt: TentativoDipl): Lavori => ({ ...tt.lavori, spostati: tt.lavori.spostati + d.scambiDi(tt) });
  const tempo = (tt: TentativoDipl) => (tt.attesa ?? 0) + (tt.ricostr ?? 0);
  const scelta = (tt: TentativoDipl) => d.sceltoDipl === chiaveTentativoDipl(tt);
  // la diplomazia in più della soglia non serve: non conta
  const lista = senzaDoppioni(d.tentativiDipl, (tt) => [tt.attesa ?? 0, tt.ricostr ?? 0, totaleLavori(lavori(tt)), ...tipi.map((id) => tolti(tt, id))], (tt) => tt.conti, scelta);
  // (05/12/2026, utente) ★ = Attesa + Ricostruzione più bassa, poi meno residenze grandi, meno manifatture e
  // meno lavori. (23/12/2026, utente) la ★ sempre in cima, poi per Attesa, Ricostruzione e Lavori
  const criteri = (tt: TentativoDipl) => [tempo(tt), tt.pesantiTolti, tt.mediTolti, tolti(tt, "manif"), totaleLavori(lavori(tt))];
  const migliore = lista.reduce<TentativoDipl | null>((m, tt) => (!m || minore(criteri(tt), criteri(m)) ? tt : m), null);
  const ordine = (tt: TentativoDipl) => [tt === migliore ? 0 : 1, tt.attesa ?? 0, tt.ricostr ?? 0, totaleLavori(lavori(tt)), tt.pesantiTolti, tt.mediTolti, tolti(tt, "manif")];
  const coloreAttesa = semaforo(lista.map((tt) => tt.attesa ?? 0)), coloreRicostr = semaforo(lista.map((tt) => tt.ricostr ?? 0));
  return lista.sort((x, y) => confronta(ordine(x), ordine(y))).map((tt) => ({
    chiave: chiaveTentativoDipl(tt),
    valore: tt.diplomazia,
    ...(d.partenzaDipl ? margine(tt.diplomazia, d.partenzaDipl.soglia, uiLang) : {}),
    cambi: (variazioni(tt, tipi).length ? variazioni(tt, tipi) : variazioni(tt, soloDipl))
      .map((x) => (x.id === "manif" ? cambio("manif", x.n, t("mughalColManif", uiLang) as string, t("mughalColManifTitle", uiLang) as string, manifatture[0]?.fill) : cambio(x.id, x.n))),
    tempoTesto: durata(tt.attesa ?? 0),
    tempoTitolo: t("insColAttesaTitle", uiLang) as string,
    coloreTempo: coloreAttesa(tt.attesa ?? 0),
    ...(tt.ricostr ? { ricostruzione: { testo: durata(tt.ricostr), titolo: t("insRicostruzioneTitle", uiLang) as string, colore: coloreRicostr(tt.ricostr) } } : {}),
    lavori: totaleLavori(lavori(tt)),
    lavoriTitolo: dettaglioLavori(lavori(tt), uiLang),
    migliore: tt === migliore,
    miglioreTitolo: t("mughalDiplMigliore", uiLang) as string,
    scelta: scelta(tt),
    titolo: elenco(tt.conti),
    applica: () => d.applicaDiplomazia(tt),
  }));
}

interface DatiUltima extends Comuni {
  ultima: { soluzioni: SoluzioneUltima[]; soglia: number; scelta: string | null; ora?: Conti } | null;
  applicaUltima: (s: SoluzioneUltima) => void;
}

/** (04/12/2026, utente) Una soluzione per numero di Chahar bagh (il primo dei grandi): qui restano tutte. */
function righeUltima(d: DatiUltima): RigaSoluzione[] {
  const { cfg, uiLang, ultima } = d;
  const opt = cfg.ottimizzatore, um = opt?.diplomazia.ultimaMissione;
  if (!opt || !um || !ultima) return [];
  const { cambio, elenco } = etichette(d);
  const ora = ultima.ora ?? {};
  const tipi = [...new Set([...um.grandi, ...opt.produttori, ...opt.residenze, ...opt.soloDiplomazia])];
  // (08/12/2026, utente) la migliore: meno Attesa, poi meno lavori, poi meno edifici grandi
  const lavori = (s: SoluzioneUltima, l: Lavori): Lavori => ({ ...l, spostati: l.spostati + d.scambiDi(s) });
  // (24/12/2026, utente) non quelle che non si riescono a costruire; il tempo è quello dei due passi, se servono
  const lista = ultima.soluzioni.filter((s) => !s.passi || s.passi.subito || ultima.scelta === s.chiave);
  const tempo = (s: SoluzioneUltima) => (s.passi ? s.passi.totale : s.attesa ?? 0);
  const criteri = (s: SoluzioneUltima) => [tempo(s), s.lavori ? totaleLavori(lavori(s, s.lavori)) : 0, s.primi, s.secondi];
  const arriva = (s: SoluzioneUltima) => s.diplomazia >= ultima.soglia;
  const migliore = lista.filter(arriva).reduce<SoluzioneUltima | null>((m, s) => (!m || minore(criteri(s), criteri(m)) ? s : m), null);
  const colore = semaforo(lista.map(tempo));
  return lista.sort((a, b) => Number(b === migliore) - Number(a === migliore)).map((s) => ({
    chiave: s.chiave,
    valore: s.diplomazia,
    insufficiente: !arriva(s),
    ...margine(s.diplomazia, ultima.soglia, uiLang),
    cambi: tipi.map((id) => ({ id, n: (s.conti[id] ?? 0) - (ora[id] ?? 0) })).filter((x) => x.n).map((x) => cambio(x.id, x.n)),
    coloreTempo: colore(tempo(s)),
    tempoTesto: durata(tempo(s)),
    tempoTitolo: (s.passi ? t("insTempoUltimaTitle", uiLang, durata(tempo(s)), durata(s.passi.attesa)) : t("insColAttesaTitle", uiLang)) as string,
    lavori: s.lavori ? totaleLavori(lavori(s, s.lavori)) : null,
    ...(s.lavori ? { lavoriTitolo: dettaglioLavori(lavori(s, s.lavori), uiLang) } : {}),
    migliore: s === migliore,
    miglioreTitolo: t("insUltimaMigliore", uiLang) as string,
    scelta: ultima.scelta === s.chiave,
    titolo: elenco(s.conti),
    applica: () => d.applicaUltima(s),
  }));
}

export interface DatiRiquadro extends DatiProduzione, DatiDiplomazia, DatiUltima {
  modoOtt: "produzione" | "diplomazia" | "ultima";
  ottimizzando: boolean;
  puoContinuare: boolean;
  puoRiprendereDipl: boolean;
  sogliaDipl: number;
}

/** Titolo, righe e messaggio (al posto delle righe) della ricerca in corso o fatta; null = niente riquadro. */
export interface Riquadro { titolo: string; righe: RigaSoluzione[]; vuoto: string; riprende: string | null; valoreTitolo: string; avviso: string | null }

export function riquadroSoluzioni(p: DatiRiquadro): Riquadro | null {
  const { cfg, modoOtt, ottimizzando, uiLang } = p;
  if (!cfg.ottimizzatore) return null;
  const valuta = cfg.valuta ? t(cfg.valuta.etichetta, uiLang) as string : "";
  if (modoOtt === "ultima") {
    if (!p.ultima || !cfg.ottimizzatore.diplomazia.ultimaMissione) return null;
    const { soglia, soluzioni } = p.ultima;
    return { titolo: t("insUltimaTitolo", uiLang, formatInt(soglia)) as string, righe: righeUltima(p), vuoto: t(soluzioni.length ? "insUltimaNonCostruibile" : "insUltimaNessuna", uiLang) as string, riprende: null, valoreTitolo: t("mughalColDiplTitle", uiLang) as string,
      avviso: !ottimizzando && soluzioni.length > 0 && !soluzioni.some((s) => s.diplomazia >= soglia) ? t("insUltimaSotto", uiLang, formatInt(soglia)) : null };
  }
  if (modoOtt === "diplomazia") {
    if (!ottimizzando && !p.partenzaDipl) return null;
    return { titolo: t("insSoluzioniDipl", uiLang) as string, righe: righeDiplomazia(p), vuoto: t("mughalDiplNessuno", uiLang, formatInt(p.partenzaDipl?.soglia ?? p.sogliaDipl)) as string,
      riprende: p.puoRiprendereDipl ? t("r2PiOttimizzaDipl", uiLang) as string : null, valoreTitolo: t("mughalColDiplTitle", uiLang) as string, avviso: null };
  }
  // (30/11/2026) anche dopo una ricerca senza risultati (partenzaOtt)
  if (!ottimizzando && !p.tentativi.length && !p.partenzaOtt) return null;
  return { titolo: t("insSoluzioniDi", uiLang, valuta) as string, righe: righeProduzione(p), vuoto: p.tentativi.length ? t("mughalTentativiNessunoMeglio", uiLang, valuta) : t("mughalTentativiNessuno", uiLang),
    riprende: p.puoContinuare ? t("r2PiOttimizza", uiLang, valuta) as string : null, valoreTitolo: t("mughalColProduzioneTitle", uiLang, valuta) as string, avviso: null };
}
