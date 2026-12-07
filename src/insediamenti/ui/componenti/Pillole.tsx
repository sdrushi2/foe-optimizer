// Riga delle pillole (AREA, POP, DIPL, valuta) e degli avvisi sopra la mappa (28/11/2026, tolta da PlannerInsediamento.tsx)
import type { Baseline, BuildingType } from "../../griglia";
import type { ConfigInsediamento } from "../../registro";
import { Construction, Lightbulb } from "lucide-react";
import { IconAlertCircle, IconCheckCircle, IconStop, cx, formatTime } from "../comuni";
import type { RefObject } from "react";
import { type UiLang, t } from "../../../data/ui-strings";
import { formatInt } from "../../../utils/format";

export interface PropsPillole {
  baseline: Baseline;
  buildings: BuildingType[];
  cfg: ConfigInsediamento;
  costiValuta: Record<string, number>;
  displaySteps: number;
  hasImportedCity: boolean;
  importMessage: { kind: "success" | "error"; text: string; } | null;
  isSolving: boolean;
  maxArea: number;
  obstacleArea: number;
  saldoValuta: number | null;
  stats: { steps: number; time: number; } | null;
  status: "idle" | "solving" | "success" | "interrupted";
  timedOutRef: RefObject<boolean>;
  totalArea: number;
  totalDiplomazia: number;
  totalPopProvided: number;
  totalPopRequired: number;
  /** (30/11/2026) Nomi degli edifici contati ma senza posto sulla mappa (solo con gli ottimizzatori). */
  nonPiazzati: string[];
  uiLang: UiLang;
  /** (30/11/2026) Apre la partenza consigliata; assente = niente suggerimento (pannello già aperto
   *  o insediamento senza partenza consigliata). */
  onPartenza?: () => void;
}

export default function Pillole({ baseline, buildings, cfg, costiValuta, displaySteps, hasImportedCity, importMessage, isSolving, maxArea, obstacleArea, saldoValuta, stats, status, timedOutRef, totalArea, totalDiplomazia, totalPopProvided, totalPopRequired, nonPiazzati, uiLang, onPartenza }: PropsPillole) {
  const ottValuta = cfg.ottimizzatore && cfg.valuta && !cfg.ottimizzatore.inArrivo?.includes("produzione")
    ? t("r2PiOttimizza", uiLang, t(cfg.valuta.etichetta, uiLang) as string) as string : null;
  return (
    <>
      {/* Riga statistiche compatta: pulsanti azione (Risolvi/Reset/Bacchetta),
          Area/Popolazione (pillole), Aggiungi/Rimuovi EXP e stato ricerca, tutto
          su una riga sottile in stile toolbar filtri di FoE Optimizer (bordi
          border-slate-700/60, sfondo bg-slate-800/40, h-7, text-xs).
          shrink-0: dimensione naturale, non deve restringersi quando il
          layout sotto (planner) va in pressione verticale. */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1 pb-1 text-xs shrink-0">
        {/* 2.0: Risolvi/Stop, Auto, Annulla e Reset sono nel nastro (gruppo
            Calcolo, vedi gruppiNastro più sotto). */}
        {/* Niente bacchetta magica qui: un solo pulsante bacchetta in tutta
            l'app (header globale, App.tsx). Quando l'utente è su questa tab,
            handleWandClick smista l'import qui tramite l'handle imperativo
            esposto sopra (useImperativeHandle) invece di creare un profilo. */}

        {isSolving && (
          <div className="hidden md:flex h-7 items-center gap-1 rounded border border-slate-700/60 bg-slate-800/40 px-2.5">
            <span className="text-slate-400">{t("piratiStepsLabel", uiLang)}</span>
            <span className="font-mono font-bold text-amber-400">{displaySteps.toLocaleString()}</span>
          </div>
        )}

        {/* Pillole AREA/POP con barra di riempimento: un div assoluto dietro al
            testo, largo in percentuale rispetto al massimo, che riempie da
            sinistra come una progress bar. */}
        <div
          className={cx(
            "relative flex h-7 items-center gap-1.5 rounded border px-2.5 overflow-hidden",
            totalArea > maxArea ? "border-red-500/50 bg-red-500/10" : "border-slate-700/60 bg-slate-800/40"
          )}
          title={obstacleArea > 0 ? t("piratiAreaOccupiedWithObstaclesTitle", uiLang, obstacleArea) : t("piratiAreaOccupiedTitle", uiLang)}
        >
          <div
            className={cx("absolute inset-y-0 left-0 transition-all", totalArea > maxArea ? "bg-red-500/25" : "bg-amber-500/20")}
            style={{ width: `${maxArea > 0 ? Math.min(100, (totalArea / maxArea) * 100) : 0}%` }}
          />
          <span className="relative font-semibold uppercase text-slate-400">{t("piratiAreaLabel", uiLang)}</span>
          <span className={cx("relative font-mono font-bold", totalArea > maxArea ? "text-red-400" : "text-amber-400")}>
            {totalArea}/{maxArea}
          </span>
        </div>

        <div
          className={cx(
            "relative flex h-7 items-center gap-1.5 rounded border px-2.5 overflow-hidden",
            totalPopRequired > totalPopProvided ? "border-red-500/50 bg-red-500/10" : "border-slate-700/60 bg-slate-800/40"
          )}
          title={t("piratiPopOccupiedTitle", uiLang)}
        >
          <div
            className={cx("absolute inset-y-0 left-0 transition-all", totalPopRequired > totalPopProvided ? "bg-red-500/25" : "bg-emerald-500/20")}
            style={{ width: `${totalPopProvided > 0 ? Math.min(100, (totalPopRequired / totalPopProvided) * 100) : 0}%` }}
          />
          <span className="relative font-semibold uppercase text-slate-400">{t("piratiPopLabel", uiLang)}</span>
          <span className={cx("relative font-mono font-bold", totalPopRequired > totalPopProvided ? "text-red-400" : "text-emerald-400")}>
            {totalPopRequired}/{totalPopProvided}
          </span>
        </div>

        {/* (26/11/2026) Diplomazia: serve come soglia per gli sblocchi */}
        <div className="flex h-7 items-center gap-1.5 rounded border border-sky-500/40 bg-sky-500/10 px-2.5" title={t("insDiplomaziaTitle", uiLang)}>
          <span className="font-semibold uppercase text-sky-200">{t("insDiplomaziaLabel", uiLang)}</span>
          <span className="font-mono font-bold text-sky-300">{formatInt(totalDiplomazia)}</span>
        </div>

        {/* (25/11/2026) Valuta dell'insediamento (Mughal: Rupie): saldo dall'import, spesa per
            gli edifici aggiunti rispetto all'import (solo quelli con un prezzo nella valuta) e
            quanto resta; rosso se non basta. */}
        {cfg.valuta && (() => {
          const v = cfg.valuta;
          // punto delle migliaia come nel resto del tool (anche 6.200: toLocaleString lo omette sotto 10.000)
          const n = formatInt;
          const contiImport = new Map(baseline.buildings.map((b) => [b.id, b.count]));
          const spesa = buildings.reduce((s, b) => s + Math.max(0, b.count - (contiImport.get(b.id) ?? 0)) * (costiValuta[b.id] ?? 0), 0);
          const resto = saldoValuta === null ? null : saldoValuta - spesa;
          const rosso = resto !== null && resto < 0;
          return (
            <div
              className={cx("flex h-7 items-center gap-1.5 rounded border px-2.5",
                rosso ? "border-red-500/60 bg-red-500/15" : "border-amber-400/60 bg-amber-500/15")}
              title={saldoValuta === null ? t("insValutaNoImport", uiLang, t(v.etichetta, uiLang) as string)
                : t(!hasImportedCity && v.titoloIniziale ? v.titoloIniziale : v.titolo, uiLang, n(saldoValuta), n(spesa), n(resto ?? 0))}
            >
              <span className="font-semibold uppercase text-amber-200">{t(v.etichetta, uiLang)}</span>
              <span className={cx("font-mono font-bold", rosso ? "text-red-400" : "text-amber-300")}>
                {saldoValuta === null ? "—" : spesa > 0 ? `${n(saldoValuta)} − ${n(spesa)} = ${n(resto ?? 0)}` : n(saldoValuta)}
              </span>
            </div>
          );
        })()}

        {/* (25/11/2026) Avviso breve sulla riga delle pillole, subito dopo la valuta (26/11/2026:
            prima su una riga sua). 29/11/2026: anche nei Pirati, senza "Versione preliminare". */}
        {cfg.testi.inSviluppo && (
          <div role="note" className="flex min-h-7 items-center gap-1.5 rounded border border-violet-400/50 bg-violet-500/15 px-2.5 py-0.5 text-[12px] text-violet-100">
            <Construction size={14} className="shrink-0 text-violet-300" aria-hidden="true" />
            <span>{t(cfg.testi.inSviluppo, uiLang)}</span>
          </div>
        )}

        {/* (30/11/2026, utente) planner vuoto (niente import, o insediamento importato ma non ancora
            iniziato: solo l'Ambasciata): suggerimento della partenza consigliata */}
        {onPartenza && buildings.every((b) => b.count === 0) && (
          <button type="button" onClick={onPartenza}
            className="flex min-h-7 items-center gap-1.5 rounded border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-0.5 text-[12px] text-emerald-100 hover:bg-emerald-500/25">
            <Lightbulb size={14} className="shrink-0 text-emerald-300" aria-hidden="true" />
            <span>{t("insPartenzaSuggerimento", uiLang)}</span>
          </button>
        )}

        {/* 2.0: +EXP / −EXP sono nel nastro (gruppo Espansioni). */}

        {/* Condizionata a `stats` (non più a status !== "idle"): le statistiche
            appartengono a UNA ricerca specifica, quindi la pillola compare solo
            dopo che una ricerca è stata eseguita e sparisce quando lo stato a
            schermo non ne è più il risultato (import/Undo/Reset azzerano stats). */}
        {stats && (
          <div className="flex h-7 items-center gap-1.5 rounded border border-slate-700/60 bg-slate-800/40 px-2.5 font-mono text-[11px] text-slate-400">
            <span>{t("piratiStepsCountLabel", uiLang, stats.steps)}</span>
            <span className="text-slate-600">·</span>
            <span>{formatTime(stats.time)}</span>
          </div>
        )}

        {/* Esito import (successo/errore): testo libero che va a capo se
            necessario, senza contenitore a riquadro (un messaggio lungo, es.
            l'errore di fazione non supportata, non va tagliato). */}
        {importMessage && (
          <div
            className={cx(
              "flex items-center gap-1.5 py-1 font-semibold",
              importMessage.kind === "success" ? "text-emerald-400" : "text-red-400"
            )}
          >
            {importMessage.kind === "success" ? <IconCheckCircle size={12} className="shrink-0" /> : <IconAlertCircle size={12} className="shrink-0" />}
            <span>{importMessage.text}</span>
          </div>
        )}

        {status === "interrupted" && (
          <div className="flex h-7 items-center gap-1.5 rounded border border-yellow-500/30 bg-yellow-500/10 px-2.5 text-yellow-400 font-semibold">
            <IconStop size={12} />
            {timedOutRef.current ? t("piratiTimedOutMessage", uiLang) : t("piratiInterruptedMessage", uiLang)}
          </div>
        )}
        {/* (30/11/2026) con l'ottimizzatore della valuta basta "Disposizione cambiata" qui sotto */}
        {totalArea > maxArea && !ottValuta && (
          <div className="flex h-7 items-center gap-1.5 rounded border border-orange-500/30 bg-orange-500/10 px-2.5 text-orange-400 font-semibold">
            <IconAlertCircle size={12} /> {t("piratiAreaExcessiveMessage", uiLang)}
          </div>
        )}
        {/* (30/11/2026, utente) con l'ottimizzatore della valuta un solo avviso breve: edifici senza
            posto o popolazione insufficiente vogliono dire che la disposizione va ricalcolata */}
        {ottValuta && (nonPiazzati.length > 0 || totalPopRequired > totalPopProvided) ? (
          <div className="flex h-7 items-center gap-1.5 rounded border border-red-500/30 bg-red-500/10 px-2.5 text-red-400 font-semibold">
            <IconAlertCircle size={12} /> {t("insPremiOttimizza", uiLang, ottValuta)}
          </div>
        ) : totalPopRequired > totalPopProvided && (
          <div className="flex h-7 items-center gap-1.5 rounded border border-red-500/30 bg-red-500/10 px-2.5 text-red-400 font-semibold">
            <IconAlertCircle size={12} /> {t("piratiPopInsufficientMessage", uiLang)}
          </div>
        )}
      </div>
    </>
  );
}
