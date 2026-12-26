// ─────────────────────────────────────────────────────────────────────────────
//  insediamenti/registro.ts — Configurazione degli insediamenti culturali (25/11/2026, era
//  data/insediamenti.ts fino al 28/11/2026)
//
//  Il planner degli insediamenti (insediamenti/ui/PlannerInsediamento.tsx, nato per i Pirati)
//  serve a tutti gli insediamenti: cambia solo questa configurazione. Il gioco tiene UN
//  insediamento attivo in CityMap.cultural_outpost e la bacchetta lo copia in `pirateOutpost`
//  qualunque sia la civiltà.
//
//  (28/11/2026, passo 4) Qui sta SOLO quello che il gioco non dice: aspetto degli edifici
//  (colori, icone, nomi brevi), categorie della legenda, forma della mappa, ottimizzatori,
//  testi. Misure, popolazione, diplomazia, valuta, nomi completi, ostacoli, municipio ed
//  edifici di partenza vengono dal catalogo del gioco (catalogo.ts, public/data/insediamenti.json
//  scritto dalla pipeline) e si uniscono in configInsediamento(). Un insediamento nuovo =
//  una DefInsediamento qui + i suoi testi in ui-strings.
//
//  Mughal: mappa delle espansioni dallo screenshot del gioco con il perimetro massimo,
//  verificata sull'import (43 blocchi, ogni blocco chiuso ha un ostacolo). Differenza
//  importante dai Pirati: quasi tutti gli edifici chiedono la strada (S_Mughals_Street1, qui
//  "Sentiero" 1×1) e gli edifici della diplomazia fanno catena con l'Ambasciata.
// ─────────────────────────────────────────────────────────────────────────────

import type { UiKey } from "../data/ui-strings";
import { type BuildingType, type Placement, ID_MUNICIPIO, BASE_UNLOCKED_BLOCK_KEYS, ALLOWED_BLOCK_KEYS, BASE_BLOCK_ROWS,
  BASE_BLOCK_COLS } from "./griglia";
import { type EdificioCatalogo, insediamentoCatalogo } from "./catalogo";
import type { ImportaConfig } from "./importa/importaInsediamento";
import type { CatenaDipl } from "./motori/diplomazia";
import type { IdInsediamento } from "./ids";
export type { IdInsediamento } from "./ids";

/** (28/11/2026) Ottimizzatore della diplomazia di un insediamento. Cosa può costruire non sta qui: sono
 *  i `soloDiplomazia` sbloccati che non chiedono la strada, dai più rapidi (useOttimizzatori). */
interface ConfigDiplomazia {
  /** Soglie dei livelli da sbloccare, in ordine. */
  soglie: number[];
  /** Edificio sbloccato da ogni livello (stesso ordine delle soglie): se è sbloccato, quel livello
   *  nel gioco è già stato raggiunto. */
  livelli: string[];
  /** Suggerimento del pulsante Ottimizza diplomazia (le regole con i nomi degli edifici). */
  titolo: UiKey;
  /** Quanto costa togliere una residenza: 1 = media, 2 = pesante (le altre 0, si tolgono
   *  liberamente). Una residenza per peso: sono le colonne della tabella Soluzioni. */
  pesi: Record<string, 1 | 2>;
  /** Catene che partono dall'Ambasciata (definizioni del gioco). */
  catene: CatenaDipl[];
  /** (04/12/2026, utente) Ultima missione dell'insediamento (Mughal: 1500 di diplomazia): pulsante
   *  "Ultima missione", città rasa al suolo e ricostruita con residenze e diplomatici (anche non
   *  sbloccati). `grandi`: [diplomatico, residenza] lunghi da costruire (Mughal: Chahar bagh, Haveli):
   *  una soluzione per ogni numero del primo, col minimo del secondo. */
  ultimaMissione?: { soglia: number; grandi: [string, string] };
}

export interface ConfigInsediamento {
  id: IdInsediamento;
  /** "content" dell'insediamento nel gioco (allowedPlacements): chiave in insediamenti.json e
   *  cartella delle sue icone (assets/icons/insediamenti/<contenuto>/, vedi ui/icone.ts). */
  contenuto: string;
  municipio: BuildingType;
  municipioIniziale: Placement;
  edifici: BuildingType[];
  /** Sezioni della legenda, uguali in ogni insediamento (28/11/2026, utente): residenziali, beni,
   *  "Diplomazia e <valuta>" (producono anche la valuta), "Solo Diplomazia"; dal catalogo, vedi
   *  configInsediamento. `valuta` = etichetta della valuta per il titolo; `icona` = icona del gioco. */
  categorie: Array<{ titolo: UiKey; valuta?: UiKey; ids: string[]; icona: "residenziali" | "beni" | "diplomazia" }>;
  /** Blocchi aperti all'inizio ("riga:colonna") e tutti quelli possibili. */
  baseBlocchi: string[];
  blocchiPermessi: string[];
  baseRighe: number;
  baseColonne: number;
  importa: ImportaConfig;
  /**
   * Valuta dell'insediamento (Pirati: Dobloni, Mughal: Rupie), mostrata accanto ad AREA e POP
   * e come colonna della legenda. `risorsa` è la chiave nelle risorse della città (pacchetto
   * della bacchetta, `resources`) e nei costi degli edifici (CityEntities →
   * requirements.cost.resources); prezzi e produzioni di partenza in `BuildingType.currency`.
   */
  valuta?: { risorsa: string; etichetta: UiKey; titolo: UiKey; iniziale?: number; titoloIniziale?: UiKey };
  /**
   * Sblocchi degli edifici (src/insediamenti/importa/sblocchi.ts): casella nella legenda per ogni
   * edificio con un cityentityId, tranne `partenza` (sbloccati da subito, sempre spuntati) e
   * `senzaCasella` (la strada). `prefisso` riconosce gli advancements di questa civiltà.
   */
  sblocchi?: { prefisso: string; partenza: string[]; senzaCasella: string[] };
  /**
   * Ottimizzatori (src/insediamenti/motori/produzione.ts e diplomazia.ts, generici: tutto quello
   * che è proprio di un insediamento sta qui). Produzione: le residenze (collegamento facoltativo,
   * valuta), gli edifici senza strada e la strada. Tutto il resto con un numero > 0 nella legenda è
   * "fisso" e sempre collegato, tranne `soloDiplomazia`. `produttori` (27/11/2026): edifici che
   * producono valuta consumando popolazione; se sbloccati l'ottimizzatore sceglie quanti metterne,
   * insieme alle residenze.
   */
  ottimizzatore?: {
    /** Strada (assente = insediamento senza strade, Polinesia). */
    residenze: string[]; produttori: string[]; senzaStrada: string[]; strada?: string;
    /** Esclusi dalla disposizione di produzione (contano solo per la diplomazia). */
    soloDiplomazia: string[];
    diplomazia: ConfigDiplomazia;
  };
  /**
   * (30/11/2026, utente) Partenza consigliata: la prima disposizione da fare dopo le missioni
   * iniziali, prima della prima produzione di beni da 5 ore. Solo da guardare (pannello
   * componenti/PartenzaConsigliata.tsx). Posizioni in caselle dall'angolo in alto a sinistra dei
   * blocchi di partenza (come `municipioIniziale`); l'Ambasciata sta in `municipioIniziale`,
   * oppure qui con l'id ID_MUNICIPIO se nella partenza va spostata (Pirati).
   */
  partenzaConsigliata?: Array<{ id: string; row: number; col: number }>;
  /** `inSviluppo`: avviso accanto alla valuta (30/11/2026: una chiave per insediamento; 08/12/2026:
   *  assente = planner completo, niente avviso). */
  testi: { comeImportare: UiKey; visitaPrima: UiKey; helperNonSupportato: UiKey; nessunMunicipio: UiKey; inSviluppo?: UiKey };
}

// ── Definizioni (solo ciò che il gioco non dice) ────────────────────────────

/** Aspetto di un edificio: `id` del planner, `entita` = cityentity_id del gioco (il resto
 *  dal catalogo), nome breve per le caselle della mappa (scelto a mano per lingua). */
interface Aspetto { id: string; entita: string; corto: UiKey; fill: string; stroke: string; icon: string }

/** Configurazione scritta a mano; configInsediamento() ci aggiunge i dati del gioco. */
interface DefInsediamento extends Omit<ConfigInsediamento, "municipio" | "municipioIniziale" | "edifici" | "categorie" | "importa" | "valuta" | "sblocchi"> {
  municipio: Aspetto;
  municipioIniziale: { row: number; col: number };
  edifici: Aspetto[];
  /** Municipio, ostacoli ed entità fuori griglia vengono dal catalogo; qui le altre (la nave). */
  importa: Omit<ImportaConfig, "municipio" | "ostacoli" | "ostacoloVerticale">;
  /** La risorsa è quella prodotta dal municipio (catalogo). */
  valuta?: Omit<NonNullable<ConfigInsediamento["valuta"]>, "risorsa">;
  /** Gli edifici di partenza sono quelli senza tech_id (catalogo). */
  sblocchi?: Omit<NonNullable<ConfigInsediamento["sblocchi"]>, "partenza">;
}

// ── Pirati ──────────────────────────────────────────────────────────────────
const EDIFICI_PIRATI: Aspetto[] = [
  { id: "pescatore", entita: "B_Pirates_CulturalGoodsProduction1", corto: "piratiBuildingPescatoreShort", fill: "#ff69b4", stroke: "#e05ea0", icon: "🐟" },
  { id: "spezie", entita: "B_Pirates_CulturalGoodsProduction2", corto: "piratiBuildingSpezieShort", fill: "#ff69b4", stroke: "#e05ea0", icon: "🧂" },
  { id: "rum", entita: "B_Pirates_CulturalGoodsProduction3", corto: "piratiBuildingRumShort", fill: "#ff69b4", stroke: "#e05ea0", icon: "🥃" },
  { id: "cannoni", entita: "B_Pirates_CulturalGoodsProduction4", corto: "piratiBuildingCannoniShort", fill: "#ff69b4", stroke: "#e05ea0", icon: "💣" },
  // Tre verdi leggermente diversi per i tre edifici residenziali (agosto 2026, su richiesta
  // esplicita): Amaca e Capanno si sono scambiati il verde che avevano prima; Baracca usa un
  // verde più scuro di quello di Capanno.
  { id: "amaca", entita: "R_Pirates_Residential1", corto: "piratiBuildingAmacaShort", fill: "#58d68d", stroke: "#28b463", icon: "🏚️" },
  { id: "capanno", entita: "R_Pirates_Residential2", corto: "piratiBuildingCapannoShort", fill: "#2ecc71", stroke: "#27ae60", icon: "🏚️" },
  { id: "baracca", entita: "R_Pirates_Residential3", corto: "piratiBuildingBaraccaShort", fill: "#239b56", stroke: "#1d8348", icon: "🏚️" },
  // Tutti e quattro i moli (gruppo "Solo Diplomazia") usano lo stesso blu chiaro (agosto 2026,
  // su richiesta esplicita).
  { id: "molo", entita: "J_Pirates_Diplomacy1", corto: "piratiBuildingMoloShort", fill: "#5dade2", stroke: "#3498db", icon: "⛵" },
  { id: "molo_lungo", entita: "J_Pirates_Diplomacy2", corto: "piratiBuildingMoloLungoShort", fill: "#5dade2", stroke: "#3498db", icon: "⛵" },
  { id: "molo_largo", entita: "J_Pirates_Diplomacy3", corto: "piratiBuildingMoloLargoShort", fill: "#5dade2", stroke: "#3498db", icon: "⛵" },
  { id: "grande_molo", entita: "J_Pirates_Diplomacy4", corto: "piratiBuildingGrandeMoloShort", fill: "#5dade2", stroke: "#3498db", icon: "⛵" },
  { id: "imbarcazione", entita: "J_Pirates_Diplomacy5", corto: "piratiBuildingImbarcazioneShort", fill: "#3498db", stroke: "#2980b9", icon: "⛵" },
  { id: "brigantino", entita: "J_Pirates_Diplomacy6", corto: "piratiBuildingBrigantinoShort", fill: "#3498db", stroke: "#2980b9", icon: "⛵" },
  { id: "galeone", entita: "J_Pirates_Diplomacy7", corto: "piratiBuildingGaleoneShort", fill: "#3498db", stroke: "#2980b9", icon: "⛵" },
];

const PIRATI: DefInsediamento = {
  id: "pirati",
  contenuto: "pirates",
  municipio: { id: ID_MUNICIPIO, entita: "H_Pirates_Townhall", corto: "piratiBuildingMunicipioShort", fill: "#ffc107", stroke: "#e0a800", icon: "🏛️" },
  // posizione di default prima di un import (nel gioco il Palazzo si può spostare: l'import la legge)
  municipioIniziale: { row: 0, col: 4 },
  edifici: EDIFICI_PIRATI,
  baseBlocchi: BASE_UNLOCKED_BLOCK_KEYS,
  blocchiPermessi: ALLOWED_BLOCK_KEYS,
  baseRighe: BASE_BLOCK_ROWS,
  baseColonne: BASE_BLOCK_COLS,
  importa: {
    ignorati: ["Y_Pirates_Ship1"],
    baseBlocchi: BASE_UNLOCKED_BLOCK_KEYS,
    ancora: "pirati",
  },
  // (08/12/2026, utente) i Pirati nuovi (live dal 08/12/2026) sono come la Polinesia: nessun edificio
  // chiede la strada, tappe della diplomazia negli advancements. Niente più "Ottimizza strade" (il vecchio Risolvi, tolto il 20/12/2026):
  // Ottimizza dobloni (motore senza strade) e Ottimizza diplomazia, stessi motori della Polinesia
  ottimizzatore: {
    residenze: ["amaca", "capanno", "baracca"], produttori: ["imbarcazione", "brigantino", "galeone"], senzaStrada: [],
    soloDiplomazia: ["molo", "molo_lungo", "molo_largo", "grande_molo", "imbarcazione", "brigantino", "galeone"],
    diplomazia: {
      titolo: "piratiOttimizzaDiplTitle",
      // tappe e sblocchi dagli advancements del gioco (città dell'utente del 08/12/2026); Molo lungo e
      // Molo largo hanno lo stesso tech_id (piers) e si sbloccano insieme a 280
      soglie: [32, 120, 195, 280, 375, 480, 595, 720, 855, 1000],
      livelli: ["imbarcazione", "spezie", "capanno", "molo_lungo", "rum", "brigantino", "cannoni", "baracca", "galeone", "grande_molo"],
      pesi: { capanno: 1, baracca: 2 },
      catene: [],
      // (22/12/2026, utente) ultima missione: 1200 di diplomazia, dopo aver raccolto tutte le risorse;
      // grandi = i due da 5 ore (Galeone diplomatico, Baracca residenza)
      ultimaMissione: { soglia: 1200, grandi: ["galeone", "baracca"] },
    },
  },
  sblocchi: {
    prefisso: "_Pirates_",
    senzaCasella: [],
  },
  // (30/11/2026, utente) partenza consigliata: i 5 blocchi pieni, il Palazzo spostato di 2 a destra
  //   . . . . a a M M M M a a     M Palazzo 4×6, a Amaca 2×2, P Pescatore 3×4
  //   . . . . a a M M M M a a     (il blocco in alto a sinistra non è aperto)
  //   . . . . a a M M M M a a
  //   . . . . a a M M M M a a
  //   P P P P P P M M M M a a
  //   P P P P P P M M M M a a
  //   P P P P P P a a a a a a
  //   P P P P P P a a a a a a
  partenzaConsigliata: [
    { id: ID_MUNICIPIO, row: 0, col: 6 },
    { id: "amaca", row: 0, col: 4 }, { id: "amaca", row: 2, col: 4 }, { id: "amaca", row: 0, col: 10 }, { id: "amaca", row: 2, col: 10 },
    { id: "amaca", row: 4, col: 10 }, { id: "amaca", row: 6, col: 10 }, { id: "amaca", row: 6, col: 6 }, { id: "amaca", row: 6, col: 8 },
    { id: "pescatore", row: 4, col: 0 }, { id: "pescatore", row: 4, col: 3 },
  ],
  // dobloni di partenza: 3.500 (utente, 08/12/2026)
  valuta: { etichetta: "piratiDoubloonsLabel", titolo: "piratiDoubloonsTitle", iniziale: 3500, titoloIniziale: "piratiDoubloonsStartTitle" },
  testi: {
    comeImportare: "piratiImportHowToHintPrefix",
    visitaPrima: "piratiImportVisitOutpostFirst",
    helperNonSupportato: "piratiImportHelperUnsupported",
    nessunMunicipio: "piratiImportNoTownhall",
    // (22/12/2026, utente) planner dei Pirati completo: niente avviso "in sviluppo"
  },
};

// ── Mughal ──────────────────────────────────────────────────────────────────
// Mappa: righe 0..6, colonne 0..6 (blocchi 4×4). Base di 11 blocchi: il rettangolo righe 1-4 ×
// colonne 1-3 SENZA il blocco in alto a destra (1:3), che è la prima espansione (25/11/2026,
// utente con lo screenshot della partenza; il JSON reale aveva 3 espansioni: 1:3, 0:1 e 5:1);
// colonna 0 sempre; a destra la mappa si allarga a gradini.
const RIGHE_MUGHAL: Array<[riga: number, da: number, a: number]> = [
  [0, 0, 4], [1, 0, 5], [2, 0, 6], [3, 0, 6], [4, 0, 6], [5, 0, 5], [6, 0, 4],
];
const BASE_MUGHAL = [1, 2, 3, 4].flatMap(r => [1, 2, 3].map(c => `${r}:${c}`)).filter(k => k !== "1:3");
const PERMESSI_MUGHAL = RIGHE_MUGHAL.flatMap(([r, da, a]) => Array.from({ length: a - da + 1 }, (_, i) => `${r}:${da + i}`));

const VERDE = { fill: "#2ecc71", stroke: "#27ae60" };
const ROSA = { fill: "#ff69b4", stroke: "#e05ea0" };
const BLU = { fill: "#3498db", stroke: "#2980b9" };
const AZZURRO = { fill: "#5dade2", stroke: "#3498db" };

const EDIFICI_MUGHAL: Aspetto[] = [
  { id: "bhavan", entita: "R_Mughals_Residential1", corto: "mughalBuildingBhavanShort", fill: "#58d68d", stroke: "#28b463", icon: "🏠" },
  { id: "shanti", entita: "R_Mughals_Residential2", corto: "mughalBuildingShantiShort", ...VERDE, icon: "🏠" },
  { id: "haveli", entita: "R_Mughals_Residential3", corto: "mughalBuildingHaveliShort", fill: "#239b56", stroke: "#1d8348", icon: "🏠" },
  { id: "risaia", entita: "B_Mughals_CulturalGoodsProduction1", corto: "mughalBuildingRiceShort", ...ROSA, icon: "🌾" },
  { id: "sari", entita: "B_Mughals_CulturalGoodsProduction2", corto: "mughalBuildingSareeShort", ...ROSA, icon: "🧵" },
  { id: "spezie", entita: "B_Mughals_CulturalGoodsProduction3", corto: "mughalBuildingSpiceShort", ...ROSA, icon: "🌶️" },
  { id: "loto", entita: "B_Mughals_CulturalGoodsProduction4", corto: "mughalBuildingLotusShort", ...ROSA, icon: "🪷" },
  { id: "canale", entita: "J_Mughals_Diplomacy1", corto: "mughalBuildingCanalShort", ...AZZURRO, icon: "💧" },
  { id: "vialetto", entita: "J_Mughals_Diplomacy2", corto: "mughalBuildingAlleyShort", ...AZZURRO, icon: "🌳" },
  { id: "chhatri", entita: "J_Mughals_Diplomacy3", corto: "mughalBuildingChhatriShort", ...BLU, icon: "🛕" },
  { id: "baldacchino", entita: "J_Mughals_Diplomacy4", corto: "mughalBuildingBaldachinShort", ...BLU, icon: "🛕" },
  { id: "charbagh", entita: "J_Mughals_Diplomacy5", corto: "mughalBuildingCharbaghShort", ...BLU, icon: "🌺" },
  { id: "sentiero", entita: "S_Mughals_Street1", corto: "mughalBuildingPathShort", fill: "#a8a29e", stroke: "#78716c", icon: "" },
];

const MUGHAL: DefInsediamento = {
  id: "mughal",
  contenuto: "mughals",
  municipio: { id: ID_MUNICIPIO, entita: "H_Mughals_Townhall", corto: "mughalBuildingEmbassyShort", fill: "#ffc107", stroke: "#e0a800", icon: "🏛️" },
  // posizione di partenza nel gioco (screenshot dell'utente): bordo sinistro della base, dalla
  // seconda riga di blocchi (4 celle sotto l'angolo in alto a sinistra)
  municipioIniziale: { row: 4, col: 0 },
  edifici: EDIFICI_MUGHAL,
  baseBlocchi: BASE_MUGHAL,
  blocchiPermessi: PERMESSI_MUGHAL,
  baseRighe: 4,
  baseColonne: 3,
  importa: {
    ignorati: ["Y_Mughals_Ship1"],
    baseBlocchi: BASE_MUGHAL,
    blocchiPermessi: PERMESSI_MUGHAL,
    ancora: "generica",
  },
  // soloDiplomazia: esclusi dalla disposizione di produzione (hanno la loro ottimizzazione); nella
  // legenda niente − / + né casella (25/11/2026, utente)
  // (27/11/2026) Chhatri, Baldacchino e Chahar bagh producono rupie: li dispone l'ottimizzatore
  ottimizzatore: {
    residenze: ["bhavan", "shanti", "haveli"], produttori: ["chhatri", "baldacchino", "charbagh"], senzaStrada: ["canale", "vialetto"], strada: "sentiero",
    soloDiplomazia: ["chhatri", "baldacchino", "charbagh", "canale", "vialetto"],
    diplomazia: {
      // soglie e livelli dall'utente (28/11/2026)
      titolo: "r2PiOttimizzaDiplTitle",
      soglie: [102, 214, 307, 400, 540, 700, 870, 1050, 1260],
      livelli: ["canale", "sari", "shanti", "chhatri", "spezie", "baldacchino", "loto", "charbagh", "haveli"],
      pesi: { shanti: 1, haveli: 2 },
      // ChainStartAbility / ChainLinkAbility "chain_mughals": Canali (3×2) sopra e sotto le colonne
      // 2–4 dell'Ambasciata (6×9), impilati in verticale; Vialetti (2×3) a destra, accanto alle
      // righe 4–6, in fila verso destra
      catene: [
        { id: "canale", r: -2, c: 1, dr: -2, dc: 0, bonus: [10, 20, 30] },
        { id: "canale", r: 9, c: 1, dr: 2, dc: 0, bonus: [10, 20, 30] },
        { id: "vialetto", r: 3, c: 6, dr: 0, dc: 2, bonus: [5, 10, 15, 20, 25] },
      ],
      // (04/12/2026, utente) ultima missione: 1500 di diplomazia; grandi = lunghi da costruire
      ultimaMissione: { soglia: 1500, grandi: ["charbagh", "haveli"] },
    },
  },
  sblocchi: {
    prefisso: "_Mughals_",
    senzaCasella: ["S_Mughals_Street1"],
  },
  // (30/11/2026, utente) partenza consigliata "per il momento": 18 Bhavan, 2 Risaie, 12 Sentieri,
  // l'Ambasciata spostata di 2 a destra (riga 4, colonna 2); il blocco in alto a destra è chiuso
  //   R R R b b . b b . . . .     R Risaia 3×4, b Bhavan 2×2, s Sentiero,
  //   R R R b b s b b . . . .     A Ambasciata 6×9, . libera
  //   R R R b b s b b . . . .
  //   R R R b b s b b . . . .
  //   . s A A A A A A b b b b
  //   b b A A A A A A b b b b
  //   b b A A A A A A s s s .
  //   b b A A A A A A b b b b
  //   b b A A A A A A b b b b
  //   . s A A A A A A b b . .
  //   b b A A A A A A b b b b
  //   b b A A A A A A s s b b
  //   b b A A A A A A . R R R
  //   b b s b b b b s . R R R
  //   . b b b b b b b b R R R
  //   . b b . . . . b b R R R
  partenzaConsigliata: [
    { id: ID_MUNICIPIO, row: 4, col: 2 },
    ...[[0, 3], [2, 3], [0, 6], [2, 6], [4, 8], [4, 10], [5, 0], [7, 0], [10, 0], [12, 0], [7, 8], [7, 10], [9, 8], [10, 10], [13, 3], [13, 5], [14, 1], [14, 7]]
      .map(([row, col]) => ({ id: "bhavan", row: row!, col: col! })),
    { id: "risaia", row: 0, col: 0 }, { id: "risaia", row: 12, col: 9 },
    ...[[1, 5], [2, 5], [3, 5], [4, 1], [6, 8], [6, 9], [6, 10], [9, 1], [11, 8], [11, 9], [13, 2], [13, 7]]
      .map(([row, col]) => ({ id: "sentiero", row: row!, col: col! })),
  ],
  // Rupie: nel gioco solo le strade le costano (200 l'una); il resto si paga in monete e merci
  // senza import si parte dalle rupie con cui comincia l'insediamento (6.200, dato dell'utente)
  valuta: { etichetta: "mughalRupeesLabel", titolo: "mughalRupeesTitle", iniziale: 6200, titoloIniziale: "mughalRupeesStartTitle" },
  testi: {
    comeImportare: "mughalImportHowToHintPrefix",
    visitaPrima: "mughalImportVisitOutpostFirst",
    helperNonSupportato: "mughalImportHelperUnsupported",
    nessunMunicipio: "mughalImportNoTownhall",
    // (08/12/2026, utente) planner dei Mughal completo: niente avviso "in sviluppo"
  },
};

// ── Polinesia ───────────────────────────────────────────────────────────────
// (30/11/2026) Niente strade: nessun edificio va collegato. Mappa di 24 blocchi (utente), ricavata
// dalla cattura del beta: ogni blocco chiuso ha un ostacolo (20, nessuno a cavallo di due blocchi)
// più i 4 aperti all'inizio (2×2, con l'Ambasciata 4×3 nell'angolo in alto a sinistra).
//   colonne 0 1 2 3 4 5
//   riga 0  . . . . o o
//   riga 1  . . . . o o
//   riga 2  . o o A A o
//   riga 3  o o o A A .
//   riga 4  o o o o . .
//   riga 5  o o o o . .
//   riga 6  . o o . . .
// Per ora senza ottimizzatori: gli edifici si dispongono a mano.
const RIGHE_POLINESIA: Array<[riga: number, da: number, a: number]> = [
  [0, 4, 5], [1, 4, 5], [2, 1, 5], [3, 0, 4], [4, 0, 3], [5, 0, 3], [6, 1, 2],
];
const BASE_POLINESIA = ["2:3", "2:4", "3:3", "3:4"];
const PERMESSI_POLINESIA = RIGHE_POLINESIA.flatMap(([r, da, a]) => Array.from({ length: a - da + 1 }, (_, i) => `${r}:${da + i}`));

const EDIFICI_POLINESIA: Aspetto[] = [
  { id: "capanna", entita: "R_Polynesia_Residential1", corto: "polinesiaBuildingHutShort", fill: "#58d68d", stroke: "#28b463", icon: "🛖" },
  { id: "palafitta", entita: "R_Polynesia_Residential2", corto: "polinesiaBuildingPileShort", ...VERDE, icon: "🛖" },
  { id: "famiglia", entita: "R_Polynesia_Residential3", corto: "polinesiaBuildingFamilyShort", fill: "#239b56", stroke: "#1d8348", icon: "🛖" },
  { id: "pesce", entita: "B_Polynesia_CulturalGoodsProduction1", corto: "polinesiaBuildingFishShort", ...ROSA, icon: "🐟" },
  { id: "cocco", entita: "B_Polynesia_CulturalGoodsProduction2", corto: "polinesiaBuildingCoconutShort", ...ROSA, icon: "🥥" },
  { id: "kava", entita: "B_Polynesia_CulturalGoodsProduction3", corto: "polinesiaBuildingKavaShort", ...ROSA, icon: "🌿" },
  { id: "catamarano", entita: "B_Polynesia_CulturalGoodsProduction4", corto: "polinesiaBuildingCatamaranShort", ...ROSA, icon: "🛶" },
  { id: "totem", entita: "J_Polynesia_Diplomacy1", corto: "polinesiaBuildingTotemShort", ...AZZURRO, icon: "🗿" },
  { id: "statua_v", entita: "J_Polynesia_Diplomacy2", corto: "polinesiaBuildingStatueShort", ...AZZURRO, icon: "🎵" },
  { id: "statua_o", entita: "J_Polynesia_Diplomacy3", corto: "polinesiaBuildingStatueShort", ...AZZURRO, icon: "🎵" },
  { id: "natura", entita: "J_Polynesia_Diplomacy4", corto: "polinesiaBuildingNatureShort", ...AZZURRO, icon: "🌴" },
  { id: "danza", entita: "J_Polynesia_Diplomacy5", corto: "polinesiaBuildingDanceShort", ...BLU, icon: "💃" },
  { id: "cucina", entita: "J_Polynesia_Diplomacy6", corto: "polinesiaBuildingCookingShort", ...BLU, icon: "🍲" },
  { id: "magazzino", entita: "J_Polynesia_Diplomacy7", corto: "polinesiaBuildingStorageShort", ...BLU, icon: "🏚️" },
];

const POLINESIA: DefInsediamento = {
  id: "polinesia",
  contenuto: "polynesia",
  municipio: { id: ID_MUNICIPIO, entita: "H_Polynesia_Townhall", corto: "polinesiaBuildingEmbassyShort", fill: "#ffc107", stroke: "#e0a800", icon: "🏛️" },
  // posizione di partenza nel gioco: angolo in alto a sinistra della base (cattura del beta)
  municipioIniziale: { row: 0, col: 0 },
  edifici: EDIFICI_POLINESIA,
  baseBlocchi: BASE_POLINESIA,
  blocchiPermessi: PERMESSI_POLINESIA,
  baseRighe: 2,
  baseColonne: 2,
  importa: {
    ignorati: ["Y_Polynesia_Ship1"],
    baseBlocchi: BASE_POLINESIA,
    blocchiPermessi: PERMESSI_POLINESIA,
    ancora: "generica",
  },
  // (30/11/2026) stessa barra della diplomazia dei Mughal, con le soglie e gli edifici degli
  // advancements del gioco (cattura del beta). Ottimizza diplomazia e Ottimizza conchiglie: come nei
  // Mughal (stessi motori, stesse regole); le conchiglie senza strade (motore in modo senzaStrade)
  ottimizzatore: {
    residenze: ["capanna", "palafitta", "famiglia"], produttori: ["danza", "cucina", "magazzino"], senzaStrada: [],
    soloDiplomazia: ["totem", "statua_v", "statua_o", "natura", "danza", "cucina", "magazzino"],
    diplomazia: {
      titolo: "polinesiaOttimizzaDiplTitle",
      soglie: [30, 120, 195, 280, 375, 480, 595, 720, 855, 1000],
      livelli: ["danza", "cocco", "palafitta", "statua_v", "kava", "cucina", "catamarano", "famiglia", "natura", "magazzino"],
      pesi: { palafitta: 1, famiglia: 2 },
      // nessuna catena dell'Ambasciata nelle definizioni del gioco
      catene: [],
      // (14/12/2026, utente) niente Ultima missione: chiede 1.000 di diplomazia, l'ultima soglia di
      // Ottimizza diplomazia, che resta disponibile anche a livelli tutti sbloccati (stesso risultato
      // con meno lavori: i diplomatici migliori non consumano popolazione)
    },
  },
  sblocchi: {
    prefisso: "_Polynesia_",
    senzaCasella: [],
  },
  // (30/11/2026, utente) la disposizione perfetta di partenza: tutti i 4 blocchi pieni
  //   A A A A c c c c      A Ambasciata 4×3, c Piccola capanna 2×2,
  //   A A A A c c c c      t Totem mascherato, P Pescatore Rahui 3×3
  //   A A A A c c c c
  //   c c c c c c c c
  //   c c c c t t c c
  //   P P P P P P c c
  //   P P P P P P c c
  //   P P P P P P c c
  partenzaConsigliata: [
    { id: "capanna", row: 0, col: 4 }, { id: "capanna", row: 0, col: 6 }, { id: "capanna", row: 2, col: 4 }, { id: "capanna", row: 2, col: 6 },
    { id: "capanna", row: 3, col: 0 }, { id: "capanna", row: 3, col: 2 }, { id: "capanna", row: 4, col: 6 }, { id: "capanna", row: 6, col: 6 },
    { id: "totem", row: 4, col: 4 }, { id: "totem", row: 4, col: 5 },
    { id: "pesce", row: 5, col: 0 }, { id: "pesce", row: 5, col: 3 },
  ],
  // conchiglie di partenza: 5.000 (utente, 30/11/2026); nel gioco nessun edificio le costa
  valuta: { etichetta: "polinesiaShellsLabel", titolo: "polinesiaShellsTitle", iniziale: 5000, titoloIniziale: "polinesiaShellsStartTitle" },
  testi: {
    comeImportare: "polinesiaImportHowToHintPrefix",
    visitaPrima: "polinesiaImportVisitOutpostFirst",
    helperNonSupportato: "mughalImportHelperUnsupported",
    nessunMunicipio: "polinesiaImportNoTownhall",
  },
};

// ── Giappone ────────────────────────────────────────────────────────────────
// (15/12/2026, utente) Come i Mughal: strade (Sentiero decorato, 200 koban), residenze e diplomatici
// che producono koban con la strada, diplomatici senza strada (Lanterna, Portali torii, Giardino Zen).
// Mappa di 24 blocchi: ostacoli della cattura del beta (14 blocchi chiusi, uno con due ostacoli)
// sovrapposti allo screenshot del gioco, che mostra anche 6 blocchi senza ostacolo (3 in alto a
// sinistra, 3 in basso a destra) e un buco (riga 3, colonna 2: erba, niente griglia).
//   colonne 0 1 2 3 4 5
//   riga 0  . o o A B          A Ambasciata 4×3 nell'angolo in alto a sinistra della base
//   riga 1  . . o B B o        B base (2×2 blocchi), o con ostacolo, . senza
//   riga 2    o o o o o
//   riga 3        . o o
//   riga 4        o o .
//   riga 5          . o
// Il Mercante (V_Japanese_Merchant, fuori griglia) serve per comprare le espansioni: ignorato.
// Ultima missione: 10 beni per tipo e 2.000 koban, niente da ottimizzare.
const RIGHE_GIAPPONE: Array<[riga: number, da: number, a: number]> = [
  [0, 0, 4], [1, 0, 5], [2, 1, 5], [3, 3, 5], [4, 3, 5], [5, 4, 5],
];
const BASE_GIAPPONE = ["0:3", "0:4", "1:3", "1:4"];
const PERMESSI_GIAPPONE = RIGHE_GIAPPONE.flatMap(([r, da, a]) => Array.from({ length: a - da + 1 }, (_, i) => `${r}:${da + i}`));

const EDIFICI_GIAPPONE: Aspetto[] = [
  { id: "minka", entita: "R_Japanese_Residential1", corto: "giapponeBuildingMinkaShort", fill: "#58d68d", stroke: "#28b463", icon: "🏠" },
  { id: "shoin", entita: "R_Japanese_Residential2", corto: "giapponeBuildingShoinShort", ...VERDE, icon: "🏠" },
  { id: "shinden", entita: "R_Japanese_Residential3", corto: "giapponeBuildingShindenShort", fill: "#239b56", stroke: "#1d8348", icon: "🏯" },
  { id: "soia", entita: "B_Japanese_CulturalGoodsProduction1", corto: "giapponeBuildingSoyShort", ...ROSA, icon: "🫘" },
  { id: "galleria", entita: "B_Japanese_CulturalGoodsProduction2", corto: "giapponeBuildingGalleryShort", ...ROSA, icon: "🖼️" },
  { id: "armiere", entita: "B_Japanese_CulturalGoodsProduction3", corto: "giapponeBuildingArmorerShort", ...ROSA, icon: "🛡️" },
  { id: "strumenti", entita: "B_Japanese_CulturalGoodsProduction4", corto: "giapponeBuildingInstrumentsShort", ...ROSA, icon: "🪕" },
  { id: "lanterna", entita: "J_Japanese_Diplomacy1", corto: "giapponeBuildingLanternShort", ...AZZURRO, icon: "🏮" },
  { id: "torii_v", entita: "J_Japanese_Diplomacy2", corto: "giapponeBuildingToriiShort", ...AZZURRO, icon: "⛩️" },
  { id: "torii_o", entita: "J_Japanese_Diplomacy3", corto: "giapponeBuildingToriiShort", ...AZZURRO, icon: "⛩️" },
  { id: "zen", entita: "J_Japanese_Diplomacy4", corto: "giapponeBuildingZenShort", ...AZZURRO, icon: "🪨" },
  { id: "santuario", entita: "J_Japanese_Diplomacy5", corto: "giapponeBuildingShrineShort", ...BLU, icon: "🛕" },
  { id: "sala", entita: "J_Japanese_Diplomacy6", corto: "giapponeBuildingTeaShort", ...BLU, icon: "🍵" },
  { id: "dojo", entita: "J_Japanese_Diplomacy7", corto: "giapponeBuildingDojoShort", ...BLU, icon: "🥋" },
  { id: "sentiero", entita: "S_Japanese_Street1", corto: "mughalBuildingPathShort", fill: "#a8a29e", stroke: "#78716c", icon: "" },
];

const GIAPPONE: DefInsediamento = {
  id: "giappone",
  contenuto: "japanese",
  municipio: { id: ID_MUNICIPIO, entita: "H_Japanese_Townhall", corto: "giapponeBuildingEmbassyShort", fill: "#ffc107", stroke: "#e0a800", icon: "🏛️" },
  // posizione di partenza nel gioco: angolo in alto a sinistra della base (cattura del beta)
  municipioIniziale: { row: 0, col: 0 },
  edifici: EDIFICI_GIAPPONE,
  baseBlocchi: BASE_GIAPPONE,
  blocchiPermessi: PERMESSI_GIAPPONE,
  baseRighe: 2,
  baseColonne: 2,
  importa: {
    ignorati: [],
    baseBlocchi: BASE_GIAPPONE,
    blocchiPermessi: PERMESSI_GIAPPONE,
    ancora: "generica",
  },
  // come i Mughal: Santuario, Sala da tè e Dojo producono koban (li dispone l'ottimizzatore);
  // Lanterna, Portali torii e Giardino Zen non chiedono la strada
  ottimizzatore: {
    residenze: ["minka", "shoin", "shinden"], produttori: ["santuario", "sala", "dojo"],
    senzaStrada: ["lanterna", "torii_v", "torii_o", "zen"], strada: "sentiero",
    soloDiplomazia: ["santuario", "sala", "dojo", "lanterna", "torii_v", "torii_o", "zen"],
    diplomazia: {
      titolo: "giapponeOttimizzaDiplTitle",
      // tappe e sblocchi dagli advancements del gioco (cattura del beta del 15/12/2026); il Portale
      // torii sacro (3×1) non è fra le tappe
      soglie: [30, 60, 100, 140, 198, 254, 315, 381, 453, 530],
      livelli: ["santuario", "galleria", "shoin", "torii_v", "armiere", "sala", "strumenti", "shinden", "zen", "dojo"],
      pesi: { shoin: 1, shinden: 2 },
      // nessuna catena dell'Ambasciata nelle definizioni del gioco
      catene: [],
    },
  },
  sblocchi: {
    prefisso: "_Japanese_",
    senzaCasella: ["S_Japanese_Street1"],
  },
  // (15/12/2026, utente con lo screenshot) base 8×8 caselle: Ambasciata spostata a sinistra a metà,
  // 4 Case Minka, 2 Piantagioni di soia, 5 Lanterne e 3 Sentieri; libera la colonna 7 in basso
  partenzaConsigliata: [
    { id: ID_MUNICIPIO, row: 2, col: 0 },
    ...[[0, 0], [0, 3], [5, 2], [6, 0]].map(([row, col]) => ({ id: "minka", row: row!, col: col! })),
    { id: "soia", row: 0, col: 5 }, { id: "soia", row: 4, col: 4 },
    ...[[0, 2], [2, 4], [5, 0], [7, 2], [7, 3]].map(([row, col]) => ({ id: "lanterna", row: row!, col: col! })),
    ...[[1, 2], [3, 4], [5, 1]].map(([row, col]) => ({ id: "sentiero", row: row!, col: col! })),
  ],
  // koban di partenza: 5.500 (utente, 15/12/2026). Nel gioco solo i Sentieri costano koban (200)
  valuta: { etichetta: "giapponeKobanLabel", titolo: "giapponeKobanTitle", iniziale: 5500, titoloIniziale: "giapponeKobanStartTitle" },
  testi: {
    comeImportare: "giapponeImportHowToHintPrefix",
    visitaPrima: "giapponeImportVisitOutpostFirst",
    helperNonSupportato: "mughalImportHelperUnsupported",
    nessunMunicipio: "giapponeImportNoTownhall",
    // (26/12/2026, utente) planner del Giappone completo: niente avviso "in sviluppo"
  },
};

// ── Vichinghi ───────────────────────────────────────────────────────────────
// (22/12/2026, utente) Come il Giappone: strade (Sentiero innevato, 200 monete di rame), residenze e
// diplomatici che producono monete con la strada, diplomatici senza strada (Pietra runica, Totem del
// clan, Vecchio salice). Mappa di 25 blocchi: ostacoli della cattura (live, insediamento appena
// iniziato: 14 blocchi chiusi con un ostacolo ciascuno) sovrapposti allo screenshot del gioco, che
// mostra anche 7 blocchi chiusi senza ostacolo.
//   colonne 0 1 2 3 4
//   riga 0      o o            A Ambasciata 3×4 nell'angolo in alto a sinistra della base
//   riga 1  o . o o o          B base (2×2 blocchi), o con ostacolo, . senza
//   riga 2  . A B . o
//   riga 3  o B B o o
//   riga 4  o o o o .
//   riga 5    . . .
// Niente Ultima missione (utente).
const RIGHE_VICHINGHI: Array<[riga: number, da: number, a: number]> = [
  [0, 2, 3], [1, 0, 4], [2, 0, 4], [3, 0, 4], [4, 0, 4], [5, 1, 3],
];
const BASE_VICHINGHI = ["2:1", "2:2", "3:1", "3:2"];
const PERMESSI_VICHINGHI = RIGHE_VICHINGHI.flatMap(([r, da, a]) => Array.from({ length: a - da + 1 }, (_, i) => `${r}:${da + i}`));

const EDIFICI_VICHINGHI: Aspetto[] = [
  { id: "baracca", entita: "R_Vikings_Residential1", corto: "vichinghiBuildingShackShort", fill: "#58d68d", stroke: "#28b463", icon: "🛖" },
  { id: "capanna", entita: "R_Vikings_Residential2", corto: "vichinghiBuildingHutShort", ...VERDE, icon: "🛖" },
  { id: "casa_clan", entita: "R_Vikings_Residential3", corto: "vichinghiBuildingClanHouseShort", fill: "#239b56", stroke: "#1d8348", icon: "🏠" },
  { id: "asce", entita: "B_Vikings_CulturalGoodsProduction1", corto: "vichinghiBuildingAxesShort", ...ROSA, icon: "🪓" },
  { id: "idromele", entita: "B_Vikings_CulturalGoodsProduction2", corto: "vichinghiBuildingMeadShort", ...ROSA, icon: "🍺" },
  { id: "bestie", entita: "B_Vikings_CulturalGoodsProduction3", corto: "vichinghiBuildingHunterShort", ...ROSA, icon: "🏹" },
  { id: "lana", entita: "B_Vikings_CulturalGoodsProduction4", corto: "vichinghiBuildingWoolShort", ...ROSA, icon: "🐑" },
  { id: "runa", entita: "J_Vikings_Diplomacy1", corto: "vichinghiBuildingRuneShort", ...AZZURRO, icon: "🪨" },
  { id: "totem_clan", entita: "J_Vikings_Diplomacy2", corto: "vichinghiBuildingTotemShort", ...AZZURRO, icon: "🗿" },
  { id: "salice", entita: "J_Vikings_Diplomacy3", corto: "vichinghiBuildingWillowShort", ...AZZURRO, icon: "🌳" },
  { id: "santuario", entita: "J_Vikings_Diplomacy4", corto: "vichinghiBuildingShrineShort", ...BLU, icon: "🛕" },
  { id: "mercato", entita: "J_Vikings_Diplomacy5", corto: "vichinghiBuildingMarketShort", ...BLU, icon: "⚖️" },
  { id: "sala", entita: "J_Vikings_Diplomacy6", corto: "vichinghiBuildingMeadHallShort", ...BLU, icon: "🍻" },
  { id: "sentiero", entita: "S_Vikings_Street1", corto: "mughalBuildingPathShort", fill: "#a8a29e", stroke: "#78716c", icon: "" },
];

const VICHINGHI: DefInsediamento = {
  id: "vichinghi",
  contenuto: "vikings",
  municipio: { id: ID_MUNICIPIO, entita: "H_Vikings_Townhall", corto: "vichinghiBuildingEmbassyShort", fill: "#ffc107", stroke: "#e0a800", icon: "🏛️" },
  // posizione di partenza nel gioco: angolo in alto a sinistra della base (cattura del 22/12/2026)
  municipioIniziale: { row: 0, col: 0 },
  edifici: EDIFICI_VICHINGHI,
  baseBlocchi: BASE_VICHINGHI,
  blocchiPermessi: PERMESSI_VICHINGHI,
  baseRighe: 2,
  baseColonne: 2,
  importa: {
    ignorati: ["Y_Vikings_Ship1"],
    baseBlocchi: BASE_VICHINGHI,
    blocchiPermessi: PERMESSI_VICHINGHI,
    ancora: "generica",
  },
  // Santuario, Mercato e Sala dell'idromele producono monete (li dispone l'ottimizzatore);
  // Pietra runica, Totem del clan e Vecchio salice non chiedono la strada
  ottimizzatore: {
    residenze: ["baracca", "capanna", "casa_clan"], produttori: ["santuario", "mercato", "sala"],
    senzaStrada: ["runa", "totem_clan", "salice"], strada: "sentiero",
    soloDiplomazia: ["santuario", "mercato", "sala", "runa", "totem_clan", "salice"],
    diplomazia: {
      titolo: "vichinghiOttimizzaDiplTitle",
      // tappe e sblocchi dagli advancements del gioco (cattura del 22/12/2026)
      soglie: [55, 120, 195, 280, 375, 480, 595, 720, 855, 1000],
      livelli: ["santuario", "idromele", "capanna", "bestie", "totem_clan", "mercato", "lana", "casa_clan", "salice", "sala"],
      pesi: { capanna: 1, casa_clan: 2 },
      // nessuna catena dell'Ambasciata nelle definizioni del gioco
      catene: [],
    },
  },
  sblocchi: {
    prefisso: "_Vikings_",
    senzaCasella: ["S_Vikings_Street1"],
  },
  // (22/12/2026, utente con lo screenshot) base 8×8 caselle tutta piena: Ambasciata al centro, 6 Baracche,
  // 2 Forgiatori di Asce, 6 Pietre runiche e 4 Sentieri (36 di diplomazia, 6 di popolazione libera)
  partenzaConsigliata: [
    { id: ID_MUNICIPIO, row: 2, col: 2 },
    ...[[0, 0], [0, 3], [3, 0], [3, 6], [6, 0], [6, 2]].map(([row, col]) => ({ id: "baracca", row: row!, col: col! })),
    { id: "asce", row: 0, col: 5 }, { id: "asce", row: 5, col: 5 },
    ...[[0, 2], [2, 0], [2, 1], [4, 5], [5, 0], [7, 4]].map(([row, col]) => ({ id: "runa", row: row!, col: col! })),
    ...[[1, 2], [3, 5], [5, 1], [6, 4]].map(([row, col]) => ({ id: "sentiero", row: row!, col: col! })),
  ],
  // monete di partenza: 6.400 (utente, 22/12/2026). Nel gioco solo i Sentieri costano monete di rame (200)
  valuta: { etichetta: "vichinghiCoinsLabel", titolo: "vichinghiCoinsTitle", iniziale: 6400, titoloIniziale: "vichinghiCoinsStartTitle" },
  testi: {
    comeImportare: "vichinghiImportHowToHintPrefix",
    visitaPrima: "vichinghiImportVisitOutpostFirst",
    helperNonSupportato: "mughalImportHelperUnsupported",
    nessunMunicipio: "vichinghiImportNoTownhall",
    inSviluppo: "insediamentoInSviluppoVichinghi",
  },
};

// ── Aztechi ─────────────────────────────────────────────────────────────────
// (26/12/2026, utente) Come i Vichinghi: strade (Percorso semplice, 200 di cacao), residenze e diplomatici
// che producono cacao con la strada, diplomatici senza strada (Scultura celebrativa, le due Statue, Pietra
// del sole). Mappa di 30 blocchi: ostacoli della cattura (beta, insediamento appena iniziato) sovrapposti
// allo screenshot del gioco; tutti i 24 blocchi chiusi hanno un ostacolo.
//   colonne 0 1 2 3 4 5
//   riga 0    o A B o o        A Ambasciata 5×5 nell'angolo in alto a sinistra della base
//   riga 1  o o B B o o        B base (2×3 blocchi), o con ostacolo
//   riga 2  o o B B o o
//   riga 3  o o o o o o
//   riga 4    o o o o o
//   riga 5        o o
// Ultima missione: 3.000 di cacao e 20 beni per tipo, niente diplomazia (utente): niente pulsante.
const RIGHE_AZTECHI: Array<[riga: number, da: number, a: number]> = [
  [0, 1, 5], [1, 0, 5], [2, 0, 5], [3, 0, 5], [4, 1, 5], [5, 3, 4],
];
const BASE_AZTECHI = ["0:2", "0:3", "1:2", "1:3", "2:2", "2:3"];
const PERMESSI_AZTECHI = RIGHE_AZTECHI.flatMap(([r, da, a]) => Array.from({ length: a - da + 1 }, (_, i) => `${r}:${da + i}`));

const EDIFICI_AZTECHI: Aspetto[] = [
  { id: "capanna", entita: "R_Aztecs_Residential1", corto: "aztechiBuildingHutShort", fill: "#58d68d", stroke: "#28b463", icon: "🛖" },
  { id: "residenza", entita: "R_Aztecs_Residential2", corto: "aztechiBuildingResidenceShort", ...VERDE, icon: "🏠" },
  { id: "palazzo", entita: "R_Aztecs_Residential3", corto: "aztechiBuildingPalaceShort", fill: "#239b56", stroke: "#1d8348", icon: "🏯" },
  { id: "ortaggi", entita: "B_Aztecs_CulturalGoodsProduction1", corto: "aztechiBuildingVegetablesShort", ...ROSA, icon: "🥬" },
  { id: "quetzal", entita: "B_Aztecs_CulturalGoodsProduction2", corto: "aztechiBuildingQuetzalShort", ...ROSA, icon: "🦜" },
  { id: "mais", entita: "B_Aztecs_CulturalGoodsProduction3", corto: "aztechiBuildingMaizeShort", ...ROSA, icon: "🌽" },
  { id: "pietre", entita: "B_Aztecs_CulturalGoodsProduction4", corto: "aztechiBuildingCarverShort", ...ROSA, icon: "🗿" },
  { id: "scultura", entita: "J_Aztecs_Diplomacy1", corto: "aztechiBuildingSculptureShort", ...AZZURRO, icon: "🪨" },
  { id: "statua_o", entita: "J_Aztecs_Diplomacy2", corto: "aztechiBuildingStatueShort", ...AZZURRO, icon: "🗽" },
  { id: "statua_v", entita: "J_Aztecs_Diplomacy3", corto: "aztechiBuildingStatueShort", ...AZZURRO, icon: "🗽" },
  { id: "sole", entita: "J_Aztecs_Diplomacy4", corto: "aztechiBuildingSunStoneShort", ...AZZURRO, icon: "🌞" },
  { id: "santuario", entita: "J_Aztecs_Diplomacy5", corto: "aztechiBuildingShrineShort", ...BLU, icon: "🕯️" },
  { id: "texcotzingo", entita: "J_Aztecs_Diplomacy6", corto: "aztechiBuildingTexcotzingoShort", ...BLU, icon: "⛲" },
  { id: "tempio", entita: "J_Aztecs_Diplomacy7", corto: "aztechiBuildingTempleShort", ...BLU, icon: "🛕" },
  { id: "percorso", entita: "S_Aztecs_Street1", corto: "mughalBuildingPathShort", fill: "#a8a29e", stroke: "#78716c", icon: "" },
];

const AZTECHI: DefInsediamento = {
  id: "aztechi",
  contenuto: "aztecs",
  municipio: { id: ID_MUNICIPIO, entita: "H_Aztecs_Townhall", corto: "aztechiBuildingEmbassyShort", fill: "#ffc107", stroke: "#e0a800", icon: "🏛️" },
  // posizione di partenza nel gioco: angolo in alto a sinistra della base (cattura del 26/12/2026)
  municipioIniziale: { row: 0, col: 0 },
  edifici: EDIFICI_AZTECHI,
  baseBlocchi: BASE_AZTECHI,
  blocchiPermessi: PERMESSI_AZTECHI,
  baseRighe: 3,
  baseColonne: 2,
  importa: {
    ignorati: ["Y_Aztecs_Ship1"],
    baseBlocchi: BASE_AZTECHI,
    blocchiPermessi: PERMESSI_AZTECHI,
    ancora: "generica",
  },
  // Santuario semplice, Texcotzingo e Tempio maggiore producono cacao (li dispone l'ottimizzatore);
  // Scultura, Statue e Pietra del sole non chiedono la strada
  ottimizzatore: {
    residenze: ["capanna", "residenza", "palazzo"], produttori: ["santuario", "texcotzingo", "tempio"],
    senzaStrada: ["scultura", "statua_o", "statua_v", "sole"], strada: "percorso",
    soloDiplomazia: ["santuario", "texcotzingo", "tempio", "scultura", "statua_o", "statua_v", "sole"],
    diplomazia: {
      titolo: "aztechiOttimizzaDiplTitle",
      // tappe e sblocchi dagli advancements del gioco (cattura del 26/12/2026); a 375 anche statua_v (stesso tech)
      soglie: [55, 120, 195, 280, 375, 480, 595, 720, 855, 1000],
      livelli: ["santuario", "quetzal", "residenza", "mais", "statua_o", "texcotzingo", "pietre", "palazzo", "sole", "tempio"],
      pesi: { residenza: 1, palazzo: 2 },
      // nessuna catena dell'Ambasciata nelle definizioni del gioco
      catene: [],
    },
  },
  sblocchi: {
    prefisso: "_Aztecs_",
    senzaCasella: ["S_Aztecs_Street1"],
  },
  // (26/12/2026, utente) dallo screenshot: riempie i blocchi di partenza e arriva ai 55 di diplomazia del primo sblocco
  partenzaConsigliata: [
    { id: ID_MUNICIPIO, row: 4, col: 0 },
    ...[[1, 3], [4, 6], [6, 5], [8, 6], [9, 2], [9, 4], [10, 0]].map(([row, col]) => ({ id: "capanna", row: row!, col: col! })),
    { id: "ortaggi", row: 0, col: 0 }, { id: "ortaggi", row: 0, col: 5 },
    ...[[0, 3], [0, 4], [7, 7], [10, 6], [10, 7], [11, 2], [11, 3], [11, 4], [11, 5], [11, 6], [11, 7]].map(([row, col]) => ({ id: "scultura", row: row!, col: col! })),
    ...[[3, 3], [4, 5], [8, 5], [9, 1]].map(([row, col]) => ({ id: "percorso", row: row!, col: col! })),
  ],
  // cacao di partenza: 5.000 (utente e cattura). Nel gioco solo i Percorsi semplici costano cacao (200)
  valuta: { etichetta: "aztechiCocoaLabel", titolo: "aztechiCocoaTitle", iniziale: 5000, titoloIniziale: "aztechiCocoaStartTitle" },
  testi: {
    comeImportare: "aztechiImportHowToHintPrefix",
    visitaPrima: "aztechiImportVisitOutpostFirst",
    helperNonSupportato: "mughalImportHelperUnsupported",
    nessunMunicipio: "aztechiImportNoTownhall",
    inSviluppo: "insediamentoInSviluppoAztechi",
  },
};

const DEFINIZIONI: Record<IdInsediamento, DefInsediamento> = { pirati: PIRATI, mughal: MUGHAL, polinesia: POLINESIA, giappone: GIAPPONE, vichinghi: VICHINGHI, aztechi: AZTECHI };

// ── Unione con il catalogo del gioco ────────────────────────────────────────

/** Edificio del planner: aspetto della definizione + dati del gioco. Il municipio non ha
 *  popolazione né valuta (la sua produzione non dipende dalla disposizione). */
function edificio(a: Aspetto, e: EdificioCatalogo | undefined, valuta: string | null, municipio: boolean): BuildingType {
  if (!e) throw new Error(`insediamenti.json: manca ${a.entita}`);
  const b: BuildingType = {
    id: a.id, nome: e.nome, shortNameKey: a.corto, width: e.w, height: e.h, fill: a.fill, stroke: a.stroke, icon: a.icon,
    count: municipio ? 1 : 0, pop: municipio ? 0 : e.pop ?? 0, cityentityId: a.entita,
  };
  if (municipio) return b;
  if (e.dipl) b.diplomacy = e.dipl;
  if (e.tempo) b.tempo = e.tempo;
  if (e.strada) b.chiedeStrada = true;
  const costo = valuta ? e.costo?.[valuta] : undefined;
  // produzioni di valuta senza costo (residenze, diplomazia che produce); i beni costano valuta
  const prod = valuta ? (e.prod ?? []).flatMap((q): Array<[number, number]> => (!q.in && q.out[valuta] ? [[q.out[valuta], q.t]] : [])) : [];
  if (costo || prod.length) b.currency = { ...(costo ? { cost: costo } : {}), ...(prod.length ? { prod } : {}) };
  return b;
}

const configurazioni = new Map<IdInsediamento, ConfigInsediamento>();

/** Configurazione completa di un insediamento (stesso oggetto a ogni chiamata). Il catalogo
 *  dev'essere già caricato (catalogo.caricaCatalogo, fatto da prepara() del planner). */
export function configInsediamento(id: IdInsediamento): ConfigInsediamento {
  const pronta = configurazioni.get(id);
  if (pronta) return pronta;
  const { municipio: aMun, municipioIniziale: posMun, edifici: aspetti, importa, valuta: v, sblocchi: s, ...resto } = DEFINIZIONI[id];
  const { contenuto } = resto;
  const cat = insediamentoCatalogo(contenuto);
  const perId = new Map(cat.edifici.map((e) => [e.id, e]));
  const mun = cat.edifici.find((e) => e.tipo === "main_building");
  if (!mun || mun.id !== aMun.entita) throw new Error(`insediamenti.json: municipio di ${contenuto} diverso da ${aMun.entita}`);
  const municipio = edificio(aMun, mun, cat.valuta, true);
  const ostacoli = cat.edifici.filter((e) => e.tipo === "impediment");
  const verticale = ostacoli.find((e) => e.w === 1 && e.h === 2);
  if (!verticale) throw new Error(`insediamenti.json: ${contenuto} senza ostacolo 1×2`);
  const edifici = aspetti.map((a) => edificio(a, perId.get(a.entita), cat.valuta, false));
  // sezioni della legenda dal tipo del gioco, nell'ordine delle definizioni (la strada non ha sezione)
  const di = (tipo: string, prod?: boolean) => edifici.filter((b, i) => perId.get(aspetti[i]!.entita)?.tipo === tipo
    && (prod === undefined || !!b.currency?.prod?.length === prod)).map((b) => b.id);
  const categorie: ConfigInsediamento["categorie"] = [
    { titolo: "insCatResidenziali", ids: di("residential"), icona: "residenziali" },
    { titolo: "insCatBeni", ids: di("cultural_goods_production"), icona: "beni" },
    { titolo: "insCatDiplValuta", ...(v ? { valuta: v.etichetta } : {}), ids: di("diplomacy", true), icona: "diplomazia" },
    { titolo: "insCatSoloDipl", ids: di("diplomacy", false), icona: "diplomazia" },
  ];
  const cfg: ConfigInsediamento = {
    ...resto,
    municipio,
    municipioIniziale: { buildingId: ID_MUNICIPIO, row: posMun.row, col: posMun.col, w: municipio.width, h: municipio.height },
    edifici,
    categorie: categorie.filter((c) => c.ids.length),
    importa: {
      ...importa,
      municipio: mun.id,
      ostacoli: ostacoli.map((e) => e.id),
      ostacoloVerticale: verticale.id,
      ignorati: [...cat.edifici.filter((e) => e.tipo === "off_grid").map((e) => e.id), ...importa.ignorati],
    },
    ...(v && cat.valuta ? { valuta: { risorsa: cat.valuta, ...v } } : {}),
    ...(s ? { sblocchi: { ...s, partenza: aspetti.filter((a) => !perId.get(a.entita)?.tech).map((a) => a.entita) } } : {}),
  };
  configurazioni.set(id, cfg);
  return cfg;
}
