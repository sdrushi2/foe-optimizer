// ─────────────────────────────────────────────────────────────────────────────
//  data/stradeCollegate.ts — strade collegate al municipio (11/12/2026, utente)
//
//  Nel gioco una strada conta solo se, di strada in strada, arriva al municipio:
//  un tratto isolato (anche a due corsie) è come se non ci fosse. Qui si trovano
//  le caselle di strada collegate, con una visita dalle strade che toccano il
//  municipio (lati, non angoli). Le usano:
//  - l'import con la bacchetta e i file JSON per i "Connessi inutilmente"
//    (un edificio senza strada attaccato solo a una strada isolata non lo è);
//  - il Planner, che toglie le strade isolate prima di partire.
// ─────────────────────────────────────────────────────────────────────────────

export interface PezzoMappa { type?: string; x: number; y: number; w: number; h: number }

/** Caselle "x,y" delle strade collegate al municipio. Senza municipio: nessuna. */
export function celleStradeCollegate(pezzi: Iterable<PezzoMappa>): Set<string> {
  const strada = new Set<string>(), municipio: string[] = [];
  for (const p of pezzi) {
    const s = p.type === "street", m = p.type === "main_building";
    if (!s && !m) continue;
    for (let i = 0; i < p.w; i++) for (let j = 0; j < p.h; j++) {
      const k = `${p.x + i},${p.y + j}`;
      if (s) strada.add(k); else municipio.push(k);
    }
  }
  const vicini = (k: string): string[] => {
    const [x, y] = k.split(",").map(Number) as [number, number];
    return [`${x - 1},${y}`, `${x + 1},${y}`, `${x},${y - 1}`, `${x},${y + 1}`];
  };
  const collegate = new Set<string>(), coda: string[] = [];
  for (const k of municipio) for (const v of vicini(k)) if (strada.has(v) && !collegate.has(v)) { collegate.add(v); coda.push(v); }
  while (coda.length) {
    for (const v of vicini(coda.pop()!)) if (strada.has(v) && !collegate.has(v)) { collegate.add(v); coda.push(v); }
  }
  return collegate;
}

/** I pezzi senza le strade isolate (un pezzo di strada resta se una sua casella è collegata). */
export function senzaStradeIsolate<T extends PezzoMappa>(pezzi: readonly T[]): T[] {
  // senza municipio (dati incompleti) non si può dire niente: si tiene tutto
  if (!pezzi.some(p => p.type === "street") || !pezzi.some(p => p.type === "main_building")) return [...pezzi];
  const ok = celleStradeCollegate(pezzi);
  return pezzi.filter(p => p.type !== "street" || ok.has(`${p.x},${p.y}`));
}
