import { UI_LANG_KEY } from "./storage";

/** Lingua dell'interfaccia: quella scelta dall'utente; se non ha mai scelto (o lo storage
 *  non è disponibile) italiano se il browser è in italiano (qualsiasi variante, es. "it-IT"),
 *  altrimenti inglese. Usata da App.tsx e dai moduli fuori da React (main.tsx, registerSW.ts). */
export function linguaIniziale(): "it" | "en" {
  try {
    const scelta = localStorage.getItem(UI_LANG_KEY);
    if (scelta === "it" || scelta === "en") return scelta;
  } catch { /* storage non disponibile */ }
  const lingue = navigator.languages?.length ? navigator.languages : [navigator.language];
  return lingue.some(l => l?.toLowerCase().startsWith("it")) ? "it" : "en";
}
