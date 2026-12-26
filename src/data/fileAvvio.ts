/** File di public/data/ scaricati all'avvio (stessi nomi di src/assets/ della 1.x). Unico
 *  elenco: lo usano datiGioco.ts e la build (scripts/dati-pubblici.ts, vite.config.ts), che
 *  li precarica da index.html. Solo la costante: qui niente import. */
export const FILE_AVVIO = ["ages.csv", "buildings.csv", "allies.csv", "events.csv", "unique.csv", "kit.json", "catene.json", "pergamene.csv", "limiti.json"] as const;
