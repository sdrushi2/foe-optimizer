// Ottimizzatori dell'insediamento (rupie e diplomazia): stato, worker, pausa e ripresa, soluzioni (28/11/2026, tolto da PlannerInsediamento.tsx)
import LavoratoreDiplomazia from "../../motori/lavoratoreDiplomazia?worker&inline";
import { type Baseline, type EditMode, type BuildingType, type Placement, cellKey, storageCell } from "../../griglia";
import { accoppiaOstacoli, confrontaDisposizioni } from "../ConfrontoMappe";
import { ID_MUNICIPIO, nonCollegati, valutaOraDi } from "../../disposizione";
import LavoratoreProduzione from "../../motori/lavoratoreProduzione?worker&inline";
import LavoratoreUltima from "../../motori/lavoratoreUltima?worker&inline";
import { type RichiestaUltima, type SoluzioneUltima, type TipoUltima, unisciUltima } from "../../motori/ultimaMissione";
import type { CittaUltima } from "../../motori/lavoratoreUltima";
import { type Passi, SUBITO, calcolaPassi, conProduzioneVera, inUnPasso } from "../../passi";
import type { ConfigInsediamento } from "../../registro";
import { type Dispatch, type SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t, type UiLang } from "../../../data/ui-strings";
import { formatInt } from "../../../utils/format";
import { type RichiestaDiplomazia, type TentativoDipl, type TipoDipl, chiaveTentativoDipl, lavoriTra, posizioniAmbasciataDipl, unisciDiplomazia } from "../../motori/diplomazia";
import { type RichiestaOttimizzatore, type Tentativo, type TipoOttimizzatore, posizioniAmbasciata, unisciTentativi } from "../../motori/produzione";

/** (28/11/2026) Interruttore "Blocca l'Ambasciata" degli ottimizzatori, salvato al contrario:
 *  "1" = si può spostare (sbloccata). Di base bloccata. */
const CHIAVE_SPOSTA_AMBASCIATA = "foe2_mughal_sposta_ambasciata";

/** (04/12/2026) Ultima missione: durata della ricerca (passate sempre più approfondite; Pausa la ferma
 *  prima, le soluzioni trovate restano). */
const DURATA_ULTIMA_MS = 20000;
/** (20/12/2026) Worker al massimo: uno per core meno uno (per l'interfaccia), fino a 8 (come M&M). */
const maxLavoratori = () => Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));

/** Disposizione da cui parte un ottimizzatore. */
interface MappaPartenza { placements: Placement[]; buildings: BuildingType[] }

export interface DipendenzeOttimizzatori {
  cfg: ConfigInsediamento;
  sbloccato: (cityentityId: string | undefined) => boolean;
  /** (30/11/2026) Edificio escluso dagli ottimizzatori (casella della legenda tolta). */
  escluso: (cityentityId: string | undefined) => boolean;
  /** (07/12/2026, utente) Lucchetto della legenda: le copie in città non si tolgono. */
  tenuto: (cityentityId: string | undefined) => boolean;
  buildings: BuildingType[];
  gridRows: number;
  gridCols: number;
  gridMask: boolean[][];
  obstacles: Set<string>;
  MUNICIPIO: BuildingType;
  baseline: Baseline;
  /** Gli edifici della mappa del gioco (`baseline.placements`) nelle coordinate di quella di adesso: con altre
   *  espansioni a sinistra o in alto l'angolo si sposta. */
  gioco: Placement[];
  placements: Placement[];
  saldoValuta: number | null;
  costiValuta: Record<string, number>;
  editMode: EditMode;
  scollegati: Set<Placement>;
  setBuildings: Dispatch<SetStateAction<BuildingType[]>>;
  setPlacements: Dispatch<SetStateAction<Placement[]>>;
  setObstacles: Dispatch<SetStateAction<Set<string>>>;
  totalDiplomazia: number;
  hasImportedCity: boolean;
  /** (30/11/2026) Messaggio breve sotto le pillole (lo stesso dell'import). */
  setImportMessage: Dispatch<SetStateAction<{ kind: "success" | "error"; text: string } | null>>;
  uiLang: UiLang;
}

/**
 * (30/11/2026, utente) Diplomazia massima che si può raggiungere, per eccesso: tutte le caselle
 * libere (meno Ambasciata e strade, che restano) piene dell'edificio costruibile più denso, più tutta
 * la diplomazia degli edifici che ci sono e non si costruiscono, più tutti i bonus delle catene.
 * Sotto la soglia la ricerca girerebbe all'infinito senza trovare niente.
 */
function diplomaziaMassima(req: RichiestaDiplomazia): number {
  let celle = -req.ambasciata.w * req.ambasciata.h - req.strade;
  for (const x of req.libere) celle += x ? 1 : 0;
  const densita = Math.max(0, ...req.costruibili.map((t) => t.dipl / (t.w * t.h)));
  const costruibili = new Set(req.costruibili.map((t) => t.id));
  const esistenti = (req.ora ?? []).reduce((s, p) => s + (costruibili.has(p.id) ? 0 : Math.max(0, p.dipl)), 0);
  const catene = req.catene.reduce((s, c) => s + c.bonus.reduce((a, b) => a + b, 0), 0);
  return Math.floor(Math.max(0, celle) * densita) + esistenti + catene;
}

export function useOttimizzatori({ cfg, sbloccato, escluso, tenuto, buildings, gridRows, gridCols, gridMask, obstacles, MUNICIPIO, baseline, gioco, placements, saldoValuta, costiValuta, editMode, scollegati, setBuildings, setPlacements, setObstacles, totalDiplomazia, hasImportedCity, setImportMessage, uiLang }: DipendenzeOttimizzatori) {
  // (25/11/2026) ottimizzatore della disposizione (solo se cfg.ottimizzatore): tentativi, uno
  // per numero di strade; quello mostrato sulla mappa; ricerca in corso e secondi passati
  const [tentativi, setTentativi] = useState<Tentativo[]>([]);
  const [tentativoScelto, setTentativoScelto] = useState<number | null>(null);
  /** (23/12/2026, utente) "Togli un ostacolo": lo strumento vinto nelle missioni. Si usa una volta sola:
   *  si spegne quando la città letta ha meno ostacoli di prima (Reset e ponte rifanno l'import, e
   *  spegnerla ogni volta la renderebbe inutile). */
  const [togliOstacolo, setTogliOstacolo] = useState(false);
  const ostacoliLettiRef = useRef(baseline.obstacles.size);
  useEffect(() => {
    if (baseline.obstacles.size < ostacoliLettiRef.current) setTogliOstacolo(false);
    ostacoliLettiRef.current = baseline.obstacles.size;
  }, [baseline]);
  /** Gli ostacoli prima di mostrare una soluzione che ne toglie uno (`mostrati` = senza quello): le ricerche
   *  e le altre soluzioni partono sempre da `veri`. */
  const [ostacoliSoluzione, setOstacoliSoluzione] = useState<{ veri: Set<string>; mostrati: Set<string> } | null>(null);
  const ostacoliVeri = ostacoliSoluzione?.mostrati === obstacles ? ostacoliSoluzione.veri : obstacles;
  const chiaveCasella = (q: { row: number; col: number }) => cellKey(storageCell(q.row, q.col));
  const pezziOstacolo = useMemo(() => {
    const ruoli = accoppiaOstacoli(gridRows, gridCols, (r, col) => !!gridMask[r]?.[col] && ostacoliVeri.has(cellKey(storageCell(r, col))));
    return [...ruoli].flatMap(([k, ruolo]) => {
      if (ruolo === "coda") return [];
      const [row, col] = k.split(",").map(Number) as [number, number];
      return [[{ row, col }, ...(ruolo === "destra" ? [{ row, col: col + 1 }] : ruolo === "sotto" ? [{ row: row + 1, col }] : [])]];
    });
  }, [gridRows, gridCols, gridMask, ostacoliVeri]);
  /** I passi della soluzione mostrata: valgono finché sulla mappa c'è proprio lei (`finale`). */
  const [passiScelti, setPassiScelti] = useState<{ finale: Placement[]; passi: Passi | null } | null>(null);
  const [ottimizzando, setOttimizzando] = useState(false);
  const [secondiOtt, setSecondiOtt] = useState(0);
  const [partenzaOtt, setPartenzaOtt] = useState<{ strade: number; collegate: number; valutaOra: number; perTipo: Record<string, number>; confrontabile: boolean; posizioni: Array<{ id: string; row: number; col: number }> } | null>(null);
  // ultima ricerca lanciata (richiesta e firma): in pausa Ottimizza rupie la riprende se la firma
  // della richiesta di adesso è la stessa
  const ultimaRichiestaRef = useRef<{ req: RichiestaOttimizzatore; firma: string } | null>(null);
  const lavoratoriRef = useRef<Worker[]>([]);
  // (28/11/2026) Ottimizzatore della diplomazia (Mughal): soglia scelta a mano (null = quella del
  // prossimo livello da sbloccare, vedi sogliaDipl), quale dei due ottimizzatori sta girando o ha
  // riempito il riquadro Soluzioni, le sue soluzioni e la partenza (la mappa quando si è premuto
  // il pulsante)
  const [sogliaScelta, setSogliaScelta] = useState<number | null>(null);
  const [modoOtt, setModoOtt] = useState<"produzione" | "diplomazia" | "ultima">("produzione");
  /** (04/12/2026, utente) "Ultima missione": città rasa al suolo; le soluzioni (una per numero di
   *  Chahar bagh), la soglia e quella mostrata sulla mappa (numero di primi grandi). */
  const [ultima, setUltima] = useState<{ soluzioni: SoluzioneUltima[]; soglia: number; scelta: string | null; ora?: Record<string, number> } | null>(null);
  // (28/11/2026, utente) spostare l'Ambasciata nel gioco è lungo e complesso: di base gli
  // ottimizzatori la lasciano dov'è; acceso, la possono spostare (salvato)
  const [spostaAmbasciata, setSpostaAmbasciata] = useState<boolean>(() => {
    try { return localStorage.getItem(CHIAVE_SPOSTA_AMBASCIATA) === "1"; } catch { return false; }
  });
  // (28/11/2026, utente) senza un insediamento importato (configurazione vuota di partenza)
  // l'Ambasciata si sposta liberamente: il blocco vale solo per quella vera del gioco. Regola di
  // tutti gli insediamenti; la scelta salvata resta per il prossimo import
  // (01/12/2026, utente) senza strade (Polinesia) l'Ambasciata si sposta sempre: niente pulsante
  const ambasciataBloccata = !!cfg.ottimizzatore?.strada && !spostaAmbasciata && hasImportedCity;
  const cambiaSpostaAmbasciata = () => {
    try { localStorage.setItem(CHIAVE_SPOSTA_AMBASCIATA, spostaAmbasciata ? "0" : "1"); } catch { /* storage pieno o bloccato */ }
    setSpostaAmbasciata(!spostaAmbasciata);
  };
  const [tentativiDipl, setTentativiDipl] = useState<TentativoDipl[]>([]);
  const [sceltoDipl, setSceltoDipl] = useState<string | null>(null);
  const [partenzaDipl, setPartenzaDipl] = useState<{ perTipo: Record<string, number>; diplomazia: number; soglia: number } | null>(null);
  const ultimaDiplRef = useRef<{ req: RichiestaDiplomazia; reqs: RichiestaDiplomazia[]; firma: string } | null>(null);
  /** Mappa del primo Ottimizza dopo Reset o import. (30/11/2026, utente) Diplomazia: con una soglia diversa si
   *  riparte da lì (e la mappa torna lì), non dalla soluzione scelta. (27/12/2026, utente) Tutti: ci si torna se
   *  cambia l'area (`tornaAllaPartenza`). */
  const mappaPartenzaRef = useRef<MappaPartenza | null>(null);
  const ricordaPartenza = () => { mappaPartenzaRef.current ??= { placements: placements.map((p) => ({ ...p })), buildings: buildings.map((b) => ({ ...b })) }; };

  // livelli dell'incursione già raggiunti nel gioco: dagli edifici che sbloccano (utente); un
  // livello sbloccato vuol dire che lo sono anche tutti quelli prima
  const livelliDipl = cfg.ottimizzatore?.diplomazia.livelli ?? [];
  const soglieDipl = cfg.ottimizzatore?.diplomazia.soglie ?? [];
  const ultimoLivello = livelliDipl.reduce((u, id, i) => (sbloccato(buildings.find((b) => b.id === id)?.cityentityId) ? i : u), -1);
  const livelliSbloccati = livelliDipl.map((_, i) => i <= ultimoLivello);
  // (28/11/2026, utente) di base la soglia del prossimo livello da sbloccare (l'ultima se sono
  // tutti sbloccati); una scelta a mano vale finché non si reimporta o si fa Reset
  const sogliaDipl = sogliaScelta ?? soglieDipl[Math.min(ultimoLivello + 1, soglieDipl.length - 1)] ?? 0;

  // ── Ottimizzatore della disposizione (25/11/2026) ─────────────────────────
  // Le manifatture le sceglie l'utente (numero nella legenda); il motore riempie con le
  // residenze sbloccate cercando più rupie e meno strade, e propone un tentativo per ogni
  // numero di strade. Gira in più worker, ognuno con una parte delle posizioni dell'Ambasciata,
  // finché non si preme Pausa (28/11/2026: prima 20 s, poi Continua).
  const fermaOttimizzatore = useCallback(() => {
    for (const w of lavoratoriRef.current) w.terminate();
    lavoratoriRef.current = [];
    setOttimizzando(false);
  }, []);
  useEffect(() => () => { for (const w of lavoratoriRef.current) w.terminate(); }, []);
  useEffect(() => {
    if (!ottimizzando) return;
    const t0 = Date.now();
    setSecondiOtt(0);
    const id = setInterval(() => setSecondiOtt(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [ottimizzando]);
  const richiestaOttimizzatore = (): RichiestaOttimizzatore | null => {
    const opt = cfg.ottimizzatore;
    if (!opt) return null;
    const libere = new Uint8Array(gridRows * gridCols);
    for (let r = 0; r < gridRows; r++) for (let c = 0; c < gridCols; c++) {
      libere[r * gridCols + c] = gridMask[r]?.[c] && !ostacoliVeri.has(cellKey(storageCell(r, c))) ? 1 : 0;
    }
    const tipo = (b: BuildingType): TipoOttimizzatore => ({ id: b.id, w: b.width, h: b.height, pop: b.pop, valutaOra: valutaOraDi(b) });
    // (07/12/2026, utente) lucchetto: le copie sulla mappa restano (minimo); senza la casella
    // nemmeno una in più (massimo). Casella tolta senza lucchetto: si possono togliere tutte
    const sullaMappa = (id: string) => placements.filter((p) => p.buildingId === id).length;
    const tenute = (b: BuildingType) => (tenuto(b.cityentityId) ? sullaMappa(b.id) : 0);
    const usata = (b: BuildingType) => (sbloccato(b.cityentityId) && !escluso(b.cityentityId)) || tenute(b) > 0;
    const minimi: Record<string, number> = {}, massimi: Record<string, number> = {};
    for (const b of buildings) {
      if (!(opt.residenze.includes(b.id) || opt.produttori.includes(b.id)) || !tenute(b)) continue;
      minimi[b.id] = tenute(b);
      if (escluso(b.cityentityId) || !sbloccato(b.cityentityId)) massimi[b.id] = tenute(b);
    }
    const req: RichiestaOttimizzatore = {
      righe: gridRows, colonne: gridCols, libere, ambasciata: { w: MUNICIPIO.width, h: MUNICIPIO.height },
      fisse: buildings
        // (30/11/2026) manifattura esclusa (casella tolta): come se fosse a 0, il numero resta.
        // (07/12/2026) Col lucchetto almeno quelle sulla mappa (casella tolta: proprio quelle)
        // e gli edifici di sola diplomazia (Canali, Vialetti, Totem…) restano solo col lucchetto
        .map((b) => ({ b, quante: escluso(b.cityentityId) || opt.soloDiplomazia.includes(b.id) ? tenute(b) : Math.max(b.count, tenute(b)) }))
        .filter(({ b, quante }) => quante > 0 && !opt.residenze.includes(b.id) && !opt.produttori.includes(b.id) && b.id !== opt.strada && b.id !== ID_MUNICIPIO)
        .map(({ b, quante }) => ({ tipo: tipo(b), quante, senzaStrada: opt.senzaStrada.includes(b.id) })),
      residenze: buildings.filter((b) => opt.residenze.includes(b.id) && usata(b)).map(tipo),
      // (27/11/2026) Chhatri & co.: quanti metterne lo sceglie l'ottimizzatore
      produttori: buildings.filter((b) => opt.produttori.includes(b.id) && usata(b) && (valutaOraDi(b) > 0 || tenute(b) > 0)).map(tipo),
      ...(Object.keys(minimi).length ? { minimi } : {}),
      ...(Object.keys(massimi).length ? { massimi } : {}),
      tempoMs: 1e12,
      ...(togliOstacolo && pezziOstacolo.length ? { ostacoli: pezziOstacolo } : {}),
      // (30/11/2026) Polinesia: niente strade, tutti collegati
      ...(opt.strada ? {} : { senzaStrade: true }),
      // strade già costruite nel gioco (import): non si eliminano, al massimo si parcheggiano,
      // prima dove sono adesso
      stradeEsistenti: baseline.buildings.find((b) => b.id === opt.strada)?.count ?? 0,
      stradeOra: placements.filter((p) => p.buildingId === opt.strada).map((p) => ({ row: p.row, col: p.col })),
      // (02/12/2026, utente) gli edifici di adesso: meno lavori (niente scambi inutili)
      edificiOra: placements.filter((p) => p.buildingId !== opt.strada && p.buildingId !== ID_MUNICIPIO).map((p) => ({ id: p.buildingId, row: p.row, col: p.col })),
    };
    const amb = placements.find((p) => p.buildingId === ID_MUNICIPIO);
    if (ambasciataBloccata && amb) req.ambasciataFissa = { row: amb.row, col: amb.col };
    if (amb) req.ambasciataOra = { row: amb.row, col: amb.col };
    // (28/11/2026, utente) le rupie fanno da tetto: al massimo le strade già costruite più quelle
    // che si possono comprare con il saldo (tentativi che costano di più non servono)
    const saldo = saldoValuta ?? cfg.valuta?.iniziale ?? null;
    const costo = (opt.strada ? costiValuta[opt.strada] : undefined) ?? buildings.find((b) => b.id === opt.strada)?.currency?.cost ?? 0;
    if (saldo !== null && costo > 0) req.maxStrade = (req.stradeEsistenti ?? 0) + Math.max(0, Math.floor(saldo / costo));
    return req;
  };
  const firmaRichiesta = (req: RichiestaOttimizzatore) =>
    [req.righe, req.colonne, Array.from(req.libere).join(""), JSON.stringify(req.fisse), JSON.stringify(req.minimi ?? {}), JSON.stringify(req.massimi ?? {}), req.residenze.map((r) => r.id).join(","), (req.produttori ?? []).map((r) => r.id).join(","), req.stradeEsistenti, req.maxStrade ?? "", JSON.stringify(req.ambasciataFissa ?? null), JSON.stringify(req.ostacoli ?? [])].join("|");
  /** Lancia i worker, che girano finché non si preme Pausa (28/11/2026, come il Planner).
   *  `base` = soluzioni da cui ripartire quando si riprende (`ripresa`: semi nuovi). */
  const lanciaOttimizzatore = (req: RichiestaOttimizzatore, base: Tentativo[], ripresa: boolean) => {
    // Ambasciata ferma: tutti i worker sulla stessa posizione, con semi diversi
    const fissa = req.ambasciataFissa;
    const posizioni = fissa ? [fissa] : posizioniAmbasciata(req);
    // (08/12/2026, utente) la posizione di adesso c'è sempre (la riduzione per simmetria poteva toglierla)
    const o = req.ambasciataOra;
    if (!fissa && o && !posizioni.some((p) => p.row === o.row && p.col === o.col)) posizioni.push({ row: o.row, col: o.col });
    const quanti = Math.max(1, Math.min(maxLavoratori(), fissa ? 8 : posizioni.length));
    const liste: Tentativo[][] = Array.from({ length: quanti }, () => []);
    let finiti = 0;
    const seme0 = ripresa ? (Date.now() % 100000) * 10 : 1;
    let errori = 0;
    const partenze = base.map(({ ambasciata, celleStrada, edifici, ostacolo }) => ({ ambasciata, celleStrada, edifici, ...(ostacolo ? { ostacolo } : {}) }));
    setOttimizzando(true);
    lavoratoriRef.current = Array.from({ length: quanti }, (_, i) => {
      const w = new LavoratoreProduzione();
      w.onmessage = (e: MessageEvent<{ tipo: "progresso" | "fine"; tentativi: Tentativo[] }>) => {
        liste[i] = e.data.tentativi;
        setTentativi(unisciTentativi([base, ...liste], req));
        if (e.data.tipo === "fine" && ++finiti === quanti) fermaOttimizzatore();
      };
      w.onerror = () => { errori++; if (++finiti === quanti) ricercaFallita(errori === quanti, base.length > 0); };
      w.postMessage({ ...req, tempoMs: 1e12, partenze, posizioni: fissa ? posizioni : posizioni.filter((_, j) => j % quanti === i), seme: seme0 + i + 1 });
      return w;
    });
  };
  /** Ottimizza: in pausa con la stessa richiesta riprende dalle soluzioni trovate, altrimenti
   *  parte da capo dalla mappa di adesso. */
  const avviaOttimizzatore = () => {
    const opt = cfg.ottimizzatore;
    if (!opt || ottimizzando || editMode !== "obstacle") return;
    if (puoContinuare && ultimaRichiestaRef.current) { lanciaOttimizzatore(ultimaRichiestaRef.current.req, tentativi, true); return; }
    const req = richiestaOttimizzatore();
    if (!req) return;
    // scenario di partenza (la mappa di adesso), per le differenze nella tabella
    // (28/11/2026, utente) perTipo conta TUTTI gli edifici del tipo, anche staccati dalla strada:
    // prima contava solo i collegati e due Bhavan nuove staccate risultavano "0" in tabella
    // mentre le Variazioni dicevano "+2"
    // (07/12/2026, utente) con una città importata il termine di paragone è il gioco (come le
    // Variazioni), non la mappa di quando si preme Ottimizza: dopo una soluzione applicata i Lavori
    // e le colonne per tipo contavano da lì (7 lavori invece di 5)
    const rif = hasImportedCity && gioco.length ? gioco : placements;
    const scollegatiRif = rif === placements ? scollegati : nonCollegati(rif, opt);
    // (08/12/2026, utente) senza strade il motore tiene una soluzione per numero di lavori, contati
    // come la colonna Lavori (rispetto al gioco)
    const ambRif = rif.find((p) => p.buildingId === ID_MUNICIPIO);
    req.rifLavori = { edifici: rif.filter((p) => p.buildingId !== opt.strada && p.buildingId !== ID_MUNICIPIO).map((p) => ({ id: p.buildingId, row: p.row, col: p.col })),
      ...(ambRif ? { ambasciata: { row: ambRif.row, col: ambRif.col } } : {}) };
    let valutaOraPartenza = 0, collegatePartenza = 0;
    const perTipo: Record<string, number> = {};
    for (const p of rif) {
      if (!(opt.residenze.includes(p.buildingId) || opt.produttori.includes(p.buildingId))) continue;
      perTipo[p.buildingId] = (perTipo[p.buildingId] ?? 0) + 1;
      if (scollegatiRif.has(p)) continue;
      collegatePartenza++;
      valutaOraPartenza += valutaOraDi(buildings.find((b) => b.id === p.buildingId));
    }
    // (30/11/2026, utente) la mappa di adesso fa da termine di paragone solo se è già la
    // disposizione richiesta: tutte le manifatture scelte piazzate e popolazione non negativa.
    // Con una manifattura in più aggiunta col + (non piazzata, popolazione insufficiente) ogni
    // soluzione produce meno di adesso e il filtro "solo quelle che producono di più" le
    // nascondeva tutte
    const popOra = rif.reduce((s, p) => s + (buildings.find((b) => b.id === p.buildingId)?.pop ?? 0), 0);
    // (30/11/2026) e senza edifici esclusi dalla legenda sulla mappa (senza di loro si produce meno)
    const usati = new Set([...req.residenze, ...(req.produttori ?? [])].map((r) => r.id));
    const confrontabile = popOra >= 0 && req.fisse.every((f) => rif.filter((p) => p.buildingId === f.tipo.id).length === f.quante)
      && rif.every((p) => !(opt.residenze.includes(p.buildingId) || opt.produttori.includes(p.buildingId)) || usati.has(p.buildingId));
    setPartenzaOtt({ strade: rif.filter((p) => p.buildingId === opt.strada).length, collegate: collegatePartenza, valutaOra: valutaOraPartenza, perTipo, confrontabile,
      // (02/12/2026) per la colonna Lavori delle soluzioni (Ambasciata compresa, strade escluse)
      posizioni: rif.filter((p) => p.buildingId !== opt.strada).map((p) => ({ id: p.buildingId, row: p.row, col: p.col })) });
    ultimaRichiestaRef.current = { req, firma: firmaRichiesta(req) };
    ricordaPartenza();
    setModoOtt("produzione");
    setTentativi([]);
    setTentativoScelto(null);
    lanciaOttimizzatore(req, [], false);
  };
  // In pausa: si riprende solo se la richiesta (area, manifatture, residenze, rupie, Ambasciata
  // bloccata) è la stessa dell'ultima ricerca; altrimenti Ottimizza riparte da capo
  const reqAttuale = cfg.ottimizzatore && tentativi.length > 0 && !ottimizzando ? richiestaOttimizzatore() : null;
  const puoContinuare = modoOtt === "produzione" && !!reqAttuale && !!ultimaRichiestaRef.current && firmaRichiesta(reqAttuale) === ultimaRichiestaRef.current.firma;
  // case che si costruiscono in pochi secondi, sbloccate e non escluse dalla legenda
  const rapide = buildings.filter((b) => cfg.ottimizzatore?.residenze.includes(b.id) && (b.tempo ?? 0) < SUBITO && sbloccato(b.cityentityId) && !escluso(b.cityentityId)).map((b) => b.id);
  /** (23/12/2026, utente) Le case nuove lunghe da costruire danno popolazione solo alla fine: quanto si
   *  aspetta e cosa si può fare subito (passi.ts). Solo rispetto a una città importata. */
  const passiDi = (tt: Tentativo, veloce: boolean): { tt: Tentativo; passi: Passi | null } => {
    const opt = cfg.ottimizzatore;
    if (!opt || !hasImportedCity) return { tt, passi: null };
    const tipi = new Map(buildings.map((b) => [b.id, { id: b.id, w: b.width, h: b.height, pop: b.pop, tempo: b.tempo ?? 0, strada: !!opt.strada && b.id !== opt.strada && !opt.senzaStrada.includes(b.id), valuta: valutaOraDi(b) > 0 }]));
    const dopo = [{ id: ID_MUNICIPIO, ...tt.ambasciata, w: MUNICIPIO.width, h: MUNICIPIO.height }, ...tt.edifici,
      ...(opt.strada ? [...tt.celleStrada, ...tt.parcheggiate].map((q) => ({ id: opt.strada!, row: q.row, col: q.col, w: 1, h: 1 })) : [])];
    const prima = gioco.map((p) => ({ id: p.buildingId, row: p.row, col: p.col }));
    const tolto = new Set(tt.ostacolo?.map(chiaveCasella));
    const libera = (r: number, col: number) => { const k = cellKey(storageCell(r, col)); return !!gridMask[r]?.[col] && (!ostacoliVeri.has(k) || tolto.has(k)); };
    const passi = calcolaPassi(prima, dopo, tipi, gridRows, gridCols, libera, rapide, ID_MUNICIPIO, opt.strada, veloce);
    const unico = passi && inUnPasso(tt, passi, prima, tipi, opt.strada), finale = unico ?? tt;
    const valuta = new Map(buildings.map((b) => [b.id, valutaOraDi(b)]));
    return { tt: conProduzioneVera(finale, { w: MUNICIPIO.width, h: MUNICIPIO.height }, gridCols, !!opt.strada, (id) => valuta.get(id) ?? 0), passi: unico ? null : passi };
  };
  // per la tabella: i conti di una soluzione già vista non si rifanno (arrivano copie nuove a ogni avviso).
  // (26/12/2026) Dipende dall'elenco `rapide`, non da `sbloccato` ed `escluso`: sono funzioni nuove a ogni disegno e
  // la memoria si svuotava sempre (pagina occupata al 97% coi Mughal)
  const attese = useMemo(() => new Map<string, { tt: Tentativo; passi: Passi | null }>(), [baseline, cfg, rapide.join(), ostacoliVeri, gridMask]); // eslint-disable-line react-hooks/exhaustive-deps
  /** La soluzione da mostrare (senza il secondo passo, se è inutile) e i suoi passi. */
  const versioneDi = (tt: Tentativo): { tt: Tentativo; passi: Passi | null } => {
    // tutto quello che entra nel risultato; parcheggiate e ostacolo in ordine fisso
    const caselle = (l: ReadonlyArray<{ row: number; col: number }>) => l.map((q) => q.row + "," + q.col);
    const k = [caselle([tt.ambasciata]), tt.edifici.map((p) => p.id + p.row + "," + p.col), caselle(tt.celleStrada), caselle(tt.parcheggiate).sort(), caselle(tt.ostacolo ?? []).sort(), [tt.lavori ?? ""]].map((l) => l.join(";")).join("|");
    let a = attese.get(k);
    if (a === undefined) attese.set(k, (a = passiDi(tt, true)));
    return a;
  };
  /** Tipi che non si costruiscono in pochi secondi. */
  const lunghi = useMemo(() => new Set(buildings.filter((b) => (b.tempo ?? 0) >= SUBITO).map((b) => b.id)), [buildings]);
  /** (24/12/2026, utente) Spostamenti in più per demolire edifici staccati al posto di quelli che producono:
   *  si aggiungono ai lavori contati dai motori, che non li distinguono. */
  const scambiFatti = useMemo(() => new Map<string, number>(), [baseline, cfg, gridMask]); // eslint-disable-line react-hooks/exhaustive-deps
  const scambiDi = (s: { ambasciata: { row: number; col: number }; edifici: ReadonlyArray<{ id: string; row: number; col: number; w: number; h: number }>; strade: ReadonlyArray<{ row: number; col: number }> }): number => {
    const opt = cfg.ottimizzatore;
    if (!opt?.strada || !hasImportedCity) return 0;
    const pl: Placement[] = [{ buildingId: ID_MUNICIPIO, ...s.ambasciata, w: MUNICIPIO.width, h: MUNICIPIO.height }, ...s.strade.map((q) => ({ buildingId: opt.strada!, row: q.row, col: q.col, w: 1, h: 1 })),
      ...s.edifici.map((e) => ({ buildingId: e.id, row: e.row, col: e.col, w: e.w, h: e.h }))];
    const k = pl.map((p) => p.buildingId + p.row + "," + p.col).join(";");
    let n = scambiFatti.get(k);
    if (n === undefined) {
      const assolute = (l: Placement[]) => l.map((p) => ({ p, r: p.row, c: p.col }));
      n = confrontaDisposizioni(assolute(gioco), assolute(pl), nonCollegati(gioco, opt), nonCollegati(pl, opt), lunghi).scambi;
      scambiFatti.set(k, n);
    }
    return n;
  };
  /** Mostra un tentativo sulla mappa (come un Risolvi: Annulla torna all'import). */
  const applicaTentativo = (tt: Tentativo) => {
    const opt = cfg.ottimizzatore;
    if (!opt) return;
    // l'ostacolo tolto da questa soluzione (e di nuovo al suo posto quello di un'altra mostrata prima)
    const tolto = new Set(tt.ostacolo?.map(chiaveCasella));
    const mostrati = tolto.size ? new Set([...ostacoliVeri].filter((k) => !tolto.has(k))) : ostacoliVeri;
    setObstacles(mostrati);
    setOstacoliSoluzione(tolto.size ? { veri: ostacoliVeri, mostrati } : null);
    const pl: Placement[] = [{ buildingId: ID_MUNICIPIO, row: tt.ambasciata.row, col: tt.ambasciata.col, w: MUNICIPIO.width, h: MUNICIPIO.height }];
    if (opt.strada) for (const s of [...tt.celleStrada, ...tt.parcheggiate]) pl.push({ buildingId: opt.strada, row: s.row, col: s.col, w: 1, h: 1 });
    for (const e of tt.edifici) pl.push({ buildingId: e.id, row: e.row, col: e.col, w: e.w, h: e.h });
    const conti = new Map<string, number>();
    for (const p of pl) if (p.buildingId !== ID_MUNICIPIO) conti.set(p.buildingId, (conti.get(p.buildingId) ?? 0) + 1);
    const nb = buildings.map((b) => ({ ...b, count: conti.get(b.id) ?? 0 }));
    setBuildings(nb);
    setPlacements(pl);
    setPassiScelti({ finale: pl, passi: passiDi(tt, false).passi });
    setTentativoScelto(tt.lavori ?? tt.strade);
  };

  // ── Ottimizzatore della diplomazia (28/11/2026) ───────────────────────────
  // Arrivare alla soglia scelta togliendo meno edifici grandi possibile (Haveli, poi Shanti):
  // manifatture e Bhavan si tolgono senza problemi, nessuna residenza nuova, le strade restano
  // tutte (si rimettono dove capita), tutto si può spostare. Parte dalla mappa di adesso.
  const richiestaDiplomazia = (da?: MappaPartenza, gradino = 0): RichiestaDiplomazia | null => {
    // (30/11/2026) la mappa da cui partire: quella del primo Ottimizza diplomazia dopo Reset o import,
    // se c'è (una soglia nuova non parte dalla soluzione scelta), altrimenti quella di adesso
    const pl = da?.placements ?? placements, bs = da?.buildings ?? buildings;
    const opt = cfg.ottimizzatore;
    if (!opt) return null;
    const libere = new Uint8Array(gridRows * gridCols);
    for (let r = 0; r < gridRows; r++) for (let c = 0; c < gridCols; c++) {
      libere[r * gridCols + c] = gridMask[r]?.[c] && !obstacles.has(cellKey(storageCell(r, c))) ? 1 : 0;
    }
    const posizioniDi = (id: string) => pl.filter((p) => p.buildingId === id).map((p) => ({ row: p.row, col: p.col }));
    const tipo = (b: BuildingType): TipoDipl => ({ id: b.id, w: b.width, h: b.height, pop: b.pop, dipl: b.diplomacy ?? 0 });
    const presente = (id: string) => pl.some((p) => p.buildingId === id);
    // (30/11/2026) escluso dalla legenda: niente nuovi. (07/12/2026, utente) Quelli già sulla mappa
    // restano solo col lucchetto (`tenuti`); senza si possono togliere
    const usabile = (b: BuildingType) => sbloccato(b.cityentityId) && !escluso(b.cityentityId);
    const dc = opt.diplomazia;
    const peso = (id: string): 0 | 1 | 2 => dc.pesi[id] ?? 0;
    // (05/12/2026, utente) regola generale: si costruisce prima quello che si fa subito, poi gli
    // intermedi, infine i più lunghi. Gradini = edifici di diplomazia sbloccati raggruppati per tempo di
    // costruzione (dal gioco); quelli che per essere costruiti chiedono la strada mai nuovi (Mughal:
    // Chhatri, Baldacchino, Chahar bagh). Il gradino g può costruire tutti quelli dei gradini 0..g.
    const candidati = bs.filter((b) => opt.soloDiplomazia.includes(b.id) && (b.diplomacy ?? 0) > 0 && !b.chiedeStrada && usabile(b));
    const tempi = [...new Set(candidati.map((b) => b.tempo ?? 0))].sort((a, b) => a - b);
    const g = Math.max(0, Math.min(gradino, tempi.length - 1));
    const costruibiliOra = candidati.filter((b) => (b.tempo ?? 0) <= (tempi[g] ?? 0)).sort((a, b) => (a.tempo ?? 0) - (b.tempo ?? 0));
    const idCostruibili = new Set(costruibiliOra.map((b) => b.id));
    const amb = pl.find((p) => p.buildingId === ID_MUNICIPIO);
    const req: RichiestaDiplomazia = {
      righe: gridRows, colonne: gridCols, libere, ambasciata: { w: MUNICIPIO.width, h: MUNICIPIO.height },
      soglia: sogliaDipl,
      // le strade non si demoliscono mai: tutte quelle sulla mappa (almeno quelle del gioco)
      strade: Math.max(pl.filter((p) => p.buildingId === opt.strada).length, baseline.buildings.find((b) => b.id === opt.strada)?.count ?? 0),
      residenze: bs.filter((b) => opt.residenze.includes(b.id) && presente(b.id)).map((b) => ({ tipo: tipo(b), peso: peso(b.id), posizioni: posizioniDi(b.id) })),
      // (28/11/2026, utente) diplomatici mai nuovi (almeno un'ora per costruirli): solo quelli che ci sono.
      // (30/11/2026) Anche quelli di sola diplomazia che non si costruiscono (Polinesia: Statue e
      // Totem della natura; nei Mughal sono già tutti fra i produttori)
      diplomatici: bs.filter((b) => (opt.produttori.includes(b.id) || opt.soloDiplomazia.includes(b.id)) && !idCostruibili.has(b.id)
        && (b.diplomacy ?? 0) > 0 && presente(b.id)).map((b) => ({ tipo: tipo(b), posizioni: posizioniDi(b.id) })),
      // (05/12/2026) cosa si può costruire: i gradini fino a `g` (dal più rapido), e le catene
      costruibili: costruibiliOra.map(tipo),
      gradino: g, gradini: Math.max(1, tempi.length),
      // (05/12/2026, utente) per le colonne Attesa e Ricostr.: tempi di costruzione e fase di
      // ricostruzione (residenze, poi produttori e manifatture; Totem e decorazioni no)
      tempi: Object.fromEntries(bs.map((b) => [b.id, b.tempo ?? 0])),
      ricostruzione: Object.fromEntries(bs.flatMap((b): Array<[string, 1 | 2]> => (b.id === ID_MUNICIPIO || b.id === opt.strada ? []
        : opt.residenze.includes(b.id) ? [[b.id, 1]] : opt.produttori.includes(b.id) || !opt.soloDiplomazia.includes(b.id) ? [[b.id, 2]] : []))),
      catene: dc.catene,
      ...(amb ? { ambasciataOra: { row: amb.row, col: amb.col } } : {}),
      ...(ambasciataBloccata && amb ? { ambasciataFissa: true } : {}),
      tempoMs: 1e12,
      // la mappa di adesso: la ricerca parte da lì e conta i lavori
      ora: pl.filter((p) => p.buildingId !== ID_MUNICIPIO).map((p) => {
        const b = bs.find((x) => x.id === p.buildingId);
        return { id: p.buildingId, row: p.row, col: p.col, w: p.w, h: p.h, pop: b?.pop ?? 0, dipl: b?.diplomacy ?? 0 };
      }),
      idStrada: opt.strada,
    };
    const tenuti = bs.filter((b) => b.id !== opt.strada && b.id !== ID_MUNICIPIO && tenuto(b.cityentityId) && presente(b.id)).map((b) => b.id);
    if (tenuti.length) req.tenuti = tenuti;
    return req;
  };
  /** Firma per riprendere dalla pausa: area, soglia, Ambasciata bloccata, Canale e Vialetto
   *  sbloccati. Non la disposizione: cliccare una soluzione in pausa non impedisce di riprendere. */
  const firmaDiplomazia = (r: RichiestaDiplomazia) =>
    [Array.from(r.libere).join(""), r.soglia, !!r.ambasciataFissa, r.costruibili.map((t) => t.id).join(","), (r.tenuti ?? []).join(",")].join("|");
  /** Ottimizza diplomazia: in pausa con la stessa richiesta riprende, altrimenti parte da capo. */
  const avviaDiplomazia = () => {
    const opt = cfg.ottimizzatore;
    if (!opt || ottimizzando || editMode !== "obstacle") return;
    if (puoRiprendereDipl && ultimaDiplRef.current) { lanciaDiplomazia(ultimaDiplRef.current.reqs, tentativiDipl, true); return; }
    // (30/11/2026, utente) già cercato con un'altra soglia: si riparte dalla mappa di allora, che
    // torna sulla mappa (prima partiva dalla soluzione scelta, già ottimizzata)
    const da = partenzaDipl ? mappaPartenzaRef.current : null;
    // (05/12/2026, utente) tutti i gradini insieme (i worker se li dividono), tranne quelli che
    // nemmeno riempiendo tutto arrivano alla soglia (per eccesso: diplomaziaMassima)
    const req0 = richiestaDiplomazia(da ?? undefined, 0);
    if (!req0) return;
    const tutte = Array.from({ length: req0.gradini ?? 1 }, (_, g) => (g === 0 ? req0 : richiestaDiplomazia(da ?? undefined, g)))
      .filter((r): r is RichiestaDiplomazia => !!r);
    const reqs = tutte.filter((r) => diplomaziaMassima(r) >= r.soglia);
    const req = tutte[tutte.length - 1]!;
    // (30/11/2026, utente) soglia irraggiungibile: niente ricerca infinita, si dice perché
    const massima = diplomaziaMassima(req);
    if (!reqs.length) {
      setImportMessage({ kind: "error", text: t("insDiplImpossibile", uiLang, formatInt(req.soglia), formatInt(massima)) as string });
      return;
    }
    setImportMessage(null);
    if (da) {
      setBuildings(da.buildings);
      setPlacements(da.placements);
      setSceltoDipl(null);
    }
    if (da && partenzaDipl) setPartenzaDipl({ ...partenzaDipl, soglia: sogliaDipl });
    else {
      ricordaPartenza();
      const perTipo: Record<string, number> = {};
      for (const p of placements) if (p.buildingId !== ID_MUNICIPIO && p.buildingId !== opt.strada) perTipo[p.buildingId] = (perTipo[p.buildingId] ?? 0) + 1;
      setPartenzaDipl({ perTipo, diplomazia: totalDiplomazia, soglia: sogliaDipl });
    }
    setModoOtt("diplomazia");
    setTentativiDipl([]);
    setSceltoDipl(null);
    ultimaDiplRef.current = { req, reqs, firma: firmaDiplomazia(req) };
    lanciaDiplomazia(reqs, [], false);
  };
  /** Worker della diplomazia, fino a Pausa. `ripresa`: si riparte dalle soluzioni `base` con semi nuovi.
   *  (05/12/2026) Una richiesta per gradino: i worker si dividono fra i gradini (almeno uno ciascuno). */
  const lanciaDiplomazia = (reqs: RichiestaDiplomazia[], base: TentativoDipl[], ripresa: boolean) => {
    const req0 = reqs[0]!;
    const fissa = req0.ambasciataFissa && req0.ambasciataOra;
    const posizioni = fissa ? [req0.ambasciataOra!] : posizioniAmbasciataDipl(req0);
    // (20/12/2026) i worker avanzati vanno ai primi gradini (prima: 4 worker e 3 gradini = uno ciascuno)
    const tot = maxLavoratori(), n = reqs.length;
    const perGradino = (k: number) => Math.max(1, Math.min(Math.floor(tot / n) + (k < tot % n ? 1 : 0), fissa ? 8 : posizioni.length));
    const compiti = reqs.flatMap((req, k) => { const q = perGradino(k); return Array.from({ length: q }, (_, i) => ({ req, i, q })); });
    const quanti = compiti.length;
    const liste: TentativoDipl[][] = Array.from({ length: quanti }, () => []);
    let finiti = 0, errori = 0;
    setOttimizzando(true);
    lavoratoriRef.current = Array.from({ length: quanti }, (_, i) => {
      const w = new LavoratoreDiplomazia();
      w.onmessage = (e: MessageEvent<{ tipo: "progresso" | "fine"; tentativi: TentativoDipl[] }>) => {
        liste[i] = e.data.tentativi;
        setTentativiDipl(unisciDiplomazia([base, ...liste]));
        if (e.data.tipo === "fine" && ++finiti === quanti) fermaOttimizzatore();
      };
      w.onerror = () => { errori++; if (++finiti === quanti) ricercaFallita(errori === quanti, base.length > 0); };
      // la posizione di adesso dell'Ambasciata la prova per prima il worker che la riceve (uno per gradino)
      const { req, i: j0, q } = compiti[i]!;
      const mie = fissa ? posizioni : posizioni.filter((_, j) => j % q === j0);
      w.postMessage({ ...req, posizioni: mie, seme: ripresa ? (Date.now() % 100000) * 10 + i + 1 : j0 + 1, partenze: base });
      return w;
    });
  };
  const reqDiplAttuale = cfg.ottimizzatore && modoOtt === "diplomazia" && !ottimizzando && tentativiDipl.length > 0 && ultimaDiplRef.current ? richiestaDiplomazia(mappaPartenzaRef.current ?? undefined, ultimaDiplRef.current.req.gradino ?? 0) : null;
  const puoRiprendereDipl = !!reqDiplAttuale && firmaDiplomazia(reqDiplAttuale) === ultimaDiplRef.current?.firma;
  /** Ferma la ricerca, via soluzioni, partenze e ricerche da riprendere; la soglia scelta a mano resta. */
  const azzeraRicerche = () => {
    fermaOttimizzatore();
    setOstacoliSoluzione(null);
    setTentativi([]);
    setTentativiDipl([]);
    setPartenzaOtt(null);
    setPartenzaDipl(null);
    setUltima(null);
    setModoOtt("produzione");
    setTentativoScelto(null);
    setSceltoDipl(null);
    ultimaRichiestaRef.current = null;
    ultimaDiplRef.current = null;
    mappaPartenzaRef.current = null;
  };
  /** Reset degli ottimizzatori (Reset globale e ogni import). */
  const azzeraOttimizzatori = () => {
    azzeraRicerche();
    setSogliaScelta(null);
  };
  /** Finiti tutti i worker, almeno uno per un errore. `tutti`: nessuno ha cercato, lo si dice (prima sembrava una
   *  ricerca senza risultati); `restano`: ci sono le soluzioni di prima della pausa. */
  const ricercaFallita = (tutti: boolean, restano: boolean) => {
    if (!tutti) { fermaOttimizzatore(); return; }
    if (restano) fermaOttimizzatore(); else tornaAllaPartenza();
    setImportMessage({ kind: "error", text: t("insRicercaErrore", uiLang) as string });
  };
  /** (27/12/2026, utente) Cambia l'area (espansioni, ostacoli): le soluzioni trovate non valgono più, l'elenco si
   *  svuota e la mappa torna quella di prima di Ottimizza, con l'ostacolo che la soluzione toglieva. null se non c'era
   *  niente da togliere. */
  const tornaAllaPartenza = (): { placements: Placement[]; obstacles: Set<string> } | null => {
    const da = mappaPartenzaRef.current;
    if (!da) return null;
    setPlacements(da.placements);
    setBuildings(da.buildings);
    setObstacles(ostacoliVeri);
    azzeraRicerche();
    setImportMessage({ kind: "success", text: t("insAreaCambiata", uiLang) as string });
    return { placements: da.placements, obstacles: ostacoliVeri };
  };
  /** Mostra un tentativo della diplomazia sulla mappa (come applicaTentativo). */
  const applicaDiplomazia = (tt: TentativoDipl) => {
    const opt = cfg.ottimizzatore;
    if (!opt) return;
    const pl: Placement[] = [{ buildingId: ID_MUNICIPIO, row: tt.ambasciata.row, col: tt.ambasciata.col, w: MUNICIPIO.width, h: MUNICIPIO.height }];
    if (opt.strada) for (const s of tt.strade) pl.push({ buildingId: opt.strada, row: s.row, col: s.col, w: 1, h: 1 });
    for (const e of tt.edifici) pl.push({ buildingId: e.id, row: e.row, col: e.col, w: e.w, h: e.h });
    const conti = new Map<string, number>();
    for (const p of pl) if (p.buildingId !== ID_MUNICIPIO) conti.set(p.buildingId, (conti.get(p.buildingId) ?? 0) + 1);
    const nb = buildings.map((b) => ({ ...b, count: conti.get(b.id) ?? 0 }));
    setBuildings(nb);
    setPlacements(pl);
    setSceltoDipl(chiaveTentativoDipl(tt));
  };
  // ── Ultima missione (04/12/2026, utente; Mughal: 1500 di diplomazia) ────────
  // Tutto demolito, strade comprese; si può costruire ogni edificio che dà diplomazia o popolazione,
  // anche non sbloccato (niente manifatture); funzionano senza strada, ma per costruirli serve: i
  // sentieri collegano più edifici possibile con il margine sopra la soglia. Una soluzione per ogni
  // numero di Chahar bagh (il minimo di Haveli); l'utente ne sceglie una dalla tabella.
  const avviaUltima = () => {
    const opt = cfg.ottimizzatore, um = opt?.diplomazia.ultimaMissione;
    if (!opt || !um || ottimizzando || editMode !== "obstacle") return;
    const libere = new Uint8Array(gridRows * gridCols);
    for (let r = 0; r < gridRows; r++) for (let c = 0; c < gridCols; c++) {
      libere[r * gridCols + c] = gridMask[r]?.[c] && !obstacles.has(cellKey(storageCell(r, c))) ? 1 : 0;
    }
    // all'ultima missione si suppone tutto sbloccato: residenze, diplomatici e costruibili della configurazione
    const ids = new Set([...opt.residenze, ...opt.produttori, ...opt.soloDiplomazia]);
    const tipi: TipoUltima[] = buildings.filter((b) => ids.has(b.id) && (b.pop > 0 || (b.diplomacy ?? 0) > 0))
      // (14/12/2026) senza strade nell'insediamento (Polinesia) nessun edificio chiede sentieri
      .map((b) => ({ id: b.id, w: b.width, h: b.height, pop: b.pop, dipl: b.diplomacy ?? 0, strada: !!opt.strada && !opt.senzaStrada.includes(b.id), tempo: b.tempo ?? 0 }));
    const req: RichiestaUltima = { righe: gridRows, colonne: gridCols, libere, ambasciata: { w: MUNICIPIO.width, h: MUNICIPIO.height },
      soglia: um.soglia, tipi, grandi: um.grandi, catene: opt.diplomazia.catene, tempoMs: DURATA_ULTIMA_MS };
    // (08/12/2026, utente) Attesa e Lavori di ogni soluzione rispetto alla città nel gioco (come in Diplomazia)
    const rif = hasImportedCity && gioco.length ? gioco : placements;
    // (08/12/2026, utente) Blocca l'Ambasciata vale anche qui: resta dove è nel gioco
    const ambGioco = rif.find((p) => p.buildingId === ID_MUNICIPIO);
    if (ambasciataBloccata && ambGioco) req.ambasciataFissa = { row: ambGioco.row, col: ambGioco.col };
    const ora = rif.filter((p) => p.buildingId !== ID_MUNICIPIO).map((p) => ({ id: p.buildingId, row: p.row, col: p.col }));
    const ambOra = rif.find((p) => p.buildingId === ID_MUNICIPIO);
    const contiOra: Record<string, number> = {};
    for (const p of ora) contiOra[p.id] = (contiOra[p.id] ?? 0) + 1;
    const tempoDi = new Map(buildings.map((b) => [b.id, b.tempo ?? 0]));
    // (24/12/2026, utente) gli edifici nuovi lunghi si costruiscono su strada: i due passi li calcola il worker
    const citta: CittaUltima | undefined = hasImportedCity ? {
      prima: gioco.filter((p) => p.buildingId !== ID_MUNICIPIO).map((p) => ({ id: p.buildingId, row: p.row, col: p.col })),
      rapide: buildings.filter((b) => opt.residenze.includes(b.id) && (b.tempo ?? 0) < SUBITO).map((b) => b.id), idAmbasciata: ID_MUNICIPIO, idStrada: opt.strada,
    } : undefined;
    const conAttesa = (s: SoluzioneUltima): SoluzioneUltima => {
      let attesa = 0;
      for (const [id, n] of Object.entries(s.conti)) if (id !== opt.strada && n > (contiOra[id] ?? 0)) attesa = Math.max(attesa, tempoDi.get(id) ?? 0);
      const lavori = lavoriTra(ora, gridCols, opt.strada, ambOra ? { row: ambOra.row, col: ambOra.col } : undefined, s.ambasciata, s.edifici, s.strade);
      return { ...s, attesa, lavori };
    };
    setImportMessage(null);
    ricordaPartenza();
    setModoOtt("ultima");
    setUltima({ soluzioni: [], soglia: um.soglia, scelta: null, ora: contiOra });
    setOttimizzando(true);
    // (20/12/2026) le posizioni dell'Ambasciata divise fra i worker (a pettine: ognuno ne ha di buone),
    // ognuno le approfondisce di più; le soluzioni si uniscono tenendo per ogni chiave la migliore
    const posizioni = req.ambasciataFissa ? [req.ambasciataFissa] : posizioniAmbasciataDipl(req);
    const quanti = Math.max(1, Math.min(maxLavoratori(), posizioni.length));
    const liste: SoluzioneUltima[][] = Array.from({ length: quanti }, () => []);
    let finiti = 0, errori = 0;
    lavoratoriRef.current = Array.from({ length: quanti }, (_, i) => {
      const w = new LavoratoreUltima();
      w.onmessage = (e: MessageEvent<{ tipo: "progresso" | "fine"; soluzioni: SoluzioneUltima[] }>) => {
        liste[i] = e.data.soluzioni;
        const tutte = unisciUltima(liste, um.soglia);
        setUltima((u) => (u ? { ...u, soluzioni: tutte.map(conAttesa) } : u));
        if (e.data.tipo === "fine" && ++finiti === quanti) fermaOttimizzatore();
      };
      w.onerror = () => { errori++; if (++finiti === quanti) ricercaFallita(errori === quanti, false); };
      w.postMessage({ ...req, citta, posizioni: posizioni.filter((_, j) => j % quanti === i) });
      return w;
    });
  };
  /** Mostra una soluzione dell'Ultima missione sulla mappa, sentieri compresi (Reset torna al gioco). */
  const applicaUltima = (sol: SoluzioneUltima) => {
    const opt = cfg.ottimizzatore;
    if (!opt) return;
    const pl: Placement[] = [{ buildingId: ID_MUNICIPIO, row: sol.ambasciata.row, col: sol.ambasciata.col, w: MUNICIPIO.width, h: MUNICIPIO.height }];
    if (opt.strada) for (const s of sol.strade) pl.push({ buildingId: opt.strada, row: s.row, col: s.col, w: 1, h: 1 });
    for (const x of sol.edifici) pl.push({ buildingId: x.id, row: x.row, col: x.col, w: x.w, h: x.h });
    const conti = new Map<string, number>();
    for (const p of pl) if (p.buildingId !== ID_MUNICIPIO) conti.set(p.buildingId, (conti.get(p.buildingId) ?? 0) + 1);
    const nb = buildings.map((b) => ({ ...b, count: conti.get(b.id) ?? 0 }));
    setBuildings(nb);
    setPlacements(pl);
    setPassiScelti({ finale: pl, passi: sol.passi ?? null });
    setUltima((u) => (u ? { ...u, scelta: sol.chiave } : u));
  };

  const cambiaSogliaDipl = (n: number) => {
    setSogliaScelta(n);
  };

  // (28/11/2026, utente) un ottimizzatore alla volta: quello usato dall'ultimo Reset (o import);
  // l'altro resta spento finché Reset (azzeraOttimizzatori) non toglie le partenze
  const ottimizzatoreUsato: "produzione" | "diplomazia" | "ultima" | null = ultima ? "ultima" : partenzaDipl ? "diplomazia" : partenzaOtt ? "produzione" : null;

  return {
    ottimizzatoreUsato,
    tentativi,
    tentativoScelto,
    ottimizzando,
    secondiOtt,
    partenzaOtt,
    modoOtt,
    ambasciataBloccata,
    cambiaSpostaAmbasciata,
    tentativiDipl,
    sceltoDipl,
    partenzaDipl,
    livelliDipl,
    soglieDipl,
    livelliSbloccati,
    sogliaDipl,
    fermaOttimizzatore,
    avviaOttimizzatore,
    puoContinuare,
    applicaTentativo,
    togliOstacolo,
    cambiaTogliOstacolo: () => setTogliOstacolo((v) => !v),
    conOstacoli: pezziOstacolo.length > 0,
    versioneDi,
    scambiDi,
    passiScelti: passiScelti?.finale === placements ? passiScelti.passi : null,
    avviaDiplomazia,
    puoRiprendereDipl,
    azzeraOttimizzatori,
    tornaAllaPartenza,
    applicaDiplomazia,
    cambiaSogliaDipl,
    avviaUltima,
    ultima,
    applicaUltima,
  };
}
