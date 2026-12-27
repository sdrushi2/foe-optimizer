#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
//  scripts/confronta-calcolatore-ge.cjs — Calcolatore GE contro FoE Helper e
//  Forge Hammer (23/11/2026)
//
//  Confronta, per tutti i GE e tutti i livelli di public/data/mecenati-dati.js:
//   - costo del livello e numero di posti;
//   - premio di ogni posto;
//   - "da versare" con le chat Rame 90/95/100, Oro 20/25/50 e tre percentuali
//     personalizzate (85, 92, 29);
//   - per coprire, pericolo, chi chiude il livello, posti e PF del proprietario:
//       livello IN CORSO: con PF già versati dal proprietario e 0-3 esterni casuali
//       (4 prove per percentuale, anche a livello quasi finito);
//       livelli FUTURI: senza esterni e con 1-3 esterni casuali (3 prove per percentuale).
//
//   - (26/12/2026) quota "a carico tuo" del report del GE (src/data/reportGe.ts) contro il
//     "PF proprietario" del nostro calcola(), Rame 100% e Oro 20%: deve essere identica.
//
//  Usa il codice dei due tool così com'è (js/web/greatbuildings/js/greatbuildings.js
//  di ognuno) e il nostro calcola() preso da public/calcolatore/calcolatore.js.
//  (26/12/2026) Anche la copertura dei posti di FoE Helper è il suo codice vero: il pezzo di
//  js/web/part-calc/js/part-calc.js fra "//Calculation Start" e "Parts.SafePlaces = [];",
//  eseguito con vm. Se uno dei due segni manca lo script si ferma con un errore.
//  Forge Hammer ha lo stesso ciclo (in più solo i posti bloccati a mano).
//
//  Ipotesi: FoE Helper ricava i costi dai primi 10 livelli dei dati del gioco; qui
//  sono i nostri livelli 1-10 (wiki). Tier Oro dal livello 101, GE solo Rame fino al 200.
//
//  Unica differenza ammessa (26/12/2026): i posti senza premio. Noi li diamo a 1 PF, come FoE
//  Helper sul livello in corso; sui livelli futuri FoE Helper (e Forge Hammer) li lascia a 0.
//  È contata a parte solo se, mettendo 1 al posto di quegli 0 nei premi di FoE Helper, il suo
//  stesso codice dà il nostro identico risultato: qualunque altro scarto è un errore.
//
//  Uso (dalla cartella del progetto):
//    node scripts/confronta-calcolatore-ge.cjs [cartella FoE Helper] [cartella Forge Hammer]
//  Predefinite: D:/foe-helfer-extension-beta e D:/forge-hammer.
//  Esce con codice 1 se trova differenze vere, 2 se manca uno dei due tool; l'elenco completo in
//  confronta-calcolatore-ge.json nella cartella temporanea del sistema (non nel repo).
// ─────────────────────────────────────────────────────────────────────────────
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const os = require("os");

const APP = path.resolve(__dirname, "..");
const HELPER = process.argv[2] || "D:/foe-helfer-extension-beta";
const HAMMER = process.argv[3] || "D:/forge-hammer";
const leggi = f => fs.readFileSync(f, "utf8");
for (const [nome, dir, n] of [["FoE Helper", HELPER, 1], ["Forge Hammer", HAMMER, 2]]) {
  if (fs.existsSync(path.join(dir, "js/web/greatbuildings/js/greatbuildings.js"))) continue;
  console.error(`${nome} non trovato in ${dir}: indicare la sua cartella come ${n}° argomento (vedi "Uso" in testa allo script).`);
  process.exit(2);
}

// ── dati e calcola() del nostro Calcolatore GE ───────────────────────────────
const ctxD = { window: {} };
vm.createContext(ctxD);
vm.runInContext(leggi(path.join(APP, "public/data/mecenati-dati.js")), ctxD);
const DATI = ctxD.window.MECENATI.edifici;

const src = leggi(path.join(APP, "public/calcolatore/calcolatore.js"));
const pezzo = (da, a) => {
  const i = src.indexOf(da), j = src.indexOf(a, i);
  if (i < 0 || j < 0) throw new Error(`calcolatore.js: non trovo "${da.trim()}"`);
  return src.slice(i, j);
};
const costi = {}, datiOro = {};
for (const id in DATI) { costi[id] = DATI[id].costi; datiOro[id] = !!DATI[id].oro; }
const NOSTRO = new Function("costi", "datiOro", `
  ${pezzo("  const FASCE =", "  const CHIAVE =")}
  ${pezzo("  const CHAT =", "\n")}
  ${pezzo("  const numero =", "\n")}
  const oro = id => !!datiOro[id];
  const S = { ge: "", livello: 1, custom: "", chat: {}, versati: "", esterni: [] };
  const maxLiv = () => costi[S.ge].length;
  const livOk = v => Math.min(maxLiv(), Math.max(1, parseInt(v) || 1));
  ${pezzo("  function calcola() {", "\n  // righe della tabella")}
  return (ge, livello, perc, esterni, versati = 0) => {
    Object.assign(S, { ge, livello, chat: { rame: "custom", oro: "custom" }, custom: String(perc), esterni: esterni.map(String), versati: String(versati) });
    return calcola();
  };
`)(costi, datiOro);

// ── report del GE: preparaReport() vero, tradotto da TypeScript (importa solo tipi) ──
const ts = require("typescript");
const modReport = { exports: {} };
new Function("module", "exports", "require", ts.transpileModule(leggi(path.join(APP, "src/data/reportGe.ts")), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(modReport, modReport.exports, require);
const quoteReport = id => modReport.exports.preparaReport(
  { versione: 1, scaricato: "", colonne: ["strategy_points"], righe: DATI[id].costi.map(c => [c]) }, !!DATI[id].oro, "it").livelli;

// ── FoE Helper e Forge Hammer ────────────────────────────────────────────────
const round = v => Math.round(v + (v >= 0 ? 1e-6 : -1e-6)); // MainParser.round / FH.Main.round
const meta = {};
for (const id in DATI) meta[id] = { strategy_points_for_upgrade: DATI[id].costi.slice(0, 10), bonuses: [{}], maxTier: DATI[id].oro ? "gold" : "copper" };
const ctxH = {
  FoEproxy: { addHandler() {}, addFoeHelperHandler() {}, addWsHandler() {}, triggerFoeHelperHandler() {} },
  MainParser: { CityEntities: meta, round, GetGBTierRanges: m => ({ starts: { copper: 1, gold: 101 }, ends: { copper: m.maxTier === "gold" ? 100 : 200 } }) },
  $: () => ({ length: 0 }), console,
};
vm.createContext(ctxH);
vm.runInContext(leggi(path.join(HELPER, "js/web/greatbuildings/js/greatbuildings.js")) + "\n;this.GreatBuildings = GreatBuildings;", ctxH);
const HG = ctxH.GreatBuildings;

const ctxF = { FH: { Main: { round }, proxy: { addHandler() {}, addWsHandler() {} } }, $: () => ({ length: 0 }), console };
vm.createContext(ctxF);
vm.runInContext(leggi(path.join(HAMMER, "js/web/greatbuildings/js/greatbuildings.js")) + "\n;this.GreatBuildings = GreatBuildings;", ctxF);
const FG = ctxF.GreatBuildings;

// Copertura dei posti di FoE Helper: il codice vero di Parts.CalcBody, opzioni predefinite
// (LockExistingPlaces sì, TrustExistingPlaces no). `corso` = livello in corso.
const PC = leggi(path.join(HELPER, "js/web/part-calc/js/part-calc.js"));
const INIZIO = "//Calculation Start", FINE = "Parts.SafePlaces = [];";
const da = PC.indexOf(INIZIO), al = PC.indexOf(FINE, da);
if (da < 0 || al < 0) throw new Error(`part-calc.js di FoE Helper: non trovo "${da < 0 ? INIZIO : FINE}", il confronto non si può fare`);
Object.assign(ctxH, { ExtPlayerID: 1, ExtPlayerName: "io", PlayerDict: {} });
const calcBody = vm.runInContext(`(function (Parts, GreatBuildings, PlayerID, EntityID, Total) {
${PC.slice(da, al)}
  return { Eigens, EigenTotal };
})`, ctxH);
// premi dei livelli futuri con 1 PF ai posti a 0: serve solo a riconoscere la differenza ammessa
const HG1 = { GetPatronRewards: (...a) => HG.GetPatronRewards(...a).map(v => v || 1) };
function helper({ id, idx, costo, n, perc, est = [], versati = 0, base, corso = false, con1 = false, aMano = false }) {
  // righe della classifica come le manda il gioco: proprietario senza posto, poi i posti col
  // premio (senza strategy_point_amount se non dà PF), poi chi è fuori dai posti
  const Rankings = [];
  if (corso) {
    const altri = aMano ? [] : [...est].sort((a, b) => b - a);
    if (versati) Rankings.push({ forge_points: versati, player: { player_id: 1, is_self: true } });
    for (let i = 0; i < Math.max(n, altri.length); i++) {
      const riga = { rank: i + 1 };
      if (i < altri.length) Object.assign(riga, { forge_points: altri[i], player: { player_id: 100 + i } });
      if (i < n) riga.reward = base[i] > 0 ? { strategy_point_amount: base[i] } : {};
      Rankings.push(riga);
    }
  }
  const Exts = corso && !aMano ? [] : est;
  const P = {
    CurrentGB: { IsPreviousLevel: false, Rankings, Entity: { player_id: 1, cityentity_id: id } },
    IsNextLevel: !corso, Level: idx, PlaceCount: n, ArcPercents: Array(n).fill(perc),
    Exts: [...Exts], Reservations: [], LockExistingPlaces: true, TrustExistingPlaces: false,
  };
  const { Eigens, EigenTotal } = calcBody(P, con1 ? HG1 : HG, 1, id, costo);
  const a = (arr, f) => Array.from({ length: n }, (_, i) => f(arr[i]));
  // (il pericolo negativo FoE Helper non lo mostra: sotto la sua soglia di 5 PF)
  return { E: a(Eigens, v => v || 0), D: a(P.DangerPlaces, v => Math.max(0, v || 0)), L: a(P.LeveltLG, v => !!v), P: a(P.CurrentMaezens, v => v), F: Eigens[n] || 0, T: EigenTotal, X: P.Maezens.slice(n).filter(v => v > 0) };
}
const nostraCopertura = r => ({
  E: r.righe.map(x => x.assicura || 0), D: r.righe.map(x => x.pericolo || 0), L: r.righe.map(x => !!x.chiude),
  P: r.righe.map(x => (x.stato === "libero" ? x.paga : x.stato === "esterno" ? x.esterno : 0)), F: r.finale,
  T: r.proprietario, X: r.fuori,
});
const uguali = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── confronto ────────────────────────────────────────────────────────────────
const voci = ["costo FH", "costo Helper", "posti", "premi FH", "premi Helper", "versa FH", "versa Helper", "livello in corso", "livelli futuri", "livelli futuri con esterni", "quota del report"];
const diff = Object.fromEntries(voci.map(k => [k, []]));
let livelli = 0, prove = 0, proveCorso = 0, proveFuturi = 0, premio0 = 0, versa0 = 0;
let seme = 12345;
// mulberry32: sempre la stessa sequenza. (27/12/2026) Prima un generatore con numeri oltre 2^53:
// perdeva precisione e si ripeteva ogni 10.466 valori.
const caso = () => {
  seme = (seme + 0x6D2B79F5) | 0;
  let t = Math.imul(seme ^ (seme >>> 15), 1 | seme);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const PERC = { rame: [90, 95, 100], oro: [20, 25, 50], extra: [85, 92, 29] };

for (const id of Object.keys(DATI)) {
  const C = DATI[id].costi, report = quoteReport(id);
  for (let lvl = 1; lvl <= C.length; lvl++) {
    livelli++;
    const idx = lvl - 1, costo = C[idx];
    const cFH = FG.Levels[id]?.FPCosts?.[idx], cHe = HG.GetReworkCosts(id, idx);
    if (cFH !== costo) diff["costo FH"].push(`${id} liv ${lvl}: noi ${costo}, FH ${cFH}`);
    if (cHe !== costo) diff["costo Helper"].push(`${id} liv ${lvl}: noi ${costo}, Helper ${cHe}`);
    const r0 = NOSTRO(id, lvl, 0, []);
    const base = r0.righe.map(r => r.base);
    const mio = NOSTRO(id, lvl, r0.tier === "oro" ? 20 : 100, []).proprietario, suo = report[idx]?.tuoi;
    if (suo !== mio) diff["quota del report"].push(`${id} liv ${lvl}: calcolatore ${mio}, report ${suo}`);
    const bFH = FG.Levels[id] ? FG.GetLevelRewards(id, idx) : null, bHe = HG.GetReworkRewards(id, idx);
    if (!bFH || bFH.join() !== base.join()) diff["premi FH"].push(`${id} liv ${lvl}: noi [${base}], FH [${bFH}]`);
    if (!bHe || bHe.join() !== base.join()) diff["premi Helper"].push(`${id} liv ${lvl}: noi [${base}], Helper [${bHe}]`);
    if ((bHe && bHe.length !== r0.n) || (bFH && bFH.length !== r0.n)) diff.posti.push(`${id} liv ${lvl}: noi ${r0.n}, Helper ${bHe?.length}, FH ${bFH?.length}`);
    for (const p of [...(r0.tier === "oro" ? PERC.oro : PERC.rame), ...PERC.extra]) {
      prove++;
      const r = NOSTRO(id, lvl, p, []), v = r.righe.map(x => x.versa);
      const vFH = FG.GetLevelMaezen(id, idx, p), vHe = HG.ApplyArcBonus(bHe || base, p);
      // posti senza premio: noi 1 PF, gli altri due 0 (differenza ammessa, contata a parte)
      const vuoti = base.includes(0), con1 = a => a.map((x, i) => (base[i] === 0 && x === 0 ? 1 : x));
      if (vuoti) versa0++;
      if (con1(vFH).join() !== v.join()) diff["versa FH"].push(`${id} liv ${lvl} ${p}%: noi [${v}], FH [${vFH}]`);
      if (con1(vHe).join() !== v.join()) diff["versa Helper"].push(`${id} liv ${lvl} ${p}%: noi [${v}], Helper [${vHe}]`);
      const c = { id, idx, costo, n: r.n, perc: p, base };
      const casuali = q => Array.from({ length: q }, () => 1 + Math.floor(caso() * Math.max(2, v[Math.floor(caso() * r.n)] * 1.6)));
      const somma = e => e.reduce((s, x) => s + x, 0);

      // livello in corso: nessuna differenza ammessa. Un quarto delle prove a livello quasi
      // finito; gli esterni a volte nella classifica del gioco, a volte scritti a mano
      for (let k = 0; k < 4; k++) {
        const est = casuali(Math.floor(caso() * 4)), libero = costo - somma(est);
        if (libero < 0) continue;
        const versati = k === 0 ? 0 : k === 1 ? Math.max(0, libero - Math.floor(caso() * 12)) : Math.floor(caso() * (libero + 1));
        proveCorso++;
        const a = nostraCopertura(NOSTRO(id, lvl, p, est, versati)), b = helper({ ...c, est, versati, corso: true, aMano: k === 3 });
        if (!uguali(a, b)) diff["livello in corso"].push(`${id} liv ${lvl} ${p}% tuoi ${versati} esterni [${est}]: noi ${JSON.stringify(a)} Helper ${JSON.stringify(b)}`);
      }

      // livelli futuri: senza esterni, poi con 1-3
      for (let k = 0; k < 4; k++) {
        const est = k ? casuali(1 + Math.floor(caso() * 3)) : [];
        if (somma(est) >= costo) continue;
        proveFuturi++;
        const a = nostraCopertura(NOSTRO(id, lvl, p, est)), b = helper({ ...c, est });
        if (uguali(a, b)) continue;
        if (vuoti && uguali(a, helper({ ...c, est, con1: true }))) premio0++;
        else diff[k ? "livelli futuri con esterni" : "livelli futuri"].push(`${id} liv ${lvl} ${p}% esterni [${est}]: noi ${JSON.stringify(a)} Helper ${JSON.stringify(b)}`);
      }
    }
  }
}

console.log(`GE ${Object.keys(DATI).length}, livelli ${livelli}, prove "da versare" ${prove}, livello in corso ${proveCorso}, livelli futuri ${proveFuturi}`);
let errori = 0;
for (const k of voci) {
  errori += diff[k].length;
  console.log(`${diff[k].length ? "✗" : "✓"} ${k}: ${diff[k].length} differenze`);
  diff[k].slice(0, 5).forEach(s => console.log("    " + s));
}
console.log(`  (differenza ammessa, posti senza premio a 1 PF invece di 0: ${versa0} prove "da versare", ${premio0} sui livelli futuri)`);
const uscita = path.join(os.tmpdir(), "confronta-calcolatore-ge.json");
fs.writeFileSync(uscita, JSON.stringify({ versa0, premio0, ...diff }, null, 1));
console.log(`Elenco completo: ${uscita}`);
process.exit(errori ? 1 : 0);
