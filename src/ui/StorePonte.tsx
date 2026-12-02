// ─────────────────────────────────────────────────────────────────────────────
//  ui/StorePonte.tsx — Link agli store dell'estensione FoE Optimizer Bridge
//
//  (27/11/2026) Due "pastiglie": Chrome Web Store (vale anche per Edge, Brave,
//  Opera) e Firefox Add-ons (02/12/2026: approvata, niente più "in arrivo").
//  Usato dal pannello dell'indicatore OFF e da Guida › Come importare la città.
// ─────────────────────────────────────────────────────────────────────────────

import { ExternalLink } from "lucide-react";
import { linkStoreChrome, linkStoreFirefox, type DaDoveStore } from "../data/ponte";
import { t, type UiLang } from "../data/ui-strings";

export default function StorePonte({ uiLang, grandi = false, da }: { uiLang: UiLang; grandi?: boolean; da: DaDoveStore }) {
  const base = `inline-flex items-center gap-1.5 border ${grandi ? "px-2.5 py-1.5 font-semibold" : "px-1.5 py-0.5"}`;
  const voci = [
    { nome: "Chrome Web Store", url: linkStoreChrome(da), nota: t("r2PonteStoreChromeNote", uiLang) as string },
    { nome: "Firefox Add-ons", url: linkStoreFirefox(da), nota: "" },
  ];
  return (
    <span className="flex flex-wrap gap-1.5">
      {voci.map(v => (
        <a key={v.nome} href={v.url} target="_blank" rel="noopener noreferrer" title={v.nota || undefined}
          className={`${base} border-emerald-500/50 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400/70 hover:bg-emerald-500/20 hover:text-emerald-200`}>
          {v.nome} <ExternalLink size={grandi ? 12 : 10} aria-hidden="true" />
        </a>
      ))}
    </span>
  );
}
