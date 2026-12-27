// ─────────────────────────────────────────────────────────────────────────────
//  planner/PannelloTps.tsx — Massimizza produzioni › TPS: quanto valgono i TPS
//  (03/12/2026, idea di un utente)
//
//  Un TPS (Termina Produzione Speciale) fa raccogliere subito un edificio: vale una
//  raccolta del "bersaglio" su cui lo usi (se ne possono usare quanti se ne vuole, uno
//  dopo l'altro). Righe = la statistica Produzione PF e beni della tab Città (stesse
//  regole, utils/produzioneCitta.ts); colonne:
//    Oggi · Oggi con TPS (i TPS di oggi sul bersaglio) · Dopo le modifiche ·
//    Bersaglio (una raccolta, con i boost di dopo) · Finale (dopo + TPS di dopo sul
//    bersaglio, con la variazione rispetto a "Oggi con TPS": il confronto onesto).
//  Il bersaglio è solo un riferimento: non occupa spazio, si dà per scontato di poterlo
//  usare (anche se viene dal database o se lo togli dalla città). Galassia esclusa.
// ─────────────────────────────────────────────────────────────────────────────

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CircleHelp, Lock, LockOpen } from "lucide-react";
import AiutoMassimizza from "./AiutoMassimizza";
import type { CityMapBuilding } from "../data/cityMap";
import type { Building } from "../data/buildings";
import { noRush } from "../data/buildings";
import { AGE_BY_CODE, AGES_BY_ID, FALLBACK_ERA, ageName } from "../data/ages";
import { isAllAgeBuildingId, isMilitaryBuildingId } from "../data/buildingClassification";
import { t, type UiLang } from "../data/ui-strings";
import { formatDecimal, formatInt } from "../utils/format";
import { ereBeniGruppo, unaRaccolta, type Produzione } from "../utils/produzioneCitta";
import * as I from "../assets/icons";
import { contaAMano, riepilogoCelle, type Aggiunto, type CandidatiPlanner, type CandidatoEra, type Modifiche } from "./modificheCitta";
import { limiteDi } from "../data/limitiCitta";
import { massimizzaTutto, unisciSoluzioni, type MilitareTutto, type Modo, type Obiettivo, type RichiestaTutto, type SoluzioneTutto } from "./massimizzaTutto";
import LavoratoreTutto from "./lavoratoreTutto?worker&inline";
import { cambiaOrdine, Intestazione, ordina, type Ordine } from "./elenchi";
import type { AlleatoMilitare } from "../utils/militariCitta";
import { campiConBonus, iqConBonus, spedConBonus } from "../utils/militariCitta";
import { MM_ERE_BLOCCATE_KEY, MM_PARAMETRI_KEY } from "../utils/storage";
import { inUnSet } from "../data/setEdifici";
import { useLavoroAperto } from "../utils/lavoroAperto";
import { chiaveAggiunto, chiaveInv } from "./massimizza";

/** (08/12/2026) Identità di una soluzione (copie tolte e messe per indice): evidenzia quella scelta. */
const chiaveSol = (s: SoluzioneTutto) => s.tolti.join(",") + "|" + s.messi.join(",");
/** Durata di una ricerca di MASSIMIZZA TUTTO (si può fermare prima). */
/** (04/12/2026, utente) la ricerca va avanti finché non si preme Ferma. */
const DURATA_TUTTO_MS = Infinity;
/** (07/12/2026, utente) le quattro statistiche di Massimizza, ognuna Libera, Tieni o Aumenta */
const OBIETTIVI: readonly Obiettivo[] = ["pf", "beni", "campi", "sped"];
const MODI: readonly Modo[] = ["libera", "tieni", "aumenta"];
const TOLLERANZE = [100, 99, 98, 95, 90] as const;
/** (15/12/2026, utente) Edifici di produzione: il "jolly" che tutti possono costruire (Fabbro dell'Età del
 *  Bronzo, 2×2) e quante copie finte ne ha l'inventario; il numero chiesto va da 0 a 99. */
const FABBRO = "P_BronzeAge_Blacksmith";
const FABBRI_FINTI = 100;
const okProdMin = (n: number) => Number.isInteger(n) && n >= 0 && n <= 99;
/** (05/12/2026, utente) parametri del pannello ricordati: ogni campo letto solo se del tipo giusto,
 *  altrimenti vale quello di base. */
type Parametri = { modi: Record<Obiettivo, Modo>; bilancia: { campi: boolean; sped: boolean }; tolleranza: number; maxModifiche: number; prodOn: boolean; prodMin: number; usaTps: boolean; conLimitati: boolean; soloSenzaStrada: boolean; protMil: boolean;
  protIq: { azioni: boolean; rosse: boolean; blu: boolean }; sogliaIq: number; protProd: { adm: boolean; mod: boolean; rin: boolean; imm: boolean; tutti: boolean } };
const PARAMETRI_BASE: Parametri = { modi: { pf: "aumenta", beni: "tieni", campi: "tieni", sped: "tieni" }, bilancia: { campi: false, sped: false }, tolleranza: 100, maxModifiche: 0, prodOn: false, prodMin: 0, usaTps: false, conLimitati: false, soloSenzaStrada: false, protMil: true,
  protIq: { azioni: true, rosse: true, blu: true }, sogliaIq: 100, protProd: { adm: false, mod: false, rin: false, imm: false, tutti: false } };
/** modi letti da un oggetto qualsiasi: ogni statistica col suo valore se valido, altrimenti quello di base */
const leggiModi = (x: unknown): Record<Obiettivo, Modo> => {
  const o = { ...PARAMETRI_BASE.modi };
  if (x && typeof x === "object") for (const k of OBIETTIVI) { const m = (x as Record<string, unknown>)[k]; if (typeof m === "string" && (MODI as readonly string[]).includes(m)) o[k] = m as Modo; }
  return o;
};
const leggiParametri = (): Parametri => {
  let v: Record<string, unknown> = {};
  try { const x: unknown = JSON.parse(localStorage.getItem(MM_PARAMETRI_KEY) ?? "{}"); if (x && typeof x === "object") v = x as Record<string, unknown>; } catch { /* storage non disponibile o guasto */ }
  const num = (k: "tolleranza" | "maxModifiche" | "prodMin" | "sogliaIq", ok: (n: number) => boolean) => (typeof v[k] === "number" && ok(v[k] as number) ? v[k] as number : PARAMETRI_BASE[k]);
  const bool = (k: "usaTps" | "conLimitati" | "soloSenzaStrada" | "protMil" | "prodOn") => (typeof v[k] === "boolean" ? v[k] as boolean : PARAMETRI_BASE[k]);
  const flags = <T extends Record<string, boolean>>(x: unknown, base: T): T => {
    const o = { ...base };
    if (x && typeof x === "object") for (const k of Object.keys(base)) { const b = (x as Record<string, unknown>)[k]; if (typeof b === "boolean") (o as Record<string, boolean>)[k] = b; }
    return o;
  };
  return {
    modi: leggiModi(v.modi), bilancia: flags(v.bilancia, PARAMETRI_BASE.bilancia), tolleranza: num("tolleranza", n => (TOLLERANZE as readonly number[]).includes(n)), maxModifiche: num("maxModifiche", n => Number.isInteger(n) && n >= 0 && n <= 999),
    sogliaIq: num("sogliaIq", n => [100, 90, 75, 50].includes(n)), prodMin: num("prodMin", okProdMin), prodOn: bool("prodOn"),
    usaTps: bool("usaTps"), conLimitati: bool("conLimitati"), soloSenzaStrada: bool("soloSenzaStrada"), protMil: bool("protMil"),
    protIq: flags(v.protIq, PARAMETRI_BASE.protIq), protProd: flags(v.protProd, PARAMETRI_BASE.protProd),
  };
};
const leggiEreBloccate = (): ReadonlySet<number> => {
  try { const v: unknown = JSON.parse(localStorage.getItem(MM_ERE_BLOCCATE_KEY) ?? "[]"); return new Set(Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : []); }
  catch { return new Set(); }
};

export type UsoTps = "pf" | "beni" | "benip" | "benia" | "benis";
export interface Bersaglio { entityId: string; nome: string; fonte: "citta" | "inv" | "db"; era?: string }

const USI: Array<{ id: UsoTps; label: Parameters<typeof t>[0] }> = [
  { id: "pf", label: "tpsUsoPf" }, { id: "beni", label: "tpsUsoBeni" }, { id: "benip", label: "tpsUsoBeniP" },
  { id: "benia", label: "tpsUsoBeniA" }, { id: "benis", label: "tpsUsoBeniS" },
];
/** Quanto rende una raccolta per l'uso scelto (per proporre il bersaglio migliore). */
const misura = (b: Building, uso: UsoTps) => uso === "pf" ? b.fp || 0 : uso === "beni" ? (b.beni || 0) + (b.benip || 0) + (b.benis || 0)
  : uso === "benip" ? b.benip || 0 : uso === "benia" ? b.beni || 0 : b.benis || 0;

interface Props {
  citta: readonly CityMapBuilding[];
  m: Modifiche;
  candidati: CandidatiPlanner;
  uso: UsoTps; setUso: (u: UsoTps) => void;
  bersaglio: Bersaglio | null; setBersaglio: (b: Bersaglio | null) => void;
  /** celle sbloccate della città (spazio per MASSIMIZZA TUTTO) */
  celleSbloccate: number;
  /** carica una soluzione di MASSIMIZZA TUTTO nelle modifiche del Planner (le sostituisce) */
  onSoluzione: (m: Modifiche) => void;
  /** ricerca del Planner in corso (non in pausa): le modifiche non si cambiano */
  bloccato?: boolean;
  /** (14/12/2026, utente) edifici col lucchetto in Modifica città (entityId): MASSIMIZZA non li toglie */
  lucchetti?: ReadonlySet<string>;
  /** (14/12/2026, utente) copie della città (mapEntityId) che MASSIMIZZA non toglie per le opzioni di adesso
   *  (GE, militari protetti, produzioni protette, beni di ere bloccate…): lucchetto grigio in Modifica città */
  onProtetti?: (ids: ReadonlySet<string>) => void;
  uiLang: UiLang;
}

/** Copie della città per unità e righe dell'inventario di una ricerca (per ricostruire le modifiche);
 *  (14/12/2026) con le modifiche fatte a mano: aggiunti per riga, copie fisse, e quelle fuori dalla ricerca. */
interface Mappa {
  citta: string[][]; inv: CandidatoEra[]; manuali: Aggiunto[][];
  fissi: { tolti: number[]; messi: number[] }; fissiIds: string[]; fuoriTolti: string[]; fuoriAggiunti: Aggiunto[];
  /** le modifiche a mano con cui si è cercato (se cambiano, le soluzioni non valgono più) */
  firma: string;
}
/** (14/12/2026) Firma delle modifiche fatte a mano (tolti e uid degli aggiunti, senza quelle della ricerca). */
const firmaAMano = (m: Modifiche) => [...[...m.tolti].filter(id => !m.ricerca?.has(id)).sort(), "|", ...m.aggiunti.filter(a => !m.ricerca?.has(a.uid)).map(a => a.uid).sort()].join(",");

/** (04/12/2026, utente) produzioni a frammenti che si possono proteggere in MASSIMIZZA, con le icone. */
const PROD_PROTETTE = ["adm", "mod", "rin", "imm"] as const;
const PROD_ICONE: Record<(typeof PROD_PROTETTE)[number], { icona: string; nome: "prodMassAid" | "prodOneUpKit" | "prodRenovationKit" | "prodStoreBuilding" }> = {
  adm: { icona: I.iconAiuto, nome: "prodMassAid" }, mod: { icona: I.iconOneUp, nome: "prodOneUpKit" },
  rin: { icona: I.iconRinn, nome: "prodRenovationKit" }, imm: { icona: I.iconImm, nome: "prodStoreBuilding" },
};

export default function PannelloTps({ citta, m, candidati, uso, setUso, bersaglio, setBersaglio, celleSbloccate, onSoluzione, bloccato = false, lucchetti, onProtetti, uiLang }: Props) {
  const valori = candidati.valori;
  const oggi = candidati.produzioneOggi;
  const dopo = useMemo(() => (valori && candidati.produzioneConModifiche ? candidati.produzioneConModifiche(m, valori) : undefined), [candidati, m, valori]);
  /** (04/12/2026) Valori militari con le modifiche, alleati messi nelle stanze nuove e persi */
  const militariDopo = useMemo(() => (valori && candidati.militariConModifiche ? candidati.militariConModifiche(m, valori) : null), [candidati, m, valori]);
  const eraGiocatore = candidati.eraGiocatore ?? FALLBACK_ERA;
  const eraAttuale = AGE_BY_CODE.get(eraGiocatore)?.id ?? -1;
  const [cerca, setCerca] = useState("");

  // ── Possibili bersagli in città e in inventario (accelerabili, non GE), dal migliore per l'uso
  const possibili = useMemo(() => {
    if (!valori) return [];
    const visti = new Map<string, { b: Bersaglio; v: number }>();
    const prova = (x: Bersaglio) => {
      const st = valori(x.entityId, x.fonte, x.era)?.b;
      if (!st || st.isGreatBuilding || noRush(st)) return;
      const v = misura(st, uso), k = `${x.entityId}|${x.era ?? ""}`;
      if (v > 0 && (visti.get(k)?.v ?? -1) < v) visti.set(k, { b: x, v });
    };
    for (const b of citta) if (b.type !== "street" && !b.isGreatBuilding && !b.isInactive) prova({ entityId: b.entityId, nome: b.name, fonte: "citta", era: b.era });
    for (const r of candidati.inventarioEre ?? []) prova({ entityId: r.c.entityId, nome: r.c.name, fonte: "inv", ...(r.era ? { era: r.era } : {}) });
    return [...visti.values()].sort((a, b) => b.v - a.v).slice(0, 12);
  }, [valori, citta, candidati.inventarioEre, uso]);

  // ricerca nel database (almeno 2 lettere): l'ultimo livello di ogni famiglia
  const trovati = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    if (q.length < 2 || !valori) return [];
    // (solo chi si può accelerare e dà PF o beni)
    const out: Bersaglio[] = [];
    for (const f of candidati.database) {
      if (out.length >= 8) break;
      if (f.isGreatBuilding || !f.name.toLowerCase().includes(q)) continue;
      const c = f.livelli[f.livelli.length - 1]!, st = valori(c.entityId, "db")?.b;
      if (!st || noRush(st) || !((st.fp || 0) + (st.beni || 0) + (st.benip || 0) + (st.benis || 0) + (st.benisp || 0) + (st.benig || 0))) continue;
      out.push({ entityId: c.entityId, nome: c.name, fonte: "db" });
    }
    return out;
  }, [cerca, candidati.database, valori]);

  // bersaglio in uso: quello scelto, altrimenti il migliore proposto
  const scelto = bersaglio ?? possibili[0]?.b ?? null;
  const stat = scelto && valori ? valori(scelto.entityId, scelto.fonte, scelto.era)?.b : undefined;
  const raccolta = (p?: Produzione) => (p && stat && scelto
    ? unaRaccolta(scelto.entityId, stat as unknown as Record<string, unknown>, scelto.era ?? eraGiocatore, isAllAgeBuildingId(scelto.entityId), eraAttuale,
      { pf: p.boostPf, beni: p.boostBeni, beniSp: p.boostBeniSp }, candidati.ingressoProduzione?.ere ?? { codici: {}, speciali: {} })
    : undefined);
  const raccoltaOggi = raccolta(oggi), raccoltaDopo = raccolta(dopo);
  const tpsOggi = (oggi?.frammenti.fsp ?? 0) / 30, tpsDopo = (dopo?.frammenti.fsp ?? 0) / 30;

  // ── MASSIMIZZA TUTTO: worker che cercano tolti/messi con la Differenza PF + beni più alta
  const [soluzioni, setSoluzioni] = useState<SoluzioneTutto[]>([]);
  const [cercando, setCercando] = useState(false);
  useLavoroAperto("massimizza", cercando || soluzioni.length > 0);
  // (05/12/2026, utente) tutti i parametri del pannello si ricordano (letti una volta al montaggio)
  const [par0] = useState(leggiParametri);
  /** Anche gli edifici limitati dell'inventario (spento: rendono solo finché non scadono) */
  const [conLimitati, setConLimitati] = useState(par0.conLimitati);
  // (05/12/2026, utente) solo edifici senza strada dall'inventario: nelle città dense quelli con strada
  // sono difficili da piazzare davvero (spenti di default)
  const [soloSenzaStrada, setSoloSenzaStrada] = useState(par0.soloSenzaStrada);
  /** (04/12/2026, utente) Uso dei TPS prodotti (spento di default, utente 04/12): spento, niente colonne dei TPS e la
   *  Differenza (e MASSIMIZZA PF & BENI) guardano solo la produzione della città. */
  const [usaTps, setUsaTps] = useState(par0.usaTps);
  const [scelta, setScelta] = useState<string | null>(null);
  // (08/12/2026, utente) pannello "Come funziona Massimizza"
  const [aiuto, setAiuto] = useState(false);
  const chiudiAiuto = useCallback(() => setAiuto(false), []);
  /** (04/12/2026) cosa ha cercato l'ultima ricerca (PF e beni o Campi) e la misura dei Campi */
  /** (07/12/2026, utente) al posto degli slider e di ALL GREEN: per PF, beni, Campi e Spedizioni Libera
   *  (non conta), Tieni (non sotto la tolleranza) o Aumenta (Tieni + farla crescere) */
  const [modi, setModi] = useState(par0.modi);
  const [tolleranza, setTolleranza] = useState(par0.tolleranza);
  // (07/12/2026, utente) ⚖️ Bilancia Campi / Spedizioni: le quattro statistiche il più uguali possibile
  const [bilancia, setBilancia] = useState(par0.bilancia);
  const nAumenta = OBIETTIVI.filter(k => modi[k] === "aumenta").length
    + (bilancia.campi && modi.campi !== "libera" ? 1 : 0) + (bilancia.sped && modi.sped !== "libera" ? 1 : 0);
  const prodConta = modi.pf !== "libera" || modi.beni !== "libera";
  /** (04/12/2026, utente) IQ protette (tutte, al 100% di oggi, di base) */
  const [protIq, setProtIq] = useState(par0.protIq);
  const [sogliaIq, setSogliaIq] = useState(par0.sogliaIq);
  // (04/12/2026, utente) edifici militari (Tana dei furfanti, caserme…) intoccabili: servono per le truppe
  const [protMil, setProtMil] = useState(par0.protMil);
  // (04/12/2026, utente) produzioni a frammenti da proteggere (spente di default): chi le dà non si toglie
  const [protProd, setProtProd] = useState(par0.protProd);
  // (04/12/2026, utente) lucchetti sui beni delle ere passate: le copie che li producono non si tolgono
  // (ricordati fra una visita e l'altra)
  // (04/12/2026, utente) "Modifiche massime" per le prove: 0 = nessun limite (ricordato dal 05/12)
  const [maxModifiche, setMaxModifiche] = useState(par0.maxModifiche);
  // (15/12/2026, utente) Edifici di produzione (missioni "Porta a termine N produzioni da …"): 0 = niente
  const [prodMin, setProdMin] = useState(par0.prodMin);
  // (15/12/2026, utente) switch: spento non contano; acceso almeno `prodMin` (all'accensione quelli di oggi)
  const [prodOn, setProdOn] = useState(par0.prodOn);
  const [aiutoProd, setAiutoProd] = useState(false);
  /** Edifici di produzione in città oggi (collegati e attivi), accanto al campo */
  const prodOggi = useMemo(() => (valori ? citta.filter(b => b.type !== "street" && !b.isInactive && !candidati.copieScollegate?.has(b.mapEntityId)
    && !!valori(b.entityId, "citta", b.era)?.b.prodMat).length : 0), [citta, valori, candidati.copieScollegate]);
  const minimoProd = prodOn ? prodMin : 0;
  const [ereBloccate, setEreBloccate] = useState<ReadonlySet<number>>(leggiEreBloccate);
  const cambiaEra = (era: number) => setEreBloccate(x => {
    const n = new Set(x); if (n.has(era)) n.delete(era); else n.add(era);
    try { localStorage.setItem(MM_ERE_BLOCCATE_KEY, JSON.stringify([...n])); } catch { /* storage non disponibile */ }
    return n;
  });
  useEffect(() => {
    const p: Parametri = { modi, bilancia, tolleranza, maxModifiche, prodOn, prodMin, usaTps, conLimitati, soloSenzaStrada, protMil, protIq, sogliaIq, protProd };
    try { localStorage.setItem(MM_PARAMETRI_KEY, JSON.stringify(p)); } catch { /* storage non disponibile */ }
  }, [modi, bilancia, tolleranza, maxModifiche, prodOn, prodMin, usaTps, conLimitati, soloSenzaStrada, protMil, protIq, sogliaIq, protProd]);
  const lavoratori = useRef<Worker[]>([]);
  /** copie della città per unità e righe dell'inventario della ricerca in corso (per ricostruire le modifiche) */
  const mappa = useRef<Mappa | null>(null);
  // (04/12/2026, utente) tempo trascorso della ricerca senza fine, sul pulsantone
  const [secondi, setSecondi] = useState(0);
  const secondiRef = useRef(0);
  useEffect(() => {
    if (!cercando) return;
    const t0 = Date.now(); setSecondi(0); secondiRef.current = 0;
    const id = setInterval(() => { secondiRef.current = Math.floor((Date.now() - t0) / 1000); setSecondi(secondiRef.current); }, 1000);
    return () => clearInterval(id);
  }, [cercando]);
  const fermaTutto = () => {
    lavoratori.current.forEach(w => w.terminate()); lavoratori.current = []; setCercando(false);
    // (05/12/2026) il tempo di questa ricerca si somma a quello già fatto (per il checkpoint)
    const fatti = secondiRef.current; secondiRef.current = 0; setSecondi(0);
    setSecondiPrima(p => p + fatti);
  };
  useEffect(() => () => lavoratori.current.forEach(w => w.terminate()), []);
  /** (14/12/2026) Una copia della città per MASSIMIZZA: gruppo dell'ingresso da cui esce (ed/gr, -1 se non
   *  produce o è spenta), valori e se le opzioni di adesso (o il lucchetto) la proteggono. null = mai
   *  toccata (strade, municipio, GE). */
  const indiceEd = useMemo(() => new Map((candidati.ingressoProduzione?.edifici ?? []).map((e, i) => [e.id, i])), [candidati.ingressoProduzione]);
  const analizza = (b: CityMapBuilding) => {
    const ingresso = candidati.ingressoProduzione;
    if (!ingresso || !valori || b.type === "street" || b.type === "main_building" || b.isGreatBuilding) return null;
    const riserveRah = ereBloccate.size > 0 && ingresso.ge.some(g => (g.gbRiserve ?? 0) > 0);
    const spenta = b.isInactive || !!candidati.copieScollegate?.has(b.mapEntityId);
    let ed = spenta ? -1 : indiceEd.get(b.entityId) ?? -1, gr = -1;
    if (ed >= 0) {
      const gruppi = ingresso.edifici[ed]!.gruppi;
      gr = gruppi.findIndex(g => g.age === b.era && g.on > 0);
      if (gr < 0) gr = gruppi.findIndex(g => g.on > 0);
      if (gr < 0) ed = -1;
    }
    const vb = valori(b.entityId, "citta", b.era)?.b;
    const protetta = !!lucchetti?.has(b.entityId)
      || (protMil && (b.isMilitary || isMilitaryBuildingId(b.entityId)))
      // fabbriche di beni (G_) di un'era bloccata: la Royal Albert Hall vi distribuisce le riserve
      || (riserveRah && b.entityId.startsWith("G_") && ereBloccate.has(AGE_BY_CODE.get(b.entityId.split("_")[1] ?? "")?.id ?? -99))
      || (ed >= 0 && ereBloccate.size > 0 && (() => { const e = ingresso.edifici[ed]!, g = e.gruppi[gr]!; return ereBeniGruppo(g.s, g.age, e.tutteLeEre, ingresso).some(x => ereBloccate.has(x)); })())
      || (!!vb && PROD_PROTETTE.some(k => protProd[k] && (vb[k] ?? 0) > 0))
      // (08/12/2026, utente) puzzle: protetti TUTTI gli edifici che danno frammenti (come l'icona in Città)
      || (protProd.tutti && !!candidati.frammenti?.produce(b.entityId));
    return { ed, gr, spenta, vb, protetta };
  };
  // (14/12/2026, utente) le copie protette dalle opzioni (non dal lucchetto) vanno a Modifica città
  useEffect(() => {
    if (!onProtetti) return;
    const ids = new Set<string>();
    for (const b of citta) {
      if (b.type === "street" || b.type === "main_building") continue;
      if (b.isGreatBuilding) { ids.add(b.mapEntityId); continue; }
      if (lucchetti?.has(b.entityId)) continue;
      if (analizza(b)?.protetta) ids.add(b.mapEntityId);
    }
    onProtetti(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [citta, candidati, valori, lucchetti, protMil, protProd, ereBloccate, onProtetti]);
  /** (05/12/2026) La richiesta della ricerca con le impostazioni di adesso, e la mappa indice → copie/righe. */
  const preparaRichiesta = (): { req: Omit<RichiestaTutto, "seme">; mp: Mappa } | null => {
    const ingresso = candidati.ingressoProduzione;
    if (!ingresso || !valori) return null;
    // (14/12/2026, utente) le modifiche fatte a mano restano: la ricerca parte da lì. Quelle che il motore
    // non sa rappresentare (GE, edifici senza valori) contano solo per spazio e popolazione.
    // (quelle venute da una soluzione scelta prima, `m.ricerca`, non sono a mano: la ricerca le rifà)
    const manTolti = new Set([...m.tolti].filter(id => !m.ricerca?.has(id)));
    const manAgg = m.aggiunti.filter(a => !m.ricerca?.has(a.uid));
    let fuoriCelle = 0, fuoriPop = 0;
    const fuoriTolti: string[] = [], fuoriAggiunti: Aggiunto[] = [];
    const usati = new Set<string>();
    const stanzeDi = (b?: Building | null) => (b && b.ally > 0 && (b.allyType || "M") === "M" ? b.ally : 0);
    const milDi = (b?: Building | null) => (b ? [0, 1, 2, 3].map(i => (b.general[i] ?? 0) + (b.gbg[i] ?? 0)) : [0, 0, 0, 0]);
    const milSDi = (b?: Building | null) => (b ? [0, 1, 2, 3].map(i => (b.general[i] ?? 0) + (b.sped[i] ?? 0)) : [0, 0, 0, 0]);
    const iqDi = (b?: Building | null) => (b ? [0, 1, 2, 3].map(i => b.iq[i] ?? 0) : [0, 0, 0, 0]);
    // città: copie uguali (stesso gruppo che produce, o che non produce) insieme; GE e municipio esclusi
    const unita = new Map<string, { eid: string; ids: string[]; ed: number; gr: number; costo: number; pop: number; mil: number[]; milS: number[]; stanze: number; iq: number[]; azioni: number; prod: number }>();
    // (15/12/2026) Edifici di produzione che restano comunque (fuori dalle unità o protetti)
    let prodFisse = 0;
    const contaProd = (b: CityMapBuilding, vb?: Building | null) => !!vb?.prodMat && !b.isInactive && !candidati.copieScollegate?.has(b.mapEntityId);
    const mezzaStrada = (w: number, h: number, road: number) => (road > 0 ? Math.min(w, h) / 2 : 0);
    for (const b of citta) {
      const manuale = manTolti.has(b.mapEntityId);
      const a = analizza(b);
      if (!a) {
        if (!manuale && contaProd(b, valori(b.entityId, "citta", b.era)?.b)) prodFisse++;
        // tolto a mano ma fuori dalla ricerca (GE): libera il suo spazio e la sua popolazione
        if (manuale && b.type !== "street" && b.type !== "main_building") {
          fuoriTolti.push(b.mapEntityId); fuoriCelle += b.w * b.h + mezzaStrada(b.w, b.h, b.roadLevel);
          fuoriPop -= b.isInactive ? 0 : valori(b.entityId, "citta", b.era)?.b.pop ?? 0;
        }
        continue;
      }
      // protetta dalle opzioni: fuori dalla ricerca, a meno che tu non l'abbia già tolta a mano
      if (a.protetta && !manuale) { if (contaProd(b, a.vb)) prodFisse++; continue; }
      const { ed, gr, spenta, vb } = a;
      const popCopia = vb?.pop ?? 0;
      const prod = contaProd(b, vb) ? 1 : 0;
      // (15/12/2026) un Edificio di produzione spento non conta: non nella stessa unità di quelli accesi
      const k = `${b.entityId}|${b.era ?? ""}|${ed}|${gr}${vb?.prodMat ? `|${prod}` : ""}`;
      const u = unita.get(k);
      if (u) u.ids.push(b.mapEntityId);
      else unita.set(k, { eid: b.entityId, ids: [b.mapEntityId], ed, gr, costo: b.w * b.h + mezzaStrada(b.w, b.h, b.roadLevel), pop: spenta && popCopia > 0 ? 0 : popCopia,
        // Campi: una copia spenta (inattiva o scollegata) non dà valori; le stanze di una scollegata non contano
        mil: spenta ? [0, 0, 0, 0] : milDi(vb), milS: spenta ? [0, 0, 0, 0] : milSDi(vb), stanze: candidati.copieScollegate?.has(b.mapEntityId) ? 0 : stanzeDi(vb),
        iq: spenta ? [0, 0, 0, 0] : iqDi(vb), azioni: spenta ? 0 : vb?.iqAzioni ?? 0, prod });
    }
    // copie tolte a mano per prime (le soluzioni tolgono le prime n copie di ogni unità)
    for (const u of unita.values()) u.ids.sort((x, y) => Number(manTolti.has(y)) - Number(manTolti.has(x)));
    // un gruppo non può perdere più copie di quelle che producono (quelle tolte a mano restano)
    for (const u of unita.values()) if (u.ed >= 0) {
      const aMano = u.ids.filter(id => manTolti.has(id)).length;
      u.ids = u.ids.slice(0, Math.max(0, ingresso.edifici[u.ed]!.gruppi[u.gr]!.on, aMano));
    }
    for (const u of unita.values()) for (const id of u.ids) usati.add(id);
    // (04/12/2026) Campi: totale di oggi senza gli alleati militari attivi, % dei GE, alleati militari dal più forte
    const righeMil = candidati.militariOggi ?? [];
    const rR = righeMil.find(r => r.modalita === "battleground" && r.colore === "red"), rB = righeMil.find(r => r.modalita === "battleground" && r.colore === "blue");
    const quattro = (st: AlleatoMilitare["stats"]) => [0, 1, 2, 3].map(i => (st.general[i] ?? 0) + (st.gbg[i] ?? 0));
    const quattroIq = (st: AlleatoMilitare["stats"]) => [0, 1, 2, 3].map(i => st.iq[i] ?? 0);
    const quattroS = (st: AlleatoMilitare["stats"]) => [0, 1, 2, 3].map(i => (st.general[i] ?? 0) + (st.sped[i] ?? 0));
    const somma4 = (q: number[]) => q.reduce((s, x) => s + x, 0);
    // alleati militari dal più forte nei Campi e nelle Spedizioni (Aumenta conta il doppio di Tieni,
    // Libera niente; lo stesso ordine per IQ e Spedizioni)
    const pesoModo = (m: Modo) => (m === "aumenta" ? 2 : m === "tieni" ? 1 : 0);
    const pC = pesoModo(modi.campi), pS = pesoModo(modi.sped);
    const qs = pC + pS > 0 ? pS / (pC + pS) : 0.5, forza = (st: AlleatoMilitare["stats"]) => (1 - qs) * somma4(quattro(st)) + qs * somma4(quattroS(st));
    const militariAll = (candidati.alleatiMilitari ?? []).filter(a => a.tipo === "M").sort((a, z) => forza(z.stats) - forza(a.stats));
    const attivi = militariAll.filter(a => a.attivo);
    const attiviOggi = attivi.reduce((acc, a) => quattro(a.stats).map((x, i) => acc[i]! + x), [0, 0, 0, 0]);
    const attiviOggiIq = attivi.reduce((acc, a) => quattroIq(a.stats).map((x, i) => acc[i]! + x), [0, 0, 0, 0]);
    const attiviOggiS = attivi.reduce((acc, a) => quattroS(a.stats).map((x, i) => acc[i]! + x), [0, 0, 0, 0]);
    const sR = righeMil.find(r => r.modalita === "guild_expedition" && r.colore === "red"), sB = righeMil.find(r => r.modalita === "guild_expedition" && r.colore === "blue");
    const qR = righeMil.find(r => r.modalita === "guild_raids" && r.colore === "red"), qB = righeMil.find(r => r.modalita === "guild_raids" && r.colore === "blue");
    const militare: MilitareTutto | undefined = rR && rB ? {
      base: [rR.totA, rR.totD, rB.totA, rB.totD].map((x, i) => x - attiviOggi[i]!),
      pct: [rR.pA, rR.pD, rB.pA, rB.pD],
      alleati: militariAll.map(a => quattro(a.stats)),
      stanze: candidati.stanzeMilitariOggi ?? 0,
      ...(qR && qB ? { iq: { base: [qR.totA, qR.totD, qB.totA, qB.totD].map((x, i) => x - attiviOggiIq[i]!), pct: [qR.pA, qR.pD, qB.pA, qB.pD],
        alleati: militariAll.map(a => quattroIq(a.stats)), azioni: candidati.azioniIqOggi ?? 0 } } : {}),
      // (07/12/2026, utente) Spedizioni come i Campi
      ...(sR && sB ? { sped: { base: [sR.totA, sR.totD, sB.totA, sB.totD].map((x, i) => x - attiviOggiS[i]!), pct: [sR.pA, sR.pD, sB.pA, sB.pD],
        alleati: militariAll.map(a => quattroS(a.stats)) } } : {}),
    } : undefined;
    const listaCitta = [...unita.values()].filter(u => u.ids.length);
    // tolte a mano rimaste fuori dalle unità (oltre le copie che producono): solo spazio e popolazione
    for (const b of citta) if (manTolti.has(b.mapEntityId) && !usati.has(b.mapEntityId) && !fuoriTolti.includes(b.mapEntityId) && analizza(b)) {
      fuoriTolti.push(b.mapEntityId); fuoriCelle += b.w * b.h + mezzaStrada(b.w, b.h, b.roadLevel);
      fuoriPop -= b.isInactive ? 0 : valori(b.entityId, "citta", b.era)?.b.pop ?? 0;
    }
    // aggiunti a mano: dall'inventario per riga, dal database per edificio ed era
    const aManoInv = new Map<string, Aggiunto[]>(), aManoDb = new Map<string, Aggiunto[]>();
    for (const a of manAgg) {
      const mappaA = a.fonte === "db" ? aManoDb : aManoInv, k = a.fonte === "db" ? chiaveInv(a.c.entityId, a.era) : chiaveAggiunto(a);
      mappaA.set(k, [...(mappaA.get(k) ?? []), a]);
    }
    // (03/12/2026, utente) senza i limitati, se non chiesti: una città "strutturale" non conta su chi scade
    const righeInv = (candidati.inventarioEre ?? []).filter(r => {
      const st = !r.c.isGreatBuilding && (r.c.qty ?? 0) > 0 ? valori(r.c.entityId, "inv", r.era)?.b : undefined;
      if (st && aManoInv.has(r.key)) return true;   // messa a mano: c'è sempre, qualunque filtro
      // (08/12/2026, utente) mai gli edifici dei set: i loro bonus valgono solo con il set accanto
      return !!st && !inUnSet(r.c.entityId) && (conLimitati || !(st.time > 0)) && !(soloSenzaStrada && r.c.roadLevel > 0);
    });
    const righeDb: CandidatoEra[] = [];
    for (const [k, l] of aManoDb) {
      const a0 = l[0]!;
      if (!a0.c.isGreatBuilding && valori(a0.c.entityId, "db", a0.era)) righeDb.push({ key: "db:" + k, c: { ...a0.c, qty: l.length, consumo: {} }, ...(a0.era ? { era: a0.era } : {}) });
    }
    // (15/12/2026, utente) Edifici di produzione: fino a FABBRI_FINTI Fabbri dell'Età del Bronzo, che tutti
    // possono costruire (anche con "solo senza strada": sono il jolly); con quelli messi a mano dal Database
    if (minimoProd > 0) {
      const k = "db:" + chiaveInv(FABBRO), r = righeDb.find(x => x.key === k);
      const c = candidati.database.flatMap(f => f.livelli).find(x => x.entityId === FABBRO);
      if (r) r.c = { ...r.c, qty: (r.c.qty ?? 0) + FABBRI_FINTI };
      else if (c && valori(FABBRO, "db")) righeDb.push({ key: k, c: { ...c, qty: FABBRI_FINTI, consumo: {} } });
    }
    const righe = [...righeInv, ...righeDb];
    const manuali = righe.map(r => (r.key.startsWith("db:") ? aManoDb.get(r.key.slice(3)) : aManoInv.get(r.key)) ?? []);
    // aggiunti a mano che la ricerca non sa rappresentare (GE, senza valori): solo spazio e popolazione
    const rappresentati = new Set(manuali.flat());
    for (const a of manAgg) if (!rappresentati.has(a)) {
      fuoriAggiunti.push(a); fuoriCelle -= a.c.w * a.c.h + mezzaStrada(a.c.w, a.c.h, a.c.roadLevel);
      fuoriPop += valori(a.c.entityId, a.fonte, a.era)?.b.pop ?? 0;
    }
    // (14/12/2026, utente) gli spazi vuoti con strada occupano anche metà del lato corto di strada
    for (const x of m.spazi ?? []) if (x.strada) fuoriCelle -= mezzaStrada(x.w, x.h, 1);
    for (const a of fuoriAggiunti) if (valori(a.c.entityId, a.fonte, a.era)?.b.prodMat) prodFisse++;
    const inv = righe.map(r => {
      const st = valori(r.c.entityId, r.key.startsWith("db:") ? "db" : "inv", r.era)!.b;
      return { key: r.key, id: r.c.entityId, age: r.era ?? eraGiocatore, tutteLeEre: isAllAgeBuildingId(r.c.entityId), s: st as unknown as Record<string, unknown>,
        qty: r.c.qty ?? 0, consumo: { ...(r.c.consumo ?? {}) }, costo: r.c.w * r.c.h + mezzaStrada(r.c.w, r.c.h, r.c.roadLevel), pop: st.pop || 0,
        mil: milDi(st), milS: milSDi(st), stanze: stanzeDi(st), iq: iqDi(st), azioni: st.iqAzioni || 0, ...(st.prodMat ? { prod: 1 } : {}) };
    });
    // (07/12/2026, utente) famiglie con limite di copie (Mercati Eterni…): copie in città che il motore
    // non può toccare (protette, con lucchetto, scollegate…) = tutte − quelle delle unità
    const famIdx = new Map<string, number>(), famiglie: Array<{ max: number; fisse: number }> = [];
    const famDi = (id: string) => {
      const l = limiteDi(id);
      if (!l) return undefined;
      let k = famIdx.get(l.famiglia);
      if (k === undefined) { k = famiglie.length; famIdx.set(l.famiglia, k); famiglie.push({ max: l.max, fisse: 0 }); }
      return k;
    };
    for (const b of citta) { const k = famDi(b.entityId); if (k !== undefined) famiglie[k]!.fisse++; }
    const famUnita = listaCitta.map(u => famDi(u.eid));
    famUnita.forEach((k, i) => { if (k !== undefined) famiglie[k]!.fisse -= listaCitta[i]!.ids.length; });
    const famInv = inv.map(v => famDi(v.id));
    for (const id of fuoriTolti) { const b = citta.find(x => x.mapEntityId === id), k = b ? famDi(b.entityId) : undefined; if (k !== undefined) famiglie[k]!.fisse--; }
    const fissi = { tolti: listaCitta.map(u => u.ids.filter(id => manTolti.has(id)).length), messi: manuali.map(l => l.length) };
    const celle = riepilogoCelle(citta, celleSbloccate);
    const req: Omit<RichiestaTutto, "seme"> = {
      ingresso, citta: listaCitta.map(({ ed, gr, costo, pop, ids, mil, milS, stanze, iq, azioni, prod }, i) => ({ ids, ed, gr, costo, pop, mil, milS, stanze, iq, azioni, ...(prod ? { prod } : {}), ...(famUnita[i] !== undefined ? { fam: famUnita[i] } : {}) })),
      inv: inv.map((v, i) => (famInv[i] !== undefined ? { ...v, fam: famInv[i] } : v)), famiglie, scorte: { ...(candidati.scorte ?? {}) },
      militare, modi, bilancia, tolleranza: tolleranza / 100, maxModifiche,
      protezioneIq: { soglia: sogliaIq / 100, azioni: protIq.azioni, rosse: protIq.rosse, blu: protIq.blu },
      bersaglio: prodConta && usaTps && scelto && stat ? { id: scelto.entityId, s: stat as unknown as Record<string, unknown>, age: scelto.era ?? eraGiocatore, tutteLeEre: isAllAgeBuildingId(scelto.entityId) } : null,
      popOggi: (candidati.popolazioneLibera ?? 1e12) + fuoriPop, libere: celle.libere + fuoriCelle, strade: celle.stradeAttuali, tempoMs: DURATA_TUTTO_MS,
      ...(fissi.tolti.some(x => x) || fissi.messi.some(x => x) ? { fissi } : {}),
      ...(minimoProd > 0 ? { produzione: { minimo: minimoProd, fisse: prodFisse } } : {}),
    };
    return { req, mp: { citta: listaCitta.map(u => u.ids), inv: righe, manuali, fissi, fissiIds: [...manTolti], fuoriTolti, fuoriAggiunti, firma: firmaAMano(m) } };
  };
  /** (05/12/2026) Soluzione per identità (copie tolte per mapEntityId, righe dell'inventario per chiave):
   *  resta valida fra una ricerca e l'altra e nei checkpoint. */
  type SolIdentita = { tolti: string[]; messi: Array<{ riga: string; n: number }> };
  const aIdentita = (sol: SoluzioneTutto, mp: Mappa): SolIdentita => ({
    tolti: sol.tolti.flatMap((n, i) => mp.citta[i]?.slice(0, n) ?? []),
    messi: sol.messi.flatMap((n, i) => (n > 0 && mp.inv[i] ? [{ riga: mp.inv[i]!.key, n }] : [])),
  });
  /** Da identità a indici della mappa nuova; null se una copia o una riga non c'è più. */
  const daIdentita = (x: SolIdentita, mp: Mappa): { tolti: number[]; messi: number[] } | null => {
    const dove = new Map<string, number>();
    mp.citta.forEach((ids, i) => ids.forEach(id => dove.set(id, i)));
    const tolti = new Array<number>(mp.citta.length).fill(0), messi = new Array<number>(mp.inv.length).fill(0);
    for (const id of x.tolti) { const i = dove.get(id); if (i === undefined) return null; tolti[i]!++; }
    for (const { riga, n } of x.messi) { const i = mp.inv.findIndex(r => r.key === riga); if (i < 0 || n > (mp.inv[i]!.c.qty ?? 0)) return null; messi[i]! += n; }
    return { tolti, messi };
  };
  // (05/12/2026, utente) secondi di ricerca già fatti (checkpoint e ricerche precedenti)
  const [secondiPrima, setSecondiPrima] = useState(0);
  const avviaTutto = () => {
    if (cercando) return;
    const pr = preparaRichiesta();
    if (!pr) return;
    // (05/12/2026, utente) si riparte dalle soluzioni in lista (anche caricate da un checkpoint)
    const vecchia = mappa.current;
    const iniziali = vecchia ? soluzioni.map(s => daIdentita(aIdentita(s, vecchia), pr.mp)).filter((x): x is { tolti: number[]; messi: number[] } => !!x) : [];
    const req = { ...pr.req, ...(iniziali.length ? { iniziali } : {}) };
    mappa.current = pr.mp;
    if (!iniziali.length) setSecondiPrima(0);
    setScelta(null); setCercando(true);
    // (15/12/2026) fino a 8 worker (erano 4): ognuno cerca per conto suo con un seme diverso
    const quanti = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
    const liste: SoluzioneTutto[][] = Array.from({ length: quanti }, () => []);
    let finiti = 0;
    const seme0 = Date.now() % 100000;
    lavoratori.current = Array.from({ length: quanti }, (_, i) => {
      const w = new LavoratoreTutto();
      w.onmessage = (e: MessageEvent<{ tipo: "progresso" | "fine"; soluzioni: SoluzioneTutto[] }>) => {
        liste[i] = e.data.soluzioni;
        setSoluzioni(unisciSoluzioni(liste));
        if (e.data.tipo === "fine" && ++finiti === quanti) fermaTutto();
      };
      w.onerror = () => { if (++finiti === quanti) fermaTutto(); };
      w.postMessage({ ...req, seme: seme0 * 10 + i + 1 });
      return w;
    });
  };
  // ── (05/12/2026, utente) Checkpoint: "Salva risultati" scarica impostazioni e soluzioni (per identità
  // delle copie), "Carica risultati" le rimette e ricalcola le soluzioni con la città di adesso.
  const [avvisoCk, setAvvisoCk] = useState<{ testo: string; errore: boolean } | null>(null);
  // (05/12/2026, utente) l'avviso sparisce da solo: 4 s se tutto bene, 8 s per gli errori
  useEffect(() => {
    if (!avvisoCk) return;
    const id = setTimeout(() => setAvvisoCk(null), avvisoCk.errore ? 8000 : 4000);
    return () => clearTimeout(id);
  }, [avvisoCk]);
  const fileRef = useRef<HTMLInputElement>(null);
  const salvaRisultati = () => {
    const mp = mappa.current;
    if (!mp || !soluzioni.length) return;
    const id = candidati.identita;
    const dati = {
      formato: "foe-optimizer-massimizza", versione: 1, data: new Date().toISOString(),
      citta: id ?? null, secondi: secondiPrima + secondiRef.current,
      impostazioni: { modi, bilancia, tolleranza, maxModifiche, prodOn, prodMin, usaTps, conLimitati, soloSenzaStrada, protMil, protIq, sogliaIq, protProd,
        ereBloccate: [...ereBloccate], uso, bersaglio },
      soluzioni: soluzioni.map(x => aIdentita(x, mp)),
    };
    const blob = new Blob([JSON.stringify(dati)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(id?.nome || "citta").replace(/[^\w.-]+/g, "_")}-massimizza-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  /** Soluzioni del checkpoint da ricalcolare dopo che le impostazioni caricate sono entrate nello stato. */
  const [daCaricare, setDaCaricare] = useState<{ soluzioni: SolIdentita[]; secondi: number } | null>(null);
  const caricaRisultati = async (file: File) => {
    setAvvisoCk(null);
    let d: Record<string, unknown>;
    try { d = JSON.parse(await file.text()) as Record<string, unknown>; } catch { setAvvisoCk({ testo: t("mmCkNonValido", uiLang) as string, errore: true }); return; }
    if (d.formato !== "foe-optimizer-massimizza" || !Array.isArray(d.soluzioni) || !d.impostazioni || typeof d.impostazioni !== "object") {
      setAvvisoCk({ testo: t("mmCkNonValido", uiLang) as string, errore: true }); return;
    }
    const c = d.citta as { playerId?: number | null; mondo?: string; nome?: string } | null, id = candidati.identita;
    if (c && id && ((c.playerId != null && id.playerId != null && c.playerId !== id.playerId) || (c.mondo && id.mondo && c.mondo !== id.mondo))) {
      setAvvisoCk({ testo: (t("mmCkAltraCitta", uiLang) as string).replace("{nome}", c.nome ?? "?"), errore: true }); return;
    }
    const im = d.impostazioni as Record<string, unknown>;
    const num = (v: unknown, ok: (n: number) => boolean) => (typeof v === "number" && ok(v) ? v : undefined);
    const bool = (v: unknown) => (typeof v === "boolean" ? v : undefined);
    const f = (v: unknown, k: string) => (v && typeof v === "object" && typeof (v as Record<string, unknown>)[k] === "boolean" ? (v as Record<string, boolean>)[k]! : undefined);
    if (im.modi && typeof im.modi === "object") setModi(leggiModi(im.modi));
    setBilancia(b => ({ campi: f(im.bilancia, "campi") ?? b.campi, sped: f(im.bilancia, "sped") ?? b.sped }));
    const tl = num(im.tolleranza, n => (TOLLERANZE as readonly number[]).includes(n)); if (tl !== undefined) setTolleranza(tl);
    const mm = num(im.maxModifiche, n => Number.isInteger(n) && n >= 0 && n <= 999); if (mm !== undefined) setMaxModifiche(mm);
    const pm = num(im.prodMin, okProdMin); if (pm !== undefined) setProdMin(pm);
    const so = num(im.sogliaIq, n => [100, 90, 75, 50].includes(n)); if (so !== undefined) setSogliaIq(so);
    for (const [v, set] of [[im.usaTps, setUsaTps], [im.conLimitati, setConLimitati], [im.soloSenzaStrada, setSoloSenzaStrada], [im.protMil, setProtMil], [im.prodOn, setProdOn]] as const) {
      const b = bool(v); if (b !== undefined) set(b);
    }
    setProtIq(p => ({ azioni: f(im.protIq, "azioni") ?? p.azioni, rosse: f(im.protIq, "rosse") ?? p.rosse, blu: f(im.protIq, "blu") ?? p.blu }));
    setProtProd(p => ({ adm: f(im.protProd, "adm") ?? p.adm, mod: f(im.protProd, "mod") ?? p.mod, rin: f(im.protProd, "rin") ?? p.rin, imm: f(im.protProd, "imm") ?? p.imm, tutti: f(im.protProd, "tutti") ?? p.tutti }));
    if (Array.isArray(im.ereBloccate)) {
      const n = new Set(im.ereBloccate.filter((x): x is number => typeof x === "number"));
      setEreBloccate(n);
      try { localStorage.setItem(MM_ERE_BLOCCATE_KEY, JSON.stringify([...n])); } catch { /* storage non disponibile */ }
    }
    if (typeof im.uso === "string" && USI.some(u => u.id === im.uso)) setUso(im.uso as UsoTps);
    const bs = im.bersaglio as Bersaglio | null | undefined;
    if (bs === null || (bs && typeof bs.entityId === "string")) setBersaglio(bs ?? null);
    const sols = (d.soluzioni as unknown[]).filter((x): x is SolIdentita => !!x && typeof x === "object"
      && Array.isArray((x as SolIdentita).tolti) && Array.isArray((x as SolIdentita).messi));
    setDaCaricare({ soluzioni: sols, secondi: typeof d.secondi === "number" ? d.secondi : 0 });
  };
  // dopo il render con le impostazioni caricate: soluzioni ricalcolate con la città di adesso
  useEffect(() => {
    if (!daCaricare) return;
    setDaCaricare(null);
    const pr = preparaRichiesta();
    if (!pr) { setAvvisoCk({ testo: t("mmCkNonValido", uiLang) as string, errore: true }); return; }
    const iniziali = daCaricare.soluzioni.map(x => daIdentita(x, pr.mp)).filter((x): x is { tolti: number[]; messi: number[] } => !!x);
    const res = iniziali.length ? massimizzaTutto({ ...pr.req, seme: 1, iniziali, soloValuta: true }) : [];
    mappa.current = pr.mp;
    setSoluzioni(unisciSoluzioni([res])); setScelta(null); setSecondiPrima(daCaricare.secondi);
    const scartate = daCaricare.soluzioni.length - iniziali.length;
    setAvvisoCk({ testo: (t("mmCkCaricate", uiLang) as string).replace("{n}", String(res.length)) + (scartate ? " " + (t("mmCkScartate", uiLang) as string).replace("{n}", String(scartate)) : ""), errore: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daCaricare]);
  /** Elenco diradato: la prima, l'ultima e quelle che guadagnano almeno il 3% più dell'ultima tenuta
   *  (con centinaia di soluzioni la lista resterebbe illeggibile). */
  const diradate = useMemo(() => {
    const out: SoluzioneTutto[] = [];
    const normali = soluzioni.filter(s => !s.campione);
    normali.forEach((s, i) => {
      const ult = out[out.length - 1];
      if (!ult || i === normali.length - 1 || s.punteggio >= ult.punteggio * 1.03) out.push(s);
    });
    return out;
  }, [soluzioni]);
  /** (08/12/2026, utente) Fab Four in cima: la migliore per PF, beni, Campi e Spedizioni; una riga sola
   *  se la stessa soluzione vince in più statistiche. */
  const fabFour = useMemo(() => {
    const per = new Map<string, { s: SoluzioneTutto; vince: Obiettivo[] }>();
    for (const k of OBIETTIVI) {
      const s = soluzioni.find(x => x.campione === k);
      if (!s) continue;
      const c = chiaveSol(s), g = per.get(c);
      if (g) g.vince.push(k); else per.set(c, { s, vince: [k] });
    }
    return [...per.values()];
  }, [soluzioni]);
  /** Le modifiche di una soluzione (copie tolte e messe). */
  const daSoluzione = (sol: SoluzioneTutto): Modifiche | null => {
    const mp = mappa.current;
    if (!mp) return null;
    const tolti = new Set<string>(mp.fuoriTolti);
    sol.tolti.forEach((n, i) => mp.citta[i]!.slice(0, n).forEach(id => tolti.add(id)));
    // (14/12/2026) gli aggiunti a mano restano (stessi uid), poi quelli della ricerca
    const aggiunti: Aggiunto[] = [];
    sol.messi.forEach((n, i) => {
      const r = mp.inv[i]!, aMano = mp.manuali[i] ?? [];
      aggiunti.push(...aMano.slice(0, n));
      // (15/12/2026) le righe del database (i Fabbri degli Edifici di produzione) come se messe a mano dal Database
      const db = r.key.startsWith("db:");
      for (let k = aMano.length; k < n; k++) aggiunti.push({ uid: `mt-${sol.modifiche}-${i}-${k}-${Date.now().toString(36)}`, c: db ? { ...r.c, qty: undefined } : r.c, fonte: db ? "db" : "inv", ...(db ? {} : { riga: r.key }), ...(r.era ? { era: r.era } : {}) });
    });
    aggiunti.push(...mp.fuoriAggiunti);
    // (14/12/2026) cosa viene dalla ricerca (non dalle mani): la prossima ricerca può rifarlo
    const aMano = new Set<string>([...mp.fissiIds, ...mp.manuali.flat().map(a => a.uid), ...mp.fuoriAggiunti.map(a => a.uid), ...mp.fuoriTolti]);
    const ricerca = new Set<string>([...[...tolti].filter(id => !aMano.has(id)), ...aggiunti.filter(a => !aMano.has(a.uid)).map(a => a.uid)]);
    return { tolti, aggiunti, ...(ricerca.size ? { ricerca } : {}) };
  };
  /** Ordinamento delle soluzioni (intestazioni cliccabili): di partenza per numero di modifiche. */
  const [ordSol, setOrdSol] = useState<Ordine<"nTolti" | "nMessi" | "modifiche" | "pf" | "beni" | "voto" | "dCampi" | "dSped">>({ k: "voto", dir: -1 }); // (05/12/2026, utente) di base per Voto, dal migliore
  const clicSol = (k: "nTolti" | "nMessi" | "modifiche" | "pf" | "beni" | "voto" | "dCampi" | "dSped") => setOrdSol(o => cambiaOrdine(o, k, x => (x === "modifiche" ? 1 : -1)));
  // (04/12/2026, utente) ogni soluzione con quanto cambia il minimo dei Campi (alleati compresi)
  // (04/12/2026, utente) colonna Campi: sempre la variazione del totale delle quattro statistiche
  const totaleCampiOggi = useMemo(() => campiConBonus(candidati.militariOggi ?? []).reduce((a, x) => a + x, 0), [candidati.militariOggi]);
  const totaleSpedOggi = useMemo(() => spedConBonus(candidati.militariOggi ?? []).reduce((a, x) => a + x, 0), [candidati.militariOggi]);
  const arricchisci = (s: SoluzioneTutto) => {
    const m2 = valori && candidati.militariConModifiche ? daSoluzione(s) : null;
    const righe = m2 && valori && candidati.militariConModifiche ? candidati.militariConModifiche(m2, valori).righe : null;
    const c = righe ? campiConBonus(righe) : null, sp = righe ? spedConBonus(righe) : null;
    const dCampi = c ? c.reduce((a, x) => a + x, 0) - totaleCampiOggi : 0;
    // (07/12/2026, utente) colonna Sped: variazione del totale delle quattro statistiche delle Spedizioni
    const dSped = sp ? sp.reduce((a, x) => a + x, 0) - totaleSpedOggi : 0;
    // (05/12/2026, utente) edifici tolti e messi, per le colonne Tolti e Messi
    // (14/12/2026) solo le modifiche della ricerca, senza quelle fatte a mano
    const fx = mappa.current?.fissi, somma0 = (l?: number[]) => (l ?? []).reduce((a, x) => a + x, 0);
    const nTolti = s.tolti.reduce((a, x) => a + x, 0) - somma0(fx?.tolti), nMessi = s.messi.reduce((a, x) => a + x, 0) - somma0(fx?.messi);
    return { ...s, dCampi, dSped, nTolti, nMessi };
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const conCampi = useMemo(() => diradate.map(arricchisci), [diradate, valori, candidati.militariConModifiche, totaleCampiOggi, totaleSpedOggi]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fabRighe = useMemo(() => fabFour.map(f => ({ ...arricchisci(f.s), vince: f.vince })), [fabFour, valori, candidati.militariConModifiche, totaleCampiOggi, totaleSpedOggi]);
  const ordinate = useMemo(() => ordina(conCampi, ordSol.dir, x => x[ordSol.k], x => String(x.modifiche).padStart(5, "0")), [conCampi, ordSol]);
  /** Colonne della tabella delle soluzioni (intestazione e righe uguali). */
  const colonneSol = "grid grid-cols-[2.25rem_2.25rem_minmax(0,1fr)_3.5rem_3.75rem_3.75rem_3.75rem_3.75rem] gap-x-1";
  /** Carica una soluzione nelle liste (copie tolte e messe). */
  // (14/12/2026) modifiche a mano cambiate dopo la ricerca: le sue soluzioni non si possono più usare
  const manoCambiate = !!mappa.current && soluzioni.length > 0 && mappa.current.firma !== firmaAMano(m);
  const scegli = (sol: SoluzioneTutto) => {
    if (manoCambiate) return;
    const m2 = daSoluzione(sol);
    if (!m2) return;
    setScelta(chiaveSol(sol));
    onSoluzione(m2);
  };

  if (!oggi || !dopo) return null;

  // ── Righe dei Campi (04/12/2026): le quattro statistiche con i bonus e il totale (il minimo tolto: confondeva)
  const campiOggi = campiConBonus(candidati.militariOggi ?? []);
  const campiDopo = militariDopo ? campiConBonus(militariDopo.righe) : campiOggi;
  const spedOggi = spedConBonus(candidati.militariOggi ?? []);
  const spedDopo = militariDopo ? spedConBonus(militariDopo.righe) : spedOggi;
  const somma = (q: readonly number[]) => q.reduce((a, x) => a + x, 0);
  // (15/12/2026, utente) Edifici per materiali (quelli che contano per "Edifici di produzione"): oggi e dopo
  // le modifiche (collegati e attivi; gli aggiunti si contano tutti, il Planner li collega)
  const prodDopo = prodOggi
    - citta.filter(b => m.tolti.has(b.mapEntityId) && b.type !== "street" && !b.isInactive && !candidati.copieScollegate?.has(b.mapEntityId)
      && !!valori?.(b.entityId, "citta", b.era)?.b.prodMat).length
    + m.aggiunti.filter(a => !!valori?.(a.c.entityId, a.fonte, a.era)?.b.prodMat).length;
  type RigaMil = { k: string; icona?: string; nome: string; o: number; d: number; colore?: "red" | "blue"; evid?: boolean; titolo?: string; titoloGruppo?: { icona: string; nome: string; titolo: string } };
  // (04/12/2026, utente) le IQ: azioni in più e le quattro statistiche con i bonus dei GE
  const iqOggi = iqConBonus(candidati.militariOggi ?? []), iqDopo = militariDopo ? iqConBonus(militariDopo.righe) : iqOggi;
  const azOggi = candidati.azioniIqOggi ?? 0, azDopo = militariDopo ? militariDopo.azioni : azOggi;
  const righeIq: RigaMil[] = [
    { k: "qaz", icona: I.iconIQAzioni, nome: t("iqAzioniRiga", uiLang) as string, o: azOggi, d: azDopo, evid: true,
      titoloGruppo: { icona: I.iconIQAtk_A, nome: t("sectionQi", uiLang) as string, titolo: t("iqSottotitolo", uiLang) as string } },
    { k: "q0", icona: I.iconIQAtk_A, nome: t("campiAttRosso", uiLang) as string, o: iqOggi[0], d: iqDopo[0], colore: "red" },
    { k: "q1", icona: I.iconIQDef_A, nome: t("campiDifRosso", uiLang) as string, o: iqOggi[1], d: iqDopo[1], colore: "red" },
    { k: "q2", icona: I.iconIQAtk_D, nome: t("campiAttBlu", uiLang) as string, o: iqOggi[2], d: iqDopo[2], colore: "blue" },
    { k: "q3", icona: I.iconIQDef_D, nome: t("campiDifBlu", uiLang) as string, o: iqOggi[3], d: iqDopo[3], colore: "blue" },
  ];
  const righeCampi: RigaMil[] = [
    { k: "c0", icona: I.iconCampiAtk_A, nome: t("campiAttRosso", uiLang) as string, o: campiOggi[0], d: campiDopo[0], colore: "red" },
    { k: "c1", icona: I.iconCampiDef_A, nome: t("campiDifRosso", uiLang) as string, o: campiOggi[1], d: campiDopo[1], colore: "red" },
    { k: "c2", icona: I.iconCampiAtk_D, nome: t("campiAttBlu", uiLang) as string, o: campiOggi[2], d: campiDopo[2], colore: "blue" },
    { k: "c3", icona: I.iconCampiDef_D, nome: t("campiDifBlu", uiLang) as string, o: campiOggi[3], d: campiDopo[3], colore: "blue" },
    { k: "ctot", icona: I.iconCampi, nome: t("campiTotale", uiLang) as string, o: somma(campiOggi), d: somma(campiDopo), evid: true },
    // (07/12/2026, utente) Spedizioni, subito sotto i Campi e nello stesso formato
    { k: "s0", icona: I.iconSpedAtk_A, nome: t("campiAttRosso", uiLang) as string, o: spedOggi[0], d: spedDopo[0], colore: "red",
      titoloGruppo: { icona: I.iconSpedizioni, nome: t("mmSchedaSpedTitolo", uiLang) as string, titolo: t("tpsTuttoColSpedTotTitle", uiLang) as string } },
    { k: "s1", icona: I.iconSpedDef_A, nome: t("campiDifRosso", uiLang) as string, o: spedOggi[1], d: spedDopo[1], colore: "red" },
    { k: "s2", icona: I.iconSpedAtk_D, nome: t("campiAttBlu", uiLang) as string, o: spedOggi[2], d: spedDopo[2], colore: "blue" },
    { k: "s3", icona: I.iconSpedDef_D, nome: t("campiDifBlu", uiLang) as string, o: spedOggi[3], d: spedDopo[3], colore: "blue" },
    { k: "stot", icona: I.iconSpedizioni, nome: t("campiTotale", uiLang) as string, o: somma(spedOggi), d: somma(spedDopo), evid: true },
    ...righeIq,
  ];

  // ── Righe: PF, beni di gilda, beni speciali, beni per era (dalla più recente), totale
  const ere = [...new Set([...oggi.beniPerEra.keys(), ...dopo.beniPerEra.keys(), ...(raccoltaDopo?.beniPerEra.keys() ?? [])])].sort((a, b) => b - a);
  type Riga = { k: string; icona: string; nome: string; val: (p: Produzione | ReturnType<typeof raccolta>) => number; evid?: boolean; era?: number };
  const nomeEra = (id: number) => { const a = AGES_BY_ID.get(id), n = a ? ageName(a.age, uiLang) : String(id); return uiLang === "en" ? `${n} goods` : `Beni ${n}`; };
  const righe: Riga[] = [
    { k: "pf", icona: I.iconFP, nome: t("prodForgePoints", uiLang) as string, val: p => p?.pf ?? 0 },
    { k: "benig", icona: I.iconBeniG, nome: t("prodGuildGoods", uiLang) as string, val: p => p?.benig ?? 0 },
    { k: "benisp", icona: I.iconBeniSp, nome: t("prodGoodsSpecial", uiLang) as string, val: p => p?.benisp ?? 0 },
    ...ere.map(id => ({ k: `era-${id}`, icona: id === eraAttuale ? I.iconBeni : id < eraAttuale ? I.iconBeniP : I.iconBeniS, nome: nomeEra(id), era: id, val: (p: Produzione | ReturnType<typeof raccolta>) => p?.beniPerEra.get(id) ?? 0 })),
    { k: "tot", icona: I.iconBeni, nome: t("prodGoodsTotal", uiLang) as string, val: p => p?.totaleBeni ?? 0, evid: true },
  ];
  const delta = (v: number) => {
    const d = Math.round(v);
    return d === 0 ? null : <span className={`ml-1 text-[10px] ${d > 0 ? "text-emerald-400" : "text-red-400"}`}>({d > 0 ? "+" : "−"}{formatInt(Math.abs(d))})</span>;
  };
  /** Provenienza dopo il nome (03/12/2026, utente): in città niente, in inventario "(inv)", dal database "· dal database". */
  const etichettaFonte = (f: Bersaglio["fonte"]) => (f === "citta" ? "" : f === "inv" ? " (inv)" : ` · ${t("tpsFonteDb", uiLang)}`);
  const cella = "px-2 py-1 text-right font-mono";
  const tpsCella = "border-x border-sky-900/60 bg-sky-950/20";
  /** Colonna del rendimento dei TPS: in testa il numero di TPS al giorno, grande (con la variazione). */
  const colonnaTps = (n: number, label: "tpsColRendOggi" | "tpsColRendDopo", d?: number) => (
    <th className={`px-2 py-1 text-right font-normal ${tpsCella}`} title={t("tpsColRendTitle", uiLang)}>
      <div className="flex items-center justify-end gap-1"><img src={I.iconFSP} alt="" className="h-5 w-5 object-contain" />
        <span className="font-mono text-xl font-bold text-sky-300">{formatDecimal(n, 2)}</span></div>
      {d !== undefined && Math.abs(d) >= 0.005 && <div className={`font-mono text-[11px] ${d > 0 ? "text-emerald-400" : "text-red-400"}`}>({d > 0 ? "+" : "−"}{formatDecimal(Math.abs(d), 2)})</div>}
      <div className="font-bold text-slate-400">{t(label, uiLang)}</div>
    </th>
  );

  return (
    <div className="relative mt-3 rounded border border-amber-800/70">
      {/* (08/12/2026, utente) "?": come funziona Massimizza, sopra tutto il pannello */}
      {aiuto && <AiutoMassimizza uiLang={uiLang} onChiudi={chiudiAiuto} />}
      {/* (04/12/2026, utente) un pannello solo, senza titolo: produzione PF e beni e, sotto, i Campi */}
      <div className="flex flex-wrap items-start justify-center gap-3">
      <div className="min-w-0">
      {/* (04/12/2026, utente) bersaglio dei TPS in una riga orizzontale, fuori dallo scorrimento della
          tabella (così la tendina della ricerca non viene tagliata); sparisce con i TPS spenti */}
      {usaTps && (
        <div className="flex flex-wrap items-center gap-2 border-b border-amber-900/60 bg-amber-950/20 px-2 py-1.5 text-[12px]">
          <span className="cursor-help font-bold text-amber-300" title={t("tpsColBersaglioTitle", uiLang)}>{t("tpsColBersaglio", uiLang)}:</span>
                <div className="flex flex-wrap items-center gap-2">
                  <select value={uso} onChange={e => { setUso(e.currentTarget.value as UsoTps); setBersaglio(null); }} aria-label={t("tpsUso", uiLang)}
                    className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-200">
                    {USI.map(u => <option key={u.id} value={u.id}>{t(u.label, uiLang)}</option>)}
                  </select>
                  <select value={scelto ? `${scelto.fonte}|${scelto.entityId}|${scelto.era ?? ""}` : ""} aria-label={t("tpsColBersaglio", uiLang)}
                    onChange={e => { const [f, id, era] = e.currentTarget.value.split("|"); const x = [...possibili.map(p => p.b), ...(scelto ? [scelto] : [])].find(p => p.fonte === f && p.entityId === id && (p.era ?? "") === era); if (x) setBersaglio(x); }}
                    className="w-[16rem] rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-200">
                    {!scelto && <option value="">{t("tpsNessunBersaglio", uiLang)}</option>}
                    {scelto && !possibili.some(p => p.b.fonte === scelto.fonte && p.b.entityId === scelto.entityId && (p.b.era ?? "") === (scelto.era ?? "")) &&
                      <option value={`${scelto.fonte}|${scelto.entityId}|${scelto.era ?? ""}`}>{scelto.nome}{etichettaFonte(scelto.fonte)}</option>}
                    {possibili.map(({ b }) => (
                      <option key={`${b.fonte}|${b.entityId}|${b.era ?? ""}`} value={`${b.fonte}|${b.entityId}|${b.era ?? ""}`}>
                        {b.nome}{b.era && b.era !== eraGiocatore ? ` (${ageName(b.era, uiLang)})` : ""}{etichettaFonte(b.fonte)}
                      </option>
                    ))}
                  </select>
                  <div className="relative w-[12rem]">
                    <input type="search" value={cerca} onInput={e => setCerca(e.currentTarget.value)} placeholder={t("tpsCercaDb", uiLang)}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-100" />
                    {trovati.length > 0 && (
                      <div className="absolute left-0 top-full z-10 max-h-48 w-80 overflow-y-auto rounded border border-slate-700 bg-slate-950 shadow-lg">
                        {trovati.map(x => (
                          <button key={x.entityId} type="button" onClick={() => { setBersaglio(x); setCerca(""); }}
                            className="block w-full truncate px-2 py-1 text-left text-slate-200 hover:bg-slate-800">{x.nome}</button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="border-collapse text-[12px]">
          <thead>
            <tr className="border-b border-slate-800 align-bottom text-slate-400">
              <th className="px-2 py-1 text-left">{t("prodColumnLabel", uiLang)}</th>
              {/* (04/12/2026, utente) il bersaglio si sceglie nella riga sopra la tabella: qui resta
                  solo la colonna stretta con quanto rende una raccolta */}
              {usaTps && <th className="border-x border-amber-900/60 bg-amber-950/20 px-2 py-1 text-right font-bold text-amber-300" title={scelto ? scelto.nome : t("tpsColBersaglioTitle", uiLang)}>{t("tpsColBersaglioBreve", uiLang)}</th>}
              <th className="px-2 py-1 text-right">{t("tpsColOggi", uiLang)}</th>
              {usaTps && colonnaTps(tpsOggi, "tpsColRendOggi")}
              {usaTps && <th className="px-2 py-1 text-right" title={t("tpsColOggiTpsTitle", uiLang)}>{t("tpsColOggiTps", uiLang)}</th>}
              {/* (04/12/2026, utente) senza TPS "Dopo le modifiche" e "Finale" coincidono: resta una
                  colonna sola, col titolo più chiaro e senza il delta (c'è già Differenza) */}
              {usaTps && <th className="px-2 py-1 text-right">{t("tpsColDopo", uiLang)}</th>}
              {usaTps && colonnaTps(tpsDopo, "tpsColRendDopo", tpsDopo - tpsOggi)}
              <th className="px-2 py-1 text-right" title={usaTps ? t("tpsColFinaleTitle", uiLang) : undefined}>{t(usaTps ? "tpsColFinale" : "tpsColDopo", uiLang)}</th>
              {/* la colonna più importante: guadagno o perdita finale rispetto a "Oggi con TPS" */}
              <th className="border-l-2 border-emerald-700 bg-emerald-950/30 px-3 py-1 text-right text-[13px] font-bold uppercase tracking-wider text-emerald-200" title={t("tpsColDiffTitle", uiLang)}>{t("tpsColDiff", uiLang)}</th>
            </tr>
          </thead>
          <tbody>
            {righe.map(r => {
              const rendOggi = usaTps ? tpsOggi * r.val(raccoltaOggi) : 0, rendDopo = usaTps ? tpsDopo * r.val(raccoltaDopo) : 0;
              const oggiTps = r.val(oggi) + rendOggi, fin = r.val(dopo) + rendDopo;
              const evid = r.evid ? "font-bold text-amber-200" : "text-amber-300";
              return (
                <tr key={r.k} className={`border-b border-slate-800/50 ${r.evid ? "bg-slate-900/40" : ""}`}>
                  <td className="px-2 py-1">
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      <img src={r.icona} alt="" className="h-4 w-4 object-contain" />
                      <span className={r.evid ? "font-bold text-slate-100" : "text-slate-300"}>{r.nome}</span>
                      {/* (04/12/2026, utente) beni delle ere passate: il lucchetto chiuso protegge chi li produce */}
                      {r.era !== undefined && r.era < eraAttuale && (() => {
                        const era = r.era, chiuso = ereBloccate.has(era);
                        return (
                          <button type="button" aria-pressed={chiuso} disabled={cercando} title={t(chiuso ? "beniBloccatiTitle" : "beniSbloccatiTitle", uiLang)}
                            aria-label={t(chiuso ? "beniBloccatiTitle" : "beniSbloccatiTitle", uiLang)}
                            onClick={() => cambiaEra(era)}
                            className={`ml-auto rounded p-0.5 disabled:opacity-40 ${chiuso ? "text-amber-300 hover:bg-amber-950/60" : "text-slate-500 hover:bg-slate-800 hover:text-slate-300"}`}>
                            {chiuso ? <Lock size={14} strokeWidth={2.5} /> : <LockOpen size={14} />}
                          </button>
                        );
                      })()}
                    </span>
                  </td>
                  {usaTps && <td className={`${cella} border-x border-amber-900/60 bg-amber-950/20 text-violet-300`}>{raccoltaDopo && r.val(raccoltaDopo) ? formatInt(r.val(raccoltaDopo)) : "–"}</td>}
                  <td className={`${cella} ${evid}`}>{formatInt(r.val(oggi))}</td>
                  {usaTps && <td className={`${cella} ${tpsCella} text-sky-300`}>{rendOggi ? `+${formatInt(rendOggi)}` : "–"}</td>}
                  {usaTps && <td className={`${cella} ${evid}`}>{formatInt(oggiTps)}</td>}
                  {usaTps && <td className={`${cella} ${evid}`}>{formatInt(r.val(dopo))}{delta(r.val(dopo) - r.val(oggi))}</td>}
                  {usaTps && <td className={`${cella} ${tpsCella} text-sky-300`}>{rendDopo ? `+${formatInt(rendDopo)}` : "–"}{delta(rendDopo - rendOggi)}</td>}
                  <td className={`${cella} ${evid}`}>{formatInt(fin)}</td>
                  <td className={`border-l-2 border-emerald-700 bg-emerald-950/30 px-3 py-1 text-right font-mono text-base font-bold ${Math.round(fin - oggiTps) > 0 ? "text-emerald-300" : Math.round(fin - oggiTps) < 0 ? "text-red-400" : "text-slate-500"}`}>
                    {Math.round(fin - oggiTps) === 0 ? "0" : `${fin > oggiTps ? "+" : "−"}${formatInt(Math.abs(Math.round(fin - oggiTps)))}`}
                  </td>
                </tr>
              );
            })}
            {/* (15/12/2026, utente) Edifici per materiali: quanti prima e dopo le modifiche (i TPS non li toccano) */}
            {(() => {
              const diff = prodDopo - prodOggi, col = "font-bold text-amber-200";
              return (
                <tr className="border-b border-slate-800/50 bg-slate-900/40">
                  <td className="px-2 py-1" title={t("mmProdRigaTitle", uiLang)}>
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      <img src={I.iconMat} alt="" className="h-4 w-4 object-contain" />
                      <span className="font-bold text-slate-100">{t("mmProdRiga", uiLang)}</span>
                    </span>
                  </td>
                  {usaTps && <td className={`${cella} border-x border-amber-900/60 bg-amber-950/20 text-slate-600`}>–</td>}
                  <td className={`${cella} ${col}`}>{formatInt(prodOggi)}</td>
                  {usaTps && <td className={`${cella} ${tpsCella} text-slate-600`}>–</td>}
                  {usaTps && <td className={`${cella} ${col}`}>{formatInt(prodOggi)}</td>}
                  {usaTps && <td className={`${cella} ${col}`}>{formatInt(prodDopo)}{delta(diff)}</td>}
                  {usaTps && <td className={`${cella} ${tpsCella} text-slate-600`}>–</td>}
                  <td className={`${cella} ${col}`}>{formatInt(prodDopo)}</td>
                  <td className={`border-l-2 border-emerald-700 bg-emerald-950/30 px-3 py-1 text-right font-mono text-base font-bold ${diff > 0 ? "text-emerald-300" : diff < 0 ? "text-red-400" : "text-slate-500"}`}>
                    {diff === 0 ? "0" : `${diff > 0 ? "+" : "−"}${formatInt(Math.abs(diff))}`}
                  </td>
                </tr>
              );
            })()}
            {/* (04/12/2026, utente) i Campi: Generale + Campi con alleati, Castello e bonus dei GE (come
                Città › Valori militari); i TPS non li toccano, quindi Oggi con TPS = Oggi e Finale = Dopo */}
            <tr className="border-b border-slate-800 bg-slate-900/70">
              <td colSpan={99} className="px-2 py-1 font-bold uppercase tracking-wide text-slate-300" title={t("campiSottotitolo", uiLang)}>
                <span className="flex items-center gap-1.5"><img src={I.iconCampi} alt="" className="h-4 w-4 object-contain" />{t("mmSchedaCampi", uiLang)}</span>
              </td>
            </tr>
            {righeCampi.map(r => {
              const diff = Math.round(r.d - r.o);
              const gruppo = r.titoloGruppo && (
                <tr className="border-b border-slate-800 bg-slate-900/70">
                  <td colSpan={99} className="px-2 py-1 font-bold uppercase tracking-wide text-slate-300" title={r.titoloGruppo.titolo}>
                    <span className="flex items-center gap-1.5"><img src={r.titoloGruppo.icona} alt="" className="h-4 w-4 object-contain" />{r.titoloGruppo.nome}</span>
                  </td>
                </tr>);
              const col = r.colore === "red" ? "text-red-300" : r.colore === "blue" ? "text-blue-300" : r.evid ? "font-bold text-amber-200" : "text-amber-300";
              return (<Fragment key={r.k}>{gruppo}
                <tr className={`border-b border-slate-800/50 ${r.evid ? "bg-slate-900/40" : ""}`}>
                  <td className="px-2 py-1" title={r.titolo}>
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      {r.icona ? <img src={r.icona} alt="" className="h-4 w-4 object-contain" /> : <span className="h-4 w-4" />}
                      <span className={r.colore === "red" ? "text-red-400" : r.colore === "blue" ? "text-blue-400" : "font-bold text-slate-100"}>{r.nome}</span>
                    </span>
                  </td>
                  {usaTps && <td className={`${cella} border-x border-amber-900/60 bg-amber-950/20 text-slate-600`}>–</td>}
                  <td className={`${cella} ${col}`}>{formatInt(r.o)}</td>
                  {usaTps && <td className={`${cella} ${tpsCella} text-slate-600`}>–</td>}
                  {usaTps && <td className={`${cella} ${col}`}>{formatInt(r.o)}</td>}
                  {usaTps && <td className={`${cella} ${col}`}>{formatInt(r.d)}{delta(r.d - r.o)}</td>}
                  {usaTps && <td className={`${cella} ${tpsCella} text-slate-600`}>–</td>}
                  <td className={`${cella} ${col}`}>{formatInt(r.d)}</td>
                  <td className={`border-l-2 border-emerald-700 bg-emerald-950/30 px-3 py-1 text-right font-mono text-base font-bold ${diff > 0 ? "text-emerald-300" : diff < 0 ? "text-red-400" : "text-slate-500"}`}>
                    {diff === 0 ? "0" : `${diff > 0 ? "+" : "−"}${formatInt(Math.abs(diff))}`}
                  </td>
                </tr>
              </Fragment>);
            })}
          </tbody>
        </table>
      </div>
        {/* alleati: chi va nelle stanze degli edifici aggiunti, chi resta senza stanza */}
        {militariDopo && (militariDopo.entrano.length > 0 || militariDopo.escono.length > 0) && (
          // (15/12/2026, utente) uno sotto l'altro; w-0 min-w-full: il riquadro non allarga la colonna della tabella
          <div className="w-0 min-w-full space-y-1.5 px-2 py-1.5 text-[12px]">
            {([["entrano", "campiAlleatiEntrano", "text-emerald-300"], ["escono", "campiAlleatiEscono", "text-red-300"]] as const).map(([k, chiave, colore]) => militariDopo[k].length > 0 && (
              <div key={k} className={colore}>
                <p>{t(chiave, uiLang)}</p>
                <ul className="ml-4 list-disc">{militariDopo[k].map((nome, i) => <li key={i}>{nome}</li>)}</ul>
              </div>
            ))}
          </div>
        )}
      </div>
      {/* MASSIMIZZA TUTTO: pulsantone e soluzioni trovate */}
      <div className="w-80 shrink-0 p-2">
        {/* (04/12/2026, utente) un solo pulsantone; lo slider sotto decide cosa conta */}
        {/* (08/12/2026, utente) a destra del pulsantone il "?" grande: come funziona Massimizza */}
        <div className="flex items-stretch gap-2">
        <button type="button" onClick={cercando ? fermaTutto : avviaTutto}
          disabled={!cercando && (!candidati.ingressoProduzione || nAumenta === 0 || (prodConta && usaTps && !scelto))}
          title={t(nAumenta === 0 ? "mmNessunAumenta" : "tpsTuttoTitle", uiLang)}
          className={`min-w-0 flex-1 rounded-lg border-2 px-3 py-4 text-xl font-extrabold uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-40 ${cercando
            ? "border-amber-500 bg-amber-900/60 text-amber-100 hover:bg-amber-800/60" : "border-emerald-400 bg-emerald-700 text-white shadow-lg shadow-emerald-900/50 hover:bg-emerald-600"}`}>
          {cercando ? `${t("tpsTuttoFerma", uiLang)} · ${Math.floor((secondiPrima + secondi) / 60)}:${String((secondiPrima + secondi) % 60).padStart(2, "0")}` : t("tpsTutto", uiLang)}
        </button>
        <button type="button" onClick={() => setAiuto(true)} title={t("mmAiutoApri", uiLang)} aria-label={t("mmAiutoApri", uiLang)}
          className="flex w-16 shrink-0 items-center justify-center rounded-lg border-2 border-amber-500/70 bg-amber-900/30 text-amber-200 hover:bg-amber-800/50">
          <CircleHelp size={32} aria-hidden="true" />
        </button>
        </div>
        {/* (07/12/2026, utente) per ogni statistica: Libera, Tieni o Aumenta */}
        <div className="mt-2 space-y-1" title={t("mmModiTitle", uiLang)}>
          {OBIETTIVI.map(k => (
            <div key={k} className="flex items-center gap-2">
              <span className={`w-12 shrink-0 text-[11px] font-bold uppercase tracking-wide ${k === "pf" ? "text-emerald-300" : k === "beni" ? "text-amber-300" : k === "campi" ? "text-red-300" : "text-sky-300"}`}>
                {t(k === "pf" ? "mmMixPf" : k === "beni" ? "mmMixBeni" : k === "campi" ? "mmSchedaCampi" : "mmSchedaSped", uiLang)}
              </span>
              <div className="flex flex-1 overflow-hidden rounded border border-slate-700">
                {MODI.map(m => (
                  <button key={m} type="button" aria-pressed={modi[k] === m} disabled={cercando} onClick={() => setModi(x => ({ ...x, [k]: m }))}
                    title={t(m === "libera" ? "mmModoLiberaTitle" : m === "tieni" ? "mmModoTieniTitle" : "mmModoAumentaTitle", uiLang)}
                    className={`flex-1 border-l border-slate-700 px-1 py-0.5 text-[11px] font-bold uppercase first:border-l-0 disabled:opacity-40 ${modi[k] !== m ? "bg-slate-900 text-slate-500 hover:text-slate-200"
                      : m === "aumenta" ? "bg-emerald-700 text-white" : m === "tieni" ? "bg-sky-800 text-white" : "bg-slate-600 text-white"}`}>
                    {t(m === "libera" ? "mmModoLibera" : m === "tieni" ? "mmModoTieni" : "mmModoAumenta", uiLang)}
                  </button>
                ))}
              </div>
              {/* (07/12/2026, utente) ⚖️ Bilancia: solo per Campi e Spedizioni, spento con Libera */}
              {(k === "campi" || k === "sped") ? (
                <button type="button" aria-pressed={bilancia[k]} disabled={cercando || modi[k] === "libera"} onClick={() => setBilancia(b => ({ ...b, [k]: !b[k] }))}
                  title={t("mmBilanciaTitle", uiLang)} aria-label={t("mmBilanciaTitle", uiLang)}
                  className={`h-6 w-7 shrink-0 rounded border text-[13px] leading-none disabled:opacity-30 ${bilancia[k] && modi[k] !== "libera" ? "border-amber-400 bg-amber-800/70" : "border-slate-700 bg-slate-900 grayscale"}`}>⚖️</button>
              ) : <span className="w-7 shrink-0" />}
            </div>
          ))}
        </div>
        {/* (07/12/2026, utente) tolleranza di Tieni e Aumenta; a destra i kit Immagazzina edificio */}
        <div className="mt-2 flex items-center gap-1.5 text-[12px]">
          <label className="flex items-center gap-1.5 text-slate-300" title={t("mmTolleranzaTitle", uiLang)}>
            {t("mmTolleranza", uiLang)}
            <select value={tolleranza} disabled={cercando} onChange={e => setTolleranza(Number(e.currentTarget.value))} aria-label={t("mmTolleranzaTitle", uiLang)}
              className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-200 disabled:opacity-40">
              {TOLLERANZE.map(v => <option key={v} value={v}>{v}%</option>)}
            </select>
          </label>
          {/* (05/12/2026, utente) kit Immagazzina edificio in inventario: servono per togliere senza vendere */}
          {candidati.kitImmagazzina !== undefined && (
            <span className="ml-auto flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[12px] text-slate-200"
              title={t("mmKitImmTitle", uiLang)}>
              {formatInt(candidati.kitImmagazzina)}<img src={I.iconImm} alt={t("prodStoreBuilding", uiLang)} className="h-4 w-4 object-contain" />
            </span>
          )}
        </div>
        {/* (04/12/2026, utente) al massimo tante modifiche (0 = nessun limite) */}
        <div className="mt-2 flex items-center gap-1.5">
        <label className="flex items-center gap-1.5 text-[12px] text-slate-300" title={t("mmMaxModTitle", uiLang)}>
          {t("mmMaxMod", uiLang)}
          {/* (utente) senza le freccette e al massimo 3 cifre */}
          <input type="text" inputMode="numeric" maxLength={3} value={maxModifiche} disabled={cercando} aria-label={t("mmMaxModTitle", uiLang)}
            onInput={e => { const v = Number(e.currentTarget.value.replace(/\D/g, "").slice(0, 3)); e.currentTarget.value = String(v); setMaxModifiche(v); }}
            className="w-10 rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-right font-mono text-slate-200 disabled:opacity-40" />
          <span className="text-slate-500">{maxModifiche === 0 ? t("mmMaxModZero", uiLang) : ""}</span>
        </label>
        </div>
        {/* (04/12/2026, utente) IQ da proteggere: le soluzioni non le fanno scendere sotto la soglia */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]" title={t("iqProteggiTitle", uiLang)}>
          <span className="text-slate-300">{t("iqProteggi", uiLang)}</span>
          {(["azioni", "rosse", "blu"] as const).map(k => {
            const nome = t(k === "azioni" ? "iqAzioni" : k === "rosse" ? "iqRosse" : "iqBlu", uiLang) as string;
            const icona = k === "azioni" ? I.iconIQAzioni : `/data/ge-icone/att_def_boost_${k === "rosse" ? "attacker" : "defender"}.png`;
            return (
              <button key={k} type="button" aria-pressed={protIq[k]} aria-label={nome} title={nome} disabled={cercando} onClick={() => setProtIq(p => ({ ...p, [k]: !p[k] }))}
                className={`rounded border p-0.5 disabled:opacity-40 ${protIq[k] ? (k === "rosse" ? "border-red-400 bg-red-900/50" : k === "blu" ? "border-blue-400 bg-blue-900/50" : "border-violet-400 bg-violet-900/50") : "border-slate-700"}`}>
                <img src={icona} alt="" className={`h-6 w-6 object-contain ${protIq[k] ? "" : "opacity-40 grayscale"}`} />
              </button>
            );
          })}
          <select value={sogliaIq} disabled={cercando} onChange={e => setSogliaIq(Number(e.currentTarget.value))} aria-label={t("iqSoglia", uiLang)} title={t("iqSoglia", uiLang)}
            className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-slate-200 disabled:opacity-40">
            {[100, 90, 75, 50].map(v => <option key={v} value={v}>{v}%</option>)}
          </select>
        </div>
        {/* (04/12/2026, utente) produzioni a frammenti da proteggere: chi le dà non si toglie */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]" title={t("protProdTitle", uiLang)}>
          <span className="text-slate-300">{t("protProd", uiLang)}</span>
          {PROD_PROTETTE.map(k => {
            const nome = t(PROD_ICONE[k].nome, uiLang) as string;
            return (
              <button key={k} type="button" aria-pressed={protProd[k]} aria-label={nome} title={nome} disabled={cercando} onClick={() => setProtProd(p => ({ ...p, [k]: !p[k] }))}
                className={`rounded border p-0.5 disabled:opacity-40 ${protProd[k] ? "border-amber-400 bg-amber-900/50" : "border-slate-700"}`}>
                <img src={PROD_ICONE[k].icona} alt="" className={`h-6 w-6 object-contain ${protProd[k] ? "" : "opacity-40 grayscale"}`} />
              </button>
            );
          })}
          {/* (08/12/2026, utente) tutti gli edifici che danno frammenti, di qualsiasi cosa */}
          <button type="button" aria-pressed={protProd.tutti} aria-label={t("prodAllFragments", uiLang) as string} title={t("prodAllFragments", uiLang) as string} disabled={cercando}
            onClick={() => setProtProd(p => ({ ...p, tutti: !p.tutti }))}
            className={`rounded border p-0.5 disabled:opacity-40 ${protProd.tutti ? "border-amber-400 bg-amber-900/50" : "border-slate-700"}`}>
            <img src={I.iconFragment} alt="" className={`h-6 w-6 object-contain ${protProd.tutti ? "" : "opacity-40 grayscale"}`} />
          </button>
        </div>
        {/* (15/12/2026, utente) Edifici di produzione: switch (spento = non contano) e almeno tanti in città,
            con i Fabbri come jolly; all'accensione il numero di oggi (se quello scritto è più basso) */}
        <div className={`mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] ${prodOn ? "text-emerald-200" : "text-slate-300"}`}>
          <button type="button" role="switch" aria-checked={prodOn} aria-label={t("mmProdMin", uiLang)} disabled={cercando}
            onClick={() => { if (!prodOn && prodMin < prodOggi) setProdMin(Math.min(99, prodOggi)); setProdOn(v => !v); }}
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40 ${prodOn ? "bg-emerald-600" : "bg-slate-600"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${prodOn ? "left-[18px]" : "left-0.5"}`} />
          </button>
          <span className="whitespace-nowrap">{t("mmProdMin", uiLang)}</span>
          <input type="text" inputMode="numeric" maxLength={2} value={prodMin} disabled={cercando || !prodOn} aria-label={t("mmProdMinTitle", uiLang)}
            onInput={e => { const v = Number(e.currentTarget.value.replace(/\D/g, "").slice(0, 2)); e.currentTarget.value = String(v); setProdMin(v); }}
            className="w-8 rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-right font-mono text-slate-200 disabled:opacity-40" />
          <span className="whitespace-nowrap text-slate-500">{t("mmProdOggi", uiLang, String(prodOggi))}</span>
          {/* (15/12/2026, utente) "?": cos'è il campo e cosa fa l'ottimizzatore */}
          <button type="button" onClick={() => setAiutoProd(v => !v)} aria-pressed={aiutoProd} aria-label={t("mmProdAiutoTitle", uiLang)} title={t("mmProdAiutoTitle", uiLang)}
            className={`hover:text-sky-300 ${aiutoProd ? "text-sky-400" : "text-slate-500"}`}>
            <CircleHelp size={13} aria-hidden="true" />
          </button>
        </div>
        {aiutoProd && (
          <div className="mt-1 space-y-1 rounded border border-slate-700 bg-slate-950/80 px-2 py-1.5 text-[11px] leading-snug text-slate-300">
            {(t("mmProdAiuto", uiLang) as string).split("\n").map((r, i) => <p key={i}>{r}</p>)}
          </div>
        )}
        {/* (04/12/2026, utente) edifici militari protetti: di default il motore non li toglie */}
        <label className="mt-2 flex cursor-pointer items-center gap-2 text-[12px] text-slate-300" title={t("protMilTitle", uiLang)}>
          <button type="button" role="switch" aria-checked={protMil} disabled={cercando} onClick={() => setProtMil(v => !v)}
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40 ${protMil ? "bg-sky-600" : "bg-slate-600"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${protMil ? "left-[18px]" : "left-0.5"}`} />
          </button>
          {t("protMil", uiLang)}
        </label>
        {/* uso dei TPS prodotti: spento di default; conta per PF e beni (se non sono entrambi liberi) */}
        <label className={`mt-1 flex cursor-pointer items-center gap-2 text-[12px] ${prodConta ? "" : "opacity-40"} ${usaTps ? "text-sky-200" : "text-slate-300"}`} title={t("tpsUsaTpsTitle", uiLang)}>
          <button type="button" role="switch" aria-checked={usaTps} disabled={cercando} onClick={() => setUsaTps(v => !v)}
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40 ${usaTps ? "bg-sky-600" : "bg-slate-600"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${usaTps ? "left-[18px]" : "left-0.5"}`} />
          </button>
          {t("tpsUsaTps", uiLang)}
        </label>
        {/* edifici limitati: spenti di default */}
        <label className={`mt-2 flex cursor-pointer items-center gap-2 text-[12px] ${conLimitati ? "text-amber-200" : "text-slate-300"}`} title={t("tpsLimitatiTitle", uiLang)}>
          <button type="button" role="switch" aria-checked={conLimitati} disabled={cercando} onClick={() => setConLimitati(v => !v)}
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40 ${conLimitati ? "bg-amber-600" : "bg-slate-600"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${conLimitati ? "left-[18px]" : "left-0.5"}`} />
          </button>
          {t("tpsLimitati", uiLang)}
        </label>
        {/* (05/12/2026, utente) solo edifici senza strada dall'inventario: spento di default */}
        <label className={`mt-2 flex cursor-pointer items-center gap-2 text-[12px] ${soloSenzaStrada ? "text-sky-200" : "text-slate-300"}`} title={t("mmSenzaStradaTitle", uiLang)}>
          <button type="button" role="switch" aria-checked={soloSenzaStrada} disabled={cercando} onClick={() => setSoloSenzaStrada(v => !v)}
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40 ${soloSenzaStrada ? "bg-sky-600" : "bg-slate-600"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${soloSenzaStrada ? "left-[18px]" : "left-0.5"}`} />
          </button>
          {t("mmSenzaStrada", uiLang)}
        </label>
        {/* Avvertenza su MASSIMIZZA TUTTO (03/12/2026, utente): chiara e schietta */}
        <div role="alert" className="mt-3 rounded-lg border-2 border-red-600 bg-red-950/60 p-3 text-[12px] leading-snug text-red-100">
          <div className="mb-2 flex items-center gap-2">
            <AlertTriangle size={28} strokeWidth={2.5} className="shrink-0 text-red-400" aria-hidden="true" />
            <b className="text-lg uppercase tracking-wider text-red-300">{t("tpsAttenzione", uiLang)}</b>
          </div>
          <p className="mb-1.5 font-bold">{t("tpsAttenzione1", uiLang)}</p>
          <p className="mb-1.5">{t("tpsAttenzione2", uiLang)}</p>
          <p className="font-bold text-red-300">{t("tpsAttenzione3", uiLang)}</p>
        </div>
      </div>
      {/* (04/12/2026, utente) soluzioni a destra, alte quanto la tabella a sinistra (l'avvertenza è sotto i comandi) */}
      {/* sempre presente (anche vuota), così le colonne non si spostano quando arrivano le soluzioni */}
      {(
        <div className="relative my-2 min-h-[24.75rem] w-[27.5rem] shrink-0 self-stretch">
          <div className="absolute inset-0 flex flex-col rounded border border-slate-800">
            {/* (05/12/2026, utente) checkpoint: prima riga, sopra l'intestazione */}
            <div className="flex items-center gap-1.5 border-b border-slate-800 bg-slate-900 px-2 py-1 text-[11px]">
              <button type="button" onClick={salvaRisultati} disabled={!soluzioni.length || cercando} title={t("mmCkSalvaTitle", uiLang)}
                className="rounded border border-slate-600 bg-slate-800 px-2 py-0.5 font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40">{t("mmCkSalva", uiLang)}</button>
              <button type="button" onClick={() => fileRef.current?.click()} disabled={cercando} title={t("mmCkCaricaTitle", uiLang)}
                className="rounded border border-slate-600 bg-slate-800 px-2 py-0.5 font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40">{t("mmCkCarica", uiLang)}</button>
              {/* (05/12/2026, utente) via le soluzioni e il tempo: la prossima ricerca riparte da zero */}
              <button type="button" onClick={() => { setSoluzioni([]); setScelta(null); setSecondiPrima(0); mappa.current = null; setAvvisoCk(null); }}
                disabled={!soluzioni.length || cercando} title={t("mmCkAzzeraTitle", uiLang)}
                className="rounded border border-slate-600 bg-slate-800 px-2 py-0.5 font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40">{t("mmCkAzzera", uiLang)}</button>
              <input ref={fileRef} type="file" accept=".json,application/json" className="hidden"
                onChange={e => { const fl = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (fl) void caricaRisultati(fl); }} />
            </div>
            {/* (05/12/2026, utente) l'esito del caricamento in una seconda riga che sparisce da sola */}
            {avvisoCk && <div className={`truncate border-b border-slate-800 bg-slate-900 px-2 py-1 text-[11px] ${avvisoCk.errore ? "text-red-300" : "text-emerald-300"}`} title={avvisoCk.testo}>{avvisoCk.testo}</div>}
            {/* (14/12/2026, utente) le modifiche fatte a mano restano in tutte le soluzioni */}
            {manoCambiate && !cercando && <div className="border-b border-slate-800 bg-amber-950/60 px-2 py-1 text-[11px] text-amber-200">{t("mmManoCambiate", uiLang)}</div>}
            {contaAMano(m) > 0 && <div className="border-b border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-sky-300" title={t("mmAManoTitle", uiLang) as string}>
              {(t("mmAMano", uiLang) as string).replace("{n}", formatInt(contaAMano(m)))}</div>}
            {/* intestazione dentro la zona che scorre (sticky): stesse colonne e stessa larghezza delle righe */}
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className={`${colonneSol} sticky top-0 z-10 border-b border-slate-800 bg-slate-950 px-2 py-1 text-[11px] text-slate-400`}>
                <span className="flex justify-center" title={t("mmColToltiTitle", uiLang) as string}><Intestazione o={ordSol} k="nTolti" testo={t("mmColTolti", uiLang) as string} onClic={clicSol} uiLang={uiLang} centro /></span>
                <span className="flex justify-center" title={t("mmColMessiTitle", uiLang) as string}><Intestazione o={ordSol} k="nMessi" testo={t("mmColMessi", uiLang) as string} onClic={clicSol} uiLang={uiLang} centro /></span>
                <span className="flex justify-center" title={t("tpsTuttoColModifiche", uiLang) as string}><Intestazione o={ordSol} k="modifiche" testo={t("tpsTuttoColModificheCorto", uiLang) as string} onClic={clicSol} uiLang={uiLang} centro /></span>
                <Intestazione o={ordSol} k="pf" testo={t("mmMixPf", uiLang) as string} onClic={clicSol} uiLang={uiLang} destra />
                <Intestazione o={ordSol} k="beni" testo={t("tpsTuttoColBeni", uiLang) as string} onClic={clicSol} uiLang={uiLang} destra />
                <span className="flex justify-end" title={t("tpsTuttoColCampiTotTitle", uiLang) as string}><Intestazione o={ordSol} k="dCampi" testo={t("mmSchedaCampi", uiLang) as string} onClic={clicSol} uiLang={uiLang} destra /></span>
                <span className="flex justify-end" title={t("tpsTuttoColSpedTotTitle", uiLang) as string}><Intestazione o={ordSol} k="dSped" testo={t("mmSchedaSped", uiLang) as string} onClic={clicSol} uiLang={uiLang} destra /></span>
                <span className="flex justify-end" title={t("tpsTuttoColVotoTitle", uiLang) as string}><Intestazione o={ordSol} k="voto" testo={t("tpsTuttoColVoto", uiLang) as string} onClic={clicSol} uiLang={uiLang} destra /></span>
              </div>
              {[...fabRighe.map(f => ({ sol: f, vince: f.vince, ultima: f === fabRighe[fabRighe.length - 1] })), ...ordinate.map(sol => ({ sol, vince: [] as Obiettivo[], ultima: false }))].map(({ sol, vince, ultima }) => {
                // (08/12/2026, utente) Fab Four: la cella della statistica vinta evidenziata
                const fab = (k: Obiettivo) => (vince.includes(k) ? " rounded bg-amber-500/20 px-0.5 font-bold ring-1 ring-amber-400/60" : "");
                return (
                <button key={(vince.length ? "fab-" + vince.join("-") : "n-") + sol.modifiche} type="button" disabled={bloccato || manoCambiate} onClick={() => scegli(sol)}
                  title={t(bloccato ? "plannerEditCityLocked" : "tpsTuttoScegli", uiLang) + (vince.length ? "\n" + vince.map(k => (t("mmFabFour", uiLang) as string).replace("{x}", t(k === "pf" ? "mmMixPf" : k === "beni" ? "tpsTuttoColBeni" : k === "campi" ? "mmSchedaCampi" : "mmSchedaSped", uiLang) as string)).join("\n") : "")}
                  className={`${colonneSol} w-full border-t border-slate-800 px-2 py-1 text-left font-mono text-[12px] hover:bg-slate-800 ${vince.length ? "bg-amber-950/20" : ""} ${ultima ? "border-b-2 border-b-amber-800/70" : ""} ${scelta === chiaveSol(sol) ? "!bg-emerald-950/60" : ""}`}>
                  {/* (05/12/2026, utente) più edifici tolti che kit Immagazzina: rosso, e il suggerimento dice quanti si perdono */}
                  {(() => {
                    const kit = candidati.kitImmagazzina, oltre = kit !== undefined && sol.nTolti > kit ? sol.nTolti - kit : 0;
                    return <span className={`text-center ${oltre ? "cursor-help rounded bg-red-500/25 px-0.5 font-bold text-red-200" : "text-slate-300"}`}
                      title={oltre ? (t("mmColToltiOltre", uiLang) as string).replace("{kit}", formatInt(kit ?? 0)).replace("{n}", formatInt(oltre)) : undefined}>{sol.nTolti}</span>;
                  })()}
                  <span className="text-center text-slate-300">{sol.nMessi}</span>
                  <span className="text-center text-slate-200">{sol.modifiche}</span>
                  <span className={`text-right ${sol.pf >= 0 ? "text-emerald-300" : "text-red-400"}${fab("pf")}`}>{sol.pf >= 0 ? "+" : "−"}{formatInt(Math.abs(Math.round(sol.pf)))}</span>
                  <span className={`text-right ${sol.beni >= 0 ? "text-emerald-300" : "text-red-400"}${fab("beni")}`}>{sol.beni >= 0 ? "+" : "−"}{formatInt(Math.abs(Math.round(sol.beni)))}</span>
                  <span className={`text-right ${Math.round(sol.dCampi) > 0 ? "text-emerald-300" : Math.round(sol.dCampi) < 0 ? "text-red-400" : "text-slate-500"}${fab("campi")}`}>{Math.round(sol.dCampi) === 0 ? "0" : `${sol.dCampi > 0 ? "+" : "−"}${formatInt(Math.abs(Math.round(sol.dCampi)))}`}</span>
                  <span className={`text-right ${Math.round(sol.dSped) > 0 ? "text-emerald-300" : Math.round(sol.dSped) < 0 ? "text-red-400" : "text-slate-500"}${fab("sped")}`}>{Math.round(sol.dSped) === 0 ? "0" : `${sol.dSped > 0 ? "+" : "−"}${formatInt(Math.abs(Math.round(sol.dSped)))}`}</span>
                  {/* (07/12/2026, utente) Voto in punti (100 = il massimo raggiungibile); passandoci sopra, da dove viene */}
                  <span className={`text-right font-bold ${sol.voto > 0 ? "text-amber-200" : "text-red-400"}`}
                    title={sol.parti ? (t("tpsTuttoVotoParti", uiLang) as string).replace("{pf}", formatDecimal(sol.parti.pf, 1)).replace("{beni}", formatDecimal(sol.parti.beni, 1)).replace("{campi}", formatDecimal(sol.parti.campi, 1)).replace("{sped}", formatDecimal(sol.parti.sped, 1))
                      + (sol.parti.bilC || sol.parti.bilS ? (t("tpsTuttoVotoBilancia", uiLang) as string).replace("{c}", formatDecimal(sol.parti.bilC ?? 0, 1)).replace("{s}", formatDecimal(sol.parti.bilS ?? 0, 1)) : "") : undefined}>
                    {sol.voto >= 0 ? "+" : "−"}{formatDecimal(Math.abs(sol.voto), 1)}</span>
                </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      </div>
      {usaTps && !scelto && <div className="px-2 py-1.5 text-[12px] text-amber-300">{t("tpsNessunBersaglioNota", uiLang)}</div>}
    </div>
  );
}
