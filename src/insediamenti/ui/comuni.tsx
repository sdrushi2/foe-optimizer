// ─────────────────────────────────────────────────────────────────────────────
//  insediamenti/ui/comuni.tsx — piccoli aiuti dell'interfaccia del planner (28/11/2026)
//
//  Tolti da PlannerInsediamento.tsx: icone SVG e `cx` (20/12/2026: via il resto del vecchio Risolvi).
// ─────────────────────────────────────────────────────────────────────────────

// Icone SVG inline (stroke, coerenti con lo stile FoE Optimizer: niente libreria
// icone esterna, controllo diretto su stroke/fill invece del glifo con colore pieno).
export function IconCheckCircle({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <path d="M22 4L12 14.01l-3-3" />
    </svg>
  );
}

export function IconAlertCircle({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </svg>
  );
}

/** Concatena classi condizionali (niente clsx/tailwind-merge: qui non servono
 * merge di classi Tailwind in conflitto, solo composizione condizionale semplice). */
export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** Semaforo del tempo (23/12/2026, utente): verde fino a 1 ora, giallo sotto le 5, arancione da 5 in su. */
export const coloreTempo = (sec: number) => { const min = Math.round(sec / 60); return min <= 60 ? "text-green-300" : min < 300 ? "text-yellow-300" : "text-orange-400"; };

/** Edificio in più o in meno, con lo sfondo del colore che ha sulla mappa (Soluzioni e Variazioni). */
export function Pastiglia({ testo, nome, colore }: { testo: string; nome: string; colore: string }) {
  return <span className="whitespace-nowrap rounded-sm px-1.5 text-[11px] leading-[17px] text-slate-100" style={{ backgroundColor: colore + "40" }} title={nome}>{testo}</span>;
}

/** Durata breve: 5s, 30m, 5h, 1h30m. */
export const durata = (sec: number) => (sec < 60 ? `${sec}s` : sec < 3600 ? `${Math.round(sec / 60)}m`
  : `${Math.floor(sec / 3600)}h${Math.round((sec % 3600) / 60) ? `${Math.round((sec % 3600) / 60)}m` : ""}`);
