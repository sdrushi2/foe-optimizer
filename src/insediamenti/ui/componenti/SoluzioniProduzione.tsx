// Riquadro Soluzioni di Ottimizza rupie (28/11/2026, tolto da PlannerInsediamento.tsx)
import type { Baseline, BuildingType } from "../../griglia";
import { Sparkles } from "lucide-react";
import type { Tentativo } from "../../motori/produzione";
import { type UiLang, t } from "../../../data/ui-strings";
import { cx, durata } from "../comuni";
import type { Passi } from "../../passi";
import type { ConfigInsediamento } from "../../registro";
import { formatInt } from "../../../utils/format";
import { ID_MUNICIPIO } from "../../disposizione";

export interface PropsSoluzioniProduzione {
  applicaTentativo: (tt: Tentativo) => void;
  baseline: Baseline;
  buildings: BuildingType[];
  cfg: ConfigInsediamento;
  costiValuta: Record<string, number>;
  modoOtt: "produzione" | "diplomazia" | "ultima";
  ottimizzando: boolean;
  /** (23/12/2026, utente) Attesa di una soluzione (null = si fa tutta subito); assente senza import. */
  attesaDi: ((tt: Tentativo) => Passi | null) | null;
  partenzaOtt: { strade: number; collegate: number; valutaOra: number; perTipo: Record<string, number>; confrontabile: boolean; posizioni: Array<{ id: string; row: number; col: number }> } | null;
  puoContinuare: boolean;
  saldoValuta: number | null;
  secondiOtt: number;
  tentativi: Tentativo[];
  tentativoScelto: number | null;
  uiLang: UiLang;
}

export default function SoluzioniProduzione({ applicaTentativo, attesaDi, baseline, buildings, cfg, costiValuta, modoOtt, ottimizzando, partenzaOtt, puoContinuare, saldoValuta, secondiOtt, tentativi, tentativoScelto, uiLang }: PropsSoluzioniProduzione) {
  return (
    <>
      {/* (30/11/2026) anche dopo una ricerca senza risultati (partenzaOtt): "Nessuna disposizione trovata" */}
      {cfg.ottimizzatore && modoOtt === "produzione" && (ottimizzando || tentativi.length > 0 || !!partenzaOtt) && (() => {
        const opt = cfg.ottimizzatore;
        const saldo = saldoValuta ?? cfg.valuta?.iniziale ?? null;
        const giaFatte = baseline.buildings.find((b) => b.id === opt.strada)?.count ?? 0;
        const costo = (opt.strada ? costiValuta[opt.strada] : undefined) ?? buildings.find((b) => b.id === opt.strada)?.currency?.cost ?? 0;
        const nomi = new Map(buildings.map((b) => [b.id, b.nome[uiLang]]));
        // (30/11/2026) nome della valuta nei testi; senza strade (Polinesia) niente colonne Strade e Costo
        const valuta = cfg.valuta ? t(cfg.valuta.etichetta, uiLang) as string : "";
        const conStrade = !!opt.strada;
        const comando = t("r2PiOttimizza", uiLang, valuta) as string;
        // (02/12/2026, utente) lavori rispetto alla mappa di partenza, strade escluse (hanno la
        // loro colonna): per tipo, edifici rimasti fermi, spostati, nuovi e da togliere
        const lavori = (tt: Tentativo) => {
          const posti = (l: Array<{ id: string; row: number; col: number }>) => {
            const m = new Map<string, Set<string>>();
            for (const p of l) { if (!m.has(p.id)) m.set(p.id, new Set()); m.get(p.id)!.add(p.row + ":" + p.col); }
            return m;
          };
          const prima = posti(partenzaOtt?.posizioni ?? []);
          const dopo = posti([{ id: ID_MUNICIPIO, ...tt.ambasciata }, ...tt.edifici]);
          let tolti = 0, nuovi = 0, spostati = 0;
          for (const id of new Set([...prima.keys(), ...dopo.keys()])) {
            const a = prima.get(id) ?? new Set<string>(), b = dopo.get(id) ?? new Set<string>();
            const fermi = [...b].filter((k) => a.has(k)).length;
            spostati += Math.min(a.size, b.size) - fermi;
            nuovi += Math.max(0, b.size - a.size);
            tolti += Math.max(0, a.size - b.size);
          }
          return { tolti, nuovi, spostati, totale: tolti + nuovi + spostati };
        };
        // soluzioni dalla produzione più alta; mai quelle che costano più rupie di quante ce ne sono
        // (il motore non le cerca nemmeno: maxStrade) né (28/11/2026, utente) quelle che non
        // producono più di adesso
        const prod5 = (valutaOra: number) => Math.round(valutaOra * 5);
        const visibili = tentativi
          .filter((tt) => (saldo === null || saldo - Math.max(0, tt.strade - giaFatte) * costo >= 0)
            // (28/11/2026, utente) solo quelle che producono DI PIÙ: a parità di produzione
            // una strada in più (o spostare tutto) non serve
            // (30/11/2026) non se la mappa di adesso non è confrontabile (manifatture aggiunte col +)
            && (!partenzaOtt?.confrontabile || prod5(tt.valutaOra) > prod5(partenzaOtt.valutaOra)))
          .sort((x, y) => y.valutaOra - x.valutaOra || x.strade - y.strade || (x.lavori ?? 0) - (y.lavori ?? 0));
        // (08/12/2026, utente) ★ = più valuta, a parità meno strade e meno lavori (la prima)
        const migliore = visibili[0];
        // Attesa solo se almeno una soluzione ne ha (la tabella è stretta)
        const attese = new Map(visibili.map((tt) => [tt, attesaDi?.(tt) ?? null] as const));
        const conOstacolo = visibili.some((tt) => tt.ostacolo);
        const conAttesa = [...attese.values()].some(Boolean);
        // (28/11/2026, utente) tutte, non più le 10 migliori: con Continua sparivano quelle con
        // poche strade (spesso le più comode); il riquadro Soluzioni ha la sua barra di scorrimento
        const ordineTipi = [...opt.residenze, ...opt.produttori];
        // edifici per tipo di ogni soluzione, collegati e staccati (come le Variazioni)
        const perTipo = new Map(visibili.map((tt) => {
          const m: Record<string, number> = {};
          for (const e of tt.edifici) m[e.id] = (m[e.id] ?? 0) + 1;
          return [tt, m] as const;
        }));
        const totali = (tt: Tentativo) => perTipo.get(tt) ?? {};
        // (28/11/2026, utente) una colonna per tipo di edificio (residenze e produttori che
        // compaiono nelle soluzioni o nella partenza, nell'ordine della legenda), con la sola
        // differenza rispetto alla partenza
        // tabella affollata (Attesa o Ostacolo): via le colonne dove non cambia niente e la differenza della
        // produzione nel suggerimento, così la produzione resta in vista
        const affollata = conAttesa || conOstacolo;
        const tipi = ordineTipi.filter((id) => (visibili.some((tt) => totali(tt)[id]) || !!partenzaOtt?.perTipo[id])
          && (!affollata || !partenzaOtt || visibili.some((tt) => (totali(tt)[id] ?? 0) !== (partenzaOtt.perTipo[id] ?? 0))));
        const corti = new Map(buildings.map((b) => [b.id, t(b.shortNameKey, uiLang) as string]));
        return (
          <section className="mb-2 flex shrink-0 flex-col rounded border border-violet-400/40 bg-violet-500/10 p-2 text-xs sm:max-h-[50%] sm:min-h-0">
            <div className="mb-1 flex items-center gap-2">
              <Sparkles size={14} className="text-violet-300" aria-hidden="true" />
              <span className="font-bold uppercase tracking-wide text-violet-200">{t("mughalTentativiTitolo", uiLang)}</span>
              <span className="ml-auto text-[11px] text-slate-400">
                {ottimizzando ? t("mughalInCorso", uiLang, secondiOtt)
                  : t(visibili.length === 0 ? "mughalInPausaNiente" : puoContinuare ? "mughalInPausa" : "mughalTentativiClicca", uiLang, valuta)}
              </span>
            </div>
            {visibili.length === 0 ? (
              <div className="py-1 text-slate-400">{ottimizzando ? t("mughalTentativiAttesa", uiLang)
                : tentativi.length > 0 ? t("mughalTentativiNessunoMeglio", uiLang, valuta) : t("mughalTentativiNessuno", uiLang)}</div>
            ) : (
              <div className="min-h-0 overflow-y-auto"><table className={cx("w-full border-collapse font-mono text-[11px]", affollata && "[&_td]:!px-0.5 [&_th]:!px-0.5")}>
                <thead>
                  <tr className="sticky top-0 bg-slate-900 text-[10.5px] text-slate-400">
                    <th className="w-3 px-0.5 py-0.5" />
                    {conStrade && <th className="px-1 py-0.5 text-right font-medium">{t("mughalColStrade", uiLang)}</th>}
                    {conStrade && <th className="px-1 py-0.5 text-right font-medium" title={t("mughalColRimasteTitle", uiLang)}>{t("mughalColRimaste", uiLang)}</th>}
                    {tipi.map((id) => <th key={id} className={cx("px-1 py-0.5 text-right font-medium", affollata && "max-w-[42px] truncate")} title={t("mughalColTipoTitle", uiLang, nomi.get(id) ?? id, comando)}>{corti.get(id) ?? id}</th>)}
                    {partenzaOtt && <th className="px-1 py-0.5 text-right font-medium" title={t("mughalColLavoriProdTitle", uiLang)}>{t("mughalColLavori", uiLang)}</th>}
                    {conOstacolo && <th className="px-1 py-0.5 text-right font-medium" title={t("insColOstacoloTitle", uiLang)}>{t("insColOstacolo", uiLang)}</th>}
                    {conAttesa && <th className="px-1 py-0.5 text-right font-medium" title={t("insColAttesaProdTitle", uiLang)}>{t("insColAttesa", uiLang)}</th>}
                    <th className="px-1 py-0.5 text-right font-medium" title={t("mughalColPopTitle", uiLang)}>{t("piratiColPop", uiLang)}</th>
                    <th className="px-1 py-0.5 text-right font-medium" title={t("mughalColProduzioneTitle", uiLang, valuta)}>{t("mughalColProduzione", uiLang)}</th>
                  </tr>
                </thead>
                <tbody>
                  {visibili.map((tt) => {
                    // (28/11/2026, utente) costo delle strade nuove al posto delle rupie che restano
                    const nuove = Math.max(0, tt.strade - giaFatte);
                    const spesa = nuove * costo;
                    const scelto = tentativoScelto === (tt.lavori ?? tt.strade);
                    const top = tt === migliore;
                    // differenza con lo scenario di partenza (la mappa quando hai premuto Ottimizza)
                    const diff = (n: number, buonoSePiu: boolean) => {
                      if (!partenzaOtt || n === 0) return null;
                      const buono = (n > 0) === buonoSePiu;
                      return <span className={cx("ml-0.5", buono ? "text-green-400/80" : "text-red-400/80")}>({n > 0 ? "+" : "−"}{formatInt(Math.abs(n))})</span>;
                    };
                    return (
                      <tr key={tt.strade + ":" + (tt.lavori ?? "")} onClick={() => applicaTentativo(tt)}
                        className={cx("cursor-pointer border-t border-slate-700/50", scelto ? "bg-violet-500/30" : top ? "bg-amber-400/15 hover:bg-amber-400/25" : "hover:bg-violet-500/15")}
                        title={[Object.entries(totali(tt)).filter(([id]) => ordineTipi.includes(id))
                          .map(([id, n]) => t("mughalTipoCollegati", uiLang, nomi.get(id) ?? id, n, tt.collegate[id] ?? 0) as string).join(" · "),
                          tt.parcheggiate.length ? (t("mughalParcheggiate", uiLang, tt.parcheggiate.length) as string) : ""].filter(Boolean).join("\n")}>
                        <td className="px-0.5 py-0.5 text-center text-amber-300" title={top ? t("mughalProdMigliore", uiLang, valuta) as string : undefined}>{top ? "★" : ""}</td>
                        {conStrade && <td className="px-1 py-0.5 text-right text-slate-200">{tt.strade}{partenzaOtt && diff(tt.strade - partenzaOtt.strade, false)}</td>}
                        {conStrade && <td className={cx("px-1 py-0.5 text-right", spesa === 0 ? "text-slate-500" : "text-amber-300")}
                          title={t("mughalCostoStrade", uiLang, nuove, formatInt(costo), saldo === null ? null : formatInt(saldo - spesa)) as string}>{formatInt(spesa)}</td>}
                        {tipi.map((id) => {
                          // solo la differenza con la partenza (senza partenza: il numero)
                          const n = totali(tt)[id] ?? 0;
                          if (!partenzaOtt) return <td key={id} className="px-1 py-0.5 text-right text-slate-200">{n}</td>;
                          const d = n - (partenzaOtt.perTipo[id] ?? 0);
                          return <td key={id} className={cx("px-1 py-0.5 text-right", d === 0 ? "text-slate-500" : "text-slate-200")}>{d > 0 ? "+" + d : d < 0 ? "−" + -d : "0"}</td>;
                        })}
                        {/* (30/11/2026, utente) popolazione libera della soluzione */}
                        {partenzaOtt && (() => {
                          const l = lavori(tt);
                          return <td className="px-1 py-0.5 text-right text-amber-200" title={t("mughalLavoriDettaglio", uiLang, l.tolti, l.nuovi, l.spostati) as string}>{l.totale}</td>;
                        })()}
                        {conOstacolo && <td className={cx("px-1 py-0.5 text-right", tt.ostacolo ? "text-emerald-300" : "text-slate-500")}>{tt.ostacolo ? "−1" : "0"}</td>}
                        {conAttesa && (() => {
                          const a = attese.get(tt);
                          return <td className={cx("px-1 py-0.5 text-right", a ? "text-orange-300" : "text-slate-500")}
                            title={a?.demoliti || (a && !a.subito) ? t("insAttesaPiuTitle", uiLang, durata(a.attesa)) as string : undefined}>{a ? durata(a.attesa) + (a.subito && !a.demoliti ? "" : "+") : "–"}</td>;
                        })()}
                        <td className="px-1 py-0.5 text-right text-sky-300">{formatInt(tt.popolazione)}</td>
                        <td className="px-1 py-0.5 text-right text-amber-300" title={affollata && partenzaOtt ? `${tt.valutaOra >= partenzaOtt.valutaOra ? "+" : "−"}${formatInt(Math.abs(Math.round(tt.valutaOra * 5) - Math.round(partenzaOtt.valutaOra * 5)))}` : undefined}>{formatInt(Math.round(tt.valutaOra * 5))}{partenzaOtt && !affollata && diff(Math.round(tt.valutaOra * 5) - Math.round(partenzaOtt.valutaOra * 5), true)}</td>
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
