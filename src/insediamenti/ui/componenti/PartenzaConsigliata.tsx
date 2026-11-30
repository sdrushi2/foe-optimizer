// ─────────────────────────────────────────────────────────────────────────────
//  insediamenti/ui/componenti/PartenzaConsigliata.tsx — Partenza consigliata (30/11/2026)
//
//  Pannello solo da guardare (utente): la prima disposizione da fare in un insediamento appena
//  fondato, dopo le missioni iniziali e prima della prima produzione di beni da 5 ore. La mappa
//  dei blocchi di partenza è disegnata come nel planner (MappaSolaLettura), a sinistra i passi
//  (con il numero di edifici di ogni tipo, contati dalla disposizione; quelli della diplomazia
//  "facoltativi": non servono alla partenza, utente). I dati stanno in registro.ts
//  (`partenzaConsigliata`); il planner sotto non cambia.
// ─────────────────────────────────────────────────────────────────────────────

import { useMemo } from "react";
import { X } from "lucide-react";
import { BLOCK_SIZE, type BuildingType, type Placement } from "../../griglia";
import { ID_MUNICIPIO } from "../../disposizione";
import type { ConfigInsediamento } from "../../registro";
import { MappaSolaLettura } from "../ConfrontoMappe";
import { t, type UiLang } from "../../../data/ui-strings";

export default function PartenzaConsigliata({ cfg, uiLang, onChiudi }: { cfg: ConfigInsediamento; uiLang: UiLang; onChiudi: () => void }) {
  const L = (k: Parameters<typeof t>[0], ...a: unknown[]) => t(k, uiLang, ...(a as [])) as string;
  const dati = useMemo(() => {
    const edificio = (id: string): BuildingType | undefined => (id === ID_MUNICIPIO ? cfg.municipio : cfg.edifici.find((b) => b.id === id));
    // blocchi di partenza: il rettangolo che li contiene, la maschera solo sui blocchi veri
    const blocchi = cfg.baseBlocchi.map((k) => k.split(":").map(Number) as [number, number]);
    const r0 = Math.min(...blocchi.map(([r]) => r)), c0 = Math.min(...blocchi.map(([, c]) => c));
    const righe = (Math.max(...blocchi.map(([r]) => r)) - r0 + 1) * BLOCK_SIZE;
    const colonne = (Math.max(...blocchi.map(([, c]) => c)) - c0 + 1) * BLOCK_SIZE;
    const aperti = new Set(blocchi.map(([r, c]) => `${r - r0}:${c - c0}`));
    const maschera = Array.from({ length: righe }, (_, r) => Array.from({ length: colonne }, (_, c) =>
      aperti.has(`${Math.floor(r / BLOCK_SIZE)}:${Math.floor(c / BLOCK_SIZE)}`)));
    // l'Ambasciata nella posizione della partenza, se c'è, altrimenti in quella di partenza del gioco
    const amb = cfg.partenzaConsigliata?.find((p) => p.id === ID_MUNICIPIO);
    const piazzamenti: Placement[] = amb ? [] : [cfg.municipioIniziale];
    for (const p of cfg.partenzaConsigliata ?? []) {
      const b = edificio(p.id);
      if (b) piazzamenti.push({ buildingId: p.id, row: p.row, col: p.col, w: b.width, h: b.height });
    }
    // quanti di ogni tipo, nell'ordine della legenda
    const conti = new Map<string, number>();
    for (const p of cfg.partenzaConsigliata ?? []) conti.set(p.id, (conti.get(p.id) ?? 0) + 1);
    // gli edifici delle sezioni della diplomazia della legenda sono facoltativi
    const diplomazia = new Set(cfg.categorie.filter((c) => c.icona === "diplomazia").flatMap((c) => c.ids));
    // nell'ordine delle sezioni della legenda (residenziali, beni, diplomazia), poi il resto (le strade)
    const ordine = [...new Set([...cfg.categorie.flatMap((c) => c.ids), ...cfg.edifici.map((b) => b.id)])];
    const elenco = ordine.filter((id) => conti.has(id)).map((id) => cfg.edifici.find((b) => b.id === id)).filter((b): b is BuildingType => !!b)
      .map((b) => ({ b, n: conti.get(b.id)!, facoltativo: diplomazia.has(b.id) }));
    return { edificio, righe, colonne, maschera, piazzamenti, elenco };
  }, [cfg]);
  const vuoti = useMemo(() => new Map(), []);
  const nessuno = useMemo(() => new Set<string>(), []);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col border border-slate-800 bg-slate-950 p-3 text-xs">
      <button type="button" onClick={onChiudi} title={L("closeAriaLabel")} aria-label={L("closeAriaLabel")}
        className="absolute top-2 right-2 rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-slate-100">
        <X size={16} aria-hidden="true" />
      </button>
      <div className="mb-1 pr-6 font-bold uppercase tracking-wide text-slate-200">{L("insPartenzaTitolo")}</div>
      <p className="mb-2 text-slate-400">{L("insPartenzaIntro")}</p>
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
        <div className="shrink-0 lg:w-[260px]">
          <ol className="list-decimal space-y-1.5 pl-4 text-slate-300">
            <li>{L("insPartenzaPasso1")}</li>
            <li>
              {L("insPartenzaPasso2")}
              <ul className="mt-1 space-y-0.5">
                {dati.elenco.map(({ b, n, facoltativo: f }) => (
                  <li key={b.id} className="flex items-center gap-1.5">
                    <span className="w-6 text-right font-mono font-bold text-slate-100">{n}×</span>
                    <span aria-hidden="true">{b.icon}</span>
                    <span>{b.nome[uiLang]}</span>
                    {f && <span className="text-slate-500">({L(n === 1 ? "insPartenzaFacoltativo" : "insPartenzaFacoltativi")})</span>}
                  </li>
                ))}
              </ul>
            </li>
            <li>{L("insPartenzaPasso3")}</li>
          </ol>
        </div>
        <div className="flex min-h-[260px] min-w-0 flex-1 flex-col">
          <MappaSolaLettura righe={dati.righe} colonne={dati.colonne} maschera={dati.maschera} ostacoli={nessuno}
            piazzamenti={dati.piazzamenti} edificio={dati.edificio} stato={vuoti} titolo="" uiLang={uiLang} />
        </div>
      </div>
    </div>
  );
}
