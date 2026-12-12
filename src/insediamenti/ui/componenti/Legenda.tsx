// Legenda degli edifici con numeri, sblocchi e − / + (28/11/2026, tolta da PlannerInsediamento.tsx)
import { type BuildingType, buildingColorStyle } from "../../griglia";
import { ORE_RACCOLTA } from "../../disposizione";
import type { ConfigInsediamento } from "../../registro";
import { type UiLang, t } from "../../../data/ui-strings";
import { cx } from "../comuni";
import { formatInt } from "../../../utils/format";
import { Lock, LockOpen } from "lucide-react";
import { iconLimitati } from "../../../assets/icons";

/** (05/12/2026, utente) tempo di costruzione breve: 5s, 30m, 1h, 1h30m. */
const tempoBreve = (s: number) => (s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m` : `${Math.floor(s / 3600)}h${Math.round((s % 3600) / 60) ? `${Math.round((s % 3600) / 60)}m` : ""}`);

export interface PropsLegenda {
  buildingCategories: { title: string; ids: string[]; icona: string; }[];
  buildings: BuildingType[];
  /** (07/12/2026, utente) Lucchetto: gli ottimizzatori non tolgono le copie in città. */
  tenuto: (cityentityId: string | undefined) => boolean;
  cambiaTenuto: (cityentityId: string, si: boolean) => void;
  /** (30/11/2026) Casella tolta: escluso dagli ottimizzatori. */
  escluso: (cityentityId: string | undefined) => boolean;
  cambiaEscluso: (cityentityId: string, si: boolean) => void;
  canEditGrid: boolean;
  cfg: ConfigInsediamento;
  costiValuta: Record<string, number>;
  hasStatsWarning: boolean;
  isSolving: boolean;
  maxArea: number;
  sbloccato: (cityentityId: string | undefined) => boolean;
  totalArea: number;
  uiLang: UiLang;
  updateCount: (id: string, delta: number) => Promise<void>;
}

export default function Legenda({ buildingCategories, buildings, tenuto, cambiaTenuto, escluso, cambiaEscluso, canEditGrid, cfg, costiValuta, hasStatsWarning, isSolving, maxArea, sbloccato, totalArea, uiLang, updateCount }: PropsLegenda) {
  return (
    <>
      <section
        className={cx(
          "rounded border p-2 transition-colors sm:min-h-0 sm:flex-1 sm:overflow-y-auto",
          hasStatsWarning ? "bg-red-950/20 border-red-500/30" : "bg-slate-900/60 border-slate-700/60"
        )}
      >
        {/* (25/11/2026) Legenda come tabella unica: Edificio, Dim., Pop, Dipl., valuta
            (produzione per edificio o costo), N. con − / +. I gruppi sono righe di titolo. */}
        {(() => {
          const valuta = cfg.valuta ? (t(cfg.valuta.etichetta, uiLang) as string) : null;
          const durata = (sec: number) => (sec < 3600 ? `${Math.round(sec / 60)}m` : `${Math.round(sec / 3600)}h`);
          const trattino = <span className="text-slate-600">–</span>;
          return (
            <table className="w-full table-fixed border-collapse text-xs">
              <colgroup>
                <col />
                <col style={{ width: 38 }} />
                {/* (05/12/2026) tempo di costruzione */}
                <col style={{ width: 36 }} />
                <col style={{ width: 40 }} />
                <col style={{ width: 40 }} />
                {valuta && <col style={{ width: 66 }} />}
                <col style={{ width: 66 }} />
              </colgroup>
              <thead>
                <tr className="text-[10.5px] text-slate-500">
                  <th className="px-1 pb-1 text-left font-medium">{t("piratiColBuilding", uiLang)}</th>
                  <th className="px-1 pb-1 text-right font-medium">{t("piratiColSize", uiLang)}</th>
                  <th className="px-1 pb-1 text-right font-medium" title={t("insColTempoTitle", uiLang) as string}>
                    <img src={iconLimitati} alt={t("insColTempoTitle", uiLang) as string} className="ml-auto h-4 w-4 object-contain" />
                  </th>
                  <th className="px-1 pb-1 text-right font-medium">{t("piratiColPop", uiLang)}</th>
                  <th className="px-1 pb-1 text-right font-medium">{t("piratiColDiplomacy", uiLang)}</th>
                  {valuta && <th className="px-1 pb-1 text-right font-medium" title={t("piratiColCurrencyTitle", uiLang, valuta) as string}>{valuta}</th>}
                  <th className="px-1 pb-1 font-medium">
                    {/* (12/12/2026, utente) "N." sopra il numero: stesse caselle della cella (numero e pulsante + da w-5) */}
                    <div className="flex items-center justify-end gap-1">
                      <span className="w-5 text-center">{t("piratiColCount", uiLang)}</span>
                      <span className="w-5" aria-hidden="true" />
                    </div>
                  </th>
                </tr>
              </thead>
              {buildingCategories.map((category) => {
                const categoryBuildings = category.ids
                  .map((id) => buildings.find((building) => building.id === id))
                  .filter((building): building is BuildingType => Boolean(building));
                return (
                  <tbody key={category.title}>
                    <tr>
                      <td colSpan={valuta ? 7 : 6} className="px-1 pt-2.5 pb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        <span className="flex items-center gap-1.5"><img src={category.icona} alt="" width={18} height={18} className="shrink-0" />{category.title}</span>
                      </td>
                    </tr>
                    {categoryBuildings.map((building) => {
                      // canEditGrid (non solo !isSolving): aggiungere un edificio può
                      // innescare l'auto-piazzamento (findAutoPlacement), che legge la
                      // griglia in coordinate storage — va quindi bloccato fuori da
                      // editMode 'obstacle' esattamente come le altre azioni sulla griglia.
                      // (30/11/2026, utente) con l'ottimizzatore della valuta le residenze le rimette lui:
                      // conta solo lo spazio di Ambasciata e manifatture (posto e popolazione li verifica
                      // l'ottimizzatore)
                      const ottValuta = !!cfg.ottimizzatore && !cfg.ottimizzatore.inArrivo?.includes("produzione");
                      const areaFisse = ottValuta
                        ? cfg.municipio.width * cfg.municipio.height + buildings.reduce((s, b) => s + (cfg.ottimizzatore!.residenze.includes(b.id) || cfg.ottimizzatore!.produttori.includes(b.id) || b.id === cfg.ottimizzatore!.strada ? 0 : b.width * b.height * b.count), 0)
                        : totalArea;
                      const canAddAnother =
                        canEditGrid &&
                        areaFisse + building.width * building.height <= maxArea;
                      const prod = building.currency?.prod;
                      const costo = costiValuta[building.id] ?? building.currency?.cost;
                      // (28/11/2026, utente) di più produzioni si mostra quella da 5 ore, la più usata (la
                      // stessa che contano gli ottimizzatori); con una sola, quella
                      const ultima = prod?.find(([, s]) => s === ORE_RACCOLTA * 3600) ?? (prod && prod.length ? prod[prod.length - 1]! : null);
                      // sblocchi: casella per gli edifici che si sbloccano; bloccato = riga in grigio
                      // (si può aggiungere lo stesso, per pianificare; l'ottimizzatore no)
                      const id = building.cityentityId;
                      // (30/11/2026) ottimizzatore della valuta in arrivo: − / + e caselle su tutto, come senza ottimizzatori
                      const opt = cfg.ottimizzatore?.inArrivo?.includes("produzione") ? undefined : cfg.ottimizzatore;
                      const diplomazia = !!opt?.soloDiplomazia.includes(building.id);
                      // (28/11/2026) Mughal: − / + solo sulle manifatture (quante ne vuole Ottimizza)
                      const soloNumero = diplomazia || !!opt?.residenze.includes(building.id);
                      // (30/11/2026, utente) casella su tutti gli edifici = usato dagli ottimizzatori
                      // (tolta: escluso); spenta solo se bloccato (lo sblocco segue il gioco)
                      const conCasella = !!cfg.sblocchi && !!id && !cfg.sblocchi.senzaCasella.includes(id);
                      const spento = !sbloccato(id);
                      const fuori = !spento && escluso(id);
                      return (
                        <tr key={building.id} className={cx("border-t border-slate-700/50", (spento || fuori) && "[&>td:not(:first-child)]:opacity-45")}>
                          <td className="px-1 py-1">
                            <div className="flex min-w-0 items-center gap-1.5">
                              {cfg.sblocchi && (conCasella
                                ? <input type="checkbox" className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-emerald-500 disabled:cursor-default disabled:opacity-60"
                                    checked={!spento && !fuori} disabled={spento}
                                    onChange={(e) => cambiaEscluso(id, !e.currentTarget.checked)}
                                    title={t(spento ? "usoOttBloccatoTitle" : fuori ? "usoOttEsclusoTitle" : "usoOttUsatoTitle", uiLang) as string}
                                    aria-label={t("usoOttAria", uiLang, building.nome[uiLang]) as string} />
                                : <span className="inline-block h-3.5 w-3.5 shrink-0" aria-hidden="true" />)}
                              <span className={cx("flex min-w-0 items-center gap-1.5", (spento || fuori) && "opacity-45")}>
                              {building.icon
                                ? <span className="shrink-0 text-sm">{building.icon}</span>
                                // senza icona: un quadratino del colore dell'edificio, come sulla mappa
                                : <span className="ml-0.5 mr-0.5 inline-block h-3 w-3 shrink-0 rounded-sm border" style={buildingColorStyle(building)} aria-hidden="true" />}
                              <span className="truncate font-medium text-white" title={building.nome[uiLang]}>{building.nome[uiLang]}</span>
                              </span>
                              {/* (07/12/2026, utente) lucchetto: le copie in città non si tolgono; la casella
                                  dice se se ne possono costruire altre */}
                              {conCasella && !spento && (
                                <button type="button" onClick={() => cambiaTenuto(id, !tenuto(id))}
                                  className={cx("ml-auto shrink-0 rounded p-0.5", tenuto(id) ? "text-amber-400 hover:bg-slate-700" : "text-slate-600 hover:bg-slate-700 hover:text-slate-300")}
                                  title={t(tenuto(id) ? "tenutoSiTitle" : "tenutoNoTitle", uiLang) as string}
                                  aria-label={t("tenutoAria", uiLang, building.nome[uiLang]) as string} aria-pressed={tenuto(id)}>
                                  {tenuto(id) ? <Lock size={12} aria-hidden="true" /> : <LockOpen size={12} aria-hidden="true" />}
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="px-1 py-1 text-right font-mono text-[11px] text-slate-400">{building.width}×{building.height}</td>
                          <td className="px-1 py-1 text-right font-mono text-[11px] text-slate-400">{building.tempo ? tempoBreve(building.tempo) : trattino}</td>
                          <td className={cx("px-1 py-1 text-right font-mono text-[11px]", building.pop > 0 ? "text-green-400" : building.pop < 0 ? "text-red-400" : "")}>
                            {building.pop > 0 ? `+${building.pop}` : building.pop < 0 ? building.pop : trattino}
                          </td>
                          <td className="px-1 py-1 text-right font-mono text-[11px] text-sky-300">
                            {building.diplomacy ? `+${building.diplomacy}` : trattino}
                          </td>
                          {valuta && (
                            <td className="px-1 py-1 text-right font-mono text-[11px]"
                              title={prod && prod.length > 1 ? (t("piratiProdOptionsTitle", uiLang, prod.map(([q, sec]) => `${durata(sec)} ${formatInt(q)}`).join(" · ")) as string) : undefined}>
                              {costo ? <span className="text-red-400">−{formatInt(costo)}</span>
                                : ultima ? <span className="text-amber-300">{formatInt(ultima[0])}<span className="text-slate-500">/{durata(ultima[1])}</span></span>
                                : trattino}
                            </td>
                          )}
                          <td className="px-1 py-1">
                            {soloNumero ? (
                              // diplomazia e residenze (Mughal): le dispongono gli ottimizzatori, qui solo quante ce ne sono
                              <div className="flex items-center justify-end gap-1">
                                <span className="w-5 text-center font-mono font-bold text-amber-400/70 text-xs">{building.count}</span>
                                <span className="w-5" aria-hidden="true" />
                              </div>
                            ) : (
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => updateCount(building.id, -1)}
                                // isSolving: manca dal solo count<=0 usato altrove (updateCount
                                // già ignora il click con isSolving, ma senza disabled qui il
                                // pulsante restava visivamente cliccabile durante una ricerca).
                                disabled={building.count <= 0 || isSolving}
                                className={cx(
                                  "w-5 h-5 flex items-center justify-center rounded text-xs transition-colors",
                                  building.count <= 0 || isSolving
                                    ? "bg-slate-800 text-slate-600 cursor-not-allowed"
                                    : "bg-slate-700 hover:bg-slate-600 text-white"
                                )}
                              >
                                -
                              </button>
                              <span className="w-5 text-center font-mono font-bold text-amber-400 text-xs">{building.count}</span>
                              <button
                                onClick={() => updateCount(building.id, 1)}
                                disabled={!canAddAnother}
                                className={cx(
                                  "w-5 h-5 flex items-center justify-center rounded text-xs transition-colors",
                                  canAddAnother
                                    ? "bg-slate-700 hover:bg-slate-600 text-white"
                                    : "bg-slate-800 text-slate-600 cursor-not-allowed"
                                )}
                              >
                                +
                              </button>
                            </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                );
              })}
            </table>
          );
        })()}
      </section>
    </>
  );
}
