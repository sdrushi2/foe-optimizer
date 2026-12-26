// ─────────────────────────────────────────────────────────────────────────────
//  ui/theme.ts — Tema chiaro / scuro (FoE Optimizer 2.0)
//
//  Il tema è l'attributo data-theme su <html>: "dark" (predefinito, l'aspetto
//  di sempre) o "light". Il tema chiaro sta tutto in CSS (theme-light.css,
//  generato da scripts/genera-tema-chiaro.cjs, + poche variabili in
//  index.css): qui solo la scelta, salvata nel browser.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useState } from "react";
import { TEMA_KEY } from "../utils/storage";

export type Tema = "dark" | "light";

function leggiTema(): Tema {
  try {
    return localStorage.getItem(TEMA_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark"; // storage non disponibile
  }
}

/** Tema su <html> e colore della barra del browser (telefono, app installata). */
function applica(t: Tema): void {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "light" ? "#f1f5f9" : "#1a1a2e");
}

/** Tema salvato, all'avvio (main.tsx). I colori prima dello stile li mette già index.html. */
export function applicaTemaSalvato(): void {
  applica(leggiTema());
}

export function useTema(): [Tema, (t: Tema) => void] {
  const [tema, setStato] = useState<Tema>(leggiTema);
  const setTema = useCallback((t: Tema) => {
    setStato(t);
    applica(t);
    try { localStorage.setItem(TEMA_KEY, t); } catch { /* storage non disponibile */ }
  }, []);
  // Tema cambiato in un'altra scheda del browser (key null = memoria svuotata): lo segue anche questa.
  useEffect(() => {
    const f = (e: StorageEvent) => {
      if (e.key !== null && e.key !== TEMA_KEY) return;
      const t = leggiTema();
      setStato(t);
      applica(t);
    };
    window.addEventListener("storage", f);
    return () => window.removeEventListener("storage", f);
  }, []);
  return [tema, setTema];
}
