// Riquadro Soluzioni (23/12/2026, utente): uno solo per Ottimizza valuta, Ottimizza diplomazia e Ultima
// missione. Ogni soluzione è una riga da cliccare: a sinistra il risultato, in mezzo gli edifici che cambiano (col
// colore della mappa) e a destra tempo e lavori. Verde = il migliore della colonna (niente se sono tutti uguali);
// i tempi sono a semaforo. I dati li prepara righeSoluzioni.ts.
import { type UiLang, t } from "../../../data/ui-strings";
import { formatInt } from "../../../utils/format";
import { Pastiglia, cx, durata } from "../comuni";
import type { Riquadro } from "./righeSoluzioni";

export interface PropsPannelloSoluzioni {
  riquadro: Riquadro | null;
  ottimizzando: boolean;
  secondiOtt: number;
  /** Cliccata una riga (dopo averla messa sulla mappa). */
  suScelta: () => void;
  uiLang: UiLang;
}

/** Il valore migliore di una colonna, null se le soluzioni sono tutte uguali. */
const ilMigliore = (valori: number[], scegli: (...n: number[]) => number) => (new Set(valori).size > 1 ? scegli(...valori) : null);

export default function PannelloSoluzioni({ riquadro: c, ottimizzando, secondiOtt, suScelta, uiLang }: PropsPannelloSoluzioni) {
  if (!c) return null;
  const { righe } = c;
  const maxValore = ilMigliore(righe.map((r) => r.valore), Math.max);
  const minLavori = ilMigliore(righe.map((r) => r.lavori ?? Infinity), Math.min);
  const stato = ottimizzando ? t("insStatoCerca", uiLang, durata(secondiOtt < 60 ? secondiOtt : secondiOtt - secondiOtt % 60)) : c.riprende ? t("insStatoPausa", uiLang) : "";
  const aiuto = ottimizzando ? t("insStatoCercaTitle", uiLang) : c.riprende ? t("insStatoPausaTitle", uiLang, c.riprende) : t("mughalTentativiClicca", uiLang);
  return (
    <section className="mb-2 flex shrink-0 flex-col rounded border border-slate-700 bg-slate-900/60 p-2 text-xs sm:max-h-[50%] sm:min-h-0">
      <div className="mb-1.5 flex items-baseline gap-2 px-1.5">
        <h2 className="text-xs font-bold uppercase tracking-wide text-slate-100">{c.titolo}</h2>
        <span className="ml-auto whitespace-nowrap text-[11px] tabular-nums text-slate-400" title={aiuto as string}>
          {[righe.length ? t("insTrovate", uiLang, righe.length) : "", stato].filter(Boolean).join(", ")}
        </span>
      </div>
      {c.avviso && <div className="mb-1 px-1.5 text-red-300">{c.avviso}</div>}
      {righe.length === 0 ? (
        <div className="px-1.5 py-1 text-slate-400">{ottimizzando ? t("mughalTentativiAttesa", uiLang) : c.vuoto}</div>
      ) : (
        <div className="flex min-h-0 flex-col gap-0.5 overflow-y-auto tabular-nums">
          {righe.map((r) => (
            <button key={r.chiave} type="button" onClick={() => { r.applica(); suScelta(); }} aria-pressed={r.scelta} title={r.titolo}
              className={cx("flex w-full shrink-0 cursor-pointer items-center gap-2.5 rounded-sm border px-2 py-1 text-left", r.scelta ? "border-indigo-300 bg-indigo-500/15" : "border-transparent bg-slate-800/50 hover:bg-slate-700/60")}>
              <span className="flex w-[74px] shrink-0 flex-col" title={c.valoreTitolo as string}>
                <span className={cx("whitespace-nowrap text-[17px] font-bold leading-[21px]", r.insufficiente ? "text-red-300" : r.valore === maxValore ? "text-green-300" : "text-slate-200")}>
                  {formatInt(r.valore)}{r.migliore && <span className="ml-1 text-[13px] text-amber-300" title={r.miglioreTitolo}>★</span>}
                </span>
                {!!r.piu && <span className={cx("text-[11px] font-semibold leading-[15px]", r.piu > 0 ? "text-amber-300" : "text-red-300")} title={r.piuTitolo}>{r.piu > 0 ? "+" : "−"}{formatInt(Math.abs(r.piu))}</span>}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap gap-1">
                  {r.cambi.map((x) => <Pastiglia key={x.id} testo={x.testo} nome={x.nome} colore={x.colore} />)}
                  {!r.cambi.length && <span className="text-[11px] leading-[17px] text-slate-400">{t("insStessiEdifici", uiLang)}</span>}
                </span>
                {r.ricostruzione && <span className="text-[11px] leading-[15px] text-slate-400" title={r.ricostruzione.titolo}>{t("insRicostruzione", uiLang)}: <span className={cx("font-semibold", r.ricostruzione.colore)}>{r.ricostruzione.testo}</span></span>}
                {(r.strade || r.nota) && (
                  <span className="text-[11px] leading-[15px] text-slate-400">
                    {r.strade && <span title={r.strade.titolo}><span className="font-semibold text-red-300">{r.strade.quante}</span> {r.strade.testo}</span>}
                    {r.strade && r.nota && ", "}
                    {r.nota}
                  </span>
                )}
              </span>
              <span className="flex w-[54px] shrink-0 flex-col text-right">
                <span className={cx("whitespace-nowrap text-[15px] font-bold leading-5", r.coloreTempo)} title={r.tempoTitolo}>{r.tempoTesto}</span>
                {r.lavori !== null && <span className={cx("whitespace-nowrap text-xs font-semibold leading-4", r.lavori === minLavori ? "text-green-300" : "text-slate-300")} title={r.lavoriTitolo}>{t("insLavoriN", uiLang, r.lavori)}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
