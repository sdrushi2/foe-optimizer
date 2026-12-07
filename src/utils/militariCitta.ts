/**
 * Valori militari della città (04/12/2026): il calcolo del pannello Città › Statistiche › Valori
 * militari, tolto da App.tsx perché lo usino anche il Planner (scheda "Campi" di Modifica &
 * Massimizza) e il suo motore, che gira in un worker: qui niente dati di gioco né React, solo numeri.
 *
 * Righe: Globale, Campi, Spedizioni, IQ, ognuna per l'esercito attaccante (rosso: attacco e
 * difesa, slot 0 e 1) e difensore (blu: slot 2 e 3). Per riga:
 * - da edifici (copie collegate), da GE (collegati), da alleati (attivi, al livello reale + i
 *   livelli in più dei GE);
 * - Campi e Spedizioni comprendono anche tutto il Globale (`extra`), le IQ no;
 * - Castello: punti percentuali su attacco e difesa (rosso: esercito attaccante, blu:
 *   difensore), nel totale prima dei moltiplicativi; non nelle IQ;
 * - bonus dei GE: % moltiplicativi della modalità più quelli globali (non nelle IQ né nella
 *   riga Globale), arrotondato per eccesso o difetto al punto come nel pannello.
 */

export type Quattro = readonly [number, number, number, number] | readonly number[];
export type Modalita = "all" | "battleground" | "guild_expedition" | "guild_raids";

/** Valori militari di una fonte (edificio, GE, alleato); `iqAzioni`: azioni in più nelle Incursioni
 *  Quantiche (04/12/2026, per proteggerle in MASSIMIZZA). */
export interface FonteMilitare { general: Quattro; gbg: Quattro; sped: Quattro; iq: Quattro; iqAzioni?: number }

export interface IngressoMilitari {
  /** Edifici in città (non GE) con le copie che contano (collegate). */
  edifici: ReadonlyArray<FonteMilitare & { copie: number }>;
  /** GE collegati, con i loro moltiplicativi. */
  ge: ReadonlyArray<FonteMilitare & { moltiplicativi?: ReadonlyArray<{ tipo: string; modalita: string; valore: number }> }>;
  /** Alleati attivi, statistiche già al loro livello (+ livelli dei GE). */
  alleati: ReadonlyArray<FonteMilitare>;
  /** Bonus del Castello (punti % su attacco e difesa), null se non noto. */
  castello: { att: number; dif: number } | null;
}

export interface RigaMilitare {
  modalita: Modalita;
  colore: "red" | "blue";
  /** attacco / difesa: da edifici, da GE, da alleati, dal Globale (Campi e Spedizioni), dal Castello */
  bA: number; bD: number; gA: number; gD: number; aA: number; aD: number; extraA: number; extraD: number; cas: number;
  totA: number; totD: number;
  /** % moltiplicativi e bonus che ne viene */
  pA: number; pD: number; bonA: number; bonD: number;
  /** totale con il bonus */
  finA: number; finD: number;
}

/** Colonne (Att/Att, Dif/Att, Att/Dif, Dif/Dif) dei moltiplicativi militari dei GE. */
export const GB_SLOT_IQ: Record<string, number[]> = {
  military_boost: [0, 1], fierce_resistance: [2, 3], advanced_tactics: [0, 1, 2, 3],
  attack_boost: [0], attacker_defense_boost: [1], defender_attack_boost: [2], defense_boost: [3],
};

type Campo = "general" | "gbg" | "sped" | "iq";
const CAMPO: Record<Modalita, Campo> = { all: "general", battleground: "gbg", guild_expedition: "sped", guild_raids: "iq" };
const ORDINE: Modalita[] = ["all", "battleground", "guild_expedition", "guild_raids"];

export function calcolaMilitari(inp: IngressoMilitari): RigaMilitare[] {
  const edifici = (i: number, k: Campo) => inp.edifici.reduce((s, b) => s + (b[k][i] ?? 0) * b.copie, 0);
  const ge = (i: number, k: Campo) => inp.ge.reduce((s, g) => s + (g[k][i] ?? 0), 0);
  const alleati = (i: number, k: Campo) => inp.alleati.reduce((s, a) => s + (a[k][i] ?? 0), 0);
  const moltGe = (modalita: string, slot: number) => inp.ge.reduce((s, g) => s
    + (g.moltiplicativi ?? []).reduce((t, m) => t + (m.modalita === modalita && GB_SLOT_IQ[m.tipo]?.includes(slot) ? m.valore : 0), 0), 0);
  const righe: RigaMilitare[] = [];
  for (const modalita of ORDINE) for (const colore of ["red", "blue"] as const) {
    const k = CAMPO[modalita], a = colore === "red" ? 0 : 2, d = a + 1;
    const conGlobale = modalita === "battleground" || modalita === "guild_expedition";
    const glob = (i: number) => (conGlobale ? edifici(i, "general") + ge(i, "general") + alleati(i, "general") : 0);
    const r = {
      modalita, colore,
      bA: edifici(a, k), bD: edifici(d, k), gA: ge(a, k), gD: ge(d, k), aA: alleati(a, k), aD: alleati(d, k),
      extraA: glob(a), extraD: glob(d),
      cas: !inp.castello || modalita === "guild_raids" ? 0 : colore === "red" ? inp.castello.att : inp.castello.dif,
    };
    const totA = r.bA + r.gA + r.aA + r.extraA + r.cas, totD = r.bD + r.gD + r.aD + r.extraD + r.cas;
    const pct = (slot: number) => moltGe(modalita, slot) + (modalita !== "all" && modalita !== "guild_raids" ? moltGe("all", slot) : 0);
    const pA = pct(a), pD = pct(d);
    const bonA = Math.round(totA * pA / 100), bonD = Math.round(totD * pD / 100);
    righe.push({ ...r, totA, totD, pA, pD, bonA, bonD, finA: totA + bonA, finD: totD + bonD });
  }
  return righe;
}

/** Azioni IQ in più della città (edifici collegati, GE collegati, alleati). */
export function azioniIq(inp: IngressoMilitari): number {
  return inp.edifici.reduce((s, b) => s + (b.iqAzioni ?? 0) * b.copie, 0) + inp.ge.reduce((s, g) => s + (g.iqAzioni ?? 0), 0) + inp.alleati.reduce((s, a) => s + (a.iqAzioni ?? 0), 0);
}

/** Le quattro statistiche delle IQ con i bonus dei GE: attacco e difesa rossi, attacco e difesa blu. */
export function iqConBonus(righe: readonly RigaMilitare[]): [number, number, number, number] {
  const r = righe.find((x) => x.modalita === "guild_raids" && x.colore === "red");
  const b = righe.find((x) => x.modalita === "guild_raids" && x.colore === "blue");
  return [r?.finA ?? 0, r?.finD ?? 0, b?.finA ?? 0, b?.finD ?? 0];
}

/** Le quattro statistiche dei Campi con i bonus: attacco e difesa rossi, attacco e difesa blu. */
export function campiConBonus(righe: readonly RigaMilitare[]): [number, number, number, number] {
  const r = righe.find((x) => x.modalita === "battleground" && x.colore === "red");
  const b = righe.find((x) => x.modalita === "battleground" && x.colore === "blue");
  return [r?.finA ?? 0, r?.finD ?? 0, b?.finA ?? 0, b?.finD ?? 0];
}

/** (07/12/2026) Le quattro statistiche delle Spedizioni in battaglia (con la Globale e i bonus dei GE). */
export function spedConBonus(righe: readonly RigaMilitare[]): [number, number, number, number] {
  const r = righe.find((x) => x.modalita === "guild_expedition" && x.colore === "red");
  const b = righe.find((x) => x.modalita === "guild_expedition" && x.colore === "blue");
  return [r?.finA ?? 0, r?.finD ?? 0, b?.finA ?? 0, b?.finD ?? 0];
}

/** Un alleato posseduto (non frammento), con le statistiche al suo livello. `casa` = mapEntityId
 *  dell'edificio che lo ospita (assente = non ospitato); `attivo` = conta oggi (ospitato in un
 *  edificio collegato); `tipo`: "M" militare, "S" scienza (stanze dello stesso tipo). */
export interface AlleatoMilitare { uid: string; nome: string; tipo: string; stats: FonteMilitare; casa?: string; attivo: boolean }

/** Peso di un alleato nei Campi: Generale + Campi delle quattro statistiche. */
export const pesoCampi = (s: FonteMilitare) => [0, 1, 2, 3].reduce((t, i) => t + (s.general[i] ?? 0) + (s.gbg[i] ?? 0), 0);

/**
 * Alleati dopo le modifiche (04/12/2026, utente: spostarli è gratis e immediato). Scientifici:
 * restano quelli attivi il cui edificio non è tolto. Militari: rimescolati tutti, i più forti nei
 * Campi (`pesoCampi`) nelle `stanze` militari che ci sono dopo le modifiche; la stessa regola usa
 * il motore di MASSIMIZZA, così tabella e soluzioni danno gli stessi numeri.
 */
export function alleatiDopo(alleati: readonly AlleatoMilitare[], tolti: ReadonlySet<string>, stanze: number) {
  const scienza = alleati.filter((a) => a.tipo !== "M" && a.attivo && !(a.casa && tolti.has(a.casa)));
  const militari = alleati.filter((a) => a.tipo === "M").sort((a, z) => pesoCampi(z.stats) - pesoCampi(a.stats));
  const scelti = militari.slice(0, Math.max(0, stanze));
  const sceltiSet = new Set(scelti);
  return {
    attivi: [...scienza, ...scelti],
    /** militari che entrano (oggi fuori o in un edificio scollegato) */
    entrano: scelti.filter((a) => !a.attivo),
    /** militari attivi oggi che restano senza stanza */
    escono: militari.filter((a) => a.attivo && !sceltiSet.has(a)),
  };
}
