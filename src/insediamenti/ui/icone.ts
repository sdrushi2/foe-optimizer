// ─────────────────────────────────────────────────────────────────────────────
//  insediamenti/ui/icone.ts — icone degli insediamenti (28/11/2026)
//
//  File in src/assets/icons/insediamenti/ (immagini del gioco):
//  - comuni a tutti gli insediamenti, nella cartella stessa: diplomazia, sezioni della legenda,
//    bolle della barra dell'Ambasciata;
//  - proprie di un insediamento, in una sottocartella col nome del gioco ("content" di
//    insediamenti.json: mughals, pirates, vikings...), sempre con gli stessi nomi di file:
//    badge.png (pulsante del nastro), valuta.png (Ottimizza rupie / dobloni...).
//  Le sottocartelle si leggono da sole (import.meta.glob): per un insediamento nuovo basta
//  aggiungere i file, senza toccare il codice.
// ─────────────────────────────────────────────────────────────────────────────

export { default as iconaDiplomazia } from "../../assets/icons/insediamenti/diplomacy.png";
export { default as iconaResidenziali } from "../../assets/icons/insediamenti/residential.png";
export { default as iconaBeniCulturali } from "../../assets/icons/insediamenti/cultural_goods.png";
export { default as bollaAttiva } from "../../assets/icons/insediamenti/bolla_attiva.png";
export { default as bollaInattiva } from "../../assets/icons/insediamenti/bolla_inattiva.png";

const PROPRIE = import.meta.glob<string>("../../assets/icons/insediamenti/*/*.png", { eager: true, import: "default" });

/** Icona propria di un insediamento (`contenuto` del gioco), undefined se il file non c'è. */
export function iconaInsediamento(contenuto: string, nome: "badge" | "valuta"): string | undefined {
  return PROPRIE[`../../assets/icons/insediamenti/${contenuto}/${nome}.png`];
}

/** Strumento che toglie un ostacolo (ostacolo.png nella cartella comune); finché il file non c'è il
 *  pulsante usa un'icona provvisoria. */
export const iconaOstacolo: string | undefined = Object.values(import.meta.glob<string>("../../assets/icons/insediamenti/ostacolo.png", { eager: true, import: "default" }))[0];
