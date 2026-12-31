// ─────────────────────────────────────────────────────────────────────────────
//  ui/nastri.tsx — Gruppi del nastro per ogni scheda (FoE Optimizer 2.0)
//
//  `gruppiScheda` costruisce i gruppi di ogni scheda e di ogni catalogo del
//  Database; Planner e Insediamenti aggiungono i loro (`planner.gruppi`,
//  `insediamenti.gruppi`). Disegno e compattazione: Ribbon.tsx.
// ─────────────────────────────────────────────────────────────────────────────

import { AlarmClock, BookOpen, Calculator, Building, Building2, ChevronsUp, Clock4, Coins, Download, Eye, FileUp, Funnel, Info, Landmark, Map as MapIcon, Moon, Package, Scale, Search, Sigma, Smile, Sun, Upload, Users, UsersRound, Wand2, ZapOff, Route, Factory, Swords, TrendingUp, Atom, LifeBuoy, Archive, Bug, PackagePlus, ArrowBigUpDash, ChartColumn, Compass, EyeOff, PencilRuler, Lightbulb, Anchor, FlaskConical, UserCheck, Puzzle, SlidersHorizontal, UserRound, Eraser, Megaphone, type LucideIcon } from "lucide-react";
import { allies_100, iconBuildings, allies_military, allies_science, allies_slot_full, allies_token, allies_train, iconAiuto, iconAutoAge, iconFel, iconFragment, iconFragmentFrom, iconGE, iconImm, iconInventario, iconIQ, iconIQProd, iconLimitati, iconNoRush, iconPop, iconProduzioni, iconRoad, iconSpedizioni, iconBeniOro, iconSword } from "../assets/icons";
import { iconaInsediamento } from "../insediamenti/ui/icone";
import type { IdInsediamento } from "../insediamenti/ids";
import { BloccoFiltri, sogliaEff, type StatoFiltri } from "./FiltriEdifici";
import { BloccoRarita, type StatoAlleati } from "./FiltriAlleati";
import { BloccoGiocatore, type DatiGiocatore } from "./InfoGiocatore";
import { BloccoPesi, type StatoPesi } from "./PesiStatistiche";
import { IconaApre, type RibbonGroup, type RibbonItem } from "./Ribbon";
import type { Scheda } from "./Testata";
import { t, type UiLang } from "../data/ui-strings";
import { LIVELLI_GE } from "../data/geBonus";
import { formatInt } from "../utils/format";
import type { Tema } from "./theme";
import type { FamigliaKit, OrigineKit, RaritaKit } from "./CatalogoKit";
import type { ReactNode } from "react";

export interface ContestoNastri {
  uiLang: UiLang;
  ricerca: string;
  setRicerca: (s: string) => void;
  haCitta: boolean;
  mappa: boolean;
  onMappa: () => void;
  tema: Tema;
  setTema: (t: Tema) => void;
  /** Guida › Informazioni: pannello che si apre e si chiude (non più popup). */
  informazioni: Interruttore;
  /** Guida › Come importare la città: pannello che si apre e si chiude (non più popup). */
  comeImportare: Interruttore;
  /** Guida › Come usare il planner: pannello col video (lo stesso della scheda Planner). */
  comeUsarePlanner: Interruttore;
  /** Guida › Novità: pannello con changelog-it.md / changelog-en.md. */
  novita: Interruttore;
  onEsporta: () => void;
  onRipristina: () => void;
  /** pannello del backup aperto (il pulsante resta acceso) */
  backupAperto: "esporta" | "ripristina" | null;
  /** Filtri delle tabelle edifici (Database). */
  filtri: StatoFiltri;
  /** (26/11/2026) Tabelle alleati › Visualizza: colonne % militari e Produzioni. */
  colonneAlleati: { mil: Interruttore; prod: Interruttore };
  /** Interruttori di Visualizza: attivo = mostrato. */
  vista: Record<"dettaglioProd" | "somme" | "sommaBeni" | "iqProd" | "pop" | "fel" | "sped", Interruttore>;
  /** Opzioni › Pesi statistiche: le spedizioni contano nell'efficienza (altrimenti ⚠️ su Visualizza › Spedizioni). */
  spedNeiPesi: boolean;
  /** "Nascondi / Mostra solo": 0 tutti, 1 nascosti (rosso), 2 solo questi (verde). */
  tri: { stati: Record<VoceTri, 0 | 1 | 2>; gira: (v: VoceTri) => void };
  pesi: StatoPesi;
  /** Solo scheda Città. */
  citta: {
    inventario: Interruttore;
    statistiche: Record<"strade" | "produzione" | "militari" | "era" | "aggiornabili", Interruttore>;
    /** Nascondi: attivo = edifici NASCOSTI. */
  };
  /** Scheda Planner: sorgente (città selezionata o JSON) e gruppi dati dal Planner. */
  planner: {
    sorgente: "citta" | "json";
    haCitta: boolean;
    setSorgente: (s: "citta" | "json") => void;
    jsonNome: string | null;
    onImportaJson: () => void;
    /** Chiude il JSON importato (X sul pulsante col nome del file). */
    onChiudiJson: () => void;
    gruppi: RibbonGroup[];
  };
  /** Scheda Insediamenti: gruppi dati dallo strumento Pirati (Calcolo, Espansioni). */
  insediamenti: { gruppi: RibbonGroup[]; scelto: IdInsediamento; scegli: (s: IdInsediamento) => void;
    /** (28/11/2026) Insediamento attivo nel gioco della città selezionata ("mughals"...), null se nessuno o non si sa. */
    nelGioco: string | null };
  /** Giocatore della città selezionata (null senza città). */
  giocatore: DatiGiocatore | null;
  /** Export CSV degli edifici selezionati (tabelle edifici). */
  esporta: { n: number; onClick: () => void; titolo: string };
  /** Città / Inventario › Opzioni: valori militari ed efficienza con i bonus moltiplicativi dei GE. */
  bonusGe: Interruttore & { disponibile: boolean };
  /** Pannello Debug della scheda (Città o Inventario). */
  debug: Interruttore;
  /** Catalogo del Database. */
  catalogo: "edifici" | "kit" | "alleati" | "ge";
  setCatalogo: (c: "edifici" | "kit" | "alleati" | "ge") => void;
  /** Catalogo › Kit (13/12/2026): filtri per famiglia (aggiornamento/selezione), rarità e origine. */
  kitFiltri: { famiglie: ReadonlySet<FamigliaKit>; rarita: ReadonlySet<RaritaKit>; origine: OrigineKit;
    cambiaFamiglia: (f: FamigliaKit) => void; cambiaRarita: (r: RaritaKit) => void; setOrigine: (o: OrigineKit) => void; azzera: () => void };
  /** Catalogo › Edifici: era dei valori del Database (20/11/2026; di base la più
   *  recente, le altre si scaricano scegliendole). `carica` = file in arrivo. */
  eraDb: { valore: number; ere: Array<{ id: number; nome: string }>; imposta: (id: number) => void; carica: boolean };
  /** Catalogo › Grandi Edifici: livello mostrato (1, 101, 201, 301, 401, 500). */
  livelloGe: { valore: number; imposta: (n: number) => void };
  /** Catalogo › Grandi Edifici: filtro per tier massimo. */
  tierGe: { valore: "tutti" | "copper" | "gold"; imposta: (v: "tutti" | "copper" | "gold") => void };
  alleati: StatoAlleati;
  /** Scheda Alleati: statistiche dei tuoi alleati come a livello 100. */
  livello100: Interruttore;
  /** Scheda Alleati: pannello Potenziale e gettoni valore; Gettoni Valore e
   *  Pergamene di addestramento del magazzino (null = non importati). */
  consigliere: Interruttore & { disponibile: boolean; gettoni: number | null };
  /** Scheda Alleati: pannello Potenziale e Pergamene Eroiche (null = magazzino non importato). */
  pergamene: Interruttore & { n: number | null };
}

type VoceTri = "nonAcc" | "autoAge" | "limitati" | "scadenza" | "iq" | "alleati" | "frammenti" | "daFrammenti" | "strada" | "aiuto" | "immagazzina" | "ge" | "pronti";

interface Interruttore { attivo: boolean; cambia: () => void }

/** Insediamenti del gioco nell'ordine del gioco: [contenuto (insediamenti.json e cartella delle
 *  icone), id del planner (null = non ancora gestito), etichetta]. */
const INSEDIAMENTI_NASTRO: Array<[string, IdInsediamento | null, Parameters<typeof t>[0]]> = [
  ["vikings", "vichinghi", "r2Vikings"], ["japanese", "giappone", "r2Japanese"], ["egyptians", null, "r2Egyptians"],
  ["aztecs", "aztechi", "r2Aztecs"], ["mughals", "mughal", "r2Mughals"], ["polynesia", "polinesia", "r2Polynesia"],
  ["pirates", "pirati", "r2Pirates"],
];

/** Nome del JSON del Planner nel pulsante: un nome di file lungo stringeva tutto il nastro. */
const accorcia = (s: string, max = 28) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** Un filtro del gruppo Filtri è attivo (Kit e Alleati hanno i loro). */
const filtriAttivi = (f: StatoFiltri): boolean => !!f.evento || f.prodSel.size > 0 || f.prodNo.size > 0 || sogliaEff(f.effMin) !== null
  || f.categorie.size > 0 || !!f.extra?.some(x => x.checked) || (f.era?.valore ?? null) !== null || (f.beniEra?.valore ?? null) !== null;

/** Nastro della scheda: i gruppi della scheda e, nelle schede della città
 *  (Città, Inventario, Alleati, Planner sulla città selezionata), in testa il
 *  gruppo "Giocatore" (ui/InfoGiocatore.tsx). */
export function costruisciNastri(scheda: Scheda, c: ContestoNastri): RibbonGroup[] {
  const gruppi = gruppiScheda(scheda, c);
  // Planner: giocatore della città selezionata o (2.0) del file JSON (App sceglie quale)
  const conGiocatore = scheda === "citta" || scheda === "inventario" || scheda === "alleati" || scheda === "planner";
  if (!c.giocatore || !conGiocatore) return gruppi;
  const g = c.giocatore;
  return [{ id: "giocatore", label: t("r2GrpPlayer", c.uiLang) as string, icon: UserRound, priority: 2, rows: [[
    { kind: "custom", id: "giocatore", testo: `${g.nome} ${g.era ?? ""}`, render: (modo, apri, aperto) => <BloccoGiocatore g={g} modo={modo} apri={apri} aperto={aperto} uiLang={c.uiLang} /> },
  ]] }, ...gruppi];
}

function gruppiScheda(scheda: Scheda, c: ContestoNastri): RibbonGroup[] {
  const L = (k: Parameters<typeof t>[0]) => t(k, c.uiLang) as string;
  /** Numero in oro dopo il nome del pulsante, col separatore delle migliaia
   *  (5.924 / 5,924: l'italiano di Intl non separa i numeri di 4 cifre). */
  const migliaia = formatInt;
  const numero = (n: number | null) => (n === null ? {} : { badge: migliaia(n) });
  // (2.0: niente gruppo Importa nelle schede: si importa solo con la
  // bacchetta verde della testata.)
  const campoRicerca: RibbonItem = {
    kind: "custom", id: "ricerca",
    render: (modo, apri, aperto) => modo === "S"
      ? <IconaApre icon={Search} nome={L("r2GrpSearch")} acceso={!!c.ricerca.trim()} apri={apri} aperto={aperto} />
      : (
        <label className="flex h-[22px] items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 text-slate-300 hover:border-slate-600 focus-within:border-sky-500">
          <Search size={13} aria-hidden="true" />
          <input type="search" value={c.ricerca} onInput={(e) => c.setRicerca(e.currentTarget.value)} placeholder={L("r2Search")}
            className="w-24 bg-transparent text-[12px] text-slate-100 outline-none placeholder:text-slate-500" />
        </label>
      ),
  };
  // Il "?" spiega come cercare: gli alleati non hanno la ricerca per id con "\".
  const sonoAlleati = scheda === "alleati" || (scheda === "database" && c.catalogo === "alleati");
  const ricerca: RibbonGroup = { id: "ricerca", label: L("r2GrpSearch"), icon: Search, priority: 2, acceso: !!c.ricerca.trim(),
    help: L(sonoAlleati ? "r2SearchHelpAllies" : "r2SearchHelp"), rows: [[campoRicerca]] };
  const interruttore = (k: keyof ContestoNastri["vista"], icon: LucideIcon, etichetta: Parameters<typeof t>[0], titolo?: Parameters<typeof t>[0], img?: string): RibbonItem => ({
    kind: "button", id: k, icon, ...(img ? { img } : {}), label: L(etichetta), title: titolo ? L(titolo) : undefined,
    active: c.vista[k].attivo, onClick: c.vista[k].cambia,
  });

  const tasto = (id: string, it: Interruttore, icon: LucideIcon, etichetta: Parameters<typeof t>[0], titolo?: Parameters<typeof t>[0], danger?: boolean): RibbonItem => ({
    kind: "button", id, icon, label: L(etichetta), title: titolo ? L(titolo) : undefined, active: it.attivo, onClick: it.cambia, danger,
  });
  const filtri: RibbonGroup = { id: "filtri", label: L("r2GrpFilters"), icon: Funnel, priority: 3, acceso: filtriAttivi(c.filtri), rows: [[
    { kind: "custom", id: "filtri", render: () => <BloccoFiltri s={c.filtri} /> },
  ]] };
  const vistaBase: RibbonItem[] = [
    // (icone del gioco, 24×24: vedi assets/icons.ts)
    interruttore("pop", UsersRound, "r2Pop", undefined, iconPop),
    interruttore("fel", Smile, "r2Fel", undefined, iconFel),
    interruttore("iqProd", Coins, "r2IqProd", "iqProdColumnsTitle", iconIQProd),
    interruttore("dettaglioProd", Package, "r2ProdDetail", "r2ProdDetailTitle", iconProduzioni),
    // Colonne Spedizioni: ⚠️ se in Opzioni le spedizioni non contano nell'efficienza
    { kind: "button", id: "sped", icon: Compass, img: iconSpedizioni, active: c.vista.sped.attivo, onClick: c.vista.sped.cambia,
      label: c.spedNeiPesi ? L("r2Sped") : `${L("r2Sped")} ⚠️`,
      title: c.spedNeiPesi ? L("r2SpedTitle") : `${L("r2SpedTitle")}\n${L("r2SpedNotWeighted")}` },
  ];
  // Alleati: Filtri = tipo (Militari, Scienza) e, nella scheda Alleati,
  // Frammenti; Visualizza = le 5 rarità.
  const a = c.alleati;
  // Nella scheda Alleati l'etichetta riporta quanti ne hai: "Militari (32)".
  const conta = (it: RibbonItem, n: number | undefined): RibbonItem =>
    n === undefined || it.kind !== "button" ? it : { ...it, label: `${it.label} (${migliaia(n)})` };
  const filtriAlleati: RibbonGroup = { id: "filtri-alleati", label: L("r2GrpFilters"), icon: Funnel, priority: 3,
    acceso: !a.militari || !a.scienza || (!!a.frammenti && !a.frammenti.attivo), rows: [[
    // (icone del gioco)
    conta({ ...tasto("militari", { attivo: a.militari, cambia: a.cambiaMilitari }, Swords, "r2AllyTypeMil", "r2AllyMilTitle"), img: allies_military } as RibbonItem, a.conteggi?.militari),
    conta({ ...tasto("scienza", { attivo: a.scienza, cambia: a.cambiaScienza }, FlaskConical, "r2AllyTypeSci", "r2AllySciTitle"), img: allies_science } as RibbonItem, a.conteggi?.scienza),
    ...(a.frammenti ? [conta({ ...tasto("frammenti", a.frammenti, Puzzle, "r2AllyFragments", "r2AllyFragmentsTitle"), img: iconFragment } as RibbonItem, a.conteggi?.frammenti)] : []),
  ]] };
  const vistaAlleati: RibbonGroup = { id: "vista-alleati", label: L("r2GrpViewRarity"), icon: Eye, rows: [[
    { kind: "custom", id: "rarita", render: () => <BloccoRarita rarita={a.rarita} /> },
  ]] };
  // (26/11/2026) Visualizza delle tabelle alleati: colonne % militari e Produzioni
  const colonneAlleati: RibbonGroup = { id: "vista-colonne-alleati", label: L("r2GrpView"), icon: Eye, rows: [[
    { ...tasto("col-mil", c.colonneAlleati.mil, Swords, "r2AllyColMil", "r2AllyColMilTitle"), img: iconSword } as RibbonItem,
    { ...tasto("col-prod", c.colonneAlleati.prod, Package, "r2ProdDetail", "r2ProdDetailTitle"), img: iconProduzioni } as RibbonItem,
  ]] };
  // Scheda Opzioni: pesi statistiche
  const pesi: RibbonGroup = { id: "pesi", label: L("r2GrpWeights"), icon: Scale, priority: 2, rows: [[
    { kind: "custom", id: "pesi", render: () => <BloccoPesi s={c.pesi} /> },
  ]] };
  // Opzioni della tabella (2.0): Somma statistiche; quasi ovunque anche Somma
  // beni (l'Export CSV è in Strumenti).
  const opzioniTabella: RibbonGroup = { id: "opzioni-tabella", label: L("r2GrpTableOptions"), icon: SlidersHorizontal, rows: [[
    interruttore("somme", Sigma, "r2Sums", "r2SumsTitle"),
  ]] };
  // "Somma beni" (18/11/2026): nelle tabelle edifici Beni + BeniP + BeniS; dal 26/11/2026 anche
  // negli alleati (Beni + BeniP). Stessa opzione, condivisa fra tutte le tabelle.
  const opzioniEdifici: RibbonGroup = { ...opzioniTabella, rows: [[...opzioniTabella.rows[0]!,
    interruttore("sommaBeni", Sigma, "r2SumGoods", "r2SumGoodsTitle", iconBeniOro),
  ]] };
  // Export CSV degli edifici selezionati (grigio senza selezione): in Strumenti (18/11/2026, prima in Opzioni).
  const esportaSel: RibbonItem = { kind: "button", id: "esporta", icon: Download, label: c.esporta.n ? `${L("r2Export")} (${migliaia(c.esporta.n)})` : L("r2Export"),
    title: c.esporta.titolo, onClick: c.esporta.onClick, disabled: c.esporta.n === 0 };
  // Database › Tools › Editor (27/11/2026): l'editor della città vuoto, in una nuova scheda
  // (si carica una città con Importa JSON). noopener: non è legato al tool.
  const editorVuoto: RibbonItem = { kind: "button", id: "editor", icon: PencilRuler, label: L("r2Editor"), title: L("r2EditorTitle"),
    onClick: () => window.open("/editor.html", "_blank", "noopener") };
  // Calcolatore dei GE, posti mecenate (pagina a parte come la guida: /ge/ italiano, /gb/ inglese)
  const calcolatoreGe = (etichetta: Parameters<typeof t>[0]): RibbonItem => ({ kind: "button", id: "calcolatore-ge", icon: Calculator, label: L(etichetta), title: L("r2PatronsTitle"),
    onClick: () => window.open(c.uiLang === "it" ? "/ge/?da=app" : "/gb/?da=app", "_blank", "noopener") });
  const calcGe = calcolatoreGe("r2GbCalcShort");
  // Città / Inventario: anche "Bonus GE" (moltiplicativi dei GE nei valori e nell'efficienza)
  const opzioniCitta: RibbonGroup = { ...opzioniEdifici, rows: [[opzioniEdifici.rows[0]![0]!, opzioniEdifici.rows[0]![1]!,
    { kind: "button", id: "bonus-ge", icon: Landmark, img: iconGE, label: L("r2GbBonus"),
      title: L(c.bonusGe.disponibile ? "r2GbBonusTitle" : "r2GbBonusNone"), active: c.bonusGe.attivo && c.bonusGe.disponibile,
      onClick: c.bonusGe.cambia, disabled: !c.bonusGe.disponibile } as RibbonItem,
  ]] };
  // "Nascondi / Mostra solo" (2.0): ogni voce gira su tre stati con un clic:
  // tutti → nascosti (rosso) → solo questi (verde) → tutti.
  // (icone del gioco, 24×24: vedi assets/icons.ts)
  const tri3 = (v: keyof ContestoNastri["tri"]["stati"], icon: LucideIcon, etichetta: Parameters<typeof t>[0], img?: string, spiega?: Parameters<typeof t>[0]): RibbonItem => {
    const stato = c.tri.stati[v];
    return {
      kind: "button", id: `tri-${v}`, icon, img, label: L(etichetta), onClick: () => c.tri.gira(v),
      active: stato !== 0, danger: stato === 1, success: stato === 2,
      // (spiega: cosa sono questi edifici, sotto lo stato del filtro)
      title: `${L(etichetta)}: ${L(stato === 1 ? "r2TriHidden" : stato === 2 ? "r2TriOnly" : "r2TriAll")}${spiega ? `\n${L(spiega)}` : ""}`,
    };
  };
  const nascondiMostra = (extra: RibbonItem[] = []): RibbonGroup => {
    const voci = [
      tri3("nonAcc", ZapOff, "r2NonRush", iconNoRush),
      tri3("autoAge", ChevronsUp, "r2AutoAge", iconAutoAge, "r2AutoAgeTitle"),
      tri3("limitati", Clock4, "r2Limited", iconLimitati),
      tri3("iq", Atom, "r2HideIq", iconIQ),
      tri3("alleati", Users, "r2HideAlly", allies_slot_full),
      tri3("frammenti", Puzzle, "r2CatFragments", iconFragment),
      tri3("daFrammenti", Puzzle, "r2FromFragments", iconFragmentFrom, "r2FromFragmentsTitle"),
      tri3("strada", Route, "r2NeedsRoad", iconRoad),
      ...extra,
    ];
    return { id: "nascondi", label: L("r2GrpHideShow"), icon: EyeOff, acceso: voci.some(v => v.kind === "button" && v.active), rows: [voci] };
  };
  const vista = (extra: RibbonItem[] = []): RibbonGroup => ({ id: "vista", label: L("r2GrpView"), icon: Eye, rows: [[...vistaBase, ...extra]] });

  switch (scheda) {
    case "database": {
      const catalogo: RibbonGroup = { id: "catalogo", label: L("r2GrpCatalog"), icon: Building, priority: 1, rows: [[
        { kind: "button", id: "edifici", icon: Building, img: iconBuildings, label: L("r2Buildings"), active: c.catalogo === "edifici", onClick: () => c.setCatalogo("edifici") },
        { kind: "button", id: "kit", icon: Package, img: iconFragment, label: L("kcCatalogo"), active: c.catalogo === "kit", onClick: () => c.setCatalogo("kit") },
        { kind: "button", id: "alleati", icon: Users, img: allies_100, label: L("r2AlliesCat"), active: c.catalogo === "alleati", onClick: () => c.setCatalogo("alleati") },
        { kind: "button", id: "ge", icon: Landmark, img: iconGE, label: L("r2GreatBuildingsCatShort"), title: L("r2GreatBuildingsCat"), active: c.catalogo === "ge", onClick: () => c.setCatalogo("ge") },
      ]] };
      if (c.catalogo === "kit") {
        // Kit: pulsanti a scelta multipla (famiglia, rarità) e origine a scelta singola
        const k = c.kitFiltri;
        const pill = (attivo: boolean, testo: string, onClick: () => void, key: string) => (
          <button key={key} type="button" aria-pressed={attivo} onClick={onClick}
            className={`px-2 py-0.5 font-bold ${attivo ? "bg-emerald-500/25 text-emerald-200" : "text-slate-400 hover:bg-slate-800"}`}>{testo}</button>
        );
        const riga = (figli: ReactNode[]) => <span className="inline-flex self-start overflow-hidden rounded-md border border-slate-700 text-[12px]" role="group">{figli}</span>;
        const filtriKit: RibbonGroup = { id: "filtri-kit", label: L("r2GrpFilters"), icon: Funnel, priority: 2,
          acceso: k.famiglie.size < 2 || k.rarita.size < 5 || k.origine !== "tutti", help: L("kcFiltriHelp"), rows: [[
          { kind: "custom", id: "famiglia", render: () => riga([
            pill(k.famiglie.has("agg"), L("kcTipoAgg"), () => k.cambiaFamiglia("agg"), "agg"),
            pill(k.famiglie.has("sel"), L("kcTipoSel"), () => k.cambiaFamiglia("sel"), "sel"),
          ]) },
          { kind: "custom", id: "rarita", render: () => riga((["base", "argento", "oro", "platino", "asceso"] as const).map(r =>
            pill(k.rarita.has(r), L(r === "base" ? "kcRaritaBase" : r === "argento" ? "kcRaritaArgento" : r === "oro" ? "kcRaritaOro" : r === "platino" ? "kcRaritaPlatino" : "kcRaritaAsceso"), () => k.cambiaRarita(r), r))) },
        ], [
          { kind: "custom", id: "origine", render: () => riga((["tutti", "edifici", "eventi"] as const).map(o =>
            pill(k.origine === o, L(o === "tutti" ? "kcOrigineTutti" : o === "edifici" ? "kcOrigineEdifici" : "kcOrigineEventi"), () => k.setOrigine(o), o))) },
          { kind: "button", id: "azzera", icon: Eraser, label: L("kcAzzera"), onClick: k.azzera },
        ]] };
        return [catalogo, ricerca, filtriKit];
      }
      if (c.catalogo === "alleati") return [catalogo, ricerca, filtriAlleati, vistaAlleati, colonneAlleati, opzioniEdifici];
      if (c.catalogo === "ge") {
        // Grandi Edifici: livello delle statistiche (solo quelli noti del gioco)
        const livello: RibbonGroup = { id: "livello-ge", label: L("r2GrpGeLevel"), icon: ChevronsUp, priority: 2, help: L("r2GeLevelHelp"), rows: [[
          { kind: "custom", id: "livelli", render: () => (
            <span className="inline-flex self-center overflow-hidden rounded-md border border-slate-700 text-[12px]" role="group">
              {LIVELLI_GE.map(n => (
                <button key={n} type="button" aria-pressed={c.livelloGe.valore === n} onClick={() => c.livelloGe.imposta(n)}
                  className={`px-2 py-1 font-bold ${c.livelloGe.valore === n ? "bg-emerald-500/25 text-emerald-200" : "text-slate-300 hover:bg-slate-800"}`}>
                  {n}
                </button>
              ))}
            </span>
          ) },
        ]] };
        // (niente Filtri: i GE sono pochi e a sé)
        const tier: RibbonGroup = { id: "tier-ge", label: L("r2GrpGeTier"), icon: Landmark, priority: 2, rows: [[
          { kind: "custom", id: "tier", render: () => (
            <span className="inline-flex self-center overflow-hidden rounded-md border border-slate-700 text-[12px]" role="group">
              {(["tutti", "copper", "gold"] as const).map(v => (
                <button key={v} type="button" aria-pressed={c.tierGe.valore === v} onClick={() => c.tierGe.imposta(v)}
                  className={`px-2 py-1 font-bold ${c.tierGe.valore === v
                    ? v === "copper" ? "gb-badge-copper" : v === "gold" ? "bg-amber-500/25 text-amber-200" : "bg-emerald-500/25 text-emerald-200"
                    : "text-slate-300 hover:bg-slate-800"}`}>
                  {L(v === "tutti" ? "r2GeTierAll" : v === "copper" ? "r2GeTierCopper" : "r2GeTierGold")}
                </button>
              ))}
            </span>
          ) },
        ]] };
        // (Visualizza senza "IQ mon/mat": il catalogo dei GE non ha colonne delle Incursioni)
        // (Spedizioni e Produzioni sempre visibili, niente selezione né Export: utente, 06/11)
        return [catalogo, ricerca, livello, tier, { ...vista(), rows: [vistaBase.filter(i => i.id !== "iqProd" && i.id !== "sped" && i.id !== "dettaglioProd")] }, opzioniTabella,
          { id: "strumenti-ge", label: L("r2GrpTools"), icon: Calculator, rows: [[calcolatoreGe("r2Patrons")]] }];
      }
      // Era dei valori del Database (20/11/2026) e ricerca nello stesso gruppo,
      // uno sopra l'altro (richiesta dell'utente: nastro più stretto)
      const eraDb: RibbonGroup = { id: "era-ricerca", label: L("r2GrpDbEraSearch"), icon: Search, priority: 2,
        acceso: !!c.ricerca.trim() || c.eraDb.valore !== c.eraDb.ere[c.eraDb.ere.length - 1]?.id,
        help: `${L("r2DbEraHelp")} ${L("r2SearchHelp")}`, rows: [[
        { kind: "custom", id: "era", render: (modo, apri, aperto) => modo === "S"
          ? <IconaApre icon={Clock4} nome={L("r2GrpDbEra")} acceso={c.eraDb.valore !== c.eraDb.ere[c.eraDb.ere.length - 1]?.id} apri={apri} aperto={aperto} />
          : (
          <span className="relative inline-flex items-center">
            <select value={c.eraDb.valore} onChange={e => c.eraDb.imposta(Number((e.target as HTMLSelectElement).value))}
              title={L("r2DbEraHelp")} aria-label={L("r2GrpDbEra")} data-era-db=""
              className={`h-[22px] w-[8.6rem] rounded-md border px-1 text-[12px] focus:outline-none ${c.eraDb.valore === c.eraDb.ere[c.eraDb.ere.length - 1]?.id ? "border-slate-700 bg-slate-900 text-slate-200" : "border-amber-600 bg-amber-950/40 text-amber-200"}`}>
              {[...c.eraDb.ere].reverse().map(e => <option key={e.id} value={e.id} className="bg-slate-900 text-slate-100">{e.nome}</option>)}
            </select>
            {c.eraDb.carica && <span className="absolute -right-3 text-[11px] text-slate-400">…</span>}
          </span>
        ) },
      ], [campoRicerca]] };
      return [catalogo, eraDb, filtri, vista(), nascondiMostra(), opzioniEdifici,
        { id: "strumenti", label: L("r2GrpTools"), icon: Download, rows: [[esportaSel, editorVuoto, calcGe]] }];
    }
    case "citta": {
      const k = c.citta;
      return [
        ricerca,
        filtri,
        vista([
          { ...tasto("inventario", k.inventario, PackagePlus, "r2PlusInv", "showInventoryInCityTitle"), img: iconInventario } as RibbonItem,
        ]),
        opzioniCitta,
        { id: "statistiche", label: L("r2GrpStats"), icon: ChartColumn, priority: 1, rows: [[
          // Mappa (18/11/2026): prima in Strumenti
          { kind: "button", id: "mappa", icon: MapIcon, label: L("r2Map"), active: c.mappa, onClick: c.onMappa, disabled: !c.haCitta },
          tasto("strade", k.statistiche.strade, Route, "r2StatRoads", "roadEfficiencyTitle"),
          tasto("produzione", k.statistiche.produzione, Factory, "r2StatProd"),
          tasto("militari", k.statistiche.militari, Swords, "r2StatMil"),
          tasto("era", k.statistiche.era, TrendingUp, "r2StatEra", "outdatedSummaryButtonTitle"),
          tasto("aggiornabili", k.statistiche.aggiornabili, ArrowBigUpDash, "r2Upgradable", "r2UpgradableTitle"),
        ]] },
        nascondiMostra([
          tri3("scadenza", AlarmClock, "r2Expiring", undefined, "r2ExpiringTitle"),
          tri3("aiuto", LifeBuoy, "r2HideAid", iconAiuto),
          tri3("immagazzina", Archive, "r2HideStore", iconImm),
          tri3("ge", Landmark, "r2GreatBuildings", iconGE),
        ]),
        // (22/11/2026) tolto il pulsante JSON: l'export JSON resta nel pannello Mappa
        { id: "strumenti", label: L("r2GrpTools"), icon: Download, rows: [[
          esportaSel,
          tasto("debug", c.debug, Bug, "r2Debug"),
          calcGe,
        ]] },
      ];
    }
    case "inventario":
      // ("Pronti": edifici già in inventario; prima la casella "Solo pronti" dei Filtri)
      return [ricerca, filtri, vista(), nascondiMostra([tri3("pronti", Package, "r2Ready", iconInventario, "onlyReadyBuildingsTitle")]), opzioniCitta, { id: "strumenti", label: L("r2GrpTools"), icon: Bug, rows: [[
        esportaSel,
        tasto("debug", c.debug, Bug, "r2Debug"),
        calcGe,
      ]] }];
    case "alleati":
      return [ricerca, filtriAlleati, vistaAlleati, colonneAlleati, opzioniEdifici, { id: "analisi", label: L("r2GrpAnalysis"), icon: ChartColumn, help: L("r2AnalysisHelp"), rows: [[
        { ...tasto("livello100", c.livello100, UserCheck, "r2Level100", "r2Level100Title"), img: allies_100 } as RibbonItem,
        { kind: "button", id: "consigliere", icon: Lightbulb, img: allies_token, label: L("r2Advisor"), ...numero(c.consigliere.gettoni),
          title: L(c.consigliere.disponibile ? "r2AdvisorTitle" : "r2AdvisorNeedWand"),
          active: c.consigliere.attivo && c.consigliere.disponibile, onClick: c.consigliere.cambia, disabled: !c.consigliere.disponibile },
        // Pergamene: per ora solo il conteggio (segnaposto, la funzione arriverà)
        { kind: "button", id: "pergamene", icon: Lightbulb, img: allies_train, label: L("r2Scrolls"), ...numero(c.pergamene.n),
          title: L(c.pergamene.n === null ? "r2AdvisorNeedWand" : "r2ScrollsTitle"),
          active: c.pergamene.attivo && c.pergamene.n !== null, onClick: c.pergamene.cambia, disabled: c.pergamene.n === null },
      ]] }];
    case "insediamenti":
      // Tipo di insediamento: Pirati e Mughal (25/11/2026: stesso planner, configurazione
      // diversa). I gruppi del nastro sono quelli del planner dell'insediamento scelto.
      // (28/11/2026, utente) tutti gli insediamenti del gioco, nell'ordine del gioco; quelli non
      // ancora gestiti grigi e non cliccabili (badge in icons/insediamenti/<contenuto>/badge.png)
      // (28/11/2026) puntino verde sul badge dell'insediamento attivo nel gioco della città selezionata
      return [{ id: "insediamento", label: L("r2GrpSettlement"), icon: Anchor, priority: 1, rows: [[
        ...INSEDIAMENTI_NASTRO.map(([contenuto, id, etichetta]): RibbonItem => {
          const punto = c.insediamenti.nelGioco === contenuto;
          const titolo = [L(etichetta), punto ? L("r2SettlementInGame") : null, id ? null : L("r2SettlementSoon")].filter(Boolean).join(" · ");
          return id
            ? { kind: "button", id, icon: Anchor, img: iconaInsediamento(contenuto, "badge"), imgReale: true, label: L(etichetta), punto, title: titolo,
                active: c.insediamenti.scelto === id, onClick: () => c.insediamenti.scegli(id) }
            : { kind: "button", id: contenuto, icon: Anchor, img: iconaInsediamento(contenuto, "badge"), imgReale: true, label: L(etichetta), punto, title: titolo,
                disabled: true };
        }),
      ]] }, ...c.insediamenti.gruppi];
    case "planner": {
      const p = c.planner;
      return [{ id: "sorgente", label: L("r2GrpSource"), icon: Building2, priority: 4, rows: [[
        { kind: "button", id: "citta", icon: Building2, label: L("r2SelectedCity"), active: p.sorgente === "citta",
          disabled: !p.haCitta, title: p.haCitta ? undefined : L("r2NeedCity"), onClick: () => p.setSorgente("citta") },
        // Con un JSON caricato il pulsante ne mostra il nome anche quando si
        // guarda la città selezionata: un clic ci torna (senza riaprire il file);
        // già sul JSON, un clic ne sceglie un altro. La X solo sul JSON attivo.
        { kind: "button", id: "json", icon: FileUp, label: p.jsonNome ? accorcia(p.jsonNome) : L("r2ImportJson"),
          active: p.sorgente === "json", title: p.jsonNome ? `${p.jsonNome}\n${L("r2PlJsonTitle")}` : L("r2PlJsonTitle"),
          onClick: p.jsonNome && p.sorgente !== "json" ? () => p.setSorgente("json") : p.onImportaJson,
          ...(p.jsonNome && p.sorgente === "json" ? { onClose: p.onChiudiJson, closeTitle: L("r2PlJsonClose") } : {}) },
      ]] }, ...p.gruppi];
    }
    case "opzioni":
      // (27/11/2026: tolto il gruppo Città salvate. Importa da JSON resta nel selettore delle città;
      // le città si eliminano una alla volta dal selettore o tutte con Azzera › Cancella tutto)
      return [{ id: "backup", label: L("r2GrpBackup"), icon: Download, priority: 1, rows: [[
        { kind: "button", id: "esporta", icon: Download, label: L("r2ExportAll"), onClick: c.onEsporta, active: c.backupAperto === "esporta" },
        { kind: "button", id: "ripristina", icon: Upload, label: L("r2Restore"), onClick: c.onRipristina, active: c.backupAperto === "ripristina" },
      ]] }, pesi, { id: "tema", label: L("r2GrpTheme"), icon: Moon, rows: [[
        { kind: "button", id: "scuro", icon: Moon, label: L("r2Dark"), active: c.tema === "dark", onClick: () => c.setTema("dark") },
        { kind: "button", id: "chiaro", icon: Sun, label: L("r2Light"), active: c.tema === "light", onClick: () => c.setTema("light") },
      ]] }, { id: "azzera", label: L("r2GrpReset"), icon: Eraser, rows: [[
        // Svuota TUTTO il localStorage del sito (città, impostazioni, pesi,
        // tema, lingua, qualunque chiave) e ricarica: l'app riparte da zero.
        { kind: "button", id: "azzera", icon: Eraser, label: L("r2ResetAll"), title: L("r2ResetAllTitle"), danger: true,
          onClick: () => {
            if (!window.confirm(L("r2ResetAllConfirm"))) return;
            try { localStorage.clear(); } catch { /* storage non disponibile */ }
            window.location.reload();
          } },
      ]] }];
    case "guida":
      return [
        { id: "impara", label: L("r2GrpLearn"), icon: BookOpen, rows: [[
          { kind: "button", id: "guida", icon: BookOpen, label: L("r2Guide"), onClick: () => window.open(c.uiLang === "it" ? "/guida.html" : "/guide.html", "_blank", "noopener") },
          calcolatoreGe("r2GbCalc"),
          tasto("bacchetta", c.comeImportare, Wand2, "r2ImportHow"),
          tasto("planner", c.comeUsarePlanner, MapIcon, "r2PlannerHow"),
        ]] },
        { id: "info", label: L("r2GrpInfo"), icon: Info, rows: [[
          tasto("novita", c.novita, Megaphone, "r2WhatsNew"),
          tasto("info", c.informazioni, Info, "r2About"),
        ]] },
      ];
  }
}
