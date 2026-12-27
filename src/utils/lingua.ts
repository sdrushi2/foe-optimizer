import { UI_LANG_KEY } from "./storage";

/** Lingua dell'interfaccia: quella scelta dall'utente; se non ha mai scelto (o lo storage
 *  non è disponibile) la prima fra italiano e inglese nell'ordine di preferenza del browser
 *  (qualsiasi variante, es. "it-IT"), altrimenti inglese. Stessa regola in index.html,
 *  public/404.html ed editor/condiviso.ts, che non possono importarla. Usata da App.tsx e dai moduli fuori da React (main.tsx, registerSW.ts). */
export function linguaIniziale(): "it" | "en" {
  try {
    const scelta = localStorage.getItem(UI_LANG_KEY);
    if (scelta === "it" || scelta === "en") return scelta;
  } catch { /* storage non disponibile */ }
  const lingue = navigator.languages?.length ? navigator.languages : [navigator.language];
  return /^it/i.test(lingue.find(l => /^(it|en)\b/i.test(l ?? "")) ?? "") ? "it" : "en";
}
