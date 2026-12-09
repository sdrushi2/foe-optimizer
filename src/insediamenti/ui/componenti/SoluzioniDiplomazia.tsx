// Riquadro Soluzioni di Ottimizza diplomazia (28/11/2026, tolto da PlannerInsediamento.tsx)
import { Handshake } from "lucide-react";
import { ID_MUNICIPIO } from "../../disposizione";
import { type TentativoDipl, chiaveTentativoDipl, totaleLavori } from "../../motori/diplomazia";
import { cx } from "../comuni";
import { formatInt } from "../../../utils/format";
import { t, type UiLang } from "../../../data/ui-strings";
import type { BuildingType } from "../../griglia";
import type { ConfigInsediamento } from "../../registro";

export interface PropsSoluzioniDiplomazia {
  applicaDiplomazia: (tt: TentativoDipl) => void;
  buildings: BuildingType[];
  cfg: ConfigInsediamento;
  modoOtt: "produzione" | "diplomazia" | "ultima";
  ottimizzando: boolean;
  partenzaDipl: { perTipo: Record<string, number>; diplomazia: number; soglia: number; } | null;
  puoRiprendereDipl: boolean;
  sceltoDipl: string | null;
  secondiOtt: number;
  sogliaDipl: number;
  tentativiDipl: TentativoDipl[];
  uiLang: UiLang;
}

export default function SoluzioniDiplomazia({ applicaDiplomazia, buildings, cfg, modoOtt, ottimizzando, partenzaDipl, puoRiprendereDipl, sceltoDipl, secondiOtt, sogliaDipl, tentativiDipl, uiLang }: PropsSoluzioniDiplomazia) {
  return (
    <>
      {cfg.ottimizzatore && modoOtt === "diplomazia" && (ottimizzando || partenzaDipl) && (() => {
        const opt = cfg.ottimizzatore;
        const nomi = new Map(buildings.map((b) => [b.id, b.nome[uiLang]]));
        const corti = new Map(buildings.map((b) => [b.id, t(b.shortNameKey, uiLang) as string]));
        const manifatture = buildings.filter((b) => b.id !== ID_MUNICIPIO && b.id !== opt.strada && !opt.residenze.includes(b.id) && !opt.soloDiplomazia.includes(b.id)).map((b) => b.id);
        const conta = (m: Record<string, number> | undefined, id: string) => (id === "manif" ? manifatture.reduce((a, x) => a + (m?.[x] ?? 0), 0) : m?.[id] ?? 0);
        // colonne: le residenze pesante e media (Mughal: Haveli e Shanti), poi i tipi che cambiano
        // in almeno una soluzione: residenze senza peso, manifatture, diplomazia
        const pesi = opt.diplomazia.pesi;
        const idPeso = (n: 1 | 2) => Object.keys(pesi).find((id) => pesi[id] === n);
        // (01/12/2026, utente) solo se ce ne sono (sulla mappa di partenza o in una soluzione): una
        // Haveli non ancora sbloccata dava una colonna sempre a 0
        const presente = (id: string) => conta(partenzaDipl?.perTipo, id) > 0 || tentativiDipl.some((tt) => conta(tt.conti, id) > 0);
        const pesate = [{ id: idPeso(2), n: (tt: TentativoDipl) => tt.pesantiTolti }, { id: idPeso(1), n: (tt: TentativoDipl) => tt.mediTolti }]
          .filter((x): x is { id: string; n: (tt: TentativoDipl) => number } => !!x.id && presente(x.id));
        // (01/12/2026, utente) niente colonne per gli edifici di sola diplomazia senza valuta (Canale,
        // Vialetto, Totem…): si vedono nelle Variazioni e non servono a scegliere la soluzione
        const candidati = [...opt.residenze.filter((id) => !pesi[id]), "manif", ...opt.soloDiplomazia.filter((id) => opt.produttori.includes(id))];
        // (01/12/2026, utente) i diplomatici che producono la valuta (Chhatri & co.) sempre, se ci
        // sono: si vede che non vengono demoliti; gli altri tipi solo se cambiano
        const tipi = candidati.filter((id) => (opt.produttori.includes(id) && presente(id))
          || tentativiDipl.some((tt) => conta(tt.conti, id) !== conta(partenzaDipl?.perTipo, id)));
        const titolo = (id: string) => (id === "manif" ? (t("mughalColManifTitle", uiLang) as string) : (t("mughalColTipoTitle", uiLang, nomi.get(id) ?? id, t("r2PiOttimizzaDipl", uiLang) as string) as string));
        const testa = (id: string) => (id === "manif" ? (t("mughalColManif", uiLang) as string) : corti.get(id) ?? id);
        const segno = (d: number) => (d > 0 ? "+" + d : d < 0 ? "−" + -d : "0");
        const soglia = partenzaDipl?.soglia ?? sogliaDipl;
        // (28/11/2026, utente) la soluzione migliore: meno Haveli e Shanti demoliti, poi meno
        // manifatture tolte, infine meno lavori. Segnata con ★ e sfondo ambra.
        const chiaveDipl = chiaveTentativoDipl;
        const manifTolte = (tt: TentativoDipl) => Math.max(0, conta(partenzaDipl?.perTipo, "manif") - conta(tt.conti, "manif"));
        // (05/12/2026, utente) Attesa (costruzione più lunga fra i nuovi) e Ricostr. (residenze tolte, poi
        // produttori e manifatture tolti), calcolate dal motore. ★ = Attesa + Ricostr. più bassa, poi i
        // criteri di sempre; la scelta resta all'utente.
        const durata = (sec: number) => (sec < 60 ? `${sec}s` : sec < 3600 ? `${Math.round(sec / 60)}m`
          : `${Math.floor(sec / 3600)}h${Math.round((sec % 3600) / 60) ? `${Math.round((sec % 3600) / 60)}m` : ""}`);
        const criteri = (tt: TentativoDipl) => [(tt.attesa ?? 0) + (tt.ricostr ?? 0), tt.pesantiTolti, tt.mediTolti, manifTolte(tt), totaleLavori(tt.lavori)];
        const migliore = tentativiDipl.reduce<TentativoDipl | null>((m, tt) => {
          if (!m) return tt;
          const a = criteri(tt), b = criteri(m);
          const i = a.findIndex((v, j) => v !== b[j]);
          return i >= 0 && a[i] < b[i] ? tt : m;
        }, null);
        // (09/12/2026, utente) righe in ordine di Attesa, poi Ricostr., poi Lavori (a parità i criteri
        // della ★): così la ★ sta quasi sempre in cima
        const ordine = (tt: TentativoDipl) => [tt.attesa ?? 0, tt.ricostr ?? 0, totaleLavori(tt.lavori), tt.pesantiTolti, tt.mediTolti, manifTolte(tt)];
        const ordinati = [...tentativiDipl].sort((x, y) => {
          const a = ordine(x), b = ordine(y);
          const i = a.findIndex((v, j) => v !== b[j]);
          return i < 0 ? 0 : a[i]! - b[i]!;
        });
        return (
          <section className="mb-2 flex shrink-0 flex-col rounded border border-sky-400/40 bg-sky-500/10 p-2 text-xs sm:max-h-[50%] sm:min-h-0">
            <div className="mb-1 flex items-center gap-2">
              <Handshake size={14} className="text-sky-300" aria-hidden="true" />
              <span className="font-bold uppercase tracking-wide text-sky-200">{t("mughalTentativiTitolo", uiLang)}</span>
              <span className="ml-auto text-[11px] text-slate-400">
                {ottimizzando ? t("mughalInCorso", uiLang, secondiOtt)
                  : t(tentativiDipl.length === 0 ? "mughalInPausaNienteDipl" : puoRiprendereDipl ? "mughalInPausaDipl" : "mughalTentativiClicca", uiLang)}
              </span>
            </div>
            {tentativiDipl.length === 0 ? (
              <div className="py-1 text-slate-400">{ottimizzando ? t("mughalTentativiAttesa", uiLang) : t("mughalDiplNessuno", uiLang, formatInt(soglia))}</div>
            ) : (
              <div className="min-h-0 overflow-y-auto"><table className="w-full border-collapse font-mono text-[11px]">
                <thead>
                  <tr className="sticky top-0 bg-slate-900 text-[10.5px] text-slate-400">
                    <th className="w-3 px-0.5 py-0.5" />
                    {pesate.map(({ id }) => <th key={id} className="px-1 py-0.5 text-right font-medium" title={t("mughalColToltiTitle", uiLang, nomi.get(id) ?? id)}>{corti.get(id) ?? id}</th>)}
                    {tipi.map((id) => <th key={id} className="px-1 py-0.5 text-right font-medium" title={titolo(id)}>{testa(id)}</th>)}
                    <th className="px-1 py-0.5 text-right font-medium" title={t("insColAttesaTitle", uiLang)}>{t("insColAttesa", uiLang)}</th>
                    <th className="px-1 py-0.5 text-right font-medium" title={t("insColRicostrTitle", uiLang)}>{t("insColRicostr", uiLang)}</th>
                    <th className="px-1 py-0.5 text-right font-medium" title={t("mughalColLavoriTitle", uiLang)}>{t("mughalColLavori", uiLang)}</th>
                    <th className="px-1 py-0.5 text-right font-medium" title={t("mughalColDiplTitle", uiLang)}>{t("mughalColDipl", uiLang)}</th>
                  </tr>
                </thead>
                <tbody>
                  {ordinati.map((tt) => {
                    const k = chiaveDipl(tt);
                    const top = tt === migliore;
                    return (
                      <tr key={k} onClick={() => applicaDiplomazia(tt)}
                        className={cx("cursor-pointer border-t border-slate-700/50", sceltoDipl === k ? "bg-sky-500/30" : top ? "bg-amber-400/15 hover:bg-amber-400/25" : "hover:bg-sky-500/15")}
                        title={Object.entries(tt.conti).map(([id, n]) => `${nomi.get(id) ?? id}: ${n}`).join(" · ")}>
                        <td className="px-0.5 py-0.5 text-center text-amber-300" title={top ? t("mughalDiplMigliore", uiLang) as string : undefined}>{top ? "★" : ""}</td>
                        {pesate.map(({ id, n }) => <td key={id} className={cx("px-1 py-0.5 text-right", n(tt) ? "text-red-300" : "text-slate-500")}>{n(tt) ? "−" + n(tt) : "0"}</td>)}
                        {tipi.map((id) => {
                          const d = conta(tt.conti, id) - conta(partenzaDipl?.perTipo, id);
                          return <td key={id} className={cx("px-1 py-0.5 text-right", d === 0 ? "text-slate-500" : "text-slate-200")}>{segno(d)}</td>;
                        })}
                        <td className={cx("whitespace-nowrap px-1 py-0.5 text-right", (tt.attesa ?? 0) >= 60 ? "text-orange-300" : "text-slate-500")}>{durata(tt.attesa ?? 0)}</td>
                        <td className={cx("whitespace-nowrap px-1 py-0.5 text-right", (tt.ricostr ?? 0) > 0 ? "text-orange-300" : "text-slate-500")}>{(tt.ricostr ?? 0) > 0 ? durata(tt.ricostr ?? 0) : "0"}</td>
                        <td className="whitespace-nowrap px-1 py-0.5 text-right text-amber-200" title={t("mughalLavoriDettaglio", uiLang, tt.lavori.tolti, tt.lavori.nuovi, tt.lavori.spostati) as string}>
                          {totaleLavori(tt.lavori)}
                        </td>
                        <td className="px-1 py-0.5 text-right text-sky-300">{formatInt(tt.diplomazia)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table></div>
            )}
          </section>
        );
      })()}
    </>
  );
}
