/**
 * Cose in comune ai motori degli insediamenti (23/12/2026): generatore casuale con seme, conteggio
 * dei bit e cadenza dei risultati parziali. Le ricerche tengono la mappa come righe di bit (una
 * parola a 32 bit per riga, bit = casella) con una cornice vuota di una casella tutt'intorno.
 */

/** Generatore pseudocasuale con seme: stessa sequenza a parità di seme. */
export function mulberry32(seme: number): () => number {
  let a = seme >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Quanti bit accesi. */
export function contaBit(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** Colonne al massimo (in `produzione.ts` anche righe): una parola a 32 bit meno la cornice (il bit del segno resta libero). */
export const MAX_COLONNE = 29;

/** Ogni quanto (ms) al massimo si mandano i risultati parziali. */
export const AVVISO_MS = 400;
