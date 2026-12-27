// ─────────────────────────────────────────────────────────────────────────────
//  ui/CatalogoKit.tsx — Database › Kit (13/12/2026, utente)
//
//  Catalogo di tutti i kit di aggiornamento e di selezione di kit.json, come
//  database globale (senza città né inventario):
//  - a sinistra la lista (ricerca e filtri dal nastro): icona, nome, tipo, cosa
//    fa, frammenti per un kit, chi ne produce i frammenti;
//  - a destra (sopra, sotto i 1024 px) il dettaglio del kit scelto, oppure la scheda di un edificio
//    ("Cerca edificio"): come si ottiene, catena dei livelli, se è aggiornabile.
//  Chi produce cosa arriva dalla colonna Fragments di buildings.csv (la stessa
//  del 🧩): un kit che nessun edificio produce è "solo da eventi/negozio".
//  Icone dal CDN del gioco (campo "icona" di kit.json, da parse_kit.py).
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import { t, type UiKey, type UiLang } from "../data/ui-strings";
import { formatInt } from "../utils/format";
import type { KitDataRaw } from "../data/inventoryOptimizer";
import { iconFragment } from "../assets/icons";

export type FamigliaKit = "agg" | "sel";
export type RaritaKit = "base" | "argento" | "oro" | "platino" | "asceso";
export type OrigineKit = "tutti" | "edifici" | "eventi";

interface FiltriKit { famiglie: ReadonlySet<FamigliaKit>; rarita: ReadonlySet<RaritaKit>; origine: OrigineKit }

type Prodotto = { kind: "building" | "kit"; id: string; amountPerCollection?: number };
type Produttore = { id: string; quanti?: number };

interface Props {
  uiLang: UiLang;
  kit: KitDataRaw;
  /** edificio -> cosa produce (frammenti di kit o di edifici), da buildings.csv */
  prodotti: ReadonlyMap<string, readonly Prodotto[]>;
  nomeEdificio: (id: string) => string;
  nomeKit: (id: string) => string;
  ricerca: string;
  filtri: FiltriKit;
  /** (14/12/2026, utente) immagine dell'edificio sul CDN (null se non c'è) e anteprima grande al passaggio */
  immagineEdificio: (id: string) => string | null;
  onAnteprima: (el: HTMLElement, id: string, nome: string) => void;
  /** anteprima grande di un'immagine qualsiasi (icona del kit) */
  onAnteprimaUrl: (el: HTMLElement, url: string, id: string, nome: string) => void;
  onAnteprimaFine: () => void;
}

const CDN_ICONE = "https://foezz.innogamescdn.com/assets/shared/icons/reward_icons/reward_icon_";

function rarita(id: string): RaritaKit {
  return id.startsWith("golden_") ? "oro" : id.startsWith("silver_") ? "argento" : id.startsWith("platinum_") ? "platino"
    : id.includes("_ascended_") ? "asceso" : "base";
}
const COLORE_RARITA: Record<RaritaKit, string> = {
  base: "border-slate-600 text-slate-300", argento: "border-slate-300/70 text-slate-100",
  oro: "border-amber-400/70 text-amber-200", platino: "border-cyan-300/70 text-cyan-200", asceso: "border-fuchsia-400/70 text-fuchsia-200",
};
const ETICHETTA_RARITA: Record<RaritaKit, UiKey> = { base: "kcRaritaBase", argento: "kcRaritaArgento", oro: "kcRaritaOro", platino: "kcRaritaPlatino", asceso: "kcRaritaAsceso" };

const ids = (s: string | string[]) => (Array.isArray(s) ? s : [s]);

function Sezione({ titolo, children }: { titolo: string; children: ReactNode }) {
  return (
    <section className="mt-3">
      <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-amber-300">{titolo}</div>
      {children}
    </section>
  );
}

export default function CatalogoKit({ uiLang, kit, prodotti, nomeEdificio, nomeKit, ricerca, filtri, immagineEdificio, onAnteprima, onAnteprimaUrl, onAnteprimaFine }: Props) {
  const L = (k: UiKey, ...a: unknown[]) => t(k, uiLang, ...a) as string;
  type Scelta = { tipo: "kit" | "edificio"; id: string };
  const [scelta, setSceltaStato] = useState<Scelta | null>(null);
  // cronologia del pannello di destra (utente 13/12): ogni nuova scelta mette da parte la precedente
  const [storia, setStoria] = useState<Scelta[]>([]);
  const setScelta = (nuova: Scelta) => {
    if (scelta && (scelta.tipo !== nuova.tipo || scelta.id !== nuova.id)) setStoria(st => [...st.slice(-49), scelta]);
    setSceltaStato(nuova);
  };
  const indietro = () => {
    const prec = storia[storia.length - 1];
    if (!prec) return;
    setStoria(st => st.slice(0, -1));
    setSceltaStato(prec);
  };
  const [testoEdificio, setTestoEdificio] = useState("");
  // una scelta nuova si legge dall'inizio (il pannello restava scorso dov'era)
  const rifDettaglio = useRef<HTMLElement>(null);
  useEffect(() => { if (rifDettaglio.current) rifDettaglio.current.scrollTop = 0; }, [scelta]);

  // ── indici (una volta) ─────────────────────────────────────────────────────
  const indice = useMemo(() => {
    // chi produce frammenti di un kit o di un edificio
    const produttori = new Map<string, Produttore[]>();
    for (const [edificio, lista] of prodotti) for (const p of lista) {
      const a = produttori.get(p.id) ?? [];
      a.push({ id: edificio, ...(p.amountPerCollection !== undefined ? { quanti: p.amountPerCollection } : {}) });
      produttori.set(p.id, a);
    }
    // kit di selezione che contengono un edificio o un kit
    const inSelezione = new Map<string, string[]>();
    for (const [sk, def] of Object.entries(kit.selectionKits)) for (const o of def.options ?? []) {
      const a = inSelezione.get(o) ?? []; a.push(sk); inSelezione.set(o, a);
    }
    // passi di aggiornamento: kit, posizione, da (ids) -> a (ids)
    type Passo = { kit: string; i: number; da: string[]; a: string[] };
    const passi: Passo[] = [];
    for (const [k, def] of Object.entries(kit.buildingUpgrades)) {
      for (let i = 0; i + 1 < def.steps.length; i++) passi.push({ kit: k, i, da: ids(def.steps[i]!), a: ids(def.steps[i + 1]!) });
    }
    // edifici citati dai kit (per la ricerca dell'edificio)
    const edifici = new Set<string>();
    for (const def of Object.values(kit.buildingUpgrades)) for (const s of def.steps) for (const x of ids(s)) edifici.add(x);
    for (const def of Object.values(kit.selectionKits)) for (const o of def.options ?? []) if (!kit.buildingUpgrades[o]) edifici.add(o);
    for (const lista of prodotti.values()) for (const p of lista) if (p.kind === "building") edifici.add(p.id);
    // kit prodotti da edifici direttamente o dentro un kit di selezione che lo è
    const daSelezione = (id: string) => (inSelezione.get(id) ?? []).some(sk => (produttori.get(sk)?.length ?? 0) > 0);
    // tier dell'edificio (13/12, utente): rarità del kit che lo raggiunge (argento, oro, platino, asceso)
    const tier = new Map<string, RaritaKit>();
    for (const p of passi) { const r = rarita(p.kit); if (r !== "base") for (const x of p.a) tier.set(x, r); }
    return { produttori, inSelezione, passi, edifici, daSelezione, tier };
  }, [kit, prodotti]);

  const tuttiKit = useMemo(() => [
    ...Object.entries(kit.buildingUpgrades).map(([id, def]) => ({ id, def, famiglia: "agg" as const })),
    ...Object.entries(kit.selectionKits).map(([id, def]) => ({ id, def, famiglia: "sel" as const })),
  ], [kit]);

  const nomiEdifici = useMemo(() => {
    const m = new Map<string, string>();
    for (const id of indice.edifici) m.set(id, nomeEdificio(id));
    return m;
  }, [indice, nomeEdificio]);
  // voci del campo "Cerca edificio": nome con il tier tra parentesi (datalist = solo testo)
  const vociEdifici = useMemo(() => {
    const m = new Map<string, string>();
    const visti = new Set<string>();
    for (const [id, n] of nomiEdifici) {
      const tr = indice.tier.get(id), voce = tr ? `${n} (${t(ETICHETTA_RARITA[tr], uiLang)})` : n;
      // stesso nome per due edifici (es. "Sentiero tra gli olivi"): il secondo con l'id, altrimenti non si poteva scegliere
      m.set(id, visti.has(voce) ? `${voce} [${id}]` : voce);
      visti.add(voce);
    }
    return m;
  }, [nomiEdifici, indice, uiLang]);

  // nomi uguali per kit diversi (dati del gioco, es. 3 "Kit Aggiornamento Oro Statua di Castore"): si mostra anche l'id
  const nomiDoppi = useMemo(() => {
    const visti = new Set<string>(), doppi = new Set<string>();
    for (const { id } of tuttiKit) { const n = nomeKit(id); if (visti.has(n)) doppi.add(n); else visti.add(n); }
    return doppi;
  }, [tuttiKit, nomeKit]);

  // ── lista filtrata ─────────────────────────────────────────────────────────
  const visibili = useMemo(() => {
    const termini = ricerca.toLowerCase().split(",").map(s => s.trim()).filter(Boolean);
    const out = tuttiKit.filter(({ id, def, famiglia }) => {
      if (!filtri.famiglie.has(famiglia) || !filtri.rarita.has(rarita(id))) return false;
      const prodotto = (indice.produttori.get(id)?.length ?? 0) > 0 || indice.daSelezione(id);
      if (filtri.origine === "edifici" && !prodotto) return false;
      if (filtri.origine === "eventi" && prodotto) return false;
      if (!termini.length) return true;
      // per nome del kit o di un edificio collegato (italiano/inglese visibile)
      const testi = [nomeKit(id), id, ...(famiglia === "agg" ? def.steps.flatMap(ids) : def.options ?? [])
        .map(x => (kit.buildingUpgrades[x] ? nomeKit(x) : nomiEdifici.get(x) ?? x))].join("\n").toLowerCase();
      return termini.some(tt => testi.includes(tt));
    });
    return out.sort((a, b) => nomeKit(a.id).localeCompare(nomeKit(b.id), uiLang));
  }, [tuttiKit, ricerca, filtri, indice, nomeKit, nomiEdifici, kit, uiLang]);

  // ── pezzi grafici ──────────────────────────────────────────────────────────
  // (27/12/2026) Funzioni, non componenti: un componente dichiarato qui dentro è nuovo a ogni
  // disegno e l'intero catalogo (circa 2.000 elementi, immagini comprese) veniva ricreato a ogni
  // lettera scritta. Per questo hanno la `key` sull'elemento esterno.
  const icona = (id: string, size = 28) => {
    const file = (kit.buildingUpgrades[id] ?? kit.selectionKits[id])?.icona;
    // senza icona nel gioco (o CDN irraggiungibile): il pezzo di puzzle dei frammenti
    const url = file ? `${CDN_ICONE}${file}.png` : null;
    return <img key={id} src={url ?? iconFragment} alt="" loading="lazy" referrerPolicy="no-referrer" width={size} height={size}
      className={`shrink-0 object-contain ${file ? "" : "opacity-60"}`} style={{ width: size, height: size }}
      // (14/12/2026, utente) passandoci sopra, l'icona ingrandita come per gli edifici
      {...(url ? { onMouseEnter: (e: { currentTarget: HTMLElement }) => onAnteprimaUrl(e.currentTarget, url, id, nomeKit(id)), onMouseLeave: onAnteprimaFine } : {})}
      onError={(e) => { const img = e.currentTarget; if (!img.dataset.riserva) { img.dataset.riserva = "1"; img.src = iconFragment; img.classList.add("opacity-60"); } }} />;
  };
  const tipoKit = (id: string) => {
    const r = rarita(id), sel = !!kit.selectionKits[id];
    return (
      <span key={id} className={`whitespace-nowrap rounded border px-1 text-[10px] font-bold uppercase ${COLORE_RARITA[r]}`}>
        {L(sel ? "kcTipoSel" : id.startsWith("shrink_") ? "kcTipoRid" : "kcTipoAgg")}{r !== "base" ? ` · ${L(ETICHETTA_RARITA[r])}` : ""}
      </span>
    );
  };
  const badgeTier = (id: string) => {
    const r = indice.tier.get(id);
    return r ? <span className={`ml-1 whitespace-nowrap rounded border px-1 align-middle text-[9px] font-bold uppercase ${COLORE_RARITA[r]}`}>{L(ETICHETTA_RARITA[r])}</span> : null;
  };
  /** Miniatura dell'edificio (immagine del gioco); passandoci sopra, l'immagine intera. */
  const miniatura = (id: string, size = 20) => {
    const url = immagineEdificio(id);
    if (!url) return <span className="inline-block shrink-0" style={{ width: size, height: size }} aria-hidden="true" />;
    const nome = nomiEdifici.get(id) ?? nomeEdificio(id);
    return <img key={id} src={url} alt="" loading="lazy" referrerPolicy="no-referrer" width={size} height={size}
      className="inline-block shrink-0 object-contain" style={{ width: size, height: size }}
      onMouseEnter={(e) => onAnteprima(e.currentTarget, id, nome)} onMouseLeave={onAnteprimaFine}
      onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />;
  };
  const linkEdificio = (id: string) => (
    <span key={id} className="inline-flex items-center gap-1.5">
      {miniatura(id)}
      <button type="button" onClick={() => setScelta({ tipo: "edificio", id })} className="text-left text-sky-300 hover:underline">{nomiEdifici.get(id) ?? nomeEdificio(id)}{badgeTier(id)}</button>
    </span>
  );
  const linkKit = (id: string) => (
    <button key={id} type="button" onClick={() => setScelta({ tipo: "kit", id })} className="inline-flex items-center gap-1.5 text-left text-amber-200 hover:underline">
      {icona(id, 20)}{nomeKit(id)}
    </button>
  );
  const cosaFa = (id: string): string => {
    const def = kit.buildingUpgrades[id];
    if (def) {
      // primo e ultimo passo possono offrire una scelta tra più edifici (20 kit, es. i 6 altari)
      const nomeDi = (s: string | string[]) => {
        const l = ids(s), n = nomiEdifici.get(l[0]!) ?? l[0]!;
        return l.length > 1 ? L("kcOAltri", n, l.length - 1) : n;
      };
      return L("kcCosaAgg", nomeDi(def.steps[0]!), nomeDi(def.steps[def.steps.length - 1]!), def.steps.length - 1);
    }
    const opz = kit.selectionKits[id]?.options ?? [];
    const nomi = opz.map(o => (kit.buildingUpgrades[o] ? nomeKit(o) : nomiEdifici.get(o) ?? o));
    return nomi.length > 3 ? `${nomi.slice(0, 3).join(" · ")} · ${L("kcAltri", nomi.length - 3)}` : nomi.join(" · ");
  };
  /** Chi produce i frammenti di un kit o di un edificio (con le raccolte per uno intero). */
  const produttori = (id: string, richiesti?: number) => {
    const lista = indice.produttori.get(id) ?? [];
    if (!lista.length) return indice.daSelezione(id)
      ? <span className="text-slate-400">{L("kcViaSelezioneLungo")}</span>
      : <span className="italic text-slate-500">{L("kcSoloEventi")}</span>;
    return (
      <ul className="space-y-0.5">
        {lista.map(p => (
          <li key={p.id} className="flex flex-wrap items-baseline gap-x-1.5">
            {linkEdificio(p.id)}
            {p.quanti !== undefined && (
              <span className="font-mono text-[11px] text-slate-400">
                {L("kcPerRaccolta", formatInt(p.quanti))}
                {richiesti && p.quanti > 0 ? ` · ${L("kcRaccolte", formatInt(Math.ceil(richiesti / p.quanti)))}` : ""}
              </span>
            )}
          </li>
        ))}
      </ul>
    );
  };
  // ── dettaglio di un kit ────────────────────────────────────────────────────
  const dettaglioKit = (id: string) => {
    const agg = kit.buildingUpgrades[id], sel = kit.selectionKits[id];
    const def = agg ?? sel;
    if (!def) return null;
    const richiesti = def.requiredFragments;
    const selezioni = indice.inSelezione.get(id) ?? [];
    return (
      <div key={id}>
        <div className="flex items-center gap-2">
          {icona(id, 48)}
          <div>
            <div className="font-bold text-slate-100">{nomeKit(id)}</div>
            {tipoKit(id)}
            <div className="font-mono text-[10px] text-slate-500">{id}</div>
          </div>
        </div>
        {agg && (
          <Sezione titolo={L("kcLivelli")}>
            <ol className="space-y-0.5">
              {agg.steps.map((s, i) => (
                <li key={i} className="flex flex-wrap gap-x-2">
                  <span className="w-5 shrink-0 text-right font-mono text-slate-500">{i + 1}.</span>
                  {ids(s).map(x => linkEdificio(x))}
                </li>
              ))}
            </ol>
            <div className="mt-1 text-[11px] text-slate-400">{L("kcUnLivello")}</div>
          </Sezione>
        )}
        {sel && (
          <Sezione titolo={L("kcOpzioni")}>
            <ul className="space-y-0.5">
              {(sel.options ?? []).map(o => <li key={o}>{kit.buildingUpgrades[o] ? linkKit(o) : linkEdificio(o)}</li>)}
            </ul>
          </Sezione>
        )}
        <Sezione titolo={richiesti ? L("kcProduttoriN", formatInt(richiesti)) : L("kcProduttori")}>
          {produttori(id, richiesti)}
        </Sezione>
        {selezioni.length > 0 && (
          <Sezione titolo={L("kcDaSelezione")}>
            <ul className="space-y-0.5">{selezioni.map(s => <li key={s}>{linkKit(s)}</li>)}</ul>
          </Sezione>
        )}
      </div>
    );
  };

  // ── scheda di un edificio ──────────────────────────────────────────────────
  const schedaEdificio = (id: string) => {
    const selezioni = indice.inSelezione.get(id) ?? [];
    const arrivo = indice.passi.filter(p => p.a.includes(id));
    const uscita = indice.passi.filter(p => p.da.includes(id));
    const frammenti = indice.produttori.get(id) ?? [];
    // catena: tutti i passi collegati a questo edificio, in ordine di profondità
    const catena = (() => {
      const nodi = new Set([id]);
      let cresce = true;
      while (cresce) {
        cresce = false;
        for (const p of indice.passi) {
          if ([...p.da, ...p.a].some(x => nodi.has(x)) && ![...p.da, ...p.a].every(x => nodi.has(x))) {
            for (const x of [...p.da, ...p.a]) nodi.add(x);
            cresce = true;
          }
        }
      }
      const passi = indice.passi.filter(p => p.da.some(x => nodi.has(x)));
      const prof = new Map<string, number>();
      const radici = [...nodi].filter(x => !passi.some(p => p.a.includes(x)));
      const coda = radici.map(x => { prof.set(x, 0); return x; });
      while (coda.length) {
        const x = coda.shift()!;
        for (const p of passi) if (p.da.includes(x)) for (const y of p.a) {
          if ((prof.get(y) ?? -1) < prof.get(x)! + 1) { prof.set(y, prof.get(x)! + 1); coda.push(y); }
        }
      }
      return passi.map(p => ({ ...p, d: Math.min(...p.da.map(x => prof.get(x) ?? 0)) }))
        .sort((a, b) => a.d - b.d || nomeKit(a.kit).localeCompare(nomeKit(b.kit)));
    })();
    const ottenibile = selezioni.length > 0 || arrivo.length > 0 || frammenti.length > 0;
    return (
      <div key={id}>
        <div className="flex items-center gap-2">
          {miniatura(id, 48)}
          <div>
            <div className="font-bold text-slate-100">{nomiEdifici.get(id) ?? nomeEdificio(id)}{badgeTier(id)}</div>
            <div className="font-mono text-[10px] text-slate-500">{id}</div>
          </div>
        </div>
        <Sezione titolo={L("kcComeSiOttiene")}>
          {!ottenibile && <div className="italic text-slate-500">{L("kcNessunKitEdificio")}</div>}
          {selezioni.length > 0 && (
            <div className="mb-2">
              <div className="text-[12px] text-slate-400">{L("kcInSelezione")}</div>
              <ul className="ml-2 space-y-1">
                {selezioni.map(s => (
                  <li key={s}>
                    {linkKit(s)}
                    <div className="ml-6 text-[12px]">{produttori(s, kit.selectionKits[s]?.requiredFragments)}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {arrivo.length > 0 && (
            <div className="mb-2">
              <div className="text-[12px] text-slate-400">{L("kcDaAggiornamento")}</div>
              <ul className="ml-2 space-y-0.5">
                {arrivo.map(p => (
                  <li key={p.kit + p.i} className="flex flex-wrap items-center gap-x-1.5">
                    {p.da.map(x => linkEdificio(x))}<span className="text-slate-500">+</span>{linkKit(p.kit)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {frammenti.length > 0 && (
            <div>
              <div className="text-[12px] text-slate-400">{L("kcFrammentiEdificio", kit.requiredFragmentsByBuilding?.[id] ? formatInt(kit.requiredFragmentsByBuilding[id]!) : "?")}</div>
              <div className="ml-2 text-[12px]">{produttori(id, kit.requiredFragmentsByBuilding?.[id])}</div>
            </div>
          )}
        </Sezione>
        <Sezione titolo={L("kcAggiornabile")}>
          {uscita.length === 0
            ? <div className="text-slate-400">{L("kcNonAggiornabile")}</div>
            : (
              <ul className="space-y-0.5">
                {uscita.map(p => (
                  <li key={p.kit + p.i} className="flex flex-wrap items-center gap-x-1.5">
                    <span className="font-bold text-emerald-300">{L(p.kit.startsWith("shrink_") ? "kcRiducibile" : "kcSi")}</span>{linkKit(p.kit)}<span className="text-slate-500">→</span>
                    {p.a.map(x => linkEdificio(x))}
                  </li>
                ))}
              </ul>
            )}
        </Sezione>
        {catena.length > 0 && (
          <Sezione titolo={L("kcCatena")}>
            <ol className="space-y-2">
              {catena.map(p => {
                const qui = p.da.includes(id) || p.a.includes(id);
                const def = kit.buildingUpgrades[p.kit];
                return (
                  <li key={p.kit + p.i} className={`rounded border px-2 py-1 ${qui ? "border-amber-500/60 bg-amber-500/10" : "border-slate-700"}`}>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[12px]">
                      {p.da.map(x => linkEdificio(x))}<span className="text-slate-500">→</span>{p.a.map(x => linkEdificio(x))}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px]">
                      {linkKit(p.kit)}
                      {def?.requiredFragments ? <span className="font-mono text-[11px] text-slate-400">{L("kcFrammentiKit", formatInt(def.requiredFragments))}</span> : null}
                    </div>
                    <div className="ml-6 text-[12px]">{produttori(p.kit, def?.requiredFragments)}</div>
                  </li>
                );
              })}
            </ol>
          </Sezione>
        )}
      </div>
    );
  };

  const scegliEdificio = (testo: string) => {
    setTestoEdificio(testo);
    const s = testo.trim().toLowerCase();
    if (!s) return;
    const trovato = [...vociEdifici].find(([id, n]) => n.toLowerCase() === s || id.toLowerCase() === s)
      ?? [...nomiEdifici].find(([, n]) => n.toLowerCase() === s);
    if (trovato) setScelta({ tipo: "edificio", id: trovato[0] });
  };

  return (
    // (27/12/2026) sotto i 1024 px il pannello sta sopra la lista, a tutta larghezza (di lato copriva
    // la tabella e sul telefono usciva dallo schermo) e la tabella perde le colonne meno utili
    <div className="flex min-h-0 flex-col-reverse gap-3 px-1 lg:flex-row">
      {/* lista dei kit */}
      <div className="min-w-0 flex-1">
        <div className="mb-1 text-[12px] text-slate-400">{L("kcContati", formatInt(visibili.length), formatInt(tuttiKit.length))}</div>
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="bg-slate-900 text-left lg:sticky lg:top-[var(--alt-testata,140px)] lg:z-10 text-[11px] text-slate-400">
              <th className="w-9 px-1 py-1" />
              <th className="px-1 py-1">{L("kcColNome")}</th>
              <th className="px-1 py-1">{L("kcColTipo")}</th>
              <th className="hidden px-1 py-1 md:table-cell">{L("kcColCosaFa")}</th>
              <th className="hidden px-1 py-1 text-right sm:table-cell">{L("kcColFrammenti")}</th>
              <th className="hidden px-1 py-1 sm:table-cell">{L("kcColProdotto")}</th>
            </tr>
          </thead>
          <tbody>
            {visibili.map(({ id, def }) => {
              const prod = indice.produttori.get(id) ?? [];
              const attivo = scelta?.tipo === "kit" && scelta.id === id;
              return (
                <tr key={id} onClick={() => setScelta({ tipo: "kit", id })}
                  className={`cursor-pointer border-t border-slate-800 ${attivo ? "bg-amber-500/15" : "hover:bg-slate-800/60"}`}>
                  <td className="min-w-9 px-1 py-0.5">{icona(id)}</td>
                  <td className="px-1 py-0.5 font-semibold text-slate-100">
                    {/* (pulsante: si apre anche da tastiera; il clic arriva alla riga) */}
                    <button type="button" className="text-left">{nomeKit(id)}</button>
                    {nomiDoppi.has(nomeKit(id)) && <span className="ml-1.5 font-mono text-[10px] font-normal break-all text-slate-500">{id}</span>}
                  </td>
                  <td className="px-1 py-0.5">{tipoKit(id)}</td>
                  <td className="hidden w-[42%] max-w-0 truncate px-1 py-0.5 text-slate-300 md:table-cell" title={cosaFa(id)}>{cosaFa(id)}</td>
                  <td className="hidden px-1 py-0.5 text-right font-mono text-slate-300 sm:table-cell">{def.requiredFragments ? formatInt(def.requiredFragments) : "—"}</td>
                  <td className="hidden px-1 py-0.5 text-slate-300 sm:table-cell">
                    {prod.length ? L("kcNEdifici", prod.length)
                      : indice.daSelezione(id) ? <span className="text-slate-400">{L("kcViaSelezione")}</span>
                      : <span className="italic text-slate-500">{L("kcSoloEventi")}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {visibili.length === 0 && <div className="px-2 py-6 text-center text-slate-500">{L("kcNessuno")}</div>}
      </div>

      {/* dettaglio o scheda dell'edificio */}
      <aside ref={rifDettaglio} className="sticky top-[var(--alt-testata,140px)] z-10 max-h-[45vh] w-full shrink-0 overflow-y-auto rounded border border-slate-700 bg-slate-900 p-3 text-[13px] lg:top-[calc(var(--alt-testata,140px)+8px)] lg:z-auto lg:max-h-[calc(100vh-var(--alt-testata,140px)-16px)] lg:w-[360px] lg:self-start lg:bg-slate-900/60 xl:w-[440px]">
        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{L("kcCercaEdificio")}</span>
          <input type="search" list="kc-edifici" value={testoEdificio} placeholder={L("kcCercaEdificioPh")}
            onInput={(e) => scegliEdificio(e.currentTarget.value)}
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100 outline-none focus:border-sky-500" />
          <datalist id="kc-edifici">
            {[...vociEdifici].sort((a, b) => a[1].localeCompare(b[1], uiLang)).map(([id, n]) => <option key={id} value={n} />)}
          </datalist>
        </label>
        <div className="mt-3 border-t border-slate-700 pt-2">
          {storia.length > 0 && (
            <button type="button" onClick={indietro} title={L("kcIndietro")}
              className="mb-2 inline-flex items-center gap-1 rounded border border-slate-700 px-1.5 py-0.5 text-[12px] text-slate-300 hover:bg-slate-800 hover:text-slate-100">
              <ArrowLeft size={14} />{L("kcIndietro")}
            </button>
          )}
          {scelta && (
            <button type="button" onClick={() => { setSceltaStato(null); setStoria([]); setTestoEdificio(""); }} title={L("closeAriaLabel")} aria-label={L("closeAriaLabel")}
              className="float-right rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-slate-100"><X size={16} /></button>
          )}
          {!scelta && <div className="text-slate-400">{L("kcSuggerimento")}</div>}
          {scelta?.tipo === "kit" && dettaglioKit(scelta.id)}
          {scelta?.tipo === "edificio" && schedaEdificio(scelta.id)}
        </div>
      </aside>
    </div>
  );
}
