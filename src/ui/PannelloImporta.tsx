// ─────────────────────────────────────────────────────────────────────────────
//  ui/PannelloImporta.tsx — Guida › Come importare la città (2.0)
//
//  Prima era un popup (ProfileHelpModal, "Profili e Bacchetta magica"); ora è
//  un pannello che si apre e si chiude dal nastro come Statistiche o Debug,
//  con lo stesso riquadro squadrato. (23/12/2026, utente) In cima il requisito
//  (FoE Helper o Forge Hammer), poi le due strade affiancate (una sotto
//  l'altra su schermi stretti): l'estensione FoE Optimizer Bridge, consigliata,
//  e la bacchetta col suo video. Sotto l'estensione cosa viene importato e altri modi.
//  La bacchetta trascinabile è identica a quella della testata.
// ─────────────────────────────────────────────────────────────────────────────

import type { ReactNode } from "react";
import { ExternalLink, Wand2, RefreshCw, Building2, Eye, Anchor, FileJson, Download, ShieldCheck, Keyboard, Plug, Puzzle, Smartphone } from "lucide-react";
import { BOOKMARKLET_JS } from "../data/bookmarklet";
import { t, type UiLang } from "../data/ui-strings";
import { senzaEstensioni } from "../utils/dispositivo";
import StorePonte from "./StorePonte";

const ESTENSIONI = [
  { nome: "FoE Helper", chrome: "https://chromewebstore.google.com/detail/foe-helper/bkagcmloachflbbkfmfiggipaelfamdf", firefox: "https://addons.mozilla.org/en-US/firefox/addon/foe-helper/" },
  { nome: "Forge Hammer", chrome: "https://chromewebstore.google.com/detail/forge-hammer/kmicglnhmpaebfcoiojigbnepklclboa", firefox: "https://addons.mozilla.org/en-US/firefox/addon/forge-hammer/" },
];

/** Bacchetta trascinabile nella barra dei preferiti (come in testata). */
function Bacchetta({ uiLang, grande = false }: { uiLang: UiLang; grande?: boolean }) {
  return (
    <span role="img" aria-label={t("r2ImpDragTitle", uiLang)} draggable title={t("r2ImpDragTitle", uiLang)}
      onDragStart={e => {
        e.dataTransfer.setData("text/uri-list", BOOKMARKLET_JS);
        e.dataTransfer.setData("text/x-moz-url", `${BOOKMARKLET_JS}\nFoE COPY`);
        e.dataTransfer.setData("text/plain", BOOKMARKLET_JS);
      }}
      className={`inline-flex shrink-0 cursor-grab items-center gap-1.5 border border-emerald-500/50 bg-emerald-500/10 font-semibold text-emerald-300 hover:border-emerald-400/70 hover:bg-emerald-500/20 hover:text-emerald-200 active:cursor-grabbing ${grande ? "px-2.5 py-1.5" : "h-5 w-5 justify-center align-[-4px]"}`}>
      <Wand2 size={grande ? 14 : 11} aria-hidden="true" />
      {grande && <span>FoE COPY</span>}
    </span>
  );
}

/** Un passo numerato. */
function Passo({ n, titolo, children }: { n: number; titolo: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-3 border border-slate-800 bg-slate-900/60 p-2.5">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center bg-amber-500 text-[12px] font-black text-slate-950">{n}</span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="font-bold text-slate-100">{titolo}</div>
        <div className="space-y-1.5 leading-relaxed text-slate-400">{children}</div>
      </div>
    </div>
  );
}

/** Riga con icona (colonna di destra). */
function Voce({ icona, titolo, children }: { icona: ReactNode; titolo: string; children: ReactNode }) {
  return (
    <div className="flex gap-2.5">
      <span className="mt-0.5 shrink-0 text-slate-500">{icona}</span>
      <div className="min-w-0 leading-relaxed">
        <span className="font-semibold text-slate-200">{titolo}</span>{" "}
        <span className="text-slate-400">{children}</span>
      </div>
    </div>
  );
}

function Titoletto({ children }: { children: ReactNode }) {
  return <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">{children}</div>;
}

/** Una delle due strade: titolo con icona, una riga di spiegazione e i suoi passi. */
function Metodo({ icona, titolo, etichetta, intro, principale = false, classe = "", children }: { icona: ReactNode; titolo: string; etichetta?: string; intro: string; principale?: boolean; classe?: string; children: ReactNode }) {
  return (
    <section className={`space-y-2 border p-3 ${principale ? "border-emerald-500/50 bg-emerald-500/5" : "border-slate-800"} ${classe}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={principale ? "text-emerald-300" : "text-slate-400"}>{icona}</span>
        <h3 className="text-sm font-bold text-slate-100">{titolo}</h3>
        {etichetta && <span className="border border-emerald-500/50 bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-300">{etichetta}</span>}
      </div>
      <p className="leading-relaxed text-slate-300">{intro}</p>
      {children}
    </section>
  );
}

export default function PannelloImporta({ uiLang }: { uiLang: UiLang }) {
  const L = (k: Parameters<typeof t>[0]) => t(k, uiLang) as string;
  return (
    <div className="w-full space-y-4 border border-slate-800 bg-slate-950 p-3 text-xs">
      <div>
        <div className="mb-1 font-bold uppercase tracking-wide text-slate-200">{L("r2ImportHow")}</div>
        <p className="text-slate-400">{L("r2ImpIntro")}</p>
        {/* (27/12/2026) su telefono e tablet le due strade qui sotto non funzionano: si dice cosa usare */}
        {senzaEstensioni && (
          <p className="mt-2 flex gap-2 border border-sky-700/60 bg-sky-950/40 p-2 leading-relaxed text-sky-100">
            <Smartphone size={14} className="mt-0.5 shrink-0 text-sky-300" aria-hidden="true" /> {L("r2ImpMobile")}
          </p>
        )}
      </div>

      {/* ── Il requisito dei due metodi ── */}
      <section>
        <Titoletto>{L("r2ImpFirst")}</Titoletto>
        <div className="flex gap-3 border border-amber-600/40 bg-amber-500/10 p-3">
          <Puzzle size={18} className="mt-0.5 shrink-0 text-amber-400" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="font-bold text-slate-100">{L("r2ImpHelper")}</div>
            <p className="leading-relaxed text-slate-300">{L("r2ImpHelperBody")}</p>
            <div className="flex flex-wrap gap-1.5">
              {ESTENSIONI.flatMap(e => [["Chrome", e.chrome], ["Firefox", e.firefox]].map(([browser, url]) => (
                <a key={`${e.nome}-${browser}`} href={url} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 border border-slate-600 bg-slate-950/60 px-2 py-1 text-slate-200 hover:border-slate-400 hover:text-slate-50">
                  {e.nome} · {browser} <ExternalLink size={10} aria-hidden="true" />
                </a>
              )))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Le due strade ── */}
      <div>
        <Titoletto>{L("r2ImpChoose")}</Titoletto>
        {/* schermo largo: a sinistra estensione e, sotto, i dettagli; a destra la bacchetta.
            Schermo stretto: estensione, bacchetta, dettagli */}
        <div className="grid items-start gap-4 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
          <Metodo principale icona={<Plug size={16} aria-hidden="true" />} titolo={L("r2ImpBridge")} etichetta={L("r2ImpRecommended")} intro={L("r2ImpBridgeIntro")}>
            <Passo n={1} titolo={L("r2ImpBridge1")}>
              <StorePonte uiLang={uiLang} grandi da="guida-app" />
              <p>{L("r2PonteStoreChromeNote")}. {L("r2PonteEsbNote")}</p>
            </Passo>
            <Passo n={2} titolo={L("r2ImpBridge2")}><p>{L("r2ImpBridge2Body")}</p></Passo>
            <Passo n={3} titolo={L("r2ImpBridge3")}><p>{L("r2ImpBridge3Body")}</p></Passo>
          </Metodo>

          <Metodo classe="lg:col-start-2 lg:row-span-2 lg:row-start-1" icona={<Wand2 size={16} aria-hidden="true" />} titolo={L("r2ImpWand")} intro={L("r2ImpWandIntro")}>
            <Passo n={1} titolo={L("r2ImpStep2")}>
              <div className="flex flex-wrap items-center gap-3">
                <Bacchetta uiLang={uiLang} grande />
                <span className="min-w-[12rem] flex-1">{L("r2ImpStep2Body")}</span>
              </div>
              <p className="flex items-start gap-1.5">
                <Keyboard size={12} className="mt-0.5 shrink-0" aria-hidden="true" /> {L("r2ImpStep2Tip")}
              </p>
            </Passo>
            <Passo n={2} titolo={L("r2ImpStep3")}><p>{L("r2ImpStep3Body")}</p></Passo>
            <Passo n={3} titolo={<>{L("r2ImpStep4")} <Bacchetta uiLang={uiLang} /></>}><p>{L("r2ImpStep4Body")}</p></Passo>
            <p className="flex gap-2 leading-relaxed text-slate-300">
              <RefreshCw size={14} className="mt-0.5 shrink-0 text-amber-400" aria-hidden="true" />
              <span><span className="font-bold text-amber-300">{L("r2ImpUpdateTitle")}</span> {L("r2ImpUpdateBody")}</span>
            </p>
            <div className="pt-1">
              <Titoletto>{L("r2ImpVideo")}</Titoletto>
              {/* due video diversi per lingua; il cambio lingua ricarica la pagina */}
              <video controls preload="none" playsInline className="block w-full max-w-[560px] border border-slate-800 bg-black"
                poster={uiLang === "it" ? "/tutorial-it.jpg" : "/tutorial-eng.jpg"} title={L("r2ImpVideo")}>
                <source src={uiLang === "it" ? "/video/tutorial-it.mp4" : "/video/tutorial-eng.mp4"} type="video/mp4" />
              </video>
              <p className="mt-1 text-[11px] text-slate-500">{L("r2ImpVideoNote")}</p>
            </div>
          </Metodo>

          {/* ── Dettagli ── */}
          <div className="space-y-4 lg:col-start-1 lg:row-start-2 lg:px-3">
            <section className="space-y-2">
              <Titoletto>{L("r2ImpWhat")}</Titoletto>
              <Voce icona={<Building2 size={14} />} titolo={L("r2ImpWhatMine")}>{L("r2ImpWhatMineBody")}</Voce>
              <Voce icona={<Eye size={14} />} titolo={L("r2ImpWhatVisited")}>{L("r2ImpWhatVisitedBody")}</Voce>
              <Voce icona={<Anchor size={14} />} titolo={L("r2ImpWhatSettlement")}>{L("r2ImpWhatSettlementBody")}</Voce>
            </section>
            <section className="space-y-2">
              <Titoletto>{L("r2ImpOther")}</Titoletto>
              <Voce icona={<FileJson size={14} />} titolo={L("r2ImpOtherJson")}>{L("r2ImpOtherJsonBody")}</Voce>
              <Voce icona={<Download size={14} />} titolo={L("r2ImpOtherBackup")}>{L("r2ImpOtherBackupBody")}</Voce>
            </section>
            <div className="flex gap-2.5 border-t border-slate-800 pt-3 leading-relaxed text-slate-400">
              <ShieldCheck size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{L("r2ImpPrivacy")}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
