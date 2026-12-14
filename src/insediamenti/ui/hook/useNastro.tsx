// Gruppi del nastro del planner degli insediamenti (28/11/2026, tolti da PlannerInsediamento.tsx)
import SelettoreSoglia from "../SelettoreSoglia";
import type { BuildingType, EditMode } from "../../griglia";
import { type UiLang, t } from "../../../data/ui-strings";
import type { ConfigInsediamento } from "../../registro";
import { type Dispatch, type SetStateAction, useEffect, useRef } from "react";
import { Flag, Handshake, Lightbulb, Lock, LockOpen, type LucideIcon, Pause, Play, Repeat, Sparkles, Square, SquareMinus, SquarePlus, Trash2, Undo2 } from "lucide-react";
import type { RibbonGroup, RibbonItem } from "../../../ui/ribbon/Ribbon";
import type { Tentativo } from "../../motori/produzione";
import type { TentativoDipl } from "../../motori/diplomazia";
import { iconaDiplomazia, iconaInsediamento } from "../icone";


export interface DipendenzeNastro {
  solve: (buildingsOverride?: BuildingType[]) => Promise<boolean>;
  annulla: () => void;
  reset: () => void;
  avviaOttimizzatore: () => void;
  fermaOttimizzatore: () => void;
  avviaDiplomazia: () => void;
  avviaUltima: () => void;
  cambiaSogliaDipl: (n: number) => void;
  cambiaSpostaAmbasciata: () => void;
  status: "idle" | "solving" | "success" | "interrupted";
  totalArea: number;
  maxArea: number;
  totalPopRequired: number;
  totalPopProvided: number;
  editMode: EditMode;
  isSolving: boolean;
  ottimizzando: boolean;
  modoOtt: "produzione" | "diplomazia" | "ultima";
  sogliaDipl: number;
  totalDiplomazia: number;
  livelliSbloccati: boolean[];
  /** L'Ambasciata resta ferma negli ottimizzatori (mai senza un insediamento importato). */
  ambasciataBloccata: boolean;
  /** (28/11/2026) Ottimizzatore usato dall'ultimo Reset: l'altro è spento (uno alla volta). */
  ottimizzatoreUsato: "produzione" | "diplomazia" | "ultima" | null;
  puoContinuare: boolean;
  puoRiprendereDipl: boolean;
  autoMode: boolean;
  hasChangesFromBaseline: boolean;
  hasImportedCity: boolean;
  candidateExpansionBlocks: { row: number; col: number; }[];
  removableExpansionKeys: Set<string>;
  uiLang: UiLang;
  onNastro: ((gruppi: RibbonGroup[]) => void) | undefined;
  cfg: ConfigInsediamento;
  setAutoMode: Dispatch<SetStateAction<boolean>>;
  soglieDipl: number[];
  livelliDipl: string[];
  buildings: BuildingType[];
  tentativi: Tentativo[];
  tentativiDipl: TentativoDipl[];
  setEditMode: Dispatch<SetStateAction<EditMode>>;
  /** (30/11/2026) Partenza consigliata: aperta? e apri/chiudi. */
  partenzaAperta: boolean;
  apriPartenza: () => void;
}

export function useNastro({ solve, annulla, reset, avviaOttimizzatore, fermaOttimizzatore, avviaDiplomazia, avviaUltima, cambiaSogliaDipl, cambiaSpostaAmbasciata, status, totalArea, maxArea, totalPopRequired, totalPopProvided, editMode, isSolving, ottimizzando, modoOtt, sogliaDipl, totalDiplomazia, livelliSbloccati, ambasciataBloccata, ottimizzatoreUsato, puoContinuare, puoRiprendereDipl, autoMode, hasChangesFromBaseline, hasImportedCity, candidateExpansionBlocks, removableExpansionKeys, uiLang, onNastro, cfg, setAutoMode, soglieDipl, livelliDipl, buildings, tentativi, tentativiDipl, setEditMode, partenzaAperta, apriPartenza }: DipendenzeNastro) {
  // ── Nastro (2.0) ────────────────────────────────────────────────────────
  // Come il Planner: i gruppi si ricostruiscono quando cambia lo stato che
  // mostrano (firma); i click passano da azioniRef (funzioni correnti).
  const azioniRef = useRef({ solve, annulla, reset, avviaOttimizzatore, fermaOttimizzatore, avviaDiplomazia, avviaUltima, cambiaSogliaDipl, cambiaSpostaAmbasciata, apriPartenza });
  azioniRef.current = { solve, annulla, reset, avviaOttimizzatore, fermaOttimizzatore, avviaDiplomazia, avviaUltima, cambiaSogliaDipl, cambiaSpostaAmbasciata, apriPartenza };
  const risolviBloccato = (status === "success" || totalArea > maxArea || totalPopRequired > totalPopProvided || editMode !== "obstacle") && !isSolving;
  /** (08/12/2026, utente) tutte le tappe della diplomazia già sbloccate nel gioco */
  const tutteLeTappe = livelliSbloccati.length > 0 && livelliSbloccati.every(Boolean);
  const firmaNastro = [partenzaAperta, ottimizzando, modoOtt, sogliaDipl, totalDiplomazia, livelliSbloccati.join(","), ambasciataBloccata, ottimizzatoreUsato, tentativi.length > 0, tentativiDipl.length > 0, puoContinuare, puoRiprendereDipl, isSolving, risolviBloccato, autoMode, hasChangesFromBaseline, hasImportedCity, editMode,
    candidateExpansionBlocks.length, removableExpansionKeys.size, uiLang].join("|");
  const onNastroRef = useRef(onNastro);
  onNastroRef.current = onNastro;
  useEffect(() => {
    const L = (k: Parameters<typeof t>[0]) => t(k, uiLang) as string;
    const b = (id: string, icon: LucideIcon, label: string, onClick: () => void, extra: Partial<Extract<RibbonItem, { kind: "button" }>> = {}): RibbonItem =>
      ({ kind: "button", id, icon, label, onClick, ...extra });
    const a = () => azioniRef.current;
    // (30/11/2026) nome della valuta (Rupie, Conchiglie…) nei testi degli ottimizzatori; ottimizzatori
    // in arrivo: pulsante spento; senza quello della valuta la mappa è a mano (Annulla al suo posto)
    const valuta = cfg.valuta ? L(cfg.valuta.etichetta) : "";
    const arrivoProd = !!cfg.ottimizzatore?.inArrivo?.includes("produzione");
    const arrivoDipl = !!cfg.ottimizzatore?.inArrivo?.includes("diplomazia");
    // (28/11/2026) un ottimizzatore alla volta: spento se dall'ultimo Reset ne è stato usato un altro
    const altroUsato = (io: "produzione" | "diplomazia" | "ultima") => !!ottimizzatoreUsato && ottimizzatoreUsato !== io;
    const gruppi: RibbonGroup[] = [
      // (30/11/2026, utente) Partenza consigliata: solo dove c'è (registro.ts)
      ...(!cfg.partenzaConsigliata ? [] : [{ id: "pi-aiuto", label: L("r2GrpAiuto"), icon: Lightbulb, priority: 1, rows: [[
        b("partenza", Lightbulb, L("insPartenzaPulsante"), () => a().apriPartenza(), { active: partenzaAperta, title: L("insPartenzaPulsanteTitle") }),
      ]] } satisfies RibbonGroup]),
      // (28/11/2026) Mughal: il gruppo si chiama Ottimizzatore e Reset sta in Opzioni
      { id: "pi-calcolo", label: cfg.ottimizzatore ? t("r2GrpOttimizzatore", uiLang, valuta) as string : L("r2GrpCalc"), icon: Play, priority: 3, rows: [[
        // (25/11/2026) Risolvi e Auto solo dove il solver vale (Mughal: strade e catena, non ancora)
        ...(!cfg.solver ? [] : [isSolving
          ? b("risolvi", Square, L("r2PiStop"), () => void a().solve(), { active: true, danger: true })
          : b("risolvi", Play, L("r2PiSolve"), () => void a().solve(), { disabled: risolviBloccato }),
        b("auto", Repeat, L("r2PiAuto"), () => setAutoMode(v => !v), { active: autoMode, disabled: isSolving, title: L("piratiAutoTitle") })]),
        // (25/11/2026) Mughal: ottimizzatore della disposizione al posto di Risolvi.
        // (28/11/2026) Come il Planner: Ottimizza → Pausa → Ottimizza riprende da dove era
        ...(!cfg.ottimizzatore ? [] : [ottimizzando && modoOtt === "produzione"
          ? b("ottimizza", Pause, L("r2PlPause"), () => a().fermaOttimizzatore(), { active: true, title: L("r2PiPausaTitle") })
          : b("ottimizza", Sparkles, t("r2PiOttimizza", uiLang, valuta) as string, () => a().avviaOttimizzatore(),
            { img: iconaInsediamento(cfg.contenuto, "valuta"), disabled: arrivoProd || ottimizzando || isSolving || editMode !== "obstacle" || altroUsato("produzione"),
              title: arrivoProd || altroUsato("produzione") || puoContinuare || cfg.ottimizzatore.strada
                ? L(arrivoProd ? "r2PiOttimizzatoreInArrivo" : altroUsato("produzione") ? "r2PiUnoAllaVolta" : puoContinuare ? "r2PiRiprendiTitle" : "r2PiOttimizzaTitle")
                : t("r2PiOttimizzaTitleSenzaStrade", uiLang, valuta) as string })]),
        // (28/11/2026, utente) Mughal: niente Annulla (le mappe le cambiano solo gli ottimizzatori,
        // Reset riporta alla disposizione del gioco) e l'ottimizzatore della diplomazia sta qui
        ...(cfg.ottimizzatore && !arrivoProd ? [] : [b("annulla", Undo2, L("r2PiUndo"), () => a().annulla(), { disabled: !hasChangesFromBaseline || isSolving || ottimizzando, title: L("piratiUndoTitle") })]),
        // (08/12/2026, utente) tutte le tappe della diplomazia già sbloccate: l'ottimizzatore non serve più
        ...(!cfg.ottimizzatore ? [] : [ottimizzando && modoOtt === "diplomazia"
          ? b("ottimizza-dipl", Pause, L("r2PlPause"), () => a().fermaOttimizzatore(), { active: true, title: L("r2PiPausaTitle") })
          : b("ottimizza-dipl", Handshake, L("r2PiOttimizzaDipl"), () => a().avviaDiplomazia(),
            { img: iconaDiplomazia, disabled: arrivoDipl || tutteLeTappe || ottimizzando || isSolving || editMode !== "obstacle" || altroUsato("diplomazia"),
              title: L(arrivoDipl ? "r2PiOttimizzatoreInArrivo" : tutteLeTappe ? "r2PiDiplTutteLeTappe" : altroUsato("diplomazia") ? "r2PiUnoAllaVolta" : puoRiprendereDipl ? "r2PiRiprendiTitle" : cfg.ottimizzatore.diplomazia.titolo) }),
        // (28/11/2026) selettore nello stile della barra dell'Ambasciata del gioco
        { kind: "custom", id: "soglia-dipl", render: (modo) => (
          <SelettoreSoglia soglie={soglieDipl} scelta={sogliaDipl} diplomazia={totalDiplomazia} sbloccati={livelliSbloccati}
            nomi={livelliDipl.map((id) => { const b = buildings.find((x) => x.id === id); return b ? b.nome[uiLang] : id; })}
            disabled={ottimizzando} grande={modo === "L"} uiLang={uiLang} onScegli={(n) => a().cambiaSogliaDipl(n)} />
        ) } satisfies RibbonItem]),
        // (04/12/2026, utente) Ultima missione: in fondo alla sezione, dove l'insediamento ce l'ha
        ...(!cfg.ottimizzatore?.diplomazia.ultimaMissione ? [] : [ottimizzando && modoOtt === "ultima"
          ? b("ultima", Pause, L("r2PlPause"), () => a().fermaOttimizzatore(), { active: true, title: L("r2PiPausaTitle") })
          : b("ultima", Flag, L("r2PiUltimaMissione"), () => a().avviaUltima(),
            { disabled: ottimizzando || isSolving || editMode !== "obstacle" || altroUsato("ultima"),
              title: altroUsato("ultima") ? L("r2PiUnoAllaVolta") : t(cfg.ottimizzatore.diplomazia.ultimaMissione.titolo ?? "r2PiUltimaMissioneTitle", uiLang, cfg.ottimizzatore.diplomazia.ultimaMissione.soglia.toLocaleString(uiLang === "it" ? "it-IT" : "en-US")) as string })]),
        ...(cfg.ottimizzatore ? [] : [b("reset", Trash2, L("r2PiReset"), () => a().reset(), { disabled: (!hasImportedCity && !hasChangesFromBaseline) || isSolving, title: L("piratiResetTitle"), danger: true })]),
      ]] },
      // (28/11/2026) Opzioni degli ottimizzatori: "Blocca l'Ambasciata" (acceso = ferma; "Sposta
      // Ambasciata" sembrava un comando per spostarla, utente)
      ...(!cfg.ottimizzatore ? [] : [{ id: "pi-opzioni", label: L("r2GrpOpzioniOtt"), icon: Lock, priority: 1, rows: [[
        // (28/11/2026, utente) spento in partenza: si accende dopo un ottimizzatore o una modifica a mano
        b("reset", Trash2, L("r2PiReset"), () => a().reset(), { disabled: (!ottimizzatoreUsato && !hasChangesFromBaseline && !tentativi.length && !tentativiDipl.length) || isSolving, title: L("piratiResetTitle"), danger: true }),
        // (28/11/2026, utente) spento e non cliccabile senza un insediamento importato.
        // (01/12/2026, utente) solo dove ci sono strade: senza (Polinesia) spostarla è facile
        ...(!cfg.ottimizzatore.strada ? [] : [b("blocca-ambasciata", ambasciataBloccata ? Lock : LockOpen, L("r2PiBloccaAmbasciata"), () => a().cambiaSpostaAmbasciata(),
          { active: ambasciataBloccata, disabled: ottimizzando || !hasImportedCity,
            title: L(!hasImportedCity ? "r2PiBloccaAmbasciataVuoto" : ambasciataBloccata ? "r2PiBloccaAmbasciataSi" : "r2PiBloccaAmbasciataNo") })]),
      ]] } satisfies RibbonGroup]),
      { id: "pi-espansioni", label: L("r2GrpExpansions"), icon: SquarePlus, priority: 2, rows: [[
        b("piu", SquarePlus, L("r2PiAddExp"), () => setEditMode(c => (c === "add-expansion" ? "obstacle" : "add-expansion")),
          { active: editMode === "add-expansion", disabled: isSolving || candidateExpansionBlocks.length === 0,
            title: candidateExpansionBlocks.length === 0 ? L("piratiAddExpNoneTitle") : L("piratiAddExpTitle") }),
        b("meno", SquareMinus, L("r2PiRemoveExp"), () => setEditMode(c => (c === "remove-expansion" ? "obstacle" : "remove-expansion")),
          { active: editMode === "remove-expansion", danger: true, disabled: isSolving || removableExpansionKeys.size === 0,
            title: removableExpansionKeys.size === 0 ? L("piratiRemoveExpNoneTitle") : L("piratiRemoveExpTitle") }),
      ]] },
    ];
    onNastroRef.current?.(gruppi);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmaNastro]);

}
