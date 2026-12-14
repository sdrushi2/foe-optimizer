// Riquadro Soluzioni dell'Ultima missione (04/12/2026, utente): una riga per numero di Chahar bagh
// (il primo edificio grande), col minimo di Haveli (il secondo); clic = sulla mappa, sentieri compresi.
import { Flag } from "lucide-react";
import type { SoluzioneUltima } from "../../motori/ultimaMissione";
import { totaleLavori } from "../../motori/diplomazia";
import { cx } from "../comuni";
import { formatInt } from "../../../utils/format";
import { t, type UiLang } from "../../../data/ui-strings";
import type { BuildingType } from "../../griglia";
import type { ConfigInsediamento } from "../../registro";

export interface PropsSoluzioniUltima {
  applicaUltima: (s: SoluzioneUltima) => void;
  buildings: BuildingType[];
  cfg: ConfigInsediamento;
  modoOtt: "produzione" | "diplomazia" | "ultima";
  ottimizzando: boolean;
  secondiOtt: number;
  ultima: { soluzioni: SoluzioneUltima[]; soglia: number; scelta: string | null; ora?: Record<string, number> } | null;
  uiLang: UiLang;
}

export default function SoluzioniUltima({ applicaUltima, buildings, cfg, modoOtt, ottimizzando, secondiOtt, ultima, uiLang }: PropsSoluzioniUltima) {
  const opt = cfg.ottimizzatore, um = opt?.diplomazia.ultimaMissione;
  if (!opt || !um || modoOtt !== "ultima" || !ultima) return null;
  const nomi = new Map(buildings.map((b) => [b.id, b.nome[uiLang]]));
  const corti = new Map(buildings.map((b) => [b.id, t(b.shortNameKey, uiLang) as string]));
  const sol = ultima.soluzioni;
  const raggiunta = sol.some((s) => s.diplomazia >= ultima.soglia);
  // (08/12/2026, utente) colonne: variazione per tipo rispetto al gioco, come in Ottimizza diplomazia;
  // i due grandi sempre, poi gli altri tipi che cambiano in almeno una soluzione, nell'ordine della legenda
  const ora = ultima.ora ?? {};
  const ordine = [...opt.produttori, ...opt.residenze, ...opt.soloDiplomazia].filter((id, i, a) => a.indexOf(id) === i);
  const conta = (m: Record<string, number>, id: string) => m[id] ?? 0;
  const delta = (s: SoluzioneUltima, id: string) => conta(s.conti, id) - conta(ora, id);
  const segno = (d: number) => (d > 0 ? "+" + d : d < 0 ? "−" + -d : "0");
  // (08/12/2026, utente) niente colonna Manif. né Coll.
  const altri = ordine.filter((id) => !um.grandi.includes(id) && sol.some((s) => delta(s, id) !== 0));
  const nome = (id: string) => nomi.get(id) ?? id;
  const colonne = [...um.grandi, ...altri];
  // (08/12/2026, utente) la migliore: meno Attesa, poi meno lavori, poi meno Chahar bagh e Haveli
  const criteri = (s: SoluzioneUltima) => [s.attesa ?? 0, s.lavori ? totaleLavori(s.lavori) : 0, s.primi, s.secondi];
  const prima = (a: SoluzioneUltima, b: SoluzioneUltima) => { const x = criteri(a), y = criteri(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i]! < y[i]!; return false; };
  const migliore = raggiunta ? sol.filter((s) => s.diplomazia >= ultima.soglia).reduce((m, s) => (prima(s, m) ? s : m)) : null;
  const durata = (sec: number) => (sec < 60 ? `${sec}s` : sec < 3600 ? `${Math.round(sec / 60)}m`
    : `${Math.floor(sec / 3600)}h${Math.round((sec % 3600) / 60) ? `${Math.round((sec % 3600) / 60)}m` : ""}`);
  return (
    <section className="mb-2 flex shrink-0 flex-col rounded border border-sky-400/40 bg-sky-500/10 p-2 text-xs sm:max-h-[50%] sm:min-h-0">
      <div className="mb-1 flex items-center gap-2">
        <Flag size={14} className="text-sky-300" aria-hidden="true" />
        <span className="font-bold uppercase tracking-wide text-sky-200">{t("insUltimaTitolo", uiLang, formatInt(ultima.soglia))}</span>
        <span className="ml-auto text-[11px] text-slate-400">
          {ottimizzando ? t("mughalInCorso", uiLang, secondiOtt) : sol.length ? t("mughalTentativiClicca", uiLang) : ""}
        </span>
      </div>
      {sol.length === 0 ? (
        <div className="py-1 text-slate-400">{ottimizzando ? t("mughalTentativiAttesa", uiLang) : t("insUltimaNessuna", uiLang)}</div>
      ) : (
        <>
          {!raggiunta && !ottimizzando && <div className="mb-1 text-red-300">{t("insUltimaSotto", uiLang, formatInt(ultima.soglia))}</div>}
          <div className="min-h-0 overflow-y-auto"><table className="w-full border-collapse font-mono text-[11px]">
            <thead>
              <tr className="sticky top-0 bg-slate-900 text-[10.5px] text-slate-400">
                <th className="w-3 px-0.5 py-0.5" />
                {colonne.map((id) => (
                  <th key={id} className={cx("px-1 py-0.5 text-right font-medium", um.grandi.includes(id) && "text-amber-200")} title={nome(id)}>{corti.get(id) ?? id}</th>
                ))}
                <th className="px-1 py-0.5 text-right font-medium" title={t("insColAttesaTitle", uiLang)}>{t("insColAttesa", uiLang)}</th>
                <th className="px-1 py-0.5 text-right font-medium" title={t("mughalColLavoriTitle", uiLang)}>{t("mughalColLavori", uiLang)}</th>
                <th className="px-1 py-0.5 text-right font-medium" title={t("mughalColDiplTitle", uiLang)}>{t("mughalColDipl", uiLang)}</th>
              </tr>
            </thead>
            <tbody>
              {sol.map((s) => {
                const top = s === migliore;
                return (
                  <tr key={s.chiave} onClick={() => applicaUltima(s)}
                    className={cx("cursor-pointer border-t border-slate-700/50", ultima.scelta === s.chiave ? "bg-sky-500/30" : top ? "bg-amber-400/15 hover:bg-amber-400/25" : "hover:bg-sky-500/15")}
                    title={Object.entries(s.conti).map(([id, n]) => `${nomi.get(id) ?? id}: ${n}`).join(" · ")}>
                    <td className="px-0.5 py-0.5 text-center text-amber-300" title={top ? t("insUltimaMigliore", uiLang) as string : undefined}>{top ? "★" : ""}</td>
                    {colonne.map((id) => {
                      const d = delta(s, id);
                      return <td key={id} className={cx("px-1 py-0.5 text-right", !d ? "text-slate-500" : um.grandi.includes(id) ? "font-bold text-amber-200" : "text-slate-200")}
                        title={`${nome(id)}: ${conta(ora, id)} → ${conta(s.conti, id)}`}>{segno(d)}</td>;
                    })}
                    <td className={cx("whitespace-nowrap px-1 py-0.5 text-right", (s.attesa ?? 0) >= 60 ? "text-orange-300" : "text-slate-500")}>{durata(s.attesa ?? 0)}</td>
                    <td className="whitespace-nowrap px-1 py-0.5 text-right text-amber-200" title={s.lavori ? t("mughalLavoriDettaglio", uiLang, s.lavori.tolti, s.lavori.nuovi, s.lavori.spostati) as string : undefined}>
                      {s.lavori ? totaleLavori(s.lavori) : "–"}
                    </td>
                    <td className={cx("px-1 py-0.5 text-right", s.diplomazia >= ultima.soglia ? "text-sky-300" : "text-red-300")}>{formatInt(s.diplomazia)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        </>
      )}
    </section>
  );
}
