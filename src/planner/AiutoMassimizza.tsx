// ─────────────────────────────────────────────────────────────────────────────
//  planner/AiutoMassimizza.tsx — Modifica & Massimizza › "?" (08/12/2026, utente)
//
//  Pannello che spiega in modo semplice come funziona Massimizza: cosa fa, Libera / Tieni /
//  Aumenta, le soluzioni, le protezioni e qualche consiglio. Copre il pannello di Massimizza
//  (si chiude con la X o con Esc) e in fondo rimanda alla sezione #massimizza della guida,
//  che dice le stesse cose con più parole. Testi in ui-strings (mmAiuto…): ogni riga dei gruppi
//  è "termine|spiegazione".
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect } from "react";
import { X } from "lucide-react";
import { t, type UiKey, type UiLang } from "../data/ui-strings";

const GRUPPI: ReadonlyArray<[titolo: UiKey, righe: UiKey]> = [
  ["mmAiutoObiettiviTit", "mmAiutoObiettivi"],
  ["mmAiutoSoluzioniTit", "mmAiutoSoluzioni"],
  ["mmAiutoLimitiTit", "mmAiutoLimiti"],
  ["mmAiutoConsigliTit", "mmAiutoConsigli"],
];

export default function AiutoMassimizza({ uiLang, onChiudi }: { uiLang: UiLang; onChiudi: () => void }) {
  const L = (k: UiKey) => t(k, uiLang) as string;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onChiudi(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onChiudi]);
  return (
    <div className="absolute inset-0 z-30 overflow-y-auto border border-slate-700 bg-slate-950 p-4 text-[13px] leading-snug" role="dialog" aria-label={L("mmAiutoTitolo")}>
      <button type="button" onClick={onChiudi} title={L("closeAriaLabel")} aria-label={L("closeAriaLabel")}
        className="absolute top-2 right-2 rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-slate-100">
        <X size={18} aria-hidden="true" />
      </button>
      <div className="mx-auto max-w-4xl">
        <div className="mb-2 pr-8 font-bold uppercase tracking-wide text-slate-100">{L("mmAiutoTitolo")}</div>
        <p className="mb-3 text-slate-300">{L("mmAiutoIntro")}</p>
        <div className="grid gap-x-6 gap-y-3 md:grid-cols-2">
          {GRUPPI.map(([tit, righe]) => (
            <section key={tit}>
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-amber-300">{L(tit)}</div>
              <ul className="space-y-1">
                {L(righe).split("\n").map(r => {
                  const [termine, testo] = r.split("|");
                  return <li key={termine} className="text-slate-300"><strong className="text-slate-100">{termine}</strong>: {testo}</li>;
                })}
              </ul>
            </section>
          ))}
        </div>
        <a href={uiLang === "it" ? "/guida.html#massimizza" : "/guide.html#maximize"} target="_blank" rel="noopener"
          className="mt-4 inline-block text-sky-300 underline hover:text-sky-200">{L("mmAiutoGuida")} ↗</a>
      </div>
    </div>
  );
}
