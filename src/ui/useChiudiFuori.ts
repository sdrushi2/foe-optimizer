// ─────────────────────────────────────────────────────────────────────────────
//  ui/useChiudiFuori.ts — Chiusura dei piccoli menu della testata e del nastro
//
//  (27/12/2026) Prima ogni menu (città, lingua, ponte, Produzione) aveva la sua
//  copia. Il menu si chiude:
//   - toccando o cliccando fuori (pointerdown: su iPad e iPhone un tocco su una
//     zona non cliccabile può non dare gli eventi del mouse). `dentro` = menu e
//     pulsante che lo apre: il pulsante gestisce da sé il clic, chiudere qui lo
//     farebbe riaprire subito dopo;
//   - con Esc, che non arriva al pannello del nastro che lo contiene;
//   - se cambia la larghezza della finestra (rotazione): il menu è `fixed` e
//     resterebbe dov'era. L'altezza no: cambia da sola con la barra del telefono.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef } from "react";

type Rif = { readonly current: HTMLElement | null };

export function useChiudiFuori(aperto: boolean, dentro: readonly Rif[], onChiudi: () => void): void {
  const ultimo = useRef({ dentro, onChiudi });
  useEffect(() => { ultimo.current = { dentro, onChiudi }; });
  useEffect(() => {
    if (!aperto) return;
    const largo = window.innerWidth;
    const chiudi = () => ultimo.current.onChiudi();
    const fuori = (e: PointerEvent) => { if (!ultimo.current.dentro.some(r => r.current?.contains(e.target as Node))) chiudi(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); chiudi(); } };
    const misura = () => { if (window.innerWidth !== largo) chiudi(); };
    document.addEventListener("pointerdown", fuori);
    document.addEventListener("keydown", esc, true);
    window.addEventListener("resize", misura);
    return () => { document.removeEventListener("pointerdown", fuori); document.removeEventListener("keydown", esc, true); window.removeEventListener("resize", misura); };
  }, [aperto]);
}
