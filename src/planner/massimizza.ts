// ─────────────────────────────────────────────────────────────────────────────
//  planner/massimizza.ts — "Massimizza produzioni" (02/12/2026), logica pura
//
//  Un obiettivo alla volta (una colonna delle produzioni, beni di gilda,
//  progetti e truppe esclusi): a sinistra gli edifici della città che si
//  possono togliere (né GE né produttori dell'obiettivo), a destra le copie
//  dell'inventario che lo producono, divise per era. Le scelte sono una
//  Modifiche come quelle di "Modifica città", e "Applica" le sostituisce lì.
//
//  Totale dell'obiettivo, come il pannello Produzione: Σ produzione degli
//  edifici normali × (1 + Σ boost % degli edifici normali) + Σ produzione dei
//  GE (i GE non ricevono il boost); senza l'arrotondamento per copia (stima),
//  senza Castello e alleati. Non producono: gli edifici inattivi (evento finito)
//  e quelli scollegati dalla strada che resteranno scollegati.
// ─────────────────────────────────────────────────────────────────────────────

import type { Building } from "../data/buildings";
import type { CityMapBuilding } from "../data/cityMap";
import { AGE_BY_CODE } from "../data/ages";
import { valoreCampo, type Aggiunto, type CampoDelta, type CandidatiPlanner, type CandidatoPlanner, type Modifiche } from "./modificheCitta";

export type IdObiettivo = "mon" | "mat" | "fp" | "med" | "beni" | "benisp" | "fur" | "fsp" | "tpm" | "tpb" | "adm" | "mod" | "rin" | "imm";

export interface Obiettivo {
  id: IdObiettivo;
  /** Colonne sommate (Beni = beni dell'era + era precedente + era successiva, come "Somma beni"). */
  campi: readonly CampoDelta[];
  /** Colonna del boost %, se l'obiettivo ne ha uno. */
  boost?: CampoDelta;
  /** Le colonne contano FRAMMENTI: quanti ne servono per un oggetto intero (come nel
   *  riepilogo del pannello Produzione). */
  frammenti?: number;
}

export const OBIETTIVI: readonly Obiettivo[] = [
  { id: "mon", campi: ["mon"], boost: "monb" },
  { id: "mat", campi: ["mat"], boost: "matb" },
  { id: "fp", campi: ["fp"], boost: "fpb" },
  { id: "med", campi: ["med"], boost: "medb" },
  { id: "beni", campi: ["beni", "benip", "benis"], boost: "benib" },
  { id: "benisp", campi: ["benisp"], boost: "benispb" },
  { id: "fur", campi: ["fur"] },
  { id: "fsp", campi: ["fsp"], frammenti: 30 },
  { id: "tpm", campi: ["tpm"], frammenti: 15 },
  { id: "tpb", campi: ["tpb"], frammenti: 30 },
  { id: "adm", campi: ["adm"], frammenti: 30 },
  { id: "mod", campi: ["mod"], frammenti: 30 },
  { id: "rin", campi: ["rin"], frammenti: 30 },
  { id: "imm", campi: ["imm"], frammenti: 15 },
];
export const obiettivo = (id: IdObiettivo) => OBIETTIVI.find(o => o.id === id)!;

export const valoreObiettivo = (b: Building, ob: Obiettivo) => ob.campi.reduce((s, k) => s + valoreCampo(b, k), 0);
export const boostObiettivo = (b: Building, ob: Obiettivo) => (ob.boost ? valoreCampo(b, ob.boost) : 0);
/** L'edificio produce l'obiettivo (o lo moltiplica)? */
export const produce = (b: Building, ob: Obiettivo) => valoreObiettivo(b, ob) > 0 || boostObiettivo(b, ob) > 0;

export interface Voce { b: Building | null; ge: boolean; /** non produce (inattivo o scollegato) */ spento?: boolean }

/** Totale dell'obiettivo; `base` = produzione degli edifici normali, `boost` = somma dei boost (0,05 = 5%). */
export function totaleObiettivo(voci: Iterable<Voce>, ob: Obiettivo) {
  let base = 0, ge = 0, boost = 0;
  for (const v of voci) {
    if (!v.b || v.spento) continue;
    const x = valoreObiettivo(v.b, ob);
    if (v.ge) ge += x;
    else { base += x; boost += boostObiettivo(v.b, ob); }
  }
  return { totale: base * (1 + boost) + ge, base, boost };
}

type Valori = NonNullable<CandidatiPlanner["valori"]>;

/** Voci della città com'è (`m` vuota) o con le modifiche: tolti fuori, aggiunti dentro.
 *  `spento(b)`: la copia non produce (inattiva, scollegata). */
export function vociCitta(citta: readonly CityMapBuilding[], m: Modifiche, valori: Valori, spento: (b: CityMapBuilding) => boolean = () => false): Voce[] {
  const voci: Voce[] = [];
  for (const b of citta) {
    if (b.type === "street" || m.tolti.has(b.mapEntityId)) continue;
    voci.push({ b: valori(b.entityId, "citta", b.era)?.b ?? null, ge: b.isGreatBuilding, spento: spento(b) });
  }
  for (const a of m.aggiunti) voci.push({ b: valori(a.c.entityId, a.fonte, a.era)?.b ?? null, ge: a.c.isGreatBuilding });
  return voci;
}

/** Popolazione libera dopo le modifiche: quella di oggi − popolazione dei tolti + quella degli
 *  aggiunti. Togliere una casa spenta (scollegata o inattiva) non costa abitanti (oggi non li dà);
 *  chi consuma popolazione la libera comunque. */
export function popolazioneDopo(citta: readonly CityMapBuilding[], m: Modifiche, valori: Valori, oggi: number, spento: (b: CityMapBuilding) => boolean = () => false): number {
  let p = oggi;
  for (const b of citta) {
    if (!m.tolti.has(b.mapEntityId)) continue;
    const v = valori(b.entityId, "citta", b.era)?.b.pop ?? 0;
    if (!(v > 0 && spento(b))) p -= v;
  }
  for (const a of m.aggiunti) p += valori(a.c.entityId, a.fonte, a.era)?.b.pop ?? 0;
  return p;
}

/** Copia di un'era inferiore a quella del giocatore (le ere ≤ 1 sono "di tutte le ere"). */
export function eraInferiore(era: string | undefined, eraGiocatore: string | undefined): boolean {
  if (!era || !eraGiocatore) return false;
  const e = AGE_BY_CODE.get(era)?.id, g = AGE_BY_CODE.get(eraGiocatore)?.id;
  return e !== undefined && g !== undefined && e > 1 && e < g;
}

/** Chiave di un gruppo della città: edificio ed era delle copie. */
export const chiaveInv = (entityId: string, era?: string) => `${entityId}|${era ?? ""}`;
export const chiaveAggiunto = (a: Aggiunto) => a.riga ?? chiaveInv(a.c.entityId, a.era);

/** Risorse (edifici in inventario, kit) già usate dagli edifici aggiunti. */
export function risorseUsate(aggiunti: readonly Aggiunto[]): Map<string, number> {
  const u = new Map<string, number>();
  for (const a of aggiunti) for (const [r, n] of Object.entries(a.c.consumo ?? {})) u.set(r, (u.get(r) ?? 0) + n);
  return u;
}

/** Copie ancora aggiungibili di una riga: le sue copie meno quelle già messe, e non più
 *  di quante ne permettono le scorte rimaste (un kit usato altrove non c'è più). */
export function copieDisponibili(c: CandidatoPlanner, messi: number, usate: ReadonlyMap<string, number>, scorte?: Readonly<Record<string, number>>): number {
  let n = (c.qty ?? 0) - messi;
  if (scorte && c.consumo) for (const [r, per] of Object.entries(c.consumo)) {
    if (per <= 0) continue;
    n = Math.min(n, Math.floor(((scorte[r] ?? 0) - (usate.get(r) ?? 0)) / per + 1e-9));
  }
  return Math.max(0, n);
}
