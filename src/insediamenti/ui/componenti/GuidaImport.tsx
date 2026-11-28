// Suggerimento delle modalità espansione e guida all'import sotto la mappa (28/11/2026, tolti da PlannerInsediamento.tsx)
import type { ConfigInsediamento } from "../../registro";
import type { EditMode } from "../../griglia";
import { type UiLang, t } from "../../../data/ui-strings";
import { Wand2 } from "lucide-react";

export interface PropsGuidaImport {
  cfg: ConfigInsediamento;
  editMode: EditMode;
  hasImportedCity: boolean;
  uiLang: UiLang;
}

export default function GuidaImport({ cfg, editMode, hasImportedCity, uiLang }: PropsGuidaImport) {
  return (
    <>
      <p className="text-xs text-slate-400 mt-2 mb-2 sm:mb-0 text-center shrink-0">
        {editMode === "add-expansion" && t("piratiAddExpansionHint", uiLang)}
        {editMode === "remove-expansion" && t("piratiRemoveExpansionHint", uiLang)}
      </p>

      {/* Guida rapida all'import, SUBITO sotto il box griglia (non in fondo a
          tutto il layout a due colonne: con la colonna edifici a sinistra molto
          più lunga della griglia, in fondo al layout finiva troppo in basso
          nella pagina, sotto elenchi visivamente scollegati — segnalato
          dall'utente con uno screenshot). Visibile solo prima del primo import
          (stessa logica del cestino/Reset: hasImportedCity true dopo un import
          riuscito) — dopo, sarebbe solo rumore visivo permanente. Stesso
          font/stile/icona del messaggio "Nessuna città importata..." in App.tsx
          (tab Città/Inventario, tabella vuota): testo text-slate-400
          font-semibold, badge quadrato con Wand2 (stesso bordo/sfondo verde),
          NON cliccabile — solo riferimento visivo al pulsante reale della
          toolbar, incorporato nel flusso della frase. */}
      {!hasImportedCity && (
        <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 mt-2 text-slate-400 font-semibold text-xs shrink-0">
          <span>{t(cfg.testi.comeImportare, uiLang)}</span>
          <span
            className="relative inline-flex items-center justify-center w-7 h-7 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 shrink-0"
            aria-hidden="true"
          >
            <Wand2 size={13} />
          </span>
          <span>{t("piratiImportHowToHintSuffix", uiLang)}</span>
        </div>
      )}
    </>
  );
}
