// ─────────────────────────────────────────────────────────────────────────────
//  insediamenti/ui/comuni.tsx — piccoli aiuti dell'interfaccia del planner (28/11/2026)
//
//  Tolti da PlannerInsediamento.tsx: icone SVG, `cx`, `formatTime`, `yieldToEventLoop`.
// ─────────────────────────────────────────────────────────────────────────────

// Icone SVG inline (stroke, coerenti con lo stile FoE Optimizer: niente libreria
// icone esterna, controllo diretto su stroke/fill invece del glifo con colore pieno).
export function IconStop({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <rect x="6" y="6" width="12" height="12" rx="1" />
    </svg>
  );
}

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

/**
 * Cede il controllo all'event loop (per aggiornare la UI e permettere lo Stop)
 * SENZA pagare il clamp dei timer annidati.
 *
 * ⚠️ Perché non `setTimeout(resolve, 0)`: la spec HTML impone un minimo di 4ms
 * ai timer con più di 5 livelli di annidamento, e una ricerca che cede il
 * controllo in catena li supera dopo poche iterazioni. Il solver perdeva così
 * ~4ms per ogni yield: su una ricerca reale da 472.629 passi (189 yield) erano
 * 0,76s di attesa forzata su 2,85s totali — il 27% del tempo speso ad
 * aspettare, e ~24s su una ricerca da 15 milioni di passi.
 *
 * Ordine di preferenza:
 *  1. `scheduler.yield()` — API nativa pensata esattamente per questo, nessun
 *     clamp, la continuazione ha priorità sui task successivi.
 *  2. `MessageChannel` — fallback classico clamp-free (misurato ~14x più
 *     economico di setTimeout(0) anche a parità di clamp).
 *  3. `setTimeout` — ultima spiaggia, per ambienti che non hanno né l'uno né
 *     l'altro (es. test in Node senza DOM).
 */
export function yieldToEventLoop(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (typeof scheduler?.yield === "function") return scheduler.yield();

  if (typeof MessageChannel === "function") {
    return new Promise<void>((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        channel.port2.close();
        resolve();
      };
      channel.port2.postMessage(undefined);
    });
  }

  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

/** Concatena classi condizionali (niente clsx/tailwind-merge: qui non servono
 * merge di classi Tailwind in conflitto, solo composizione condizionale semplice). */
export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function formatTime(milliseconds: number) {
  if (milliseconds < 1000) return `${milliseconds}ms`;
  if (milliseconds < 60_000) return `${(milliseconds / 1000).toFixed(1)}s`;
  const totalSeconds = Math.round(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}
