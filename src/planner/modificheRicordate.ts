// Modifiche di "Modifica città" ricordate per città (id), per la sessione (04/12/2026, utente):
// restano cambiando scheda. In un file a parte perché App.tsx, che non carica il Planner,
// deve poter dimenticare quelle di una città eliminata o aggiornata dal ponte (27/12/2026).
import { segnaLavoro } from "../utils/lavoroAperto";
import type { Modifiche } from "./modificheCitta";

const ricordate = new Map<string, Modifiche>();

export const modificheRicordate = (citta: string): Modifiche | undefined => ricordate.get(citta);

/** null = nessuna modifica da ricordare. */
export function ricordaModifiche(citta: string, m: Modifiche | null): void {
  if (m) ricordate.set(citta, m); else ricordate.delete(citta);
  segnaLavoro("modifiche", ricordate.size > 0);
}

/** Dimentica le modifiche delle città che non ci sono più. */
export function tieniModificheDi(citta: ReadonlySet<string>): void {
  for (const id of [...ricordate.keys()]) if (!citta.has(id)) ricordaModifiche(id, null);
}
