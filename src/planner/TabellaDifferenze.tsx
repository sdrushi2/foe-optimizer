// ─────────────────────────────────────────────────────────────────────────────
//  planner/TabellaDifferenze.tsx — "Cosa cambia con queste modifiche"
//
//  Una riga di icone (le colonne della tabella degli edifici) e una di
//  differenze: verde = di più, rosso = di meno, "–" = nessuna. Usata da
//  "Modifica città" e da "Massimizza produzioni" (02/12/2026). Militari sempre
//  sommati (Generale + Campi, Generale + Spedizioni), dal 04/12/2026.
// ─────────────────────────────────────────────────────────────────────────────

import { t, type UiKey, type UiLang } from "../data/ui-strings";
import { formatDecimal, formatInt } from "../utils/format";
import * as I from "../assets/icons";
import { CAMPI_PERCENTUALI, type CampoDelta } from "./modificheCitta";

/** Colonne della tabella delle differenze: icona ed etichetta (quelle dei confronti fra ere);
 *  `gruppo` = prima colonna di un gruppo (bordo a sinistra, come nella tabella degli edifici). */
const COLONNE_DELTA: ReadonlyArray<{ k: CampoDelta; icon: string; label: UiKey; gruppo?: true; gen?: CampoDelta; sezione?: UiKey }> = [
  { k: "area", icon: I.iconSize, label: "plannerEditDeltaArea" }, { k: "road", icon: I.iconRoad, label: "colRoad" },
  { k: "pop", icon: I.iconPop, label: "diffPopulation", gruppo: true }, { k: "fel", icon: I.iconFel, label: "diffHappiness" },
  // (04/12/2026, utente) militari sempre sommati come con "Somma %" in Città: il Generale vale nei
  // Campi e nelle Spedizioni, quindi conta solo Generale + Campi e Generale + Spedizioni (il
  // dettaglio nel suggerimento). Le Incursioni Quantiche restano a parte (il Generale lì non vale).
  { k: "gbg0", icon: I.iconCampiAtk_A, label: "diffGbgAtkAtk", gruppo: true, gen: "general0", sezione: "sectionGbg" },
  { k: "gbg1", icon: I.iconCampiDef_A, label: "diffGbgDefAtk", gen: "general1", sezione: "sectionGbg" },
  { k: "gbg2", icon: I.iconCampiAtk_D, label: "diffGbgAtkDef", gen: "general2", sezione: "sectionGbg" },
  { k: "gbg3", icon: I.iconCampiDef_D, label: "diffGbgDefDef", gen: "general3", sezione: "sectionGbg" },
  { k: "sped0", icon: I.iconSpedAtk_A, label: "diffGeAtkAtk", gruppo: true, gen: "general0", sezione: "sectionGe" },
  { k: "sped1", icon: I.iconSpedDef_A, label: "diffGeDefAtk", gen: "general1", sezione: "sectionGe" },
  { k: "sped2", icon: I.iconSpedAtk_D, label: "diffGeAtkDef", gen: "general2", sezione: "sectionGe" },
  { k: "sped3", icon: I.iconSpedDef_D, label: "diffGeDefDef", gen: "general3", sezione: "sectionGe" },
  { k: "iq0", icon: I.iconIQAtk_A, label: "diffIqAtkAtk", gruppo: true }, { k: "iq1", icon: I.iconIQDef_A, label: "diffIqDefAtk" },
  { k: "iq2", icon: I.iconIQAtk_D, label: "diffIqAtkDef" }, { k: "iq3", icon: I.iconIQDef_D, label: "diffIqDefDef" },
  { k: "iqMon", icon: I.iconIQMon, label: "diffIqCoins" }, { k: "iqMonB", icon: I.iconIQMonB, label: "diffIqCoinsBoost" },
  { k: "iqMat", icon: I.iconIQMat, label: "diffIqMaterials" }, { k: "iqMatB", icon: I.iconIQMatB, label: "diffIqMaterialsBoost" },
  { k: "iqBeni", icon: I.iconIQBeni, label: "diffIqGoods" }, { k: "iqTruppe", icon: I.iconIQTruppe, label: "diffIqUnits" },
  { k: "iqAzioni", icon: I.iconIQAzioni, label: "diffIqActions" }, { k: "iqCap", icon: I.iconIQCap, label: "diffIqCapacity" },
  { k: "mon", icon: I.iconMon, label: "diffCoins", gruppo: true }, { k: "monb", icon: I.iconMonB, label: "prodCoinsBoost" },
  { k: "mat", icon: I.iconMat, label: "diffMaterials" }, { k: "matb", icon: I.iconMatB, label: "prodMaterialsBoost" },
  { k: "fp", icon: I.iconFP, label: "diffForgePoints" }, { k: "fpb", icon: I.iconFPB, label: "diffForgePointsBoost" },
  { k: "med", icon: I.iconMed, label: "diffMedals" }, { k: "medb", icon: I.iconMedB, label: "prodMedalsBoost" },
  { k: "beni", icon: I.iconBeni, label: "diffGoods" }, { k: "benib", icon: I.iconBeniB, label: "diffGoodsBoost" },
  { k: "benip", icon: I.iconBeniP, label: "diffGoodsPreviousEra" }, { k: "benis", icon: I.iconBeniS, label: "diffGoodsNextEra" },
  { k: "benisp", icon: I.iconBeniSp, label: "diffGoodsSpecial" }, { k: "benispb", icon: I.iconBeniSpB, label: "diffGoodsSpecialBoost" },
  { k: "benig", icon: I.iconBeniG, label: "diffTreasuryGoods" }, { k: "fur", icon: I.iconFUR, label: "diffRogues" },
  { k: "tr", icon: I.iconTR, label: "diffUnits" }, { k: "trne", icon: I.iconTRNE, label: "diffUnitsNextEra" },
  { k: "bp", icon: I.iconBP, label: "diffBlueprints" }, { k: "fsp", icon: I.iconFSP, label: "prodRushSpecial" },
  { k: "tpm", icon: I.iconTPM, label: "prodRushMaterials" }, { k: "tpb", icon: I.iconTPB, label: "prodRushGoods" },
  { k: "adm", icon: I.iconAiuto, label: "diffMassAid" }, { k: "mod", icon: I.iconOneUp, label: "diffOneUpKit" },
  { k: "rin", icon: I.iconRinn, label: "diffRenovationKit" }, { k: "imm", icon: I.iconImm, label: "diffStoreBuilding" },
];
/** Differenza con il segno: "+1.250", "−0,5", "+5%"; 0 = "–". */
function formatDelta(k: CampoDelta, v: number): string {
  if (CAMPI_PERCENTUALI.has(k)) { const p = Math.round(v * 100); return p ? `${p > 0 ? "+" : "−"}${Math.abs(p)}%` : "–"; }
  const r = Math.round(v * 10) / 10;
  if (!r) return "–";
  return `${r > 0 ? "+" : "−"}${Number.isInteger(r) ? formatInt(Math.abs(r)) : formatDecimal(Math.abs(r), 1)}`;
}

/** Popolazione di una copia come nella tabella degli edifici: verde se la dà, rossa se la consuma,
 *  vuota se 0 (colonne Pop. di Modifica città e Massimizza produzioni). */
export const Pop = ({ v, className = "justify-self-start" }: { v?: number; className?: string }) =>
  (v ? <span className={`badge-value ${className} ${v < 0 ? "badge-value-red" : "badge-value-green"}`}>{formatInt(v)}</span> : <span className={className} />);

export default function TabellaDifferenze({ delta, uiLang, className = "mb-2" }: { delta: Readonly<Record<CampoDelta, number>>; uiLang: UiLang; className?: string }) {
  return (
    <div className={`${className} rounded border border-slate-800`}>
      <div className="border-b border-slate-800 px-2 py-1 font-bold text-slate-200">{t("plannerEditDeltaTitle", uiLang)}</div>
      <div className="overflow-x-auto">
        <table className="border-collapse text-[12px]">
          <thead><tr>
            {COLONNE_DELTA.map(c => (
              <th key={c.k} title={c.gen ? `${t(c.label, uiLang)} (${t(c.sezione === "sectionGe" ? "sectionGenPlusGe" : "sectionGenPlusGbg", uiLang)})` : t(c.label, uiLang)} className={`px-1.5 pb-0.5 pt-1 ${c.gruppo ? "border-l border-slate-700" : ""}`}>
                <img src={c.icon} alt={t(c.label, uiLang)} className="mx-auto h-5 w-5 max-w-none object-contain" />
              </th>
            ))}
          </tr></thead>
          <tbody><tr>
            {COLONNE_DELTA.map(c => {
              const v = delta[c.k] + (c.gen ? delta[c.gen] : 0), neutro = c.k === "area" || c.k === "road";
              const testo = formatDelta(c.k, v);
              // suggerimento dei sommati: "Generale +631, Campi −761 → −130"
              const titolo = c.gen && c.sezione
                ? `${t(c.label, uiLang)}: ${t("sectionGeneral", uiLang)} ${formatDelta(c.gen, delta[c.gen])}, ${t(c.sezione, uiLang)} ${formatDelta(c.k, delta[c.k])} → ${testo}`
                : t(c.label, uiLang);
              return (
                <td key={c.k} title={titolo} className={`whitespace-nowrap px-1.5 pb-1 text-center font-mono ${c.gruppo ? "border-l border-slate-700" : ""} ${
                  testo === "–" ? "text-slate-600" : neutro ? "text-slate-200" : v > 0 ? "text-emerald-400" : "text-red-400"}`}>{testo}</td>
              );
            })}
          </tr></tbody>
        </table>
      </div>
    </div>
  );
}
