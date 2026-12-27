/** Lingue supportate dalla GUI: solo it/en per ora (a differenza del tipo
 *  Lang usato per i dati di gioco, che ne ammette 5). */
export type UiLang = "it" | "en";

/** Elenco delle lingue GUI disponibili, nell'ordine in cui appaiono nel
 *  selettore. Per aggiungerne una in futuro (es. tedesco): allargare
 *  UiLang, aggiungere una riga qui con il suo nome nativo, aggiungere la sua
 *  bandiera SVG in App.tsx (FlagXX) e mapparla in FLAG_BY_LANG. Nessun'altra
 *  modifica al componente del selettore è necessaria: itera questa lista. */
export const UI_LANGUAGES: ReadonlyArray<{ code: UiLang; nativeName: string }> = [
  { code: "it", nativeName: "Italiano" },
  { code: "en", nativeName: "English" },
];

/**
 * Stringhe statiche della GUI (etichette, tooltip, messaggi, help).
 *
 * Diverso da translations.ts: quello traduce DATI di gioco (nomi di edifici,
 * alleati, kit, ere), questo traduce il TESTO dell'interfaccia stessa.
 *
 * Fallback: lingua richiesta -> inglese -> chiave stessa (mai un buco
 * visibile se manca una entry). Le parole identiche in italiano e inglese
 * (prestiti comuni come "kit", "export", sigle come "LIGHT"/"FULL") non
 * vanno duplicate: si scrivono una sola volta in UI_STRINGS_SHARED.
 *
 * Le chiavi sono nominate per CONTENUTO ("profileDelete"), non per
 * posizione nella UI ("header.row2.btn3"): il layout cambia più spesso del
 * significato di una stringa, quindi i nomi per contenuto richiedono meno
 * manutenzione nel tempo.
 */

const UI_STRINGS = {
  // ── Barra profili (header) ────────────────────────────────────────────
  profileDelete: {
    it: "Elimina profilo",
    en: "Delete profile",
  },
  wandTitle: {
    it: "Clic: importa la città copiata dal segnalibro · Trascinala nella barra dei preferiti per creare il segnalibro da usare nel gioco",
    en: "Click: import the city copied by the bookmark · Drag it to the bookmarks bar to create the bookmark to use in the game",
  },
  // (24/11/2026) indicatore del ponte (estensione FoE Optimizer Bridge) accanto alla bacchetta
  r2PonteLiveTitle: {
    it: (g: string, s: string, ora: string) => `LIVE: collegato al gioco. La città di ${g} (${s}) arriva dal gioco a ogni modifica (ultima alle ${ora})`,
    en: (g: string, s: string, ora: string) => `LIVE: connected to the game. ${g}'s city (${s}) comes from the game at every change (last at ${ora})`,
  },
  r2PonteWaitTitle: {
    it: "LIVE: estensione FoE Optimizer Bridge attiva, in attesa del gioco. Apri il gioco con FoE Helper o Forge Hammer attivo e aspetta che la città sia caricata",
    en: "LIVE: FoE Optimizer Bridge extension active, waiting for the game. Open the game with FoE Helper or Forge Hammer active and wait for the city to load",
  },
  r2PontePausaTitle: {
    it: "IN PAUSA: il ponte riceve ancora la città dal gioco ma non aggiorna né crea città nel tool. Clic per riprendere: si reimporta tutto dal gioco (città, inventario, alleati e insediamenti), come un aggiornamento completo",
    en: "PAUSED: the bridge still receives the city from the game but does not update or create cities in the tool. Click to resume: everything is imported again from the game (city, inventory, allies and settlements), like a full refresh",
  },
  r2PonteClicPausa: { it: "Clic: metti in pausa", en: "Click: pause" },
  r2PontePausa: { it: "PAUSA", en: "PAUSED" },
  r2PontePlannerAvviso: {
    it: (ora: string) => `La tua città è cambiata nel gioco (ultimo aggiornamento alle ${ora}). Il Planner lavora ancora sulla città di prima`,
    en: (ora: string) => `Your city changed in the game (last update at ${ora}). The Planner is still working on the previous city`,
  },
  r2PontePlannerAggiorna: { it: "Aggiorna", en: "Update" },
  // (25/11/2026) ponte per gli insediamenti
  r2PonteInsediamentoAvviso: {
    it: (ora: string) => `L'insediamento è cambiato nel gioco (ultimo aggiornamento alle ${ora}). Qui ci sono modifiche tue, quindi non l'ho aggiornato da solo`,
    en: (ora: string) => `The settlement changed in the game (last update at ${ora}). There are changes of yours here, so it was not updated by itself`,
  },
  r2PonteInsediamentoAggiornaTitle: {
    it: "Importa l'insediamento dal gioco: le modifiche fatte qui (edifici spostati, espansioni o ostacoli di prova) vanno perse",
    en: "Imports the settlement from the game: the changes made here (moved buildings, test expansions or obstacles) are lost",
  },
  r2PontePlannerAggiornando: { it: "Aggiorno…", en: "Updating…" },
  r2PontePlannerAggiornaTitle: {
    it: "Importa la città dal gioco e fa ripartire il Planner da lì: ricerche, modifiche e risultati del Planner di adesso vanno persi",
    en: "Imports the city from the game and restarts the Planner from it: the current Planner searches, edits and results are lost",
  },
  r2PonteOffTitle: {
    it: "OFF: estensione FoE Optimizer Bridge non attiva. Clic per sapere cos'è e come installarla",
    en: "OFF: FoE Optimizer Bridge extension not active. Click to find out what it is and how to install it",
  },
  // (27/11/2026) pannello dell'indicatore OFF (IndicatorePonte) e link agli store (StorePonte)
  r2PonteInfoSub: { it: "Estensione gratuita del browser", en: "Free browser extension" },
  r2PonteInfoClose: { it: "Chiudi", en: "Close" },
  r2PonteInfoIntro: {
    it: "Porta qui la tua città da sola, mentre giochi: niente segnalibro, niente bacchetta, niente appunti.",
    en: "Brings your city here by itself while you play: no bookmark, no wand, no clipboard.",
  },
  r2PonteInfoP1: {
    it: "Importa città, inventario, alleati e insediamenti, e li aggiorna a ogni modifica nel gioco.",
    en: "Imports city, inventory, allies and settlements, and updates them at every change in the game.",
  },
  r2PonteInfoP2: {
    it: "Con l'indicatore LIVE qui in alto la metti in pausa e la riprendi quando vuoi.",
    en: "With the LIVE indicator up here you pause and resume it whenever you want.",
  },
  r2PonteInfoP3: {
    it: "Solo lettura: non manda nulla al gioco e i dati restano nel tuo browser.",
    en: "Read-only: it sends nothing to the game and the data stays in your browser.",
  },
  r2PonteInfoReq: {
    it: "Serve FoE Helper o Forge Hammer, come per la bacchetta. Funziona dal computer.",
    en: "It needs FoE Helper or Forge Hammer, as the wand does. It works on a computer.",
  },
  r2PonteInfoGia: {
    it: "Già installata? Controlla che sia attiva: le schede già aperte si collegano da sole in pochi secondi. Se non succede, ricarica il gioco e questa pagina.",
    en: "Already installed? Check that it is enabled: tabs already open connect by themselves in a few seconds. If they don't, reload the game and this page.",
  },
  r2PonteInfoPrivacy: { it: "Informativa privacy", en: "Privacy policy" },
  // (28/11/2026) avviso di Chrome con la Navigazione sicura avanzata per gli sviluppatori nuovi:
  // da togliere quando sparisce (dopo qualche mese di storico dell'account)
  r2PonteEsbNote: {
    it: "Chrome con la protezione avanzata può dire che l'estensione «non è ritenuta attendibile»: succede a tutte le estensioni nuove e sparisce dopo qualche mese.",
    en: "Chrome with enhanced protection may say the extension is «not trusted»: it happens to every new extension and goes away after a few months.",
  },
  r2PonteStoreChromeNote: { it: "Anche per Edge, Brave e Opera", en: "Also for Edge, Brave and Opera" },
  exportNoProfiles: {
    it: "Nessun profilo da salvare",
    en: "No profiles to save",
  },
  exportProfiles: {
    it: "Salva profili",
    en: "Save profiles",
  },

  // ── Tab di navigazione ────────────────────────────────────────────────
  // ── FoE Optimizer 2.0: schede e nastro (ui/Testata.tsx, ui/nastri.tsx) ──
  r2StorageFull: { it: "La memoria del browser è piena: elimina qualche città che non ti serve.", en: "The browser storage is full: delete a city you don't need." },
  r2BridgeImportErr: { it: (n: string) => `Città di ${n} non aggiornata: è rimasta com'era.`, en: (n: string) => `${n}'s city not updated: it stays as it was.` },
  r2CityUpdated: { it: (n: string) => `Aggiornata ${n}`, en: (n: string) => `${n} updated` },
  r2CityAdded: { it: (n: string) => `Aggiunta la tua città ${n}`, en: (n: string) => `Your city ${n} added` },
  r2CityAddedVisited: { it: (n: string) => `Aggiunta la città di ${n}`, en: (n: string) => `${n}'s city added` },
  r2CityAddedFull: { it: (n: string) => `Aggiunta ${n}, completa di inventario e alleati`, en: (n: string) => `${n} added, with inventory and allies` },
  // Menu delle città: export e simboli (27/11/2026)
  r2Editor: { it: "Editor", en: "Editor" },
  r2EditorTitle: { it: "Apre l'editor della città in una nuova scheda, vuoto: carica una città con Importa JSON, spostala e salvala in JSON o PNG", en: "Opens the city editor in a new tab, empty: load a city with Import JSON, move things around and save it as JSON or PNG" },
  r2ExportFull: { it: "Esporta la città completa", en: "Export the full city" },
  r2ExportCityOnly: { it: "Esporta solo la città", en: "Export the city only" },
  r2ExportNoMap: { it: "Questa città non ha la mappa: reimportala con la bacchetta o il ponte.", en: "This city has no map: import it again with the wand or the bridge." },
  r2LegButtons: { it: "Pulsanti", en: "Buttons" },
  r2LegFull: { it: "esporta la città completa: mappa, inventario, alleati, risorse, Castello e insediamento", en: "export the full city: map, inventory, allies, resources, Castle and settlement" },
  r2LegCityOnly: { it: "esporta solo la città: la mappa, per Forge Hammer o un altro giocatore", en: "export the city only: the map, for Forge Hammer or another player" },
  r2LegDelete: { it: "elimina la città", en: "delete the city" },
  r2JsonIsBackup: { it: "Questo file è un backup completo di FoE Optimizer: per caricarlo usa Opzioni › Ripristina backup.", en: "This file is a full FoE Optimizer backup: to load it, use Options › Restore backup." },
  // Errori di lettura dei JSON della città (27/11/2026, data/erroriJson.ts)
  r2JsonErrJson: { it: "Il file non è un JSON valido: forse è incompleto o non è il file giusto.", en: "The file is not valid JSON: it may be incomplete or not the right file." },
  r2JsonErrNoCity: { it: "Il file non contiene una città: servono gli edifici (CityMapData, mapBuildings o cityData). Usa l'export di FoE Optimizer, della bacchetta o di Forge Hammer.", en: "The file contains no city: it needs the buildings (CityMapData, mapBuildings or cityData). Use an export from FoE Optimizer, the wand or Forge Hammer." },
  r2JsonErrNoAreas: { it: "Nel file mancano le espansioni della città (UnlockedAreas o mapData).", en: "The file is missing the city expansions (UnlockedAreas or mapData)." },
  r2JsonErrNoTownHall: { it: "Nel file manca il municipio: senza non si può aprire la città.", en: "The file has no town hall: the city can't be opened without it." },
  r2JsonErrOther: { it: (m: string) => `Impossibile leggere la città: ${m}`, en: (m: string) => `Could not read the city: ${m}` },
  r2JsonFullBad: { it: "il pacchetto della città completa è danneggiato", en: "the full city package is damaged" },
  r2MyCities: { it: "Le tue città", en: "Your cities" },
  r2JsonCities: { it: "Città importate da JSON", en: "Cities imported from JSON" },
  r2VisitedCities: { it: "Città visitate", en: "Visited cities" },
  r2VisitedCity: { it: "Città visitata", en: "Visited city" },
  r2GrpPlayer: { it: "Giocatore", en: "Player" },
  r2NoCitiesYet: { it: "Nessuna città. Puoi aggiungerne una così:", en: "No cities yet. You can add one like this:" },
  r2NoCitiesWand: { it: "la bacchetta verde in alto: cliccala mentre giochi, con FoE Helper o Forge Hammer installati", en: "the green magic wand at the top: click it while you play, with FoE Helper or Forge Hammer installed" },
  r2NoCitiesBridge: { it: "l'estensione FoE Optimizer Bridge, che porta qui tutte le città mentre giochi", en: "the FoE Optimizer Bridge extension, which brings all cities here while you play" },
  r2NoCitiesJson: { it: "Importa da JSON qui sotto, con un file della città", en: "Import from JSON below, with a city file" },
  // (25/11/2026) su telefono e tablet la bacchetta non c'è (utils/dispositivo.ts)
  r2NoCitiesYetMobile: { it: "Nessuna città: da qui puoi caricare un file JSON della tua città (Importa da JSON). La bacchetta funziona solo dal computer.", en: "No cities yet: from here you can load a JSON file of your city (Import from JSON). The magic wand works only on a computer." },
  r2RenameCity: { it: "Nome della città", en: "City name" },
  r2RenameCityHint: { it: "Doppio clic per rinominare la città", en: "Double-click to rename the city" },
  r2DeleteCity: { it: "Elimina", en: "Delete" },
  r2DeleteAllCities: { it: "Elimina tutte le città", en: "Delete all cities" },
  r2DeleteAllAsk: { it: "Eliminare tutte le città?", en: "Delete all cities?" },
  r2DeleteAllBody: {
    it: (n: number) => `Verranno tolte ${n === 1 ? "l'unica città salvata" : `tutte le ${n} città salvate`}, con mappe, inventari e alleati. Lingua, tema, pesi e le altre impostazioni restano. Con l'estensione FoE Optimizer Bridge attiva le tue città tornano da sole mentre giochi. Per conservarle tutte, prima fai un backup (Opzioni › Esporta backup).`,
    en: (n: number) => `${n === 1 ? "The only saved city" : `All ${n} saved cities`} will be removed, with maps, inventories and allies. Language, theme, weights and the other settings stay. With the FoE Optimizer Bridge extension on, your cities come back by themselves while you play. To keep them all, make a backup first (Options › Export backup).`,
  },
  r2DeleteAsk: { it: (n: string) => `Eliminare ${n}?`, en: (n: string) => `Delete ${n}?` },
  r2DeleteMine: {
    it: "Verranno tolti mappa, inventario, alleati e insediamenti di questa città. Fai prima un backup da Opzioni se vuoi conservarli. Con l'estensione attiva e il gioco aperto la città torna subito.",
    en: "Map, inventory, allies and settlements of this city will be removed. Make a backup from Options first if you want to keep them. With the extension on and the game open, the city comes back at once.",
  },
  r2DeleteJson: {
    it: "Verrà tolta questa città importata da un file JSON. Per riaverla serve il file: se non ce l'hai più, esportala prima di eliminarla.",
    en: "This city, imported from a JSON file, will be removed. You need the file to get it back: if you no longer have it, export the city before deleting it.",
  },
  r2DeleteVisited: {
    it: "Verrà tolta la mappa di questa città visitata. Potrai reimportarla quando vuoi. Se nell'estensione FoE Optimizer Bridge è accesa, torna alla prossima visita: per fermarla spegnila nel menu dell'estensione.",
    en: "The map of this visited city will be removed. You can import it again at any time. If it is switched on in the FoE Optimizer Bridge extension, it comes back at the next visit: to stop it, switch it off in the extension's menu.",
  },
  r2Cancel: { it: "Annulla", en: "Cancel" },
  r2OnlyMine: { it: "Disponibile solo per le tue città", en: "Only available for your cities" },
  r2GrpBackup: { it: "Backup", en: "Backup" },
  r2Manage: { it: "Gestisci", en: "Manage" },
  r2GrpReset: { it: "Azzera", en: "Reset" },
  r2ResetAll: { it: "Cancella tutto", en: "Erase everything" },
  r2ResetAllTitle: { it: "Cancella tutti i dati e le impostazioni salvati da questo sito nel browser (città, pesi, tema, lingua…) e ricarica la pagina", en: "Erase all data and settings this site saved in the browser (cities, weights, theme, language…) and reload the page" },
  r2ResetAllConfirm: { it: "Cancellare TUTTI i dati e le impostazioni salvati (città, pesi, tema, lingua e qualunque altra cosa)?\n\nNon si può annullare: se vuoi tenerli, prima fai \"Esporta backup\".", en: "Erase ALL saved data and settings (cities, weights, theme, language and anything else)?\n\nThis cannot be undone: to keep them, use \"Export backup\" first." },
  r2ExportAll: { it: "Esporta backup", en: "Export backup" },
  r2Restore: { it: "Ripristina backup", en: "Restore backup" },
  // Pannello del backup (27/11/2026, ui/PannelloBackup.tsx)
  r2BkMie: { it: "Le tue città", en: "Your cities" },
  r2BkMieCosa: { it: "di ognuna mappa, inventario, alleati, risorse, livello del Castello e insediamento", en: "for each one map, inventory, allies, resources, Castle level and settlement" },
  r2BkVisitate: { it: "Città visitate", en: "Visited cities" },
  r2BkVisitateCosa: { it: "solo la mappa", en: "the map only" },
  r2BkImpostazioni: { it: "Impostazioni", en: "Settings" },
  r2BkImpostazioniCosa: { it: "lingua, tema, pesi delle statistiche, colonne e opzioni delle tabelle, potenza CPU del Planner", en: "language, theme, statistics weights, table columns and options, Planner CPU power" },
  r2BkInsediamenti: { it: "Insediamenti", en: "Settlements" },
  r2BkInsediamentiCosa: { it: (n: number) => `edifici sbloccati e insediamento scelto (${n} ${n === 1 ? "insediamento" : "insediamenti"})`, en: (n: number) => `unlocked buildings and chosen settlement (${n} ${n === 1 ? "settlement" : "settlements"})` },
  r2BkInsediamentiCitta: { it: (n: number) => `${n} ${n === 1 ? "insediamento salvato" : "insediamenti salvati"} con le città, con gli edifici sbloccati`, en: (n: number) => `${n} ${n === 1 ? "settlement" : "settlements"} saved with the cities, with the unlocked buildings` },
  r2BkNessuna: { it: "nessuna", en: "none" },
  r2BkNessuno: { it: "nessuno", en: "none" },
  r2BkDimensione: { it: (s: string) => `Dimensione del file: circa ${s}.`, en: (s: string) => `File size: about ${s}.` },
  r2BkAnnulla: { it: "Annulla", en: "Cancel" },
  r2BkEspIntro: { it: "Il backup salva in un file TUTTO quello che FoE Optimizer ha salvato in questo browser:", en: "The backup saves to a file EVERYTHING FoE Optimizer has saved in this browser:" },
  r2BkEspAvviso: { it: "È un file personale: contiene i dati delle tue città e del tuo account di gioco (nomi e id dei giocatori, mondi). Non darlo ad altri giocatori. Per mandare una città a qualcuno usa il JSON della mappa (Città › Mappa › JSON).", en: "This is a personal file: it contains your cities and your game account data (player names and ids, worlds). Do not give it to other players. To send a city to someone, use the map JSON (City › Map › JSON)." },
  r2BkEspFatto: { it: (f: string) => `Backup salvato: ${f}`, en: (f: string) => `Backup saved: ${f}` },
  r2BkRipIntro: { it: "Il ripristino sostituisce tutti i dati di FoE Optimizer in questo browser con quelli di un file creato con \"Esporta backup\".", en: "Restoring replaces all FoE Optimizer data in this browser with those of a file made with \"Export backup\"." },
  r2BkRipScegli: { it: "Scegli il file di backup", en: "Choose the backup file" },
  r2BkRipAltroFile: { it: "Scegli un altro file", en: "Choose another file" },
  r2BkRipContenuto: { it: (f: string) => `Contenuto di ${f}`, en: (f: string) => `Contents of ${f}` },
  r2BkRipData: { it: (d: string) => `backup del ${d}`, en: (d: string) => `backup of ${d}` },
  r2BkRipAvvisoCitta: { it: (n: number, nomi: string) => `Attenzione: ${n === 1 ? "la città salvata ora" : `le ${n} città salvate ora`} (${nomi}) ${n === 1 ? "verrà cancellata" : "verranno cancellate"} e tutte le impostazioni sovrascritte con quelle del backup. Non si può annullare.`, en: (n: number, nomi: string) => `Warning: ${n === 1 ? "the city saved now" : `the ${n} cities saved now`} (${nomi}) will be deleted and all settings overwritten with those of the backup. This cannot be undone.` },
  r2BkRipAvvisoVuoto: { it: "Attenzione: tutte le impostazioni attuali verranno sovrascritte con quelle del backup. Non si può annullare.", en: "Warning: all current settings will be overwritten with those of the backup. This cannot be undone." },
  r2BkErrJson: { it: "non è un file JSON valido.", en: "this is not a valid JSON file." },
  r2BkErrCitta: { it: "è la mappa di una città, non un backup. Per aggiungerla usa \"Importa da JSON\" nel menu delle città.", en: "this is a city map, not a backup. To add it, use \"Import from JSON\" in the city menu." },
  r2BkErrVuoto: { it: "il backup non contiene dati.", en: "the backup contains no data." },
  r2BkErrAltroFile: { it: "non è un backup di FoE Optimizer.", en: "this is not a FoE Optimizer backup." },
  r2BkErrLettura: { it: "Impossibile leggere il file.", en: "Could not read the file." },
  r2BkErrSpazio: { it: "Ripristino non riuscito: la memoria del browser è piena. I dati di prima sono stati rimessi com'erano.", en: "Restore failed: the browser storage is full. Your previous data has been put back as it was." },
  r2BkErrAltro: { it: "Ripristino non riuscito. I dati di prima sono stati rimessi com'erano.", en: "Restore failed. Your previous data has been put back as it was." },
  r2TabDatabase: { it: "Database", en: "Database" },
  r2TabCity: { it: "Città", en: "City" },
  r2TabInventory: { it: "Inventario", en: "Inventory" },
  r2TabPlanner: { it: "Planner", en: "Planner" },
  r2TabAllies: { it: "Alleati", en: "Allies" },
  r2TabSettlements: { it: "Insediamenti", en: "Settlements" },
  r2TabOptions: { it: "Opzioni", en: "Options" },
  r2TabHelp: { it: "Guida", en: "Help" },
  r2GrpCatalog: { it: "Catalogo", en: "Catalog" },
  r2GrpSearch: { it: "Ricerca", en: "Search" },
  r2GrpCity: { it: "Città", en: "City" },
  r2GrpTools: { it: "Tools", en: "Tools" },
  r2GrpSource: { it: "Sorgente", en: "Source" },
  r2GrpTheme: { it: "Tema", en: "Theme" },
  r2GrpLearn: { it: "Impara", en: "Learn" },
  r2GrpInfo: { it: "Info", en: "Info" },
  r2Buildings: { it: "Edifici", en: "Buildings" },
  r2AlliesCat: { it: "Alleati", en: "Allies" },
  r2GreatBuildingsCat: { it: "Grandi Edifici", en: "Great Buildings" },
  r2GreatBuildingsCatShort: { it: "G.E.", en: "G.B." },
  r2GrpGeLevel: { it: "Livello", en: "Level" },
  r2GrpDbEra: { it: "Era", en: "Era" },
  r2GrpDbEraSearch: { it: "Era e ricerca", en: "Era and search" },
  r2DbEraHelp: {
    it: "Valori del Database a quell'era: produzioni, valori militari, popolazione ed efficienza. Di base l'era più recente; le altre si scaricano quando le scegli.",
    en: "Database values at that era: productions, military values, population and efficiency. By default the latest era; the others are downloaded when you pick them.",
  },
  r2DbEraFailed: { it: "Non è stato possibile scaricare i valori di quell'era: restano quelli dell'era più recente.", en: "Couldn't download the values for that era: the latest era values stay." },
  r2GrpGeTier: { it: "Tier", en: "Tier" },
  r2GeTierAll: { it: "Tutti", en: "All" },
  r2GeTierCopper: { it: "Solo Rame", en: "Copper only" },
  r2GeTierGold: { it: "Anche Oro", en: "With Gold" },
  r2GeLevelHelp: {
    it: "Statistiche dei Grandi Edifici al livello scelto: i soli livelli noti dai dati del gioco (fra due livelli la crescita non è lineare). I GE solo Rame si fermano al 200: dal 201 in su mostrano i valori del 200.",
    en: "Great Building stats at the chosen level: only the levels known from the game data (growth between two levels is not linear). Copper-only GBs stop at 200: from 201 up they show the level 200 values.",
  },
  gbRelicsTitle: {
    it: (p: number, r: number) => {
      const ass = (p * r / 100).toLocaleString("it-IT", { maximumFractionDigits: 2 });
      return `Reliquie nelle Spedizioni di gilda (dopo ogni incontro risolto):\n• ${p}% di probabilità di trovare una reliquia nascosta sulla mappa\n• se la trovi, ${r}% che sia rara (giada); altrimenti è comune o non comune\n• in tutto: ${ass}% di trovare una reliquia rara a ogni incontro`;
    },
    en: (p: number, r: number) => {
      const ass = (p * r / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
      return `Relics in Guild Expeditions (after each solved encounter):\n• ${p}% chance to find a relic hidden on the map\n• if you find one, ${r}% chance it is rare (jade); otherwise it is common or uncommon\n• overall: ${ass}% chance of a rare relic per encounter`;
    },
  },
  gbCritCopperTitle: {
    it: (v: number) => `Colpo critico (tier Rame): ${v}% di probabilità che una tua unità infligga il 150% del danno quando colpisce un'unità nemica della sua stessa era.\nVale in tutte le battaglie tranne Arena PvP, Incursioni quantiche e Insediamento egizio.`,
    en: (v: number) => `Critical hit (Copper tier): ${v}% chance that one of your units deals 150% damage when it hits an enemy unit of its same age.\nApplies to all battles except the PvP Arena, Quantum Incursions and the Egyptian settlement.`,
  },
  gbCritGoldTitle: {
    it: (v: number) => `Colpo critico potenziato (tier Oro): ${v}% di probabilità che una tua unità infligga il 150% del danno quando colpisce un'unità nemica di un'era diversa dalla sua (il Rame vale solo per la stessa era).\nNon vale per i Furfanti.`,
    en: (v: number) => `Enhanced critical hit (Gold tier): ${v}% chance that one of your units deals 150% damage when it hits an enemy unit of a different age from its own (Copper only covers the same age).\nDoes not apply to Rogues.`,
  },
  gbRepelTitle: {
    it: (p: number, n: number) => `Respingi saccheggi: quando un altro giocatore che ti ha sconfitto prova a saccheggiare un tuo edificio, ${p}% di probabilità che il saccheggio venga respinto.${n ? `\nVale per ${n === 1 ? "1 tentativo" : `${n} tentativi`} di saccheggio; il contatore si ricarica a ogni raccolta della Torre (di solito ogni 24 ore, oppure subito quando la fai salire di livello).` : ""}`,
    en: (p: number, n: number) => `Repel plunder: when another player who defeated you tries to plunder one of your buildings, ${p}% chance that the plunder is repelled.${n ? `\nCovers ${n === 1 ? "1 plunder attempt" : `${n} plunder attempts`}; the counter refills at every collection of the Tower (usually every 24 hours, or right away when you level it up).` : ""}`,
  },
  gbHelpCopperTitle: {
    it: (v: number) => `Mani amiche (tier Rame): ogni volta che aiuti un altro giocatore, ${v}% di probabilità di ricevere anche una risorsa casuale (monete, materiali, beni, medaglie o diamanti).`,
    en: (v: number) => `Helping hands (Copper tier): every time you aid another player, ${v}% chance to also receive a random resource (coins, supplies, goods, medals or diamonds).`,
  },
  gbHelpGoldTitle: {
    it: (v: number) => `Mani amiche migliorate (tier Oro): ogni volta che aiuti un altro giocatore, ${v}% di probabilità di ottenere una ricompensa migliore.`,
    en: (v: number) => `Improved helping hands (Gold tier): every time you aid another player, ${v}% chance of getting a better reward.`,
  },
  gbContribCopperTitle: {
    it: (v: number) => `Bonus di contributo (tier Rame): +${v}% sulle ricompense quando versi Punti Forge nei Grandi Edifici degli altri giocatori, sui livelli del tier Rame (fino al livello 100, o su tutti i livelli dei GE solo Rame).`,
    en: (v: number) => `Contribution boost (Copper tier): +${v}% on rewards when you contribute Forge Points to other players' Great Buildings, on Copper tier levels (up to level 100, or every level of Copper-only GBs).`,
  },
  gbContribGoldTitle: {
    it: (v: number) => `Bonus di contributo Oro (tier Oro): +${v}% sulle ricompense quando versi Punti Forge nei livelli del tier Oro dei Grandi Edifici degli altri giocatori (dal livello 101 dei GE con il tier Oro).\nSi somma agli altri bonus di contributo Oro (Arca, Sifone, tecnologie dell'Era Stellare).`,
    en: (v: number) => `Gold contribution boost (Gold tier): +${v}% on rewards when you contribute Forge Points to Gold tier levels of other players' Great Buildings (from level 101 of GBs with a Gold tier).\nAdds up with the other Gold contribution boosts (Arc, Siphon, Stellar Age technologies).`,
  },
  gbAidBlueprintsTitle: {
    it: (v: number) => `Assistenza Progetti rame (tier Rame): +${v.toLocaleString("it-IT")}% di probabilità in più, rispetto a quella normale, di trovare un Progetto rame quando aiuti un altro giocatore.`,
    en: (v: number) => `Copper blueprint assistance (Copper tier): +${v.toLocaleString("en-US")}% chance, compared to the normal one, to find a Copper blueprint when you aid another player.`,
  },
  allyBoostLevelTitle: {
    it: (b: number, l: number) => `+${b} livelli dal Grande Edificio (Colosseo o Tempio del Loto, tier Oro): le statistiche sono calcolate come al livello ${l}`,
    en: (b: number, l: number) => `+${b} levels from the Great Building (Colosseum or Lotus Temple, Gold tier): stats are computed as at level ${l}`,
  },
  gbDoubleCollectTitle: {
    it: (p: number, n: number) => `Doppio incasso (tier Rame): per i primi ${n} edifici raccolti nella città, c'è una probabilità del ${p}% che le risorse raccolte vengano raddoppiate. Sono esclusi il Municipio e i Grandi Edifici. Si aggiorna a ogni raccolta di questo edificio.`,
    en: (p: number, n: number) => `Double collection (Copper tier): for the first ${n} buildings collected in your city, ${p}% chance that the collected resources are doubled. Town Hall and Great Buildings excluded. Refreshes at every collection of this building.`,
  },
  gbDoubleCollectGoldTitle: {
    it: (p: number, n: number) => `Doppio incasso nell'insediamento IQ (tier Oro): per i primi ${n} edifici raccolti nel tuo insediamento IQ attivo, c'è una probabilità del ${p}% che le risorse raccolte vengano raddoppiate. Escluso il municipio. Si aggiorna a ogni raccolta di questo edificio.`,
    en: (p: number, n: number) => `QI settlement double collection (Gold tier): for the first ${n} buildings collected in your active QI settlement, ${p}% chance that the collected resources are doubled. Town hall excluded. Refreshes at every collection of this building.`,
  },
  gbShardsTitle: {
    it: (p: number, r: number) => `Schegge misteriose (tier Rame): ${p}% di probabilità di generare una Scheggia Premio nel tuo Insediamento culturale attivo una volta ogni 4 ore; ${r}% di probabilità che la Scheggia sia rara. Ogni Scheggia va raccolta a mano, altrimenti scompare dopo 1 giorno. La Scheggia dà una ricompensa casuale (comune, non comune o rara: punti forge, beni, unità, progetti, kit…).`,
    en: (p: number, r: number) => `Mysterious Shards (Copper tier): ${p}% chance to spawn a Reward Shard in your active Cultural Settlement once every 4 hours; ${r}% chance that the Shard is rare. Each Shard must be collected by hand, otherwise it disappears after 1 day. The Shard gives a random reward (common, uncommon or rare: forge points, goods, units, blueprints, kits…).`,
  },
  gbPlunderGoodsTitle: {
    it: (g: number, n: number) => `Saccheggia Beni (tier Rame): le prime ${n} volte che saccheggi un edificio, ricevi ${g} beni casuali dell'età a cui quell'edificio appartiene.`,
    en: (g: number, n: number) => `Plunder Goods (Copper tier): the first ${n} times you plunder a building, you receive ${g} random goods of the age that building belongs to.`,
  },
  gbAidGoodsTitle: {
    it: (g: number, n: number) => `Beni per bene (tier Rame): le prime ${n} volte che assisti un edificio, ricevi ${g === 1 ? "un bene casuale" : `${g} beni casuali`} dell'età a cui quell'edificio appartiene.`,
    en: (g: number, n: number) => `Goods for Good (Copper tier): the first ${n} times you aid a building, you receive ${g === 1 ? "a random good" : `${g} random goods`} of the age that building belongs to.`,
  },
  gbStrikeTitle: {
    it: (p: number, n: number) => `Primo colpo (tier Rame): nelle prime ${n} battaglie ci sarà un ${p}% di probabilità di uccidere un'unità nemica all'inizio della battaglia. Nelle battaglie a due ondate funziona soltanto nella prima. Non utilizzabile nell'Arena PvP. Si aggiorna a ogni raccolta.`,
    en: (p: number, n: number) => `First Strike (Copper tier): in the first ${n} battles there is a ${p}% chance to kill one enemy unit at the start of the battle. In two-wave battles it works only in the first wave. Not usable in the PvP Arena. Refreshes at every collection.`,
  },
  gbStrikeGoldTitle: {
    it: (p: number, n: number) => `Secondo colpo (tier Oro): nelle prime ${n} battaglie c'è una probabilità del ${p}% di uccidere un'unità nemica all'inizio della seconda ondata. Non utilizzabile nell'Arena PvP. Si aggiorna a ogni raccolta.`,
    en: (p: number, n: number) => `Second Strike (Gold tier): in the first ${n} battles there is a ${p}% chance to kill one enemy unit at the start of the second wave. Not usable in the PvP Arena. Refreshes at every collection.`,
  },
  gbQuestTitle: {
    it: (p: number) => `Incrementa le ricompense delle missioni (tier Rame): quando ottieni monete, materiali, beni, diamanti o medaglie come ricompense per le missioni, ricevi il ${p}% in più.`,
    en: (p: number) => `Quest Reward Boost (Copper tier): when you get coins, supplies, goods, diamonds or medals as quest rewards, you receive ${p}% more.`,
  },
  gbQuestGoldTitle: {
    it: (p: number) => `Potenziamento ricompense missioni Taverna Eroica (tier Oro): quando ottieni ricompense dalle missioni della Taverna Eroica, ricevi il ${p}% in più.`,
    en: (p: number) => `Heroic Tavern Quest Reward Boost (Gold tier): when you get rewards from Heroic Tavern quests, you receive ${p}% more.`,
  },
  gbSpoilsTitle: {
    it: (p: number, n: number) => `Bottino di Guerra (tier Rame): nelle prime ${n} battaglie vinte nella città principale ci sarà il ${p}% di possibilità di ricevere una ricompensa casuale. Si aggiorna a ogni raccolta.`,
    en: (p: number, n: number) => `Spoils of War (Copper tier): in the first ${n} battles won in your main city there is a ${p}% chance to receive a random reward. Refreshes at every collection.`,
  },
  gbSpoilsGoldTitle: {
    it: (p: number, n: number) => `Bottino di guerra migliorato (tier Oro): nelle prime ${n} battaglie vinte nella città principale ci sarà il ${p}% di possibilità di ricevere una ricompensa casuale (migliore). Si aggiorna a ogni raccolta.`,
    en: (p: number, n: number) => `Enhanced Spoils of War (Gold tier): in the first ${n} battles won in your main city there is a ${p}% chance to receive a (better) random reward. Refreshes at every collection.`,
  },
  gbCoinBoostTitle: {
    it: (p: number, n: number) => `Potenziamento monete (tier Rame): le prime ${n} raccolte di monete aumentano del ${p}% la quantità di base. Si aggiorna con la raccolta successiva di questo edificio.`,
    en: (p: number, n: number) => `Coin Boost (Copper tier): the first ${n} coin collections increase the base amount by ${p}%. Refreshes with the next collection of this building.`,
  },
  gbSupplyBoostTitle: {
    it: (p: number, n: number) => `Potenziamento materiali (tier Rame): le prime ${n} raccolte di materiali aumentano del ${p}% la quantità di base. Si aggiorna con la raccolta successiva di questo edificio.`,
    en: (p: number, n: number) => `Supply Boost (Copper tier): the first ${n} supply collections increase the base amount by ${p}%. Refreshes with the next collection of this building.`,
  },
  gbMissileTitle: {
    it: (p: number, n: number) => `Lancio missilistico (tier Rame): nelle prime ${n} battaglie ci sarà una possibilità del ${p}% di uccidere metà delle unità nemiche all'inizio della battaglia. Nelle battaglie a due ondate funziona soltanto nella prima. Non utilizzabile contro i giocatori né nell'Arena PvP. Si aggiorna a ogni raccolta.`,
    en: (p: number, n: number) => `Missile Launch (Copper tier): in the first ${n} battles there is a ${p}% chance to kill half of the enemy units at the start of the battle. In two-wave battles it works only in the first wave. Not usable against players or in the PvP Arena. Refreshes at every collection.`,
  },
  gbMissileGoldTitle: {
    it: (p: number, n: number) => `Lancio missilistico - Seconda ondata (tier Oro): nelle prime ${n} battaglie ci sarà una possibilità del ${p}% di uccidere metà delle unità nemiche all'inizio della seconda ondata. Non utilizzabile contro i giocatori né nell'Arena PvP. Si aggiorna a ogni raccolta.`,
    en: (p: number, n: number) => `Missile Launch - Second Wave (Gold tier): in the first ${n} battles there is a ${p}% chance to kill half of the enemy units at the start of the second wave. Not usable against players or in the PvP Arena. Refreshes at every collection.`,
  },
  gbDiploGiftsTitle: {
    it: (p: number, n: number) => `Regali diplomatici (tier Rame): nelle prime ${n} negoziazioni riuscite ci sarà un ${p}% di possibilità di fornirti una ricompensa casuale. Si aggiorna con ogni raccolta.`,
    en: (p: number, n: number) => `Diplomatic Gifts (Copper tier): in the first ${n} successful negotiations there is a ${p}% chance to give you a random reward. Refreshes with every collection.`,
  },
  gbAiCoreTitle: {
    it: (p: number, n: number) => `Nucleo I.A. (tier Rame): per le prime ${n} raccolte nella città principale di edifici che producono Beni speciali, raccogli il ${p}% in più di Beni speciali dopo aver raggiunto il Futuro Artico. Vale solo per Porto Artico, Terminal Oceanico, Sintetizzatori di Beni speciali ed edifici Evento che offrono Beni speciali.`,
    en: (p: number, n: number) => `A.I. Core (Copper tier): for the first ${n} collections in your main city of buildings producing Special Goods, collect ${p}% more Special Goods after reaching Arctic Future. Applies only to Arctic Harbor, Oceanic Terminal, Special Goods Synthesizers and Event buildings offering Special Goods.`,
  },
  gbPillageTitle: {
    it: (p: number) => `Saccheggio raddoppiato (tier Rame): ${p}% di probabilità di raddoppiare quello che saccheggi dagli edifici degli altri giocatori.`,
    en: (p: number) => `Plunder and Pillage (Copper tier): ${p}% chance to double what you plunder from other players' buildings.`,
  },
  gbOtherTitle: { it: "Altri bonus, senza colonna:", en: "Other bonuses, without a column:" },
  r2GreatBuildings: { it: "Grandi edifici", en: "Great buildings" },
  r2Map: { it: "Mappa", en: "Map" },
  r2SelectedCity: { it: "Città selezionata", en: "Selected city" },
  r2ImportJson: { it: "Importa JSON", en: "Import JSON" },
  r2Dark: { it: "Scuro", en: "Dark" },
  r2Light: { it: "Chiaro", en: "Light" },
  r2Guide: { it: "Guida", en: "Guide" },
  r2ImportHow: { it: "Come importare la città", en: "How to import your city" },
  r2PlannerHow: { it: "Come usare il planner", en: "How to use the planner" },
  r2PlannerHowIntro: {
    it: "Il video tutorial mostra passo passo come usare il Planner.",
    en: "The video tutorial shows step by step how to use the Planner.",
  },
  // (23/12/2026, utente) prima l'helper, poi le due strade: estensione (consigliata) o bacchetta
  r2ImpMobile: {
    it: "Su telefono e tablet l'estensione e la bacchetta non funzionano: importa la città da un computer. Qui puoi caricarla da un file JSON (Importa da JSON, in fondo al selettore delle città) o ripristinare un backup (Opzioni › Ripristina backup).",
    en: "The extension and the wand do not work on phones and tablets: import the city on a computer. Here you can load it from a JSON file (Import from JSON, at the bottom of the city selector) or restore a backup (Options › Restore backup).",
  },
  r2ImpIntro: {
    it: "Serve un'estensione che legge i dati del gioco, poi scegli come portarli qui: in automatico con FoE Optimizer Bridge (consigliato) o a mano con la bacchetta.",
    en: "You need an extension that reads the game data, then choose how to bring it here: automatically with FoE Optimizer Bridge (recommended) or by hand with the wand.",
  },
  r2ImpFirst: { it: "Prima di tutto", en: "First of all" },
  r2ImpHelper: { it: "Installa FoE Helper o Forge Hammer", en: "Install FoE Helper or Forge Hammer" },
  r2ImpHelperBody: {
    it: "Sono estensioni gratuite del browser, non fanno parte di questo progetto: leggono i dati di Forge of Empires mentre giochi. Ne basta una (insieme non funzionano) e serve con tutti e due i metodi.",
    en: "These are free browser extensions, not part of this project: they read Forge of Empires data while you play. One is enough (they don't work together) and both methods need it.",
  },
  r2ImpChoose: { it: "Poi scegli il metodo", en: "Then choose the method" },
  r2ImpBridge: { it: "Automatico, con FoE Optimizer Bridge", en: "Automatic, with FoE Optimizer Bridge" },
  r2ImpRecommended: { it: "Consigliato", en: "Recommended" },
  r2ImpBridgeIntro: {
    it: "La nostra estensione: la città arriva qui da sola mentre giochi e si aggiorna a ogni modifica, senza cliccare niente.",
    en: "Our own extension: your city comes here by itself while you play and updates at every change, with nothing to click.",
  },
  r2ImpBridge1: { it: "Installa l'estensione", en: "Install the extension" },
  r2ImpBridge2: { it: "Apri il gioco", en: "Open the game" },
  r2ImpBridge2Body: {
    it: "Entra nella tua città, nello stesso browser. Le schede già aperte si collegano da sole, non serve ricaricarle.",
    en: "Enter your city, in the same browser. Tabs already open connect by themselves, no need to reload them.",
  },
  r2ImpBridge3: { it: "Torna qui: fatto", en: "Come back here: done" },
  r2ImpBridge3Body: {
    it: "Accanto alla bacchetta, in alto, compare LIVE e la città arriva in pochi secondi. Un clic su LIVE mette in pausa o fa ripartire gli aggiornamenti.",
    en: "LIVE appears next to the wand, at the top, and your city arrives in a few seconds. Click LIVE to pause or restart the updates.",
  },
  r2ImpWand: { it: "A mano, con la bacchetta", en: "By hand, with the wand" },
  r2ImpWandIntro: {
    it: "Senza installare altro: un segnalibro copia i dati dal gioco, la bacchetta li legge qui. Due clic ogni volta che vuoi aggiornare.",
    en: "Nothing else to install: a bookmark copies the data from the game, the wand reads it here. Two clicks every time you want to update.",
  },
  r2ImpStep2: { it: "Trascina la bacchetta nella barra dei preferiti", en: "Drag the wand to your bookmarks bar" },
  r2ImpStep2Body: {
    it: "Tieni premuto sul pulsante verde (questo qui o quello in alto, accanto al nome del tool) e lascialo nella barra dei preferiti: diventa un segnalibro, che puoi rinominare come vuoi. Si fa una volta sola.",
    en: "Press and hold the green button (this one or the one at the top, next to the tool's name) and drop it on your bookmarks bar: it becomes a bookmark you can rename as you like. You only do it once.",
  },
  r2ImpStep2Tip: {
    it: "La barra dei preferiti non si vede? Mostrala con Ctrl+Maiusc+B (Cmd+Maiusc+B su Mac).",
    en: "Can't see the bookmarks bar? Show it with Ctrl+Shift+B (Cmd+Shift+B on Mac).",
  },
  r2ImpDragTitle: { it: "Trascinami nella barra dei preferiti", en: "Drag me to the bookmarks bar" },
  r2ImpStep3: { it: "Nel gioco, clicca il segnalibro", en: "In the game, click the bookmark" },
  r2ImpStep3Body: {
    it: "Con Forge of Empires aperto e l'helper attivo, clicca il segnalibro: copia in silenzio i dati negli appunti del computer. Se qualcosa non va, compare un messaggio.",
    en: "With Forge of Empires open and the helper active, click the bookmark: it silently copies the data to your computer's clipboard. If something goes wrong, a message appears.",
  },
  r2ImpStep4: { it: "Torna qui e clicca la bacchetta", en: "Come back here and click the wand" },
  r2ImpStep4Body: {
    it: "FoE Optimizer legge gli appunti e importa la città. La prima volta il browser può chiederti il permesso di leggere gli appunti: concedilo.",
    en: "FoE Optimizer reads the clipboard and imports the city. The first time, your browser may ask for permission to read the clipboard: allow it.",
  },
  r2ImpUpdateTitle: { it: "Per aggiornare:", en: "To update:" },
  r2ImpUpdateBody: { it: "ripeti i passi 2 e 3.", en: "repeat steps 2 and 3." },
  r2ImpVideo: { it: "Video tutorial della bacchetta", en: "Wand video tutorial" },
  r2ImpVideoNote: {
    it: "Il video mostra l'interfaccia della versione 1: i passi sono gli stessi.",
    en: "The video shows the version 1 interface: the steps are the same.",
  },
  r2ImpWhat: { it: "Cosa viene importato", en: "What gets imported" },
  r2ImpWhatMine: { it: "La tua città:", en: "Your city:" },
  r2ImpWhatMineBody: {
    it: "mappa ed edifici, inventario, alleati e magazzino. Viene riconosciuta dall'id del giocatore: reimportandola si aggiorna, senza crearne una copia.",
    en: "map and buildings, inventory, allies and storage. It is recognised by the player id: importing it again updates it, without creating a copy.",
  },
  r2ImpWhatVisited: { it: "La città di un altro giocatore:", en: "Another player's city:" },
  r2ImpWhatVisitedBody: {
    it: "visitala nel gioco, poi accendi il suo interruttore nel menu dell'estensione, oppure clicca il segnalibro mentre la visiti. Arriva solo la mappa: il gioco non mostra inventario e alleati degli altri.",
    en: "visit it in the game, then turn on its switch in the extension's menu, or click the bookmark while visiting it. Only the map comes: the game doesn't show other players' inventory and allies.",
  },
  r2ImpWhatSettlement: { it: "Il tuo insediamento:", en: "Your settlement:" },
  r2ImpWhatSettlementBody: {
    it: "aprilo una volta nel gioco: arriva insieme alla città e lo trovi nella scheda Insediamenti.",
    en: "open it once in the game: it comes along with the city and you'll find it in the Settlements tab.",
  },
  r2ImpOther: { it: "Altri modi", en: "Other ways" },
  r2ImpOtherJson: { it: "Da un file JSON:", en: "From a JSON file:" },
  r2ImpOtherJsonBody: {
    it: "Importa da JSON, in fondo al selettore delle città, legge l'export di FoE Optimizer o il piano di Forge Hammer.",
    en: "Import from JSON, at the bottom of the city selector, reads a FoE Optimizer export or a Forge Hammer plan.",
  },
  r2ImpOtherBackup: { it: "Da un backup:", en: "From a backup:" },
  r2ImpOtherBackupBody: {
    it: "Opzioni › Esporta backup salva in un file tutte le città e le impostazioni; Ripristina backup le riporta qui (anche su un altro computer) e sostituisce quelle che ci sono.",
    en: "Options › Export backup saves every city and setting to a file; Restore backup brings them back (even on another computer) and replaces what is there.",
  },
  r2ImpPrivacy: {
    it: "I tuoi dati restano nel tuo browser: estensione e segnalibro leggono solo quello che l'helper ha già in memoria e non inviano nulla a nessun server.",
    en: "Your data stays in your browser: the extension and the bookmark only read what the helper already has in memory and send nothing to any server.",
  },
  r2About: { it: "Informazioni", en: "About" },
  r2EffTitle: { it: "Come si calcola l'efficienza", en: "How efficiency is calculated" },
  r2EffIntro: {
    it: "L'efficienza (colonna EFF) dice quanto rende un edificio in bonus militari per ogni casella che occupa in città, strada compresa. Si aggiorna subito quando cambi i pesi qui sopra, in tutte le tabelle.",
    en: "Efficiency (EFF column) tells how much military bonus a building gives for each tile it takes in the city, road included. It updates right away when you change the weights above, in every table.",
  },
  r2EffFormula: {
    it: "EFF = (somma dei bonus × il loro peso) ÷ (caselle dell'edificio + caselle di strada)",
    en: "EFF = (sum of bonuses × their weight) ÷ (building tiles + road tiles)",
  },
  r2EffWhatTitle: { it: "Quali bonus contano", en: "Which bonuses count" },
  r2EffWhat: { it: "Solo i bonus di attacco e difesa, in tre gruppi:", en: "Only attack and defense bonuses, in three groups:" },
  r2EffGeneral: { it: "Generale", en: "General" },
  r2EffGeneralBody: { it: "valgono ovunque (mappa dei continenti, Campi di Battaglia, Spedizioni…).", en: "valid everywhere (continent map, Battlegrounds, Expeditions…)." },
  r2EffGbg: { it: "Campi di Battaglia", en: "Battlegrounds" },
  r2EffGbgBody: { it: "valgono solo nei Campi di Battaglia di Gilda.", en: "valid only in Guild Battlegrounds." },
  r2EffGe: { it: "Spedizioni", en: "Expeditions" },
  r2EffGeBody: { it: "valgono solo nelle Spedizioni di Gilda; contano solo se le attivi.", en: "valid only in Guild Expeditions; they count only if you enable them." },
  r2EffArmies: {
    it: "Per ogni gruppo si sommano attacco e difesa sia dell'esercito che attacca sia di quello che difende.",
    en: "For each group, attack and defense of both the attacking and the defending army are added up.",
  },
  r2EffNotCounted: {
    it: "Non contano: i bonus delle Incursioni Quantiche e le produzioni (punti forge, beni, monete…), che vedi nelle loro colonne.",
    en: "Not counted: Quantum Incursion bonuses and productions (forge points, goods, coins…), which you see in their own columns.",
  },
  r2EffWeightsTitle: { it: "I pesi che puoi scegliere", en: "The weights you can choose" },
  r2EffDefBody: {
    it: "l'attacco vale sempre 1; la difesa vale 0,8 (80%) o quanto l'attacco (100%).",
    en: "attack is always worth 1; defense is worth 0.8 (80%) or as much as attack (100%).",
  },
  r2EffGeOnBody: { it: "se è spenta i bonus delle Spedizioni non contano.", en: "when off, Expedition bonuses don't count." },
  r2EffSplitBody: {
    it: "con le Spedizioni attive, come dividere il peso fra Campi e Spedizioni: per esempio 80 / 20 vuol dire che un bonus dei Campi vale 0,8 e uno delle Spedizioni 0,2.",
    en: "with Expeditions on, how to split the weight between Battlegrounds and Expeditions: for example 80 / 20 means a Battlegrounds bonus is worth 0.8 and an Expedition one 0.2.",
  },
  r2EffNowTitle: { it: "Pesi in uso adesso:", en: "Weights in use now:" },
  r2EffAtk: { it: "Attacco", en: "Attack" },
  r2EffDef: { it: "Difesa", en: "Defense" },
  r2EffSpaceTitle: { it: "Lo spazio", en: "The space" },
  r2EffSpace: {
    it: "Le caselle dell'edificio (larghezza × altezza) più la sua parte di strada: metà del lato corto, perché una strada serve gli edifici su entrambi i lati. Gli edifici che non richiedono strada contano solo le loro caselle.",
    en: "The building's tiles (width × height) plus its share of road: half of the short side, since a road serves buildings on both sides. Buildings that need no road count only their own tiles.",
  },
  r2EffExampleTitle: { it: "Un esempio", en: "An example" },
  r2EffExample: {
    it: "Neo Colosso liv. 9: 4×4 con strada (16 + 2 = 18 caselle), bonus 43% in tutte e quattro le caselle Generali, 35% nei Campi, 43% nelle Spedizioni. Ogni gruppo dà (attacco + difesa × peso difesa) × 2 eserciti, moltiplicato per il suo peso (Generale 1, Campi e Spedizioni secondo la divisione).",
    en: "Neo Colossus lv. 9: 4×4 with a road (16 + 2 = 18 tiles), 43% bonus in all four General cells, 35% in Battlegrounds, 43% in Expeditions. Each group gives (attack + defense × defense weight) × 2 armies, times its weight (General 1, Battlegrounds and Expeditions per the split).",
  },
  r2EffCaseWeights: { it: "Pesi", en: "Weights" },
  r2EffCaseSum: { it: "Somma ÷ spazio", en: "Sum ÷ space" },
  r2EffCase1: { it: "Predefiniti", en: "Default" },
  r2EffCase2: { it: "Con le Spedizioni", en: "With Expeditions" },
  r2EffCase3: { it: "Spedizioni e difesa al 100%", en: "Expeditions and defense at 100%" },
  r2EffCaseMine: { it: "I tuoi pesi", en: "Your weights" },
  r2EffNoGe: { it: "senza Spedizioni", en: "no Expeditions" },
  r2EffAlliesTitle: { it: "Gli alleati", en: "Allies" },
  r2EffAllies: {
    it: "Stessi bonus e stessi pesi, ma senza dividere per lo spazio: un alleato sta dentro un edificio e non occupa caselle.",
    en: "Same bonuses and same weights, but not divided by space: an ally sits inside a building and takes no tiles.",
  },
  r2EffWhere: {
    it: "Nel Database i valori sono quelli dell'ultima era; nella Città e nell'Inventario quelli dell'era vera di ogni edificio.",
    en: "In the Database values are those of the latest age; in City and Inventory those of each building's actual age.",
  },
  r2WhatsNew: { it: "Novità", en: "What's new" },
  r2WhatsNewIntro: {
    it: "Le novità di FoE Optimizer, dalla più recente.",
    en: "What's new in FoE Optimizer, latest first.",
  },
  r2WhatsNewLatest: { it: "ultima", en: "latest" },
  r2WhatsNewMinor: { it: "Modifiche minori e correzioni", en: "Minor changes and fixes" },
  r2InfoProject: { it: "Il progetto", en: "The project" },
  r2CleanTitle: { it: "Pulito, per scelta", en: "Clean, by choice" },
  r2CleanSubtitle: { it: "Niente pubblicità, niente profilazione, niente account. Solo lo strumento.", en: "No ads, no profiling, no account. Just the tool." },
  r2Clean1: { it: "Nessuna pubblicità", en: "No ads" },
  r2Clean2: { it: "Nessun cookie pubblicitario (e quindi nessun banner dei cookie da cliccare)", en: "No advertising cookies (so no cookie banner to click)" },
  r2Clean3: { it: "Statistiche sulle visite solo in totale (Cloudflare), senza sapere chi sei", en: "Visit statistics as totals only (Cloudflare), without knowing who you are" },
  r2Clean4: { it: "Nessuna profilazione", en: "No profiling" },
  r2Clean5: { it: "Nessuno script di terze parti, a parte quello delle statistiche", en: "No third-party scripts, apart from the statistics one" },
  r2Clean6: { it: "Nessun pixel o pulsante \"condividi\" dei social", en: "No social media pixels or \"share\" buttons" },
  r2Clean7: { it: "Nessun account: niente registrazione, niente email richiesta", en: "No account: no sign-up, no email required" },
  r2Clean8: { it: "Nessun popup, nessuna newsletter, nessuna notifica push", en: "No popups, no newsletter, no push notifications" },
  r2Clean9: { it: "Nessun abbonamento, nessuna versione \"premium\", nessun contenuto a pagamento", en: "No subscription, no \"premium\" version, no paid content" },
  r2Clean10: { it: "Nessun \"disattiva l'adblock per continuare\"", en: "No \"disable your adblocker to continue\"" },
  r2Clean11: { it: "Nessun dato mandato a un server: le tue città restano nel tuo browser", en: "No data sent to a server: your cities stay in your browser" },
  r2CleanNote: {
    it: "Le città e le impostazioni sono salvate solo nella memoria del tuo browser, non in cookie, e puoi cancellarle quando vuoi da Opzioni › Cancella tutto. Le uniche richieste verso altri siti sono le immagini del gioco (edifici, avatar), prese dai server di InnoGames, e le statistiche di Cloudflare. Il sito è ospitato da GitHub Pages e passa da Cloudflare.",
    en: "Cities and settings are saved only in your browser's storage, not in cookies, and you can erase them whenever you like from Options › Erase everything. The only requests to other sites are game images (buildings, avatars), loaded from InnoGames' servers, and Cloudflare's statistics. The site is hosted on GitHub Pages and goes through Cloudflare.",
  },
  r2InfoAmateur: {
    it: "FoE Optimizer è un progetto amatoriale e gratuito, nato e sviluppato nel tempo libero da un giocatore di Forge of Empires per gli altri giocatori.",
    en: "FoE Optimizer is a free hobby project, built in spare time by a Forge of Empires player for other players.",
  },
  r2InfoNotAffiliated: {
    it: "Non è affiliato, sponsorizzato né approvato da InnoGames GmbH. Forge of Empires, i suoi nomi, le immagini e i marchi appartengono a InnoGames GmbH.",
    en: "It is not affiliated with, sponsored or endorsed by InnoGames GmbH. Forge of Empires, its names, images and trademarks belong to InnoGames GmbH.",
  },
  r2InfoData: {
    it: "I dati del gioco vengono aggiornati con regolarità, ma possono contenere errori: segnalazioni e suggerimenti sono sempre benvenuti.",
    en: "Game data is updated regularly but may contain mistakes: reports and suggestions are always welcome.",
  },
  r2InfoContacts: { it: "Contatti", en: "Contact" },
  r2CoffeeTitle: { it: "Offrimi un caffè o una birra", en: "Buy me a coffee or a beer" },
  r2CoffeeText: {
    it: "Se FoE Optimizer ti è utile e ti va di ringraziare, puoi offrirmi un caffè o una birra. Non è obbligatorio e non cambia nulla: il tool resta gratuito e completo per tutti.",
    en: "If FoE Optimizer is useful to you and you'd like to say thanks, you can buy me a coffee or a beer. It's entirely optional and changes nothing: the tool stays free and complete for everyone.",
  },
  r2CoffeeZoom: { it: "Clicca per ingrandire", en: "Click to enlarge" },
  r2CoffeeSatispayAlt: { it: "Codice QR Satispay", en: "Satispay QR code" },
  r2InfoEmailNote: { it: "Segnalazioni, idee, domande", en: "Bug reports, ideas, questions" },
  r2InfoDiscordNote: { it: "Messaggi diretti", en: "Direct messages" },
  r2InfoSourcePrivacy: { it: "Codice sorgente e privacy", en: "Source code and privacy" },
  r2InfoSourceNote: { it: "Codice sorgente pubblico su GitHub", en: "Public source code on GitHub" },
  r2InfoPrivacyNote: { it: "Quali dati usa il tool e come", en: "Which data the tool uses and how" },
  r2Search: { it: "Cerca…", en: "Search…" },
  r2SearchHelp: {
    it: "Come cercare:\n• Per nome: scrivi una parte del nome (maiuscole e minuscole sono uguali), es. \"boutique\".\n• Per id: metti \"\\\" davanti, es. \"\\W_MultiAge_SUM24\".\n• Più ricerche insieme: separale con la virgola, es. \"boutique, provviste\" mostra gli edifici che contengono l'una o l'altra.\n  Vale anche per gli id: \"\\W_A, W_B\".",
    en: "How to search:\n• By name: type part of the name (case doesn't matter), e.g. \"boutique\".\n• By id: put \"\\\" in front, e.g. \"\\W_MultiAge_SUM24\".\n• Several searches at once: separate them with a comma, e.g. \"boutique, supplies\" shows the buildings matching either.\n  Works for ids too: \"\\W_A, W_B\".",
  },
  r2SearchHelpAllies: {
    it: "Come cercare:\n• Scrivi una parte del nome dell'alleato (maiuscole e minuscole sono uguali).\n• Più ricerche insieme: separale con la virgola, es. \"falco, regina\" mostra gli alleati che contengono l'una o l'altra.",
    en: "How to search:\n• Type part of the ally's name (case doesn't matter).\n• Several searches at once: separate them with a comma, e.g. \"falcon, queen\" shows the allies matching either.",
  },
  // Nastro Database (2.0): Filtri, Visualizza; Opzioni: Pesi statistiche
  r2GrpFilters: { it: "Filtri", en: "Filters" },
  r2GrpView: { it: "Visualizza", en: "View" },
  r2GrpViewRarity: { it: "Visualizza rarità", en: "Show rarity" },
  r2GrpWeights: { it: "Pesi statistiche", en: "Stat weights" },
  r2CatSettlements: { it: "Premi insediamenti", en: "Settlement prizes" },
  r2CatGbg: { it: "Premi dei campi", en: "GBG prizes" },
  r2CatQi: { it: "Premi delle IQ", en: "QI prizes" },
  r2CatFragments: { it: "Prod. frammenti", en: "Prod. fragments" },
  r2NeedsRoad: { it: "Richiede strada", en: "Needs road" },
  r2AllEvents: { it: "Tutti gli eventi", en: "All events" },
  effTypeMil: { it: "Efficienza militare", en: "Military efficiency" },
  effTypeBeni: { it: "Efficienza beni", en: "Goods efficiency" },
  effTypePf: { it: "Efficienza Punti Forge", en: "Forge Points efficiency" },
  effTypeBenig: { it: "Efficienza beni di gilda", en: "Guild goods efficiency" },
  effTypeTitle: {
    it: "Cosa misura la colonna EFF, per casella di area più strade: valori militari con i pesi, oppure produzione al giorno di beni (era attuale, precedente e successiva), Punti Forge o beni di gilda. In Città e Inventario i boost % di beni e PF contano sulla produzione della tua città",
    en: "What the EFF column measures, per tile of area plus roads: military values with the weights, or daily production of goods (current, previous and next age), Forge Points or guild goods. In City and Inventory the goods and FP % boosts count on your city's production",
  },
  r2Production: { it: "Produzione", en: "Production" },
  r2ProdFilterTitle: {
    it: "Edifici che producono (verde) o non producono (rosso) le risorse scelte: un clic sì, due no, tre niente",
    en: "Buildings that produce (green) or don't produce (red) the chosen resources: one click yes, two no, three off",
  },
  r2ProdModeTitle: {
    it: "Ogni riquadro è un filtro (verde: la produce, rosso: non la produce): basta che ne valga almeno uno, oppure devono valere tutti",
    en: "Each box is a filter (green: produces it, red: doesn't produce it): at least one must hold, or all of them",
  },
  r2ProdAll: { it: "Tutte le produzioni insieme", en: "All productions at once" },
  r2ProdStateOff: { it: "Clic: solo chi la produce", en: "Click: only buildings producing it" },
  r2ProdStateYes: { it: "Produce (verde) · clic: chi NON la produce", en: "Produces (green) · click: buildings NOT producing it" },
  r2ProdStateNo: { it: "Non la produce (rosso) · clic: nessun filtro", en: "Doesn't produce it (red) · click: no filter" },
  r2ProdOr: { it: "Almeno un filtro", en: "Any filter" },
  r2ProdAnd: { it: "Tutti i filtri", en: "All filters" },
  r2ProdNone: { it: "Azzera", en: "Reset" },
  r2EffMin: { it: "Eff. min", en: "Min eff." },
  r2Reset: { it: "Azzera", en: "Reset" },
  r2NonRush: { it: "Non accelerabili", en: "Not rushable" },
  r2NonRushTitle: {
    it: "Mostra gli edifici che non si possono accelerare (🚫)",
    en: "Show buildings that cannot be rushed (🚫)",
  },
  r2AutoAge: { it: "Era automatica", en: "Auto age" },
  /** (nov. 2026) Gli edifici a era automatica prendono da soli l'era della città e
   *  NON si possono riportare a un'era precedente con i kit: va detto chiaramente. */
  r2AutoAgeTitle: {
    it: "Edifici a era automatica (^): prendono da soli l'era della tua città e salgono con te. Non si possono portare a un'era precedente con il Kit Invecchiatore o il Kit di Inversione",
    en: "Auto-age buildings (^): they take your city's age by themselves and move up with you. They can't be taken back to a previous age with the One Down Kit or the Reversion Kit",
  },
  r2Limited: { it: "Limitati / Ascesi", en: "Limited / Ascended" },
  r2LimitedTitle: {
    it: "Mostra gli edifici a tempo e la colonna dei limitati",
    en: "Show limited buildings and the limited column",
  },
  r2ProdDetail: { it: "Produzioni", en: "Productions" },
  r2AllyColMil: { it: "% Militari", en: "% Military" },
  r2AllyColMilTitle: { it: "Mostra le colonne dei bonus militari (Generali, Campi, Spedizioni)", en: "Show the military bonus columns (Generals, GBG, Expeditions)" },
  r2ProdDetailTitle: { it: "Mostra le colonne delle produzioni", en: "Show the production columns" },
  r2Sums: { it: "Somma %", en: "Sum %" },
  r2SumGoods: { it: "Somma beni", en: "Sum goods" },
  r2SumGoodsTitle: {
    it: "Unisce le colonne dei beni personali (era attuale, precedente e successiva; negli alleati attuale e precedente) in un'unica colonna col totale",
    en: "Merges the personal goods columns (current, previous and next era; for allies current and previous) into a single column with the total",
  },
  prodGoodsSum: { it: "Beni totali (era attuale + precedente + successiva)", en: "Total goods (current + previous + next era)" },
  groupProductionsShort: { it: "Prod.", en: "Prod." },
  prodGoodsSumAllies: { it: "Beni totali (era attuale + precedente)", en: "Total goods (current + previous era)" },
  r2Patrons: { it: "Calcolatore", en: "Calculator" },
  r2GbCalc: { it: "Calcolatore GE", en: "GB Calculator" },
  r2GbCalcShort: { it: "Calc. GE", en: "GB Calc." },
  gbCalcOpen: { it: (l: number) => `Calcolatore GE per il livello ${l}`, en: (l: number) => `GB Calculator for level ${l}` },
  r2EraInvAll: { it: "Tutte le ere", en: "All ages" },
  r2BeniEraInvAll: { it: "Beni di tutte le ere", en: "Goods of all ages" },
  r2BeniEraInvVoce: { it: (e: string) => `Beni: ${e}`, en: (e: string) => `Goods: ${e}` },
  r2BeniEraInvTitle: { it: "Mostra gli edifici posseduti che producono beni di quest'era: quelli della stessa era (beni), dell'era dopo (beni dell'era precedente) e dell'era prima (beni dell'era successiva), con i valori della loro era; la colonna che dà quei beni è evidenziata", en: "Show the owned buildings that produce goods of this age: those of the same age (goods), of the next age (previous age goods) and of the previous age (next age goods), with the values of their own age; the column giving those goods is highlighted" },
  r2EraInvTitle: { it: "Mostra solo gli edifici posseduti di quest'era (gli edifici fabbricati con i kit nascono all'era attuale). Per vedere le ere serve un import dell'inventario recente.", en: "Show only the owned buildings of this age (buildings made with kits are born at your current age). Ages need a recent inventory import." },
  gbReportOpen: { it: "Report del GE: bonus e costi livello per livello", en: "GB report: bonuses and costs level by level" },
  r2PatronsTitle: { it: "Calcolatore dei Grandi Edifici: posti mecenate di ogni livello (foe-optimizer.com/ge, si apre in una nuova scheda)", en: "Great Building calculator: patron spots of each level (foe-optimizer.com/gb, opens in a new tab)" },
  r2GbBonus: { it: "Bonus GE", en: "GB bonus" },
  r2GbBonusTitle: {
    it: "Valori militari ed efficienza con i bonus moltiplicativi dei Grandi Edifici della città (tier Oro e Sifone; più GE dello stesso tipo si sommano): Generali × bonus globali, Campi e Spedizioni × bonus della modalità + globali, IQ × bonus IQ. I valori cambiati sono in azzurro / rosa.",
    en: "Military values and efficiency with the multiplicative bonuses of the city's Great Buildings (Gold tier and Siphon; GBs of the same type add up): Generals × global bonuses, Battlegrounds and Expeditions × that mode's bonuses + global ones, QI × QI bonuses. Changed values are in light blue / pink.",
  },
  r2GbBonusNone: { it: "Nessun Grande Edificio della città ha bonus moltiplicativi", en: "No Great Building in the city has multiplicative bonuses" },
  r2Export: { it: "CSV", en: "CSV" },
  r2SumsTitle: {
    it: "Mostra le colonne con la somma delle statistiche (Generale + Campi, e Generale + Spedizioni)",
    en: "Show the columns with the summed stats (General + GBG, and General + Expeditions)",
  },
  r2IqProd: { it: "IQ mon/mat", en: "QI coins/supp." },
  r2Pop: { it: "Popolazione", en: "Population" },
  r2Fel: { it: "Felicità", en: "Happiness" },
  // Pesi statistiche (2.0, solo testo)
  r2WDefIs: { it: "Difesa vale", en: "Defense is" },
  r2WOfAtk: { it: "dell'attacco", en: "of attack" },
  r2WIncludeGe: { it: "Conta anche le spedizioni", en: "Include expeditions" },
  r2WSplit: { it: "Campi / Sped.", en: "GBG / GE" },
  r2HowItWorks: { it: "Come si calcola", en: "How it works" },
  // Nastro Città (2.0)
  r2GrpStats: { it: "Statistiche città", en: "City statistics" },
  r2GrpHide: { it: "Nascondi", en: "Hide" },
  r2GrpHideShow: { it: "Nascondi / Mostra", en: "Hide / Show" },
  r2TriAll: { it: "tutti (clic: nascondi)", en: "all (click: hide)" },
  r2TriHidden: { it: "nascosti (clic: mostra solo questi)", en: "hidden (click: show only these)" },
  r2TriOnly: { it: "solo questi (clic: tutti)", en: "only these (click: all)" },
  r2PlusInv: { it: "+ Inventario", en: "+ Inventory" },
  r2Upgradable: { it: "Aggiornabili", en: "Upgradable" },
  r2Sped: { it: "Spedizioni", en: "Expeditions" },
  r2SpedTitle: { it: "Mostra o nasconde le colonne Spedizioni nella tabella", en: "Shows or hides the Expeditions columns in the table" },
  r2SpedNotWeighted: {
    it: "⚠️ Le spedizioni non contano nell'efficienza: attivale in Opzioni › Pesi statistiche",
    en: "⚠️ Expeditions don't count towards efficiency: enable them in Options › Stat weights",
  },
  r2UpgradableTitle: {
    it: "Edifici della città che puoi aggiornare con i kit e i frammenti che hai",
    en: "City buildings you can upgrade with the kits and fragments you own",
  },
  r2StatRoads: { it: "Efficienza strade", en: "Road efficiency" },
  r2StatProd: { it: "Produzione", en: "Production" },
  r2StatMil: { it: "Valori militari", en: "Military values" },
  r2StatEra: { it: "Cambio era", en: "Era change" },
  r2HideIq: { it: "Utili per IQ", en: "QI useful" },
  r2HideIqTitle: { it: "Nascondi gli edifici utili per le IQ", en: "Hide buildings useful for QI" },
  r2HideAlly: { it: "Slot alleato", en: "Ally slot" },
  r2HideAid: { it: "Fr. auto-aiuto", en: "Mass aid fr." },
  r2HideStore: { it: "Fr. immagazzina", en: "Store bld. fr." },
  r2Debug: { it: "Debug", en: "Debug" },
  r2Outdated: { it: "Edifici vecchi", en: "Outdated" },
  r2Declassable: { it: "Invecchiabili", en: "Ageable" },
  r2ReadyOnly: { it: "Solo pronti", en: "Ready only" },
  r2Ready: { it: "Pronti", en: "Ready" },
  // Alleati (2.0)
  r2AllyTypeMil: { it: "Militari", en: "Military" },
  r2AllyTypeSci: { it: "Scienza", en: "Science" },
  // Nastro Insediamenti (2.0)
  r2GrpSettlement: { it: "Insediamento", en: "Settlement" },
  r2Pirates: { it: "Pirati", en: "Pirates" },
  // (25/11/2026) Insediamento Mughal: stesso planner dei Pirati (insediamenti/registro.ts)
  r2Mughals: { it: "Mughal", en: "Mughals" },
  // (28/11/2026) gli altri insediamenti: nel nastro, grigi finché non sono gestiti
  r2Vikings: { it: "Vichinghi", en: "Vikings" },
  r2Japanese: { it: "Giappone", en: "Japan" },
  r2Egyptians: { it: "Egizi", en: "Egyptians" },
  r2Aztecs: { it: "Aztechi", en: "Aztecs" },
  r2Polynesia: { it: "Polinesia", en: "Polynesia" },
  r2SettlementSoon: { it: "in arrivo", en: "coming soon" },
  // (28/11/2026) sezioni della legenda, uguali in ogni insediamento (insediamenti/registro.ts)
  insCatResidenziali: { it: "Edifici residenziali", en: "Residential buildings" },
  insCatBeni: { it: "Edifici per i beni", en: "Goods buildings" },
  insCatDiplValuta: { it: (v: string) => `Diplomazia e ${v}`, en: (v: string) => `Diplomacy and ${v}` },
  insCatSoloDipl: { it: "Solo Diplomazia", en: "Diplomacy only" },
  r2SettlementInGame: { it: "il tuo insediamento attivo nel gioco", en: "your active settlement in the game" },
  mughalImportHowToHintPrefix: { it: "Apri FoE, visita l'insediamento Mughal, poi usa la bacchetta magica", en: "Open FoE, visit the Mughal settlement, then use the magic wand" },
  mughalImportVisitOutpostFirst: { it: "Devi prima visitare il tuo insediamento Mughal almeno una volta in questa sessione di gioco, poi riprova.", en: "You must visit your Mughal settlement at least once in this game session first, then try again." },
  mughalImportHelperUnsupported: {
    it: (helper: string) => `L'helper in uso (${helper}) non espone i dati dell'insediamento: probabilmente la sua struttura è cambiata. Prova ad aggiornarlo o usa l'altro helper (FoE Helper o Forge Hammer).`,
    en: (helper: string) => `The helper in use (${helper}) does not expose the settlement data: its structure probably changed. Try updating it or use the other helper (FoE Helper or Forge Hammer).`,
  },
  mughalImportNoTownhall: { it: "Nei dati non c'è l'Ambasciata dei Mughal (H_Mughals_Townhall): assicurati di essere nell'insediamento Mughal quando usi la bacchetta.", en: "The data holds no Mughal Embassy (H_Mughals_Townhall): make sure you are in the Mughal settlement when you use the wand." },
  mughalRupeesLabel: { it: "Rupie", en: "Rupees" },
  // (25/11/2026) dobloni dei Pirati (pillola accanto ad AREA/POP e colonna della legenda)
  piratiDoubloonsLabel: { it: "Dobloni", en: "Doubloons" },
  piratiDoubloonsTitle: {
    it: (saldo: string) => `Dobloni nell'insediamento: ${saldo} (dall'ultimo import).`,
    en: (saldo: string) => `Doubloons in the settlement: ${saldo} (from the last import).`,
  },
  // colonne della legenda degli edifici (Pirati e Mughal)
  piratiColBuilding: { it: "Edificio", en: "Building" },
  piratiColSize: { it: "Dim.", en: "Size" },
  piratiColPop: { it: "Pop", en: "Pop" },
  piratiColDiplomacy: { it: "Dipl", en: "Dipl" },
  piratiColCount: { it: "N.", en: "No." },
  piratiColCurrencyTitle: {
    it: (valuta: string) => `${valuta}: produzione per edificio (quantità / durata) oppure costo (in rosso)`,
    en: (valuta: string) => `${valuta}: production per building (amount / duration) or cost (in red)`,
  },
  piratiProdOptionsTitle: { it: (o: string) => `Produzioni possibili: ${o}`, en: (o: string) => `Possible productions: ${o}` },
  mughalRupeesTitle: {
    it: (saldo: string, spesa: string, resto: string) => `Rupie nell'insediamento: ${saldo} (dall'ultimo import). Gli edifici aggiunti rispetto all'import costano ${spesa}: ne restano ${resto}. Nel gioco solo i Sentieri costano rupie (200 l'uno).`,
    en: (saldo: string, spesa: string, resto: string) => `Rupees in the settlement: ${saldo} (from the last import). The buildings added since the import cost ${spesa}: ${resto} left. In the game only Groomed Paths cost rupees (200 each).`,
  },
  mughalRupeesStartTitle: {
    it: (saldo: string, spesa: string, resto: string) => `Rupie di partenza dell'insediamento: ${saldo}. I Sentieri aggiunti costano ${spesa}: ne restano ${resto}. Con l'import della bacchetta qui compaiono le rupie che hai davvero.`,
    en: (saldo: string, spesa: string, resto: string) => `Starting Rupees of the settlement: ${saldo}. The added Groomed Paths cost ${spesa}: ${resto} left. With the wand import your real Rupees appear here.`,
  },
  tenutoNoTitle: { it: "Gli ottimizzatori possono togliere quelli in città. Clic per tenerli", en: "The optimizers may remove the ones in the city. Click to keep them" },
  tenutoSiTitle: { it: "Tenuti: gli ottimizzatori non tolgono quelli in città (con la spunta possono costruirne altri, senza no). Clic per sbloccare", en: "Kept: the optimizers don't remove the ones in the city (ticked they may build more, unticked they don't). Click to release" },
  // (30/11/2026) caselle della legenda: edifici usati dagli ottimizzatori
  usoOttUsatoTitle: { it: "Gli ottimizzatori possono costruirne. Togli la spunta perché non ne costruiscano altri", en: "The optimizers may build it. Untick it so they don't build more" },
  usoOttEsclusoTitle: { it: "Gli ottimizzatori non ne costruiscono (senza lucchetto possono anche togliere quelli in città). Spunta per usarlo di nuovo", en: "The optimizers don't build it (without the padlock they may also remove the ones in the city). Tick it to use it again" },
  usoOttBloccatoTitle: { it: "Ancora bloccato nel gioco: gli ottimizzatori non lo usano", en: "Still locked in the game: the optimizers don't use it" },
  usoOttAria: { it: (n: string) => `${n} usato dagli ottimizzatori`, en: (n: string) => `${n} used by the optimizers` },
  tenutoAria: { it: (n: string) => `Tieni ${n} in città`, en: (n: string) => `Keep ${n} in the city` },
  r2PiOttimizza: { it: (v: string) => `Ottimizza ${v.toLowerCase()}`, en: (v: string) => `Optimize ${v.toLowerCase()}` },
  r2PiOttimizzaTitle: {
    it: (v: string) => `Cerca la disposizione con più ${v.toLowerCase()} e meno strade: scegli prima nella legenda quante manifatture mettere, le residenze le aggiunge lui (solo quelle sbloccate). Propone una soluzione per ogni numero di strade e continua finché non premi Pausa`,
    en: (v: string) => `Looks for the layout with the most ${v.toLowerCase()} and the fewest roads: first choose in the legend how many factories to place, it adds the residences itself (unlocked ones only). It suggests one solution for each number of roads and keeps going until you press Pause`,
  },
  // (30/11/2026) insediamenti senza strade (Polinesia)
  r2PiOttimizzaTitleSenzaStrade: {
    it: (v: string) => `Cerca la disposizione con più ${v.toLowerCase()}: scegli prima nella legenda quante manifatture mettere, le residenze e i produttori li aggiunge lui (solo quelli sbloccati). Tiene la migliore trovata e continua finché non premi Pausa`,
    en: (v: string) => `Looks for the layout with the most ${v.toLowerCase()}: first choose in the legend how many factories to place, it adds the residences and producers itself (unlocked ones only). It keeps the best one found and goes on until you press Pause`,
  },
  mughalParcheggiate: {
    it: (n: number) => `${n} strade già costruite in più, parcheggiate in caselle vuote (le strade non si eliminano)`,
    en: (n: number) => `${n} roads already built and not needed, parked in empty cells (roads are never removed)`,
  },
  r2PiRiprendiTitle: {
    it: "Riprende la ricerca da dove era rimasta, con le soluzioni trovate, finché non premi Pausa. Se hai cambiato area, manifatture, soglia o Blocca l'Ambasciata riparte da capo",
    en: "Resumes the search where it stopped, with the solutions found, until you press Pause. If you changed the area, the factories, the threshold or Lock the Embassy it starts again",
  },
  r2PiPausaTitle: {
    it: "Mette in pausa la ricerca: puoi guardare le soluzioni sulla mappa e usare Annulla. Ripremi lo stesso pulsante per riprendere da dove era",
    en: "Pauses the search: you can look at the solutions on the map and use Undo. Press the same button again to resume where it was",
  },
  r2GrpOttimizzatore: { it: (v: string) => `Ottimizzatore ${v} e Diplomazia`, en: (v: string) => `${v} and Diplomacy Optimizer` },
  // (28/11/2026) ottimizzatore della diplomazia dei Mughal
  r2GrpOpzioniOtt: { it: "Opzioni", en: "Options" },
  r2PiBloccaAmbasciata: { it: "Blocca l'Ambasciata", en: "Lock the Embassy" },
  r2PiBloccaAmbasciataSi: {
    it: "Acceso: gli ottimizzatori lasciano l'Ambasciata dov'è (spostarla nel gioco è lungo e complicato). Clic per permettere di spostarla",
    en: "On: the optimizers leave the Embassy where it is (moving it in the game is long and complicated). Click to allow moving it",
  },
  r2PiBloccaAmbasciataNo: {
    it: "Spento: gli ottimizzatori possono spostare l'Ambasciata. Clic per tenerla ferma dov'è",
    en: "Off: the optimizers can move the Embassy. Click to keep it where it is",
  },
  r2PiUnoAllaVolta: {
    it: "Un ottimizzatore alla volta: premi Reset per usare questo",
    en: "One optimizer at a time: press Reset to use this one",
  },
  // (23/12/2026, utente) strumento che toglie un ostacolo, vinto nelle missioni dell'insediamento
  r2PiTogliOstacolo: { it: "Togli un ostacolo", en: "Remove an obstacle" },
  r2PiTogliOstacoloSi: {
    it: (v: string) => `Acceso: Ottimizza ${v.toLowerCase()} può togliere un ostacolo, quello che fa produrre di più (in verde sulla mappa del gioco). Se non conviene lo lascia dov'è. Si spegne quando nel gioco lo hai tolto`,
    en: (v: string) => `On: Optimize ${v.toLowerCase()} can remove one obstacle, the one that makes you produce the most (green on the game map). If it is not worth it, it stays where it is. It turns off once you have removed it in the game`,
  },
  r2PiTogliOstacoloNo: {
    it: (v: string) => `Hai uno strumento per rimuovere un ostacolo? Accendi e Ottimizza ${v.toLowerCase()} sceglie quale togliere`,
    en: (v: string) => `Do you have an impediment removal item? Turn this on and Optimize ${v.toLowerCase()} chooses which one to remove`,
  },
  r2PiTogliOstacoloVuoto: { it: "Non ci sono ostacoli sulla mappa", en: "There are no obstacles on the map" },
  r2PiBloccaAmbasciataVuoto: {
    it: "Senza un insediamento importato l'Ambasciata si sposta liberamente: il blocco vale per quella del gioco, dopo l'import",
    en: "Without an imported settlement the Embassy moves freely: the lock applies to the one in the game, after the import",
  },
  r2PiOttimizzaDipl: { it: "Ottimizza diplomazia", en: "Optimize diplomacy" },
  r2PiUltimaMissione: { it: "Ultima missione", en: "Last mission" },
  r2PiUltimaMissioneTitle: {
    it: (n: string) => `Ultima missione: arrivare ad almeno ${n} di diplomazia con lo spazio di adesso. Rade al suolo la città, sposta l'Ambasciata dove serve e la ricostruisce solo con residenze e diplomatici, anche quelli non ancora sbloccati, senza edifici per i beni. Dove servono le strade, con il margine sopra la soglia ne posa per collegare il più possibile, prima gli edifici più lenti da costruire. Una soluzione per ogni numero del diplomatico più grande, col minimo della residenza più grande, più quella con l'attesa più corta. Reset torna alla città del gioco`,
    en: (n: string) => `Last mission: reach at least ${n} diplomacy with the current space. It razes the city, moves the Embassy where needed and rebuilds it with residences and diplomacy buildings only, locked ones too, no goods buildings. Where roads are needed, with the margin above the threshold it lays them to reach as many buildings as possible, the slowest to build first. One solution for each number of the biggest diplomacy building, with the fewest of the biggest residence, plus the one with the shortest wait. Reset goes back to the city in the game`,
  },
  piratiOttimizzaDiplTitle: {
    it: "Cerca come arrivare alla diplomazia scelta togliendo meno edifici grandi possibile (prima i Piccoli capanni, poi le Baracche). Toglie manifatture e Posti dell'amaca se serve, non aggiunge residenze e può spostare tutto (il Palazzo solo con Blocca l'Ambasciata spento). Costruisce prima quello che si fa subito (Moli piccoli), poi Moli lunghi e larghi (30 min), Grandi moli, Imbarcazioni e Brigantini (1 ora) e Galeoni (5 ore), se sbloccati: l'attesa di ogni soluzione è nella tabella",
    en: "Looks for a way to reach the chosen diplomacy removing as few large buildings as possible (Small Sheds first, then Barracks). It removes goods buildings and Hammock Places if needed, adds no residences and can move everything (the Palace only with Lock the Embassy off). It builds the quickest first (Small Piers), then Long and Wide Piers (30 min), Big Piers, Small Cutters and Brigs (1 hour) and Galleons (5 hours), if unlocked: the table shows the wait of each solution",
  },
  polinesiaOttimizzaDiplTitle: {
    it: "Cerca come arrivare alla diplomazia scelta togliendo meno edifici grandi possibile (prima le Palafitte, poi le Capanne della famiglia). Toglie manifatture e Piccole capanne se serve, non aggiunge residenze e può spostare tutto (l'Ambasciata solo con Blocca l'Ambasciata spento). Costruisce prima quello che si fa subito (Totem mascherati), poi Statue (30 min), Totem della natura, Palcoscenici e Aree di cottura (1 ora) e Magazzini (5 ore), se sbloccati: l'attesa di ogni soluzione è nella tabella. Missione finale (1.000 di diplomazia): prima raccogli i 5 beni di ciascuna manifattura che la missione chiede, poi scegli 1.000",
    en: "Looks for a way to reach the chosen diplomacy removing as few large buildings as possible (Pile Dwellings first, then Family Huts). It removes goods buildings and Small Huts if needed, adds no residences and can move everything (the Embassy only with Lock the Embassy off). It builds the quickest first (Masked Totems), then Statues (30 min), Nature Totems, Dance Stages and Cooking Areas (1 hour) and Royal Storage Huts (5 hours), if unlocked: the table shows the wait of each solution. Final mission (1,000 diplomacy): first collect the 5 goods from each goods building that the mission asks for, then choose 1,000",
  },
  r2PiOttimizzaDiplTitle: {
    it: "Cerca come arrivare alla diplomazia scelta togliendo meno edifici grandi possibile (prima gli Shanti, poi gli Haveli). Toglie manifatture e Bhavan se serve, non aggiunge residenze, tiene tutte le strade e può spostare tutto (l'Ambasciata solo con Blocca l'Ambasciata spento). Costruisce solo Canali e Vialetti (sbloccati): niente Chhatri, Baldacchino o Chahar bagh nuovi, che richiedono almeno un'ora, ma tiene o sposta quelli che ci sono. Conta i bonus delle catene",
    en: "Looks for a way to reach the chosen diplomacy removing as few large buildings as possible (Shantis first, then Havelis). It removes factories and Bhavans if needed, adds no residences, keeps every road and can move everything (the Embassy only with Lock the Embassy off). It only builds Canals and Alleys (unlocked ones): no new Chhatris, Baldachins or Chahar Baghs, which take at least an hour, but it keeps or moves the existing ones. It counts the chain bonuses",
  },
  mughalSogliaSblocca: { it: (n: string) => `Sblocca ${n}`, en: (n: string) => `Unlocks ${n}` },
  mughalSogliaSbloccata: { it: "livello già sbloccato", en: "level already unlocked" },
  mughalSogliaRaggiunta: { it: "raggiunta: sblocca il livello nel gioco", en: "reached: unlock the level in the game" },
  mughalSogliaMancano: { it: (n: string) => `mancano ${n}`, en: (n: string) => `${n} to go` },
  mughalSogliaPiede: { it: "Clicca una bolla per scegliere la soglia", en: "Click a bubble to choose the threshold" },
  r2PiSogliaDiplTitle: { it: "Diplomazia da raggiungere (soglie dei livelli dell'incursione)", en: "Diplomacy to reach (incursion level thresholds)" },
  mughalDiplNessuno: {
    it: (n: string) => `Nessuna disposizione arriva a ${n} di diplomazia, nemmeno togliendo tutte le residenze grandi: scegli una soglia più bassa o sblocca altri edifici o espansioni`,
    en: (n: string) => `No layout reaches ${n} diplomacy, not even removing all the large residences: choose a lower threshold or unlock more buildings or expansions`,
  },
  mughalColManif: { it: "Manif.", en: "Fact." },
  mughalColManifTitle: { it: "Manifatture: differenza rispetto alla mappa di partenza", en: "Factories: difference from the starting map" },
  insColTempoTitle: { it: "Tempo di costruzione", en: "Construction time" },
  insColAttesaTitle: { it: "Quanto bisogna aspettare la costruzione: il tempo più lungo fra gli edifici nuovi della soluzione (si costruiscono insieme)", en: "How long you wait for construction: the longest time among the new buildings of the solution (they build at the same time)" },
  mughalLavoriDettaglio: {
    it: (t: number, n: number, s: number) => `${t} da togliere, ${n} da costruire, ${s} da spostare`,
    en: (t: number, n: number, s: number) => `${t} to remove, ${n} to build, ${s} to move`,
  },
  mughalProdMigliore: {
    it: (v: string) => `La soluzione che produce più ${v}; a parità, quella con meno lavori`,
    en: (v: string) => `The solution that produces the most ${v}; on a tie, the one with less work`,
  },
  mughalDiplMigliore: {
    it: "La soluzione migliore: meno tempo fra costruzione e ricostruzione, poi meno residenze grandi e manifatture demolite, infine meno lavori",
    en: "The best solution: least time to build and rebuild, then the fewest large residences and factories demolished, then the least work",
  },
  mughalColDiplTitle: { it: "Diplomazia totale con i bonus delle catene", en: "Total diplomacy with chain bonuses" },
  insDiplomaziaLabel: { it: "Dipl", en: "Dipl" },
  insDiplomaziaTitle: {
    it: "Diplomazia totale degli edifici dell'insediamento: serve a raggiungere la soglia per sbloccare gli edifici successivi",
    en: "Total diplomacy of the settlement buildings: it is needed to reach the threshold to unlock the next buildings",
  },
  confrontoAttuale: { it: "Attuale (nel gioco)", en: "Current (in game)" },
  confrontoNuova: { it: "Nuova", en: "New" },
  confrontoTitolo: { it: "Variazioni", en: "Changes" },
  confrontoStradeNuove: { it: "Strade nuove", en: "New roads" },
  confrontoStradeSpostate: { it: "Strade spostate", en: "Roads moved" },
  confrontoDaSpostare: { it: "Edifici da spostare", en: "Buildings to move" },
  confrontoAmbasciata: { it: "Ambasciata spostata", en: "Embassy moved" },
  confrontoPopLibera: { it: "Popolazione libera finale", en: "Final free population" },
  confrontoTempo: { it: "Tempo", en: "Time" },
  confrontoSi: { it: "SÌ", en: "YES" },
  confrontoOstacoliTolti: { it: "Ostacoli da togliere", en: "Obstacles to remove" },
  confrontoLegOstacolo: { it: "ostacolo da togliere", en: "obstacle to remove" },
  confrontoNo: { it: "NO", en: "NO" },
  confrontoValuta: { it: (v: string) => `${v} ogni 5 ore`, en: (v: string) => `${v} every 5 hours` },
  confrontoLegTolto: { it: "da togliere", en: "to remove" },
  confrontoLegNuovo: { it: "nuovo", en: "new" },
  confrontoLegProvvisorio: { it: "provvisoria, da togliere dopo", en: "temporary, to remove later" },
  confrontoPopLiberaSubito: { it: "Popolazione libera", en: "Free population" },
  // (23/12/2026, utente) soluzioni che contano su case nuove lunghe da costruire
  insPassoSubito: { it: "1. Subito", en: "1. Now" },
  insPassoSubitoTitle: { it: (d: string) => `Quello che puoi costruire adesso: le case nuove danno popolazione solo fra ${d}. Le case nuove devono toccare una strada finché non sono finite, poi si possono spostare. Quelle col bordo giallo restano finché non sono pronte`, en: (d: string) => `What you can build now: the new houses give population only in ${d}. New houses must touch a road until they are finished, then they can be moved. The ones with a yellow border stay until they are ready` },
  insPassoDopo: { it: (d: string) => `2. Dopo ${d}`, en: (d: string) => `2. After ${d}` },
  insPassoDopoTitle: { it: (d: string) => `Quando le case nuove sono pronte (${d}): via le provvisorie, si sposta quello che serve e si completa la soluzione`, en: (d: string) => `When the new houses are ready (${d}): remove the temporary ones, move what is needed and complete the solution` },
  insPassoSubitoUltimaTitle: { it: (d: string) => `Quello che puoi costruire adesso: gli edifici nuovi devono toccare una strada finché non sono finiti (${d}) e solo allora danno diplomazia e popolazione. Le case col bordo giallo sono provvisorie`, en: (d: string) => `What you can build now: new buildings must touch a road until they are finished (${d}), and only then do they give diplomacy and population. The houses with a yellow border are temporary` },
  insPassoDopoUltimaTitle: { it: (d: string) => `Quando gli edifici nuovi sono pronti (${d}): via le case provvisorie, si spostano al loro posto e si completa la soluzione`, en: (d: string) => `When the new buildings are ready (${d}): remove the temporary houses, move them to their place and complete the solution` },
  insPassiNo: { it: (d: string) => `Non si può fare: la popolazione delle case nuove arriva solo dopo ${d}, e nel frattempo non basta in nessun modo`, en: (d: string) => `It cannot be done: the new houses give population only after ${d}, and meanwhile there is never enough` },
  insPassiDemolisci: { it: (n: number) => `Scomoda: la popolazione non basta, bisogna demolire per un po' ${n === 1 ? "un edificio che hai già" : `${n} edifici che hai già`}`, en: (n: number) => `Awkward: not enough population, you have to demolish ${n === 1 ? "a building you already have" : `${n} buildings you already have`} for a while` },
  insPassiRicostruisci: { it: (n: number) => (n === 1 ? "Fra i nuovi c'è l'edificio demolito nel primo passo, da ricostruire" : `Fra i nuovi ci sono i ${n} edifici demoliti nel primo passo, da ricostruire`), en: (n: number) => (n === 1 ? "The new ones include the building demolished in the first step, to rebuild" : `The new ones include the ${n} buildings demolished in the first step, to rebuild`) },
  insAttesaPiuTitle: { it: "+: bisogna anche demolire per un po' edifici che hai già e poi ricostruirli", en: "+: you also have to demolish buildings you already have for a while, then rebuild them" },
  mughalTentativiClicca: { it: "Clicca una soluzione per vederla sulla mappa", en: "Click a solution to see it on the map" },
  mughalTentativiAttesa: { it: "Prime soluzioni tra qualche secondo…", en: "First solutions in a few seconds…" },
  mughalTentativiNessunoMeglio: {
    it: (v: string) => `Nessuna soluzione produce più ${v.toLowerCase()} della disposizione di adesso: lascialo girare più a lungo o aggiungi un'espansione`,
    en: (v: string) => `No solution produces more ${v.toLowerCase()} than the current layout: let it run longer or add an expansion`,
  },
  mughalTentativiNessuno: {
    it: "Nessuna disposizione trovata: le manifatture non entrano nell'area o la popolazione non basta",
    en: "No layout found: the factories don't fit in the area or there isn't enough population",
  },
  mughalCostoStrade: {
    it: (n: number, c: string, v: string, resto: string | null) => `${n} strade nuove × ${c} ${v}${resto === null ? "" : `, restano ${resto} ${v}`}`,
    en: (n: number, c: string, v: string, resto: string | null) => `${n} new roads × ${c} ${v}${resto === null ? "" : `, ${resto} ${v} left`}`,
  },
  mughalTipoCollegati: {
    it: (nome: string, n: number, c: number) => `${nome}: ${n}${c < n ? ` (${c} collegati)` : ""}`,
    en: (nome: string, n: number, c: number) => `${nome}: ${n}${c < n ? ` (${c} connected)` : ""}`,
  },
  mughalColProduzioneTitle: { it: (v: string) => `${v} prodotte ogni 5 ore, sotto, la differenza con la mappa di partenza`, en: (v: string) => `${v} produced every 5 hours, below, the difference from the starting map` },
  mughalColPopTitle: { it: "Popolazione libera della soluzione", en: "Free population of the solution" },
  // (30/11/2026) Partenza consigliata degli insediamenti (componenti/PartenzaConsigliata.tsx)
  r2GrpAiuto: { it: "Aiuto", en: "Help" },
  insPartenzaPulsante: { it: "Partenza consigliata", en: "Recommended start" },
  insPartenzaPulsanteTitle: { it: "La prima disposizione da fare in un insediamento appena fondato", en: "The first layout to build in a newly founded settlement" },
  insPartenzaTitolo: { it: "Partenza consigliata", en: "Recommended start" },
  insPartenzaIntro: { it: "La prima disposizione da fare in un insediamento appena fondato: riempie i blocchi di partenza. È solo un aiuto da consultare: il planner non cambia.", en: "The first layout to build in a newly founded settlement: it fills the starting blocks. It is only a guide to look at: the planner does not change." },
  insPartenzaPasso1: { it: "Fai le prime missioni (costruire una casa, una manifattura…).", en: "Do the first quests (build a house, a goods building…)." },
  insPartenzaPasso2: { it: "Costruisci e disponi gli edifici come nella figura:", en: "Build and arrange the buildings as in the picture:" },
  insPartenzaPasso3: { it: "Avvia nelle manifatture la prima produzione di beni da 5 ore.", en: "Start the first 5-hour goods production in the goods buildings." },
  insAreaCambiata: {
    it: "Area cambiata: le soluzioni di prima non valgono più, premi di nuovo Ottimizza.",
    en: "Area changed: the previous solutions no longer apply, press Optimize again.",
  },
  insEspansioniInPausa: {
    it: "Metti in pausa la ricerca per cambiare le espansioni",
    en: "Pause the search to change the expansions",
  },
  insRicercaErrore: {
    it: "La ricerca si è fermata per un errore: ricarica la pagina e riprova.",
    en: "The search stopped because of an error: reload the page and try again.",
  },
  insDiplImpossibile: {
    it: (soglia: string, max: string) => `Impossibile arrivare a ${soglia} di diplomazia: anche togliendo tutto e riempiendo lo spazio libero con gli edifici che si possono costruire, si arriva al massimo a ${max}. Servono altre espansioni o altri edifici sbloccati.`,
    en: (soglia: string, max: string) => `${soglia} diplomacy can't be reached: even removing everything and filling the free space with the buildings that can be built, the most you get is ${max}. More expansions or more unlocked buildings are needed.`,
  },
  // (23/12/2026, utente) riquadro Soluzioni unico (PannelloSoluzioni.tsx)
  insSoluzioniDi: { it: (v: string) => `Soluzioni ${v}`, en: (v: string) => `${v} solutions` },
  insSoluzioniDipl: { it: "Soluzioni diplomazia", en: "Diplomacy solutions" },
  insTrovate: { it: (n: number) => (n === 1 ? "1 trovata" : `${n} trovate`), en: (n: number) => `${n} found` },
  insStatoCerca: { it: (tempo: string) => `cerco da ${tempo}`, en: (tempo: string) => `searching for ${tempo}` },
  insStatoCercaTitle: { it: "Pausa per fermare la ricerca", en: "Pause to stop the search" },
  insStatoPausa: { it: "in pausa", en: "paused" },
  insStatoPausaTitle: { it: (c: string) => `Clicca una soluzione per vederla sulla mappa. ${c} riprende la ricerca`, en: (c: string) => `Click a solution to see it on the map. ${c} resumes the search` },
  insStessiEdifici: { it: "Stessi edifici", en: "Same buildings" },
  insNotaStrade: {
    it: (n: number, costo: string | null) => (n === 1 ? "strada" : "strade") + (costo ? ` (${costo})` : ""),
    en: (n: number, costo: string | null) => (n === 1 ? "road" : "roads") + (costo ? ` (${costo})` : ""),
  },
  insNotaOstacolo: { it: "−1 ostacolo", en: "−1 obstacle" },
  insLavoriN: { it: (n: number) => (n === 1 ? "1 lavoro" : `${n} lavori`), en: (n: number) => (n === 1 ? "1 job" : `${n} jobs`) },
  insMargineOltre: { it: (n: string, s: string) => `${n} oltre i ${s} richiesti`, en: (n: string, s: string) => `${n} above the ${s} needed` },
  insMargineManca: { it: (n: string, s: string) => `${n} sotto i ${s} richiesti`, en: (n: string, s: string) => `${n} below the ${s} needed` },
  insTempoSubito: { it: "subito", en: "now" },
  insTempoSubitoTitle: { it: "Niente da costruire: solo spostamenti", en: "Nothing to build: only moves" },
  insTempoProdTitle: { it: (tot: string, attesa: string) => `${tot} per finire tutto, in due passi: dopo ${attesa} le case nuove danno la popolazione per completare la soluzione`, en: (tot: string, attesa: string) => `${tot} to finish everything, in two steps: after ${attesa} the new houses give the population to complete the solution` },
  insTempoUltimaTitle: { it: (tot: string, attesa: string) => `${tot} per finire tutto, in due passi: dopo ${attesa} gli edifici nuovi sono pronti, si spostano al loro posto e si completa la soluzione`, en: (tot: string, attesa: string) => `${tot} to finish everything, in two steps: after ${attesa} the new buildings are ready, you move them to their place and complete the solution` },
  insRicostruzione: { it: "Ricostruzione dopo", en: "Rebuild afterwards" },
  insRicostruzioneTitle: { it: "Quanto ci vorrà, raggiunta la tappa, a ricostruire quello che la soluzione toglie: prima le residenze, poi produttori e manifatture", en: "How long it will take, once the stage is reached, to rebuild what the solution removes: residences first, then producers and factories" },
  insUltimaTitolo: { it: (n: string) => `Ultima missione · ${n} di diplomazia`, en: (n: string) => `Last mission · ${n} diplomacy` },
  insUltimaNessuna: {
    it: "Nessuna soluzione: l'Ambasciata non entra da nessuna parte nello spazio di adesso.",
    en: "No solution: the Embassy doesn't fit anywhere in the current space.",
  },
  insUltimaNonCostruibile: {
    it: "Nessuna soluzione si riesce a costruire partendo dalla città di adesso, nemmeno in due passi.",
    en: "No solution can be built starting from the current city, not even in two steps.",
  },
  insUltimaSotto: {
    it: (n: string) => `Con lo spazio di adesso non si arriva a ${n}: questa è la diplomazia più alta trovata. Servono altre espansioni o meno ostacoli.`,
    en: (n: string) => `${n} can't be reached with the current space: this is the highest diplomacy found. More expansions or fewer obstacles are needed.`,
  },
  insUltimaMigliore: { it: "Meno attesa, poi meno lavori", en: "Shortest wait, then fewest jobs" },
  insLetto: { it: (ora: string, giorno: string) => (giorno ? `letto il ${giorno} alle ${ora}` : `letto alle ${ora}`), en: (ora: string, giorno: string) => (giorno ? `read on ${giorno} at ${ora}` : `read at ${ora}`) },
  insLettoTitle: { it: "Ultima volta che l'insediamento è stato letto nel gioco. Se ricarichi il gioco resta questo finché non riapri l'insediamento.", en: "Last time the settlement was read in the game. If you reload the game this one stays until you open the settlement again." },
  insValutaNoImport: { it: (v: string) => `${v}: compaiono dopo l'import (estensione o bacchetta).`, en: (v: string) => `${v}: they appear after the import (extension or wand).` },
  // (30/11/2026) Polinesia
  // ── Vichinghi (22/12/2026) ──
  vichinghiImportHowToHintPrefix: { it: "Apri FoE, visita l'insediamento dei Vichinghi, poi usa la bacchetta magica", en: "Open FoE, visit the Vikings settlement, then use the magic wand" },
  vichinghiImportVisitOutpostFirst: { it: "Devi prima visitare il tuo insediamento dei Vichinghi almeno una volta in questa sessione di gioco, poi riprova.", en: "You must visit your Vikings settlement at least once in this game session first, then try again." },
  vichinghiImportNoTownhall: { it: "Nei dati non c'è l'Ambasciata dei Vichinghi (H_Vikings_Townhall): assicurati di essere nell'insediamento dei Vichinghi quando usi la bacchetta.", en: "The data holds no Vikings Embassy (H_Vikings_Townhall): make sure you are in the Vikings settlement when you use the wand." },
  vichinghiCoinsLabel: { it: "Monete", en: "Coins" },
  vichinghiCoinsTitle: {
    it: (saldo: string, spesa: string, resto: string) => `Monete di rame nell'insediamento: ${saldo} (dall'ultimo import). Gli edifici aggiunti rispetto all'import costano ${spesa}: ne restano ${resto}. Nel gioco solo i Sentieri innevati costano monete di rame (200 l'uno).`,
    en: (saldo: string, spesa: string, resto: string) => `Copper Coins in the settlement: ${saldo} (from the last import). The buildings added since the import cost ${spesa}: ${resto} left. In the game only Snow Trails cost Copper Coins (200 each).`,
  },
  vichinghiCoinsStartTitle: {
    it: (saldo: string, spesa: string, resto: string) => `Monete di rame di partenza dell'insediamento: ${saldo}. I Sentieri innevati aggiunti costano ${spesa}: ne restano ${resto}. Con l'import della bacchetta qui compaiono le monete che hai davvero.`,
    en: (saldo: string, spesa: string, resto: string) => `Starting Copper Coins of the settlement: ${saldo}. The added Snow Trails cost ${spesa}: ${resto} left. With the wand import your real Copper Coins appear here.`,
  },
  vichinghiOttimizzaDiplTitle: {
    it: "Cerca come arrivare alla diplomazia scelta togliendo meno edifici grandi possibile (prima le Capanne, poi le Case del clan). Toglie manifatture e Baracche se serve, non aggiunge residenze, tiene tutte le strade e può spostare tutto (l'Ambasciata solo con Blocca l'Ambasciata spento). Costruisce prima quello che si fa subito (Pietre runiche), poi Totem del clan (1 ora) e Vecchi salici (5 ore); niente Santuari, Mercati o Sale dell'idromele nuovi, ma tiene o sposta quelli che ci sono",
    en: "Looks for a way to reach the chosen diplomacy removing as few large buildings as possible (Huts first, then Clan Houses). It removes goods buildings and Shacks if needed, adds no residences, keeps all roads and can move everything (the Embassy only with Lock the Embassy off). It builds the quickest first (Runestones), then Clan Totems (1 hour) and Old Willows (5 hours); no new Shrines, Markets or Mead Halls, but it keeps or moves the existing ones",
  },
  insediamentoInSviluppoVichinghi: {
    it: "Il planner dei Vichinghi è appena nato: segnalaci quello che non torna.",
    en: "The Vikings planner is brand new: let us know anything that looks wrong.",
  },
  vichinghiBuildingEmbassyShort: { it: "Ambasciata", en: "Embassy" },
  vichinghiBuildingShackShort: { it: "Baracca", en: "Shack" },
  vichinghiBuildingHutShort: { it: "Capanna", en: "Hut" },
  vichinghiBuildingClanHouseShort: { it: "Casa clan", en: "Clan House" },
  vichinghiBuildingAxesShort: { it: "Asce", en: "Axes" },
  vichinghiBuildingMeadShort: { it: "Idromele", en: "Mead" },
  vichinghiBuildingHunterShort: { it: "Bestie", en: "Hunter" },
  vichinghiBuildingWoolShort: { it: "Lana", en: "Wool" },
  vichinghiBuildingRuneShort: { it: "Runa", en: "Rune" },
  vichinghiBuildingTotemShort: { it: "Totem", en: "Totem" },
  vichinghiBuildingWillowShort: { it: "Salice", en: "Willow" },
  vichinghiBuildingShrineShort: { it: "Santuario", en: "Shrine" },
  vichinghiBuildingMarketShort: { it: "Mercato", en: "Market" },
  vichinghiBuildingMeadHallShort: { it: "Sala", en: "Hall" },
  // ── Aztechi (26/12/2026) ──
  aztechiImportHowToHintPrefix: { it: "Apri FoE, visita l'insediamento degli Aztechi, poi usa la bacchetta magica", en: "Open FoE, visit the Aztecs settlement, then use the magic wand" },
  aztechiImportVisitOutpostFirst: { it: "Devi prima visitare il tuo insediamento degli Aztechi almeno una volta in questa sessione di gioco, poi riprova.", en: "You must visit your Aztecs settlement at least once in this game session first, then try again." },
  aztechiImportNoTownhall: { it: "Nei dati non c'è l'Ambasciata degli Aztechi (H_Aztecs_Townhall): assicurati di essere nell'insediamento degli Aztechi quando usi la bacchetta.", en: "The data holds no Aztecs Embassy (H_Aztecs_Townhall): make sure you are in the Aztecs settlement when you use the wand." },
  aztechiCocoaLabel: { it: "Cacao", en: "Cocoa" },
  aztechiCocoaTitle: {
    it: (saldo: string, spesa: string, resto: string) => `Cacao nell'insediamento: ${saldo} (dall'ultimo import). Gli edifici aggiunti rispetto all'import costano ${spesa}: ne resta ${resto}. Nel gioco solo i Percorsi semplici costano cacao (200 l'uno).`,
    en: (saldo: string, spesa: string, resto: string) => `Cocoa in the settlement: ${saldo} (from the last import). The buildings added since the import cost ${spesa}: ${resto} left. In the game only Simple Paths cost cocoa (200 each).`,
  },
  aztechiCocoaStartTitle: {
    it: (saldo: string, spesa: string, resto: string) => `Cacao di partenza dell'insediamento: ${saldo}. I Percorsi semplici aggiunti costano ${spesa}: ne resta ${resto}. Con l'import della bacchetta qui compare il cacao che hai davvero.`,
    en: (saldo: string, spesa: string, resto: string) => `Starting cocoa of the settlement: ${saldo}. The added Simple Paths cost ${spesa}: ${resto} left. With the wand import your real cocoa appears here.`,
  },
  aztechiOttimizzaDiplTitle: {
    it: "Cerca come arrivare alla diplomazia scelta togliendo meno edifici grandi possibile (prima le Residenze Yaoteguihua, poi i Palazzi Pipiltin). Toglie manifatture e Capanne macehualtin se serve, non aggiunge residenze, tiene tutte le strade e può spostare tutto (l'Ambasciata solo con Blocca l'Ambasciata spento). Costruisce prima quello che si fa subito (Sculture celebrative), poi Statue decorative e ornamentali (30 minuti) e Pietre del sole (1 ora); niente Santuari semplici, Texcotzingo o Templi maggiori nuovi, ma tiene o sposta quelli che ci sono",
    en: "Looks for a way to reach the chosen diplomacy removing as few large buildings as possible (Yaoteguihua Residences first, then Pipiltin Palaces). It removes goods buildings and Macehualtin Huts if needed, adds no residences, keeps all roads and can move everything (the Embassy only with Lock the Embassy off). It builds the quickest first (Honoring Sculptures), then Decorative and Ornamental Statues (30 minutes) and Sun Stones (1 hour); no new Simple Shrines, Texcotzingos or Great Temples, but it keeps or moves the existing ones",
  },
  insediamentoInSviluppoAztechi: {
    it: "Il planner degli Aztechi è appena nato: segnalaci quello che non torna.",
    en: "The Aztecs planner is brand new: let us know anything that looks wrong.",
  },
  aztechiBuildingEmbassyShort: { it: "Ambasciata", en: "Embassy" },
  aztechiBuildingHutShort: { it: "Capanna", en: "Hut" },
  aztechiBuildingResidenceShort: { it: "Residenza", en: "Residence" },
  aztechiBuildingPalaceShort: { it: "Palazzo", en: "Palace" },
  aztechiBuildingVegetablesShort: { it: "Ortaggi", en: "Veggies" },
  aztechiBuildingQuetzalShort: { it: "Quetzal", en: "Quetzal" },
  aztechiBuildingMaizeShort: { it: "Mais", en: "Maize" },
  aztechiBuildingCarverShort: { it: "Pietre", en: "Carver" },
  aztechiBuildingSculptureShort: { it: "Scultura", en: "Sculpture" },
  aztechiBuildingStatueShort: { it: "Statua", en: "Statue" },
  aztechiBuildingSunStoneShort: { it: "Sole", en: "Sun Stone" },
  aztechiBuildingShrineShort: { it: "Santu.", en: "Shrine" },
  aztechiBuildingTexcotzingoShort: { it: "Texcotz.", en: "Texcotz." },
  aztechiBuildingTempleShort: { it: "Tempio", en: "Temple" },
  // ── Giappone (15/12/2026) ──
  giapponeImportHowToHintPrefix: { it: "Apri FoE, visita l'insediamento del Giappone, poi usa la bacchetta magica", en: "Open FoE, visit the Japan settlement, then use the magic wand" },
  giapponeImportVisitOutpostFirst: { it: "Devi prima visitare il tuo insediamento del Giappone almeno una volta in questa sessione di gioco, poi riprova.", en: "You must visit your Japan settlement at least once in this game session first, then try again." },
  giapponeImportNoTownhall: { it: "Nei dati non c'è l'Ambasciata del Giappone (H_Japanese_Townhall): assicurati di essere nell'insediamento del Giappone quando usi la bacchetta.", en: "The data holds no Japan Embassy (H_Japanese_Townhall): make sure you are in the Japan settlement when you use the wand." },
  giapponeKobanLabel: { it: "Koban", en: "Koban" },
  giapponeKobanTitle: {
    it: (saldo: string, spesa: string, resto: string) => `Koban nell'insediamento: ${saldo} (dall'ultimo import). Gli edifici aggiunti rispetto all'import costano ${spesa}: ne restano ${resto}. Nel gioco solo i Sentieri decorati costano koban (200 l'uno).`,
    en: (saldo: string, spesa: string, resto: string) => `Koban in the settlement: ${saldo} (from the last import). The buildings added since the import cost ${spesa}: ${resto} left. In the game only Decorated Paths cost Koban (200 each).`,
  },
  giapponeKobanStartTitle: {
    it: (saldo: string, spesa: string, resto: string) => `Koban di partenza dell'insediamento: ${saldo}. I Sentieri decorati aggiunti costano ${spesa}: ne restano ${resto}. Con l'import della bacchetta qui compaiono i koban che hai davvero.`,
    en: (saldo: string, spesa: string, resto: string) => `Starting Koban of the settlement: ${saldo}. The added Decorated Paths cost ${spesa}: ${resto} left. With the wand import your real Koban appear here.`,
  },
  giapponeOttimizzaDiplTitle: {
    it: "Cerca come arrivare alla diplomazia scelta togliendo meno edifici grandi possibile (prima le Case Shoin-zukuri, poi le Tenute Shinden-zukuri). Toglie manifatture e Case Minka se serve, non aggiunge residenze, tiene tutte le strade e può spostare tutto (l'Ambasciata solo con Blocca l'Ambasciata spento). Costruisce prima quello che si fa subito (Lanterne tōrō), poi Portali torii (30 min) e Giardini Zen (5 ore); niente Santuari, Sale da tè o Dojo nuovi, ma tiene o sposta quelli che ci sono",
    en: "Looks for a way to reach the chosen diplomacy removing as few large buildings as possible (Shoin-zukuri Houses first, then Shinden-zukuri Estates). It removes goods buildings and Minka Houses if needed, adds no residences, keeps all roads and can move everything (the Embassy only with Lock the Embassy off). It builds the quickest first (Tōrō Lanterns), then Torii Gates (30 min) and Zen Gardens (5 hours); no new Shinto Shrines, Tea Houses or Dojos, but it keeps or moves the existing ones",
  },
  giapponeBuildingEmbassyShort: { it: "Ambasciata", en: "Embassy" },
  giapponeBuildingMinkaShort: { it: "Minka", en: "Minka" },
  giapponeBuildingShoinShort: { it: "Shoin", en: "Shoin" },
  giapponeBuildingShindenShort: { it: "Shinden", en: "Shinden" },
  giapponeBuildingSoyShort: { it: "Soia", en: "Soy" },
  giapponeBuildingGalleryShort: { it: "Galleria", en: "Gallery" },
  giapponeBuildingArmorerShort: { it: "Armiere", en: "Armorer" },
  giapponeBuildingInstrumentsShort: { it: "Strum.", en: "Instr." },
  giapponeBuildingLanternShort: { it: "Lanterna", en: "Lantern" },
  giapponeBuildingToriiShort: { it: "Torii", en: "Torii" },
  giapponeBuildingZenShort: { it: "Zen", en: "Zen" },
  giapponeBuildingShrineShort: { it: "Santuario", en: "Shrine" },
  giapponeBuildingTeaShort: { it: "Tè", en: "Tea" },
  giapponeBuildingDojoShort: { it: "Dojo", en: "Dojo" },
  polinesiaImportHowToHintPrefix: { it: "Apri FoE, visita l'insediamento della Polinesia, poi usa la bacchetta magica", en: "Open FoE, visit the Polynesia settlement, then use the magic wand" },
  polinesiaImportVisitOutpostFirst: { it: "Devi prima visitare il tuo insediamento della Polinesia almeno una volta in questa sessione di gioco, poi riprova.", en: "You must visit your Polynesia settlement at least once in this game session first, then try again." },
  polinesiaImportNoTownhall: { it: "Nei dati non c'è l'Ambasciata della Polinesia (H_Polynesia_Townhall): assicurati di essere nell'insediamento della Polinesia quando usi la bacchetta.", en: "The data holds no Polynesia Embassy (H_Polynesia_Townhall): make sure you are in the Polynesia settlement when you use the wand." },
  polinesiaShellsLabel: { it: "Conchiglie", en: "Shells" },
  polinesiaShellsTitle: {
    it: (saldo: string) => `Conchiglie nell'insediamento: ${saldo} (dall'ultimo import).`,
    en: (saldo: string) => `Shells in the settlement: ${saldo} (from the last import).`,
  },
  piratiDoubloonsStartTitle: {
    it: (saldo: string) => `Dobloni di partenza dell'insediamento: ${saldo}. Con l'import qui compaiono i dobloni che hai davvero.`,
    en: (saldo: string) => `Starting Doubloons of the settlement: ${saldo}. With the import your real Doubloons appear here.`,
  },
  polinesiaShellsStartTitle: {
    it: (saldo: string) => `Conchiglie di partenza dell'insediamento: ${saldo}. Con l'import qui compaiono le conchiglie che hai davvero.`,
    en: (saldo: string) => `Starting Shells of the settlement: ${saldo}. With the import your real Shells appear here.`,
  },
  polinesiaBuildingEmbassyShort: { it: "Ambasciata", en: "Embassy" },
  polinesiaBuildingHutShort: { it: "Capanna", en: "Hut" },
  polinesiaBuildingPileShort: { it: "Palafitta", en: "Pile" },
  polinesiaBuildingFamilyShort: { it: "Famiglia", en: "Family" },
  // edifici dei beni con il nome del bene, come nei Mughal
  polinesiaBuildingFishShort: { it: "Pesce", en: "Fish" },
  polinesiaBuildingCoconutShort: { it: "Cocco", en: "Coconut" },
  polinesiaBuildingKavaShort: { it: "Kava", en: "Kava" },
  polinesiaBuildingCatamaranShort: { it: "Catam.", en: "Catam." },
  polinesiaBuildingTotemShort: { it: "Totem", en: "Totem" },
  polinesiaBuildingStatueShort: { it: "Statua", en: "Statue" },
  polinesiaBuildingNatureShort: { it: "Natura", en: "Nature" },
  polinesiaBuildingDanceShort: { it: "Danza", en: "Dance" },
  polinesiaBuildingCookingShort: { it: "Cucina", en: "Cooking" },
  polinesiaBuildingStorageShort: { it: "Magazz.", en: "Storage" },
  insediamentiDatiMancanti: { it: "Dati degli edifici degli insediamenti non disponibili: ricarica la pagina.", en: "Settlement building data unavailable: reload the page." },
  mughalBuildingEmbassyShort: { it: "Ambasciata", en: "Embassy" },
  mughalBuildingBhavanShort: { it: "Bhavan", en: "Bhavan" },
  mughalBuildingShantiShort: { it: "Shanti", en: "Shanti" },
  mughalBuildingHaveliShort: { it: "Haveli", en: "Haveli" },
  // edifici dei beni con il nome del bene (25/11/2026, utente: i nomi del gioco sono troppo lunghi)
  mughalBuildingRiceShort: { it: "Riso", en: "Rice" },
  mughalBuildingSareeShort: { it: "Sari", en: "Saree" },
  mughalBuildingSpiceShort: { it: "Spezie", en: "Spices" },
  mughalBuildingLotusShort: { it: "Loto", en: "Lotus" },
  mughalBuildingCanalShort: { it: "Canale", en: "Canal" },
  mughalBuildingAlleyShort: { it: "Vialetto", en: "Alley" },
  mughalBuildingChhatriShort: { it: "Chhatri", en: "Chhatri" },
  mughalBuildingBaldachinShort: { it: "Baldac.", en: "Baldac." },
  mughalBuildingCharbaghShort: { it: "Bagh", en: "Bagh" },
  mughalBuildingPathShort: { it: "", en: "" },
  r2GrpCalc: { it: "Calcolo", en: "Calculation" },
  r2GrpExpansions: { it: "Espansioni", en: "Expansions" },
  r2PiUndo: { it: "Annulla", en: "Undo" },
  r2PiReset: { it: "Reset", en: "Reset" },
  r2PiAddExp: { it: "Aggiungi", en: "Add" },
  r2PiRemoveExp: { it: "Rimuovi", en: "Remove" },
  // Nastro Planner (2.0)
  r2GrpCurrentStats: { it: "Statistiche attuali", en: "Current stats" },
  r2StWithRoad: { it: "Con strada", en: "With road" },
  r2StNoRoad: { it: "Senza strada", en: "Without road" },
  r2StRoads: { it: "Strade (caselle)", en: "Roads (tiles)" },
  r2StChains: { it: "A catena", en: "Chain" },
  // Forma degli edifici con strada (18/11/2026): gli scenari del Planner sono
  // pensati per città con più edifici verticali (molte strade orizzontali)
  r2StSquare: { it: "quadrati", en: "square" },
  r2StHoriz: { it: "orizzontali", en: "horizontal" },
  r2StVert: { it: "verticali", en: "vertical" },
  r2StShapeTitle: {
    it: "Edifici con strada per forma, come sulla mappa: orizzontali = più larghi che alti, verticali = più alti che larghi. Le catene contano come un blocco unico con la loro forma intera.",
    en: "Buildings with road by shape, as on the map: horizontal = wider than tall, vertical = taller than wide. Chains count as one block with their whole shape.",
  },
  r2StSets: { it: "Set", en: "Sets" },
  r2PlMilitaryRoad: { it: "Edifici militari da collegare a strada:", en: "Military buildings to connect to a road:" },
  r2PlDisconnected: { it: "Edifici scollegati in città da collegare a strada:", en: "Buildings disconnected in the city to connect to a road:" },
  r2PlDetachedLinks: { it: "Anelli di catena staccati in città da attaccare:", en: "Chain links detached in the city to attach:" },
  r2PlDetachedLinksTitle: {
    it: "Anelli di una catena che nella tua città non sono attaccati a nessun inizio della loro catena. Acceso: il Planner li attacca agli inizi, così la catena diventa più lunga e va ricollocata, anche nella Configurazione attuale (può servire qualche strada in più); spento: restano staccati come ora in città, come edifici senza strada, e gli inizi restano dove sono",
    en: "Chain links that in your city are not attached to any start of their chain. On: the Planner attaches them to the starts, so the chain gets longer and has to be placed again, also in the Current layout (it may need a few more roads); off: they stay detached as they are now in the city, as buildings without a road, and the starts stay where they are",
  },
  plannerLinkAttach: { it: "Attaccato alla sua catena", en: "Attached to its chain" },
  plannerLinkDetached: { it: "Staccato, come in città", en: "Detached, as in the city" },
  r2PlDisconnectedTitle: {
    it: "Edifici che richiedono la strada ma nella tua città sono scollegati (es. case tenute per la popolazione, fabbriche per la Royal Albert Hall). Spento: restano senza strada anche nella nuova disposizione; acceso: la nuova disposizione li collega",
    en: "Buildings that need a road but are disconnected in your city (e.g. houses kept for population, factories for the Royal Albert Hall). Off: they stay without a road in the new layout too; on: the new layout connects them",
  },
  r2GrpLayout: { it: "Disposizione", en: "Layout" },
  r2GrpCpu: { it: "Processore", en: "Processor" },
  r2GrpHelp: { it: "Aiuto", en: "Help" },
  r2PlOptimize: { it: "Ottimizza", en: "Optimize" },
  r2PlPause: { it: "Pausa", en: "Pause" },
  r2PlSmooth: { it: "Smussa", en: "Smooth" },
  r2PlComplete: { it: "Completa", en: "Complete" },
  r2PlUndoComplete: { it: "Annulla completamento", en: "Undo completion" },
  r2PlUndoManual: { it: "Annulla modifiche", en: "Undo edits" },
  r2PlReset: { it: "Reset", en: "Reset" },
  r2PlEditCity: { it: "Modifica", en: "Edit" },
  r2PlEditMax: { it: "Modifica & Massimizza", en: "Edit & Maximize" },
  r2PlMaximize: { it: "Incrementa", en: "Boost" },
  r2PlMaximizeTitle: {
    it: "Scegli una produzione da aumentare: togli edifici della città e aggiungi quelli dell'inventario che la producono, poi applica le scelte in Modifica.",
    en: "Pick a production to increase: remove city buildings and add inventory buildings that produce it, then apply your choices in Edit.",
  },
  r2PlVideo: { it: "Video tutorial", en: "Video tutorial" },
  r2StorageUsed: { it: "Spazio utilizzato", en: "Storage used" },
  r2StorageTitle: {
    it: "Spazio del browser per FoE Optimizer (circa 5 milioni di caratteri, condiviso da tutte le città). Passa sopra una città nella barra per vedere quanto occupa.",
    en: "Browser storage for FoE Optimizer (about 5 million characters, shared by all cities). Hover a city in the bar to see how much it takes.",
  },
  r2StorageMine: { it: (n: number) => `le tue città (${n})`, en: (n: number) => `your cities (${n})` },
  r2StorageVisited: { it: (n: number) => `visitate (${n})`, en: (n: number) => `visited (${n})` },
  r2StorageJson: { it: (n: number) => `da JSON (${n})`, en: (n: number) => `from JSON (${n})` },
  r2StorageFree: { it: (n: number) => `spazio per altre ~${n} città`, en: (n: number) => `room for ~${n} more cities` },
  r2ImportCityJson: { it: "Importa da JSON", en: "Import from JSON" },
  r2ImportCityJsonTitle: {
    it: "Aggiunge una città da un file JSON tra le città importate: la città completa esportata da questo menu (con inventario e alleati), oppure solo la città (export del menu, della Mappa, del Planner, di Forge Hammer: mappa e Grandi Edifici, niente inventario né alleati)",
    en: "Adds a city from a JSON file to the imported cities: a full city exported from this menu (with inventory and allies), or the city only (export from this menu, the Map, the Planner, Forge Hammer: map and Great Buildings, no inventory or allies)",
  },
  r2PlJsonClose: { it: "Chiudi il JSON importato", en: "Close the imported JSON" },
  r2PlJsonTitle: {
    it: "Apre nel Planner la città di un file JSON: export della Mappa, del menu delle città (della completa conta solo la mappa), di uno scenario del Planner o di Forge Hammer. Non la salva tra le città: per salvarla usa Importa da JSON nel menu delle città",
    en: "Opens in the Planner the city of a JSON file: export from the Map, the city menu (of a full city only the map counts), a Planner scenario or Forge Hammer. It isn't saved among the cities: to save it, use Import from JSON in the city menu",
  },
  r2MapPngTitle: { it: "Scarica l'immagine della mappa (PNG)", en: "Download the map image (PNG)" },
  r2MapJsonTitle: { it: "Scarica solo la città in JSON (la mappa): per Forge Hammer, un altro planner o un altro giocatore. La città completa si esporta dal menu delle città", en: "Download the city only as JSON (the map): for Forge Hammer, another planner or another player. The full city is exported from the city menu" },
  r2MapEditorTitle: { it: "Apre la città nell'editor (nuova scheda): sposta e togli edifici e strade, poi salva il PNG", en: "Opens the city in the editor (new tab): move and remove buildings and roads, then save the PNG" },
  r2PlNoSource: {
    it: "Scegli la città da ottimizzare: importa una città con la bacchetta oppure carica un file JSON con \"Importa JSON\".",
    en: "Choose the city to optimize: import a city with the magic wand or load a JSON file with \"Import JSON\".",
  },
  r2PlNoSourceMobile: {
    it: "Scegli la città da ottimizzare: carica un file JSON con \"Importa JSON\" (la bacchetta funziona solo dal computer).",
    en: "Choose the city to optimize: load a JSON file with \"Import JSON\" (the magic wand works only on a computer).",
  },
  r2AllyFragments: { it: "Frammenti", en: "Fragments" },
  r2AllyFragmentsTitle: { it: "Mostra gli alleati di cui hai solo frammenti", en: "Show allies you only have fragments of" },
  r2Level100: { it: "Livello 100", en: "Level 100" },
  r2Level100Title: {
    it: "Statistiche dei tuoi alleati come se fossero portati a livello 100",
    en: "Stats of your allies as if they were raised to level 100",
  },
  r2AllyMilTitle: { it: "Mostra gli alleati militari", en: "Show military allies" },
  r2AllySciTitle: { it: "Mostra gli alleati scienza", en: "Show science allies" },
  r2GrpTableOptions: { it: "Opzioni", en: "Options" },
  r2GrpAnalysis: { it: "Analisi", en: "Analysis" },
  r2Advisor: { it: "Gettoni", en: "Tokens" },
  r2Scrolls: { it: "Pergamene", en: "Scrolls" },
  r2AnalysisHelp: {
    it: "• Livello 100: le statistiche dei tuoi alleati come se fossero già al livello 100.\n• Gettoni: quali alleati evolvere di rarità con i Gettoni Valore, in ordine di efficienza guadagnata per gettone.\n• Pergamene: quali alleati far salire di livello con le Pergamene Eroiche, e di quanti livelli, per il massimo aumento di attacco e difesa (secondo i pesi).",
    en: "• Level 100: your allies' stats as if they were already level 100.\n• Tokens: which allies to evolve in rarity with Valor Tokens, in order of efficiency gained per token.\n• Scrolls: which allies to level up with Heroic Scrolls, and by how many levels, for the largest attack and defense increase (according to the weights).",
  },
  r2ScrollsTitle: { it: "Quali alleati far salire di livello con le Pergamene Eroiche che hai", en: "Which allies to level up with the Heroic Scrolls you have" },
  r2AdvisorTitle: {
    it: "Quali alleati far crescere e quali vendere, con pergamene e gettoni valore che hai",
    en: "Which allies to grow and which to sell, with the scrolls and value tokens you have",
  },
  r2AdvisorNeedWand: {
    it: "Serve un import con la bacchetta aggiornata (magazzino risorse)",
    en: "Needs an import with the updated magic wand (resource stock)",
  },
  r2NoCity: { it: "Nessuna città", en: "No city" },
  r2NeedCity: { it: "Importa prima una città", en: "Import a city first" },
  r2VersionTitle: { it: "Versione di FoE Optimizer: clic per le novità", en: "FoE Optimizer version: click for what's new" },
  tabCity: {
    it: "Città",
    en: "City",
  },
  tabInventory: {
    it: "Inventario",
    en: "Inventory",
  },
  tabAllies: {
    it: "Alleati",
    en: "Allies",
  },
  tabPirates: {
    it: "Pirati",
    en: "Pirates",
  },
  tabHelp: {
    it: "Guida",
    en: "Help",
  },
  tabHelpTitle: {
    it: "Apri la guida",
    en: "Open the guide",
  },

  // ── Switch vista LIGHT/FULL ───────────────────────────────────────────
  lightFullTitle: {
    it: "LIGHT: solo edifici principali · FULL: tutti, inclusi livelli intermedi. Ha effetto sulla tab Info.",
    en: "LIGHT: main buildings only · FULL: all buildings, including intermediate levels. Affects the Info tab.",
  },

  // ── Selettore lingua GUI ──────────────────────────────────────────────
  r2TabSelectLabel: { it: "Scheda", en: "Tab" },
  languageSwitchTitle: {
    it: "Cambia lingua dell'interfaccia",
    en: "Change interface language",
  },

  // ── Modale Importa Profili ───────────────────────────────────────────
  closeAriaLabel: {
    it: "Chiudi",
    en: "Close",
  },

  // ── Conferma eliminazione di un singolo profilo ───────────────────────
  defaultProfileName: {
    it: (n: number) => `Profilo ${n}`,
    en: (n: number) => `Profile ${n}`,
  },
  genericProfileFallback: {
    it: "questo profilo",
    en: "this profile",
  },
  confirmDeleteProfile: {
    it: (name: string) => `Sei sicuro di voler eliminare il profilo "${name}"?\n\nTutti i dati associati (città, inventario, alleati) verranno persi.`,
    en: (name: string) => `Are you sure you want to delete the profile "${name}"?\n\nAll associated data (city, inventory, allies) will be lost.`,
  },

  // ── Conferma eliminazione di tutti i profili ─────────────────────────

  // ── Barra filtri (ricerca, categoria, evento, pesi) ──────────────────
  searchPlaceholder: {
    it: "Cerca...",
    en: "Search...",
  },
  searchInputLabel: {
    it: "Cerca edificio",
    en: "Search building",
  },
  spedizioniAttackSliderLabel: {
    it: "Ripartizione del peso tra Campi di battaglia e Spedizioni",
    en: "Weight split between Guild Battlegrounds and Expeditions",
  },
  resetFiltersTitle: {
    it: "Reimposta tutti i filtri e l'ordinamento ai valori predefiniti",
    en: "Reset all filters and sorting to default values",
  },
  weightAtk: {
    it: "Att",
    en: "Atk",
  },
  weightDef: {
    it: "Dif",
    en: "Def",
  },
  weightGbg: {
    it: "CAM",
    en: "GBG",
  },
  weightGe: {
    it: "SPE",
    en: "GE",
  },
  categoryFilterTitle: {
    it: "Filtro categoria",
    en: "Category filter",
  },
  catAll: {
    it: "⚙️ Tutti",
    en: "⚙️ All",
  },
  catIq: {
    it: "✊🏾 Utili per IQ",
    en: "✊🏾 Useful for QI",
  },
  catAlly: {
    it: "⭐ Slot alleato",
    en: "⭐ Ally slot",
  },
  catSettlements: {
    it: "🏘️ Insediamenti",
    en: "🏘️ Settlements",
  },
  catBattlegroundsPrizes: {
    it: "🔰 Premi Campi",
    en: "🔰 GBG prizes",
  },
  catQiPrizes: {
    it: "✊🏾 Premi IQ",
    en: "✊🏾 QI prizes",
  },
  eventFilterTitle: {
    it: "Filtro evento",
    en: "Event filter",
  },
  eventsDefaultOption: {
    it: "📅 Eventi",
    en: "📅 Events",
  },
  efficiencyHelpTitle: {
    it: "Guida: come funziona l'efficienza e i pesi",
    en: "Guide: how efficiency and weights work",
  },
  sigmaShowTitle: {
    it: "Nascondi colonne somma Sigma",
    en: "Hide Sigma sum columns",
  },
  sigmaHideTitle: {
    it: "Mostra colonne somma Gen+Campi (e Gen+Sped)",
    en: "Show Gen+GBG sum columns (and Gen+GE)",
  },
  timeColumnShowTitle: {
    it: "Nascondi edifici limitati e colonna Tempo",
    en: "Hide limited buildings and Time column",
  },
  timeColumnHideTitle: {
    it: "Mostra edifici limitati e colonna Tempo",
    en: "Show limited buildings and Time column",
  },
  popColumnShowTitle: {
    it: "Nascondi Popolazione",
    en: "Hide Population",
  },
  popColumnHideTitle: {
    it: "Mostra Popolazione",
    en: "Show Population",
  },
  felColumnShowTitle: {
    it: "Nascondi Felicità",
    en: "Hide Happiness",
  },
  felColumnHideTitle: {
    it: "Mostra Felicità",
    en: "Show Happiness",
  },
  iqProdColumnsTitle: {
    it: "Mostra/nascondi monete/materiali quantistici",
    en: "Show/hide quantum coins/supplies",
  },
  prodColumnsShowTitle: {
    it: "Nascondi Produzioni",
    en: "Hide Productions",
  },
  prodColumnsHideTitle: {
    it: "Mostra Produzioni",
    en: "Show Productions",
  },
  hideNoRushLabel: {
    it: "Nascondi",
    en: "Hide",
  },
  hideNoRushTitle: {
    it: "Nascondi tutti gli edifici NoRush",
    en: "Hide all NoRush buildings",
  },
  hideNoRushActiveTitle: {
    it: "Mostra di nuovo gli edifici NoRush",
    en: "Show NoRush buildings again",
  },
  hideEraMutableLabel: {
    it: "Nascondi",
    en: "Hide",
  },
  hideEraMutableTitle: {
    it: "Nascondi tutti gli edifici a era automatica",
    en: "Hide all auto-age buildings",
  },
  hideEraMutableActiveTitle: {
    it: "Mostra di nuovo gli edifici a era automatica",
    en: "Show auto-age buildings again",
  },
  filterLabel: {
    it: "Filtra",
    en: "Filter",
  },
  hideBuildingsLabel: {
    it: "Nascondi edifici →",
    en: "Hide buildings →",
  },
  showInventoryInCityButton: {
    it: "MOSTRA ANCHE INVENTARIO",
    en: "SHOW INVENTORY TOO",
  },
  showInventoryInCityTitle: {
    it: "Aggiunge alla tabella anche gli edifici disponibili in Inventario (stesso elenco della tab Inventario), evidenziati con uno sfondo verde. Non sono istanze piazzate: filtri e badge specifici della città (obsoleto, declassabile, disconnesso, slot alleato) non si applicano a queste righe.",
    en: "Adds the buildings available in Inventory to the table too (same list as the Inventory tab), highlighted with a green background. These are not placed instances: city-specific filters and badges (outdated, declassable, disconnected, ally slot) don't apply to these rows.",
  },
  hideInventoryInCityTitle: {
    it: "Nasconde di nuovo gli edifici da Inventario",
    en: "Hide the Inventory buildings again",
  },

  // ── Titoli delle icone produzione (colonne + filtro) ─────────────────
  staleDataWarning: {
    it: "Importa nuovamente i dati per vedere questi valori",
    en: "Re-import your data to see these values",
  },
  prodCoins: {
    it: "Monete",
    en: "Coins",
  },
  prodMaterials: {
    it: "Materiali",
    en: "Supplies",
  },
  prodMedals: {
    it: "Medaglie",
    en: "Medals",
  },
  prodForgePoints: {
    it: "Punti Forge",
    en: "Forge Points",
  },
  prodForgePointsBoost: {
    it: "Punti Forge Boost",
    en: "Forge Points Boost",
  },
  prodRogues: {
    it: "Furfanti",
    en: "Rogues",
  },
  prodUnitsCurrentEra: {
    it: "Truppe dell'era corrente",
    en: "Current era units",
  },
  prodUnitsNextEra: {
    it: "Truppe dell'era successiva",
    en: "Next era units",
  },
  prodGoodsCurrent: {
    it: "Beni era attuale",
    en: "Current era goods",
  },
  prodGoodsPrevious: {
    it: "Beni era precedente",
    en: "Previous era goods",
  },
  prodGoodsNext: {
    it: "Beni era successiva",
    en: "Next era goods",
  },
  prodGoodsSpecial: {
    it: "Beni Speciali",
    en: "Special Goods",
  },
  prodGoodsSpecialBoost: {
    it: "Beni Speciali Boost",
    en: "Special Goods Boost",
  },
  prodCoinsBoost: { it: "Monete Boost", en: "Coins Boost" },
  prodMaterialsBoost: { it: "Materiali Boost", en: "Supplies Boost" },
  prodMedalsBoost: { it: "Medaglie Boost", en: "Medals Boost" },
  prodGoodsBoost: {
    it: "Beni Boost",
    en: "Goods Boost",
  },
  prodGuildGoods: {
    it: "Beni Gilda",
    en: "Guild Goods",
  },
  prodBlueprints: {
    it: "Progetti",
    en: "Blueprints",
  },
  prodRushSpecial: {
    it: "Frammenti di Termina produzione speciale",
    en: "Fragments of Finish Special Production",
  },
  prodRushMaterials: {
    it: "Frammenti di Termina tutte le produzioni di materiali",
    en: "Fragments of Finish All Supply Productions",
  },
  prodRushGoods: {
    it: "Frammenti di Termina produzione di beni",
    en: "Fragments of Finish Goods Production",
  },
  prodMassAid: {
    it: "Frammenti di Kit auto-aiuto di massa",
    en: "Fragments of Mass Self-Aid Kit",
  },
  prodOneUpKit: {
    it: "Frammenti di Kit modernizzatore",
    en: "Fragments of One Up Kit",
  },
  prodOneDownKit: {
    it: "Kit Invecchiatore",
    en: "One Down Kit",
  },
  prodReversionKit: {
    it: "Kit di Inversione",
    en: "Reversion Kit",
  },
  prodRenovationKit: {
    it: "Frammenti di Kit rinnovamento",
    en: "Fragments of Renovation Kit",
  },
  prodStoreBuilding: {
    it: "Frammenti di Immagazzina edificio",
    en: "Fragments of Store Building",
  },
  mmFabFour: { it: "★ La soluzione con più {x} trovata finora", en: "★ The solution with the most {x} found so far" },
  prodAllFragments: { it: "Tutti gli edifici che producono frammenti", en: "All buildings that produce fragments" },

  // ── Nomi brevi di sezione (senza emoji), usati dentro boostTitle() ───
  sectionGeneral: {
    it: "Generale",
    en: "General",
  },
  sectionGbg: {
    it: "Campi",
    en: "GBG",
  },
  sectionGe: {
    it: "Spedizioni",
    en: "GE",
  },
  sectionGenPlusGbg: {
    it: "Gen+Campi",
    en: "Gen+GBG",
  },
  sectionGenPlusGe: {
    it: "Gen+Sped",
    en: "Gen+GE",
  },
  sectionQi: {
    it: "IQ",
    en: "QI",
  },

  // ── Titoli di gruppo header tabella (Generale/Campi/Spedizioni) ──────
  // (novembre 2026: l'icona del gioco la mette TitoloGruppo in App.tsx; con Σ
  // "GEN + CAMPI" / "GEN + SPED." si compongono le forme brevi)
  groupGenerals: { it: "Generali", en: "Generals" },
  groupGbg: { it: "Campi", en: "GBG-Only" },
  groupGe: { it: "Spedizioni", en: "GE-Only" },
  groupGenShort: { it: "GEN", en: "GEN" },
  groupGbgShort: { it: "CAMPI", en: "GBG" },
  groupGeShort: { it: "SPED.", en: "GE" },
  groupIq: { it: "Incursioni", en: "Incursions" },
  groupProductions: { it: "Produzioni", en: "Productions" },

  // ── Colonne scalari IQ (Beni/Truppe/Azioni/CAP quantistici) ──────────
  iqCoinsBoost: {
    it: "Boost % monete IQ",
    en: "Quantum Coins Boost %",
  },
  iqMaterialsBoost: {
    it: "Boost % materiali IQ",
    en: "Quantum Supplies Boost %",
  },
  iqCoinsStart: {
    it: "Monete IQ iniziali aggiuntive",
    en: "Quantum Start Coins",
  },
  iqMaterialsStart: {
    it: "Materiali IQ iniziali aggiuntivi",
    en: "Quantum Start Supplies",
  },
  iqGoods: {
    it: "Beni IQ iniziali aggiuntivi",
    en: "Quantum Start Goods",
  },
  iqUnits: {
    it: "Truppe IQ iniziali aggiuntive",
    en: "Quantum Start Units",
  },
  iqActions: {
    it: "Azioni quantistiche aggiuntive",
    en: "Quantum Actions per Recharge Cycle",
  },
  iqCap: {
    it: "Capacità azioni quantistiche",
    en: "Quantum Actions Capacity",
  },

  // ── Colonne base tabella (Edificio/Eff/Size/Strada/Pop/Fel) ──────────
  selectAllTitle: {
    it: "Seleziona/deseleziona tutto",
    en: "Select/deselect all",
  },
  selectBuildingLabel: {
    it: (name: string) => `Seleziona ${name}`,
    en: (name: string) => `Select ${name}`,
  },
  minEffInputLabel: {
    it: "Efficienza minima",
    en: "Minimum efficiency",
  },
  colBuilding: {
    it: "Edificio",
    en: "Building",
  },
  colSize: {
    it: "Dimensione edificio",
    en: "Building size",
  },
  colRoad: {
    it: "Fabbisogno stradale",
    en: "Road requirement",
  },
  colPop: {
    it: "Popolazione fornita/sottratta",
    en: "Population provided/required",
  },
  colFel: {
    it: "Felicità fornita/sottratta",
    en: "Happiness provided/required",
  },
  buildingsVisualizedCount: {
    it: "Edifici visualizzati",
    en: "Buildings shown",
  },
  alliesVisualizedCount: {
    it: "Alleati visualizzati",
    en: "Allies shown",
  },

  // ── Badge/tooltip celle tabella edifici ───────────────────────────────
  unresolvedValuesTitle: {
    it: "I valori di questo edificio non sono disponibili",
    en: "This building's values are not available",
  },
  disconnectedFromRoadTitle: {
    it: "Edificio non connesso a strade",
    en: "Building not connected to roads",
  },
  disconnectedFromRoadBadge: {
    it: "NON CONNESSO A STRADE",
    en: "NO ROAD CONNECTION",
  },
  needlesslyConnectedTitle: {
    it: "Edificio connesso inutilmente a una strada",
    en: "Building needlessly connected to a road",
  },
  needlesslyConnectedBadge: {
    it: (n: number) => n > 1 ? `${n}x CONNESSI INUTILMENTE` : "CONNESSO INUTILMENTE",
    en: (n: number) => n > 1 ? `${n}x NEEDLESSLY CONNECTED` : "NEEDLESSLY CONNECTED",
  },
  /** Tooltip del badge slot alleato (⭐ militare / 🔬 scienza, vedi App.tsx
   *  getAllySlotIcon). "military"/"science" è il valore grezzo di
   *  allyType (M/S -> nome esteso), non serve una label pre-risolta: la
   *  frase è la stessa per le due lingue, cambia solo il tipo interpolato. */
  historicalAllySlotTitleMilitary: {
    it: "L'edificio può ospitare un Alleato Storico (militare)",
    en: "The building can host a Historical Ally (military)",
  },
  historicalAllySlotTitleScience: {
    it: "L'edificio può ospitare un Alleato Storico (scienza)",
    en: "The building can host a Historical Ally (science)",
  },
  gbMultSpedTitle: {
    it: "Bonus moltiplicativo (tier Oro, in giallo): moltiplica il totale della città per questa modalità, non è contato nell'efficienza",
    en: "Multiplicative bonus (Gold tier, in yellow): multiplies the city total for this mode, not counted in the efficiency",
  },
  gbMultIqTitle: {
    it: "Bonus moltiplicativo (tier Oro): moltiplica il totale della città nelle Incursioni, non è contato nell'efficienza",
    en: "Multiplicative bonus (Gold tier): multiplies the city total in Incursions, not counted in the efficiency",
  },
  gbMultTitle: {
    it: "Bonus del tier Oro che agiscono sul totale della città o sugli alleati: non sono contati nelle colonne né nell'efficienza.",
    en: "Gold tier bonuses acting on the city total or on allies: not counted in the columns or in the efficiency.",
  },
  gbMultLine: {
    it: (tipo: string, mod: string, v: number) => `• ${({ attack_boost: "Attacco esercito attaccante", attacker_defense_boost: "Difesa esercito attaccante", defender_attack_boost: "Attacco esercito in difesa", defense_boost: "Difesa esercito in difesa", military_boost: "Attacco e difesa esercito attaccante", fierce_resistance: "Attacco e difesa esercito in difesa", advanced_tactics: "Attacco e difesa di entrambi gli eserciti", goods_production_boost: "Produzione di beni", special_goods_production_boost: "Produzione di beni speciali", military_ally_boost: "Alleati militari", science_ally_boost: "Alleati scienza" } as Record<string, string>)[tipo] ?? tipo}${tipo.endsWith("_ally_boost") ? `: +${v} livelli a tutti gli alleati di questo tipo (un alleato al 100 vale come al ${100 + v})` : ` (${({ all: "ovunque", battleground: "Campi di battaglia", guild_expedition: "Spedizioni", guild_raids: "Incursioni quantiche" } as Record<string, string>)[mod] ?? mod}): +${v}%`}`,
    en: (tipo: string, mod: string, v: number) => `• ${({ attack_boost: "Attacking army attack", attacker_defense_boost: "Attacking army defense", defender_attack_boost: "Defending army attack", defense_boost: "Defending army defense", military_boost: "Attacking army attack and defense", fierce_resistance: "Defending army attack and defense", advanced_tactics: "Attack and defense of both armies", goods_production_boost: "Goods production", special_goods_production_boost: "Special goods production", military_ally_boost: "Military allies", science_ally_boost: "Science allies" } as Record<string, string>)[tipo] ?? tipo}${tipo.endsWith("_ally_boost") ? `: +${v} levels to every ally of this type (an ally at level 100 counts as level ${100 + v})` : ` (${({ all: "everywhere", battleground: "Battlegrounds", guild_expedition: "Expeditions", guild_raids: "Quantum Incursions" } as Record<string, string>)[mod] ?? mod}): +${v}%`}`,
  },
  setBuildingTitle: {
    it: (nome: string) => `Fa parte di un set: ${nome}.\nI bonus in tabella sono quelli massimi: si ottengono solo con gli altri edifici del set accanto.`,
    en: (name: string) => `Part of a set: ${name}.\nThe bonuses in the table are the maximum ones: you only get them with the other set buildings next to it.`,
  },
  wonInGbgTitle: {
    it: "L'edificio si vince nei Campi",
    en: "The building is won in GBG",
  },
  wonInQiTitle: {
    it: "L'edificio si vince nelle IQ",
    en: "The building is won in QI",
  },

  // ── Nomi insediamenti (tooltip icona, tab Città/Inventario) ───────────
  settlementVikings: {
    it: "Insediamento Vichinghi",
    en: "Vikings Settlement",
  },
  settlementJapan: {
    it: "Insediamento Giappone",
    en: "Japan Settlement",
  },
  settlementEgyptians: {
    it: "Insediamento Egizi",
    en: "Egypt Settlement",
  },
  settlementAztecs: {
    it: "Insediamento Aztechi",
    en: "Aztecs Settlement",
  },
  settlementMughals: {
    it: "Insediamento Mughal",
    en: "Mughals Settlement",
  },
  settlementPolynesia: {
    it: "Insediamento Polinesia",
    en: "Polynesia Settlement",
  },
  settlementPirates: {
    it: "Insediamento Pirati",
    en: "Pirates Settlement",
  },

  // ── Badge/tooltip celle tabella alleati ───────────────────────────────
  fragmentsCountTitle: {
    it: (n: number) => `${n} frammenti`,
    en: (n: number) => `${n} fragments`,
  },
  fragmentsBadge: {
    it: (n: number) => `${n} FRAMMENTI`,
    en: (n: number) => `${n} FRAGMENTS`,
  },
  allyPlacedTitle: {
    it: "Posizionato in città",
    en: "Placed in the city",
  },
  allyNotPlacedTitle: {
    it: "Non posizionato in città",
    en: "Not placed in the city",
  },
  allyNotPlacedBadge: {
    it: "NON POSIZIONATO",
    en: "NOT PLACED",
  },
  allyHasUnplacedCopyTitle: {
    it: "Hai una copia non posizionata in città",
    en: "You have an unplaced copy in your city",
  },
  colAlly: {
    it: "Alleato",
    en: "Ally",
  },

  // ── Barra "Calcola efficienza a livello" (tab Alleati) ────────────────
  calcEfficiencyAtLevel: {
    it: "Efficienza calcolata a livello 100",
    en: "Efficiency calculated at level 100",
  },
  importAlliesFirstTitle: {
    it: "Importa prima i tuoi alleati",
    en: "Import your allies first",
  },
  showFullDatabaseTitle: {
    it: "Mostra tutto il database",
    en: "Show the full database",
  },
  showOnlyOwnedTitle: {
    it: "Mostra solo gli alleati posseduti",
    en: "Show only owned allies",
  },
  onlyOwnedLabel: {
    it: "Solo posseduti",
    en: "Only owned",
  },

  // ── Modale "Edifici aggiornabili/ascendibili" (breakdown kit) ────────
  inventoryRequiredTitle: {
    it: "Inventario richiesto",
    en: "Inventory required",
  },
  inventoryRequiredBody: {
    it: "Per calcolare queste tabelle serve anche l'inventario importato nella tab Inventario.",
    en: "To calculate these tables, you also need inventory data imported in the Inventory tab.",
  },
  noUpgradableFound: {
    it: "Nessun edificio aggiornabile o ascendibile individuato con i dati attuali.",
    en: "No upgradable or ascendable buildings found with the current data.",
  },
  upgradableBuildingsTitle: {
    it: "Edifici aggiornabili",
    en: "Upgradable buildings",
  },
  ascendableBuildingsTitle: {
    it: "Edifici ascendibili",
    en: "Ascendable buildings",
  },
  colInCity: {
    it: "In città",
    en: "In City",
  },
  colCurrentLevel: {
    it: "Liv. attuale",
    en: "Curr lvl",
  },
  colMaxLevel: {
    it: "Liv. max",
    en: "Max lvl",
  },
  colAvailableKits: {
    it: "Kit disponibili (selezione / aggiornamento)",
    en: "Available kits (selection / upgrade)",
  },

  // ── Pannello PROD + STAT (riepilogo produzioni/statistiche tab Città) ─
  prodColumnLabel: {
    it: "Produzione",
    en: "Production",
  },
  prodColInStock: {
    it: "in inv.",
    en: "in inv.",
  },
  prodColFragmentsPerDay: {
    it: "framm/g",
    en: "frag/d",
  },
  prodColKitsPerMonth: {
    it: "kit/mese",
    en: "kit/mo",
  },
  prodColKitsPerYear: {
    it: "kit/anno",
    en: "kit/yr",
  },
  prodFragmentsPanel: { it: "Produzione frammenti", en: "Fragment production" },
  prodFpGoodsPanel: { it: "Produzione Punti Forge e beni", en: "Forge Points and goods production" },
  prodGoodsTotal: { it: "Totale beni", en: "Total goods" },
  prodDisconnected: { it: "(scollegato)", en: "(disconnected)" },
  prodDisconnectedTitle: {
    it: (v: string) => `Scollegato dalla strada: non produce. Collegato darebbe ${v}`,
    en: (v: string) => `Disconnected from the road: it doesn't produce. Connected it would give ${v}`,
  },
  prodGoodsScienceAllies: { it: "Alleati scienza", en: "Science allies" },
  prodCastle: { it: (n: number) => `Castello (liv. ${n})`, en: (n: number) => `Castle (lv. ${n})` },
  prodGoodsDetailTitle: { it: "Clic: dettaglio per edificio", en: "Click: detail by building" },
  prodGoodsBoostTitle: {
    it: (p: number) => `Con il bonus produzione beni della città: +${p}%`,
    en: (p: number) => `With the city's goods production bonus: +${p}%`,
  },
  dailyQuantityLabel: {
    it: "Quantità giornaliera",
    en: "Daily quantity",
  },

  // ── Pannello efficienza strade (tab Città) ──────────────────────────
  roadEfficiencyTitle: {
    it: "Efficienza strade",
    en: "Road efficiency",
  },
  roadEfficiencyFormula: {
    it: "Efficienza = Fabbisogno Stradale Edifici Collegati ÷ Area Totale delle Strade × 100",
    en: "Efficiency = Connected Buildings Road Requirement ÷ Total Road Area × 100",
  },
  roadEfficiencyConnectedArea: {
    it: "Fabbisogno stradale edifici collegati",
    en: "Connected buildings road requirement",
  },
  roadEfficiencyRoadArea: {
    it: "Area totale delle strade",
    en: "Total road area",
  },
  roadEfficiencyResult: {
    it: "Efficienza strade",
    en: "Road efficiency",
  },
  roadEfficiencyDisconnectedWarning: {
    it: "In città ci sono edifici scollegati dalla strada.\nSe venissero collegati, senza costruire altre strade, l'efficienza cambierebbe:",
    en: "There are buildings disconnected from the road network.\nIf they were connected, without building any more roads, efficiency would change to:",
  },
  roadEfficiencyDisconnectedArea: {
    it: "Fabbisogno stradale edifici scollegati (potenziale)",
    en: "Disconnected buildings road requirement (potential)",
  },
  roadEfficiencyHypothetical: {
    it: "Efficienza se tutti collegati",
    en: "Efficiency if all connected",
  },
  statRowGlobal: {
    it: "Globale",
    en: "Global",
  },
  statColLabel: {
    it: "Statistica",
    en: "Statistic",
  },
  statColFromBuildings: {
    it: "da edifici",
    en: "from buildings",
  },
  statColFromGB: {
    it: "da GE",
    en: "from GB",
  },
  statColFromAllies: {
    it: "da alleati",
    en: "from allies",
  },
  statColTotal: {
    it: "totale",
    en: "total",
  },
  gbContribCellTitle: {
    it: (p: number, n: number) => `Nella tua città questo +${p}% vale +${n.toLocaleString("it-IT")} (sul totale della statistica): contato nell'efficienza.`,
    en: (p: number, n: number) => `In your city this +${p}% is worth +${n.toLocaleString("en-US")} (on the stat total): counted in efficiency.`,
  },
  gbBonusCellTitle: {
    it: (p: number) => `Con i bonus moltiplicativi dei GE: +${p}%`,
    en: (p: number) => `With the multiplicative GB bonuses: +${p}%`,
  },
  statColGbBonus: {
    it: "bonus GE",
    en: "GB bonus",
  },
  statColGbBonusTitle: {
    it: "Bonus moltiplicativi dei Grandi Edifici (tier Oro e Sifone): percentuale applicata al totale. Per Campi e Spedizioni si sommano anche quelli globali.",
    en: "Multiplicative Great Building bonuses (Gold tier and Siphon): percentage applied to the total. For Battlegrounds and Expeditions the global ones are added too.",
  },
  statGbBonusCellTitle: {
    it: (a: number, d: number) => `Attacco +${a}%, difesa +${d}% sul totale con la Globale`,
    en: (a: number, d: number) => `Attack +${a}%, defense +${d}% on the total with Global`,
  },
  statColTotalWithBonus: {
    it: "in battaglia",
    en: "in battle",
  },
  statColTotalWithBonusTitle: {
    it: "Il valore finale della modalità, come nel gioco: totale della riga più la Globale (Campi e Spedizioni) più il bonus dei GE",
    en: "The final value for the mode, as in the game: row total plus Global (Battlegrounds and Expeditions) plus the GB bonus",
  },
  statColTotalTitle: {
    it: "Somma delle colonne a sinistra: solo i valori di questa modalità, senza la Globale",
    en: "Sum of the columns on the left: only this mode's values, without Global",
  },
  statColCastle: { it: (n: number) => `castello (liv. ${n})`, en: (n: number) => `castle (lv. ${n})` },
  statColCastleTitle: {
    it: "Bonus permanente del Castello per il tuo livello: attacco e difesa dell'esercito attaccante (righe rosse) e difensore (righe blu). Entra nel totale, quindi anche lui viene moltiplicato dai bonus dei GE; non vale nelle Incursioni quantiche",
    en: "Permanent Castle bonus for your level: attack and defense of the attacking army (red rows) and defending army (blue rows). It is part of the total, so the GB multipliers apply to it too; it doesn't apply in Quantum Incursions",
  },
  statTotalsFootnote: {
    it: "*Nei totali non sono considerati i bonus temporanei",
    en: "*Temporary bonuses are not included in the totals",
  },

  // ── Pannelli Debug (tab Città e Inventario) ──────────────────────────
  debugMatchedBuildings: {
    it: "Edifici matchati",
    en: "Matched buildings",
  },
  debugGreatBuildings: {
    it: "Grandi Edifici",
    en: "Great Buildings",
  },
  debugFuoriCitta: { it: "Fuori dalla città", en: "Outside the city" },
  debugFuoriCittaTitle: {
    it: "Edifici del pacchetto scartati perché non stanno nelle espansioni della città: sono di un'altra mappa (per esempio la colonia della Scoperta Stellare), che FoE Helper mescola alla città finché il gioco non si ricarica",
    en: "Buildings in the package left out because they are not inside the city expansions: they belong to another map (for example the Stellar Discovery colony), which FoE Helper mixes into the city until the game is reloaded",
  },
  debugUnmatchedBuildings: {
    it: "Edifici senza match",
    en: "Unmatched buildings",
  },
  debugUnmatchedBuildingsTitle: {
    it: "Edifici sconosciuti: non sono né nel catalogo né tra gli edifici fuori catalogo (di solito edifici appena usciti, non ancora aggiunti)",
    en: "Unknown buildings: neither in the catalog nor among the off-catalog buildings (usually brand-new buildings not added yet)",
  },
  debugExtraBuildings: {
    it: "Fuori catalogo",
    en: "Off catalog",
  },
  debugExtraBuildingsTitle: {
    it: "Edifici riconosciuti ma non presenti nel catalogo degli edifici (militari, fabbriche di beni, alcuni premi come la Tana dei furfanti): il tool ne conosce dimensioni e strada, non le statistiche",
    en: "Buildings recognised but not in the building catalog (military, goods factories, some prizes like the Rogue Den): the tool knows their size and road, not their stats",
  },
  debugSelectionKits: {
    it: "Kit di selezione",
    en: "Selection kits",
  },
  debugUpgradeKits: {
    it: "Kit di aggiornamento",
    en: "Upgrade kits",
  },
  tierPlatinum: {
    it: "Platino",
    en: "Platinum",
  },
  tierGold: {
    it: "Oro",
    en: "Gold",
  },
  tierSilver: {
    it: "Argento",
    en: "Silver",
  },
  tierNormal: {
    it: "Base",
    en: "Base",
  },
  onlyReadyBuildings: {
    it: "Solo edifici pronti",
    en: "Only ready buildings",
  },
  onlyReadyBuildingsTitle: {
    it: "Edifici già presenti in inventario, da piazzare subito (gli altri si fanno con i kit)",
    en: "Buildings already in inventory, ready to place (the others are made with kits)",
  },

  // ── Mappa città (CityMapView.tsx) ────────────────────────────────────
  mapViewTitle: {
    it: "Vista Mappa",
    en: "Map View",
  },
  mapViewVertical: {
    it: "Verticale",
    en: "Vertical",
  },
  mapViewIsometric: {
    it: "Isometrica",
    en: "Isometric",
  },
  zoomOutTitle: {
    it: "Riduci zoom",
    en: "Zoom out",
  },
  zoomResetTitle: { it: "Azzera zoom e posizione", en: "Reset zoom and position" },
  zoomInTitle: {
    it: "Aumenta zoom",
    en: "Zoom in",
  },
  // Prima il testo consigliava "Prova l'export SVG": il pulsante SVG è stato
  // rimosso l'11 agosto 2026 (restano PNG e JSON). Il caso "profilo senza aree
  // sbloccate salvate", che si risolve solo reimportando, ha un messaggio suo.
  exportPngFailedAlert: {
    it: "Impossibile esportare la mappa in PNG (dettagli nella console del browser).",
    en: "Unable to export the map as PNG (details in the browser console).",
  },
  exportPngNeedsReimportAlert: {
    it: "Per esportare la mappa in PNG reimporta la città con la bacchetta magica: questo profilo è stato salvato prima che il tool memorizzasse le espansioni sbloccate.",
    en: "To export the map as PNG, re-import your city with the magic wand: this profile was saved before the tool stored the unlocked expansions.",
  },
  mapLegendTitle: {
    it: "Legenda Mappa",
    en: "Map Legend",
  },
  legendTownHall: {
    it: "Municipio",
    en: "Town Hall",
  },
  legendGreatBuildings: {
    it: "Grandi Edifici",
    en: "Great Buildings",
  },
  legendMilitaryBuildings: {
    it: "Edifici militari",
    en: "Military buildings",
  },
  legendMilitary2Buildings: {
    it: "Edifici militari a 2 corsie",
    en: "2-lane military buildings",
  },
  legendRoadRequired: {
    it: "Richiede strada",
    en: "Requires road",
  },
  legendRoad2Required: {
    it: "Richiede strada a 2 corsie",
    en: "Requires 2-lane road",
  },
  legendNoRoadRequired: {
    it: "Non richiede strada",
    en: "Doesn't require road",
  },
  legendNeedlesslyConnected: {
    it: "Connessi inutilmente",
    en: "Needlessly connected",
  },
  legendInactive: {
    it: "Inattivi",
    en: "Inactive",
  },
  legendStreets: {
    it: "Strade",
    en: "Streets",
  },
  legendFreeSpace: {
    it: "Spazio libero",
    en: "Free space",
  },
  legendUnavailableSpace: {
    it: "Spazio non disponibile",
    en: "Unavailable space",
  },

  // ── Tooltip "Frammenti / Kit prodotti da" ─────────────────────────────
  // Niente emoji 🧩 nel testo: il chiamante antepone iconFragment (icona
  // ufficiale Inno) come <img>, coerente col badge in tabella.
  fragmentsProducedByTitle: {
    it: "Frammenti prodotti da:",
    en: "Fragments produced by:",
  },
  inCityBadge: {
    it: "CITTÀ",
    en: "CITY",
  },

  // ── Riga filtri tab Città (era, debug, download, mappa, vecchi, GB) ──
  profileEraTitle: {
    it: (era: string) => `Tutti i dati del profilo visualizzato corrispondono all'era: ${era}`,
    en: (era: string) => `All data for the displayed profile corresponds to the age: ${era}`,
  },
  showOnlyOldBuildingsTitle: {
    it: "Mostra solo edifici di ere precedenti",
    en: "Show only buildings from previous ages",
  },
  outdatedSummaryTitle: {
    it: "SE AGGIORNI TUTTI GLI EDIFICI VECCHI",
    en: "IF YOU UPGRADE ALL OLD BUILDINGS",
  },
  outdatedSummaryFallbackTitle: {
    it: "SE AGGIORNI TUTTI GLI EDIFICI IN CITTÀ",
    en: "IF YOU UPGRADE ALL BUILDINGS IN YOUR CITY",
  },
  outdatedSummaryCount: {
    it: (copies: number) => `(${copies} IN TOTALE)`,
    en: (copies: number) => `(${copies} IN TOTAL)`,
  },
  outdatedSummaryToCurrentEra: {
    it: "ALL'ERA CORRENTE:",
    en: "TO THE CURRENT AGE:",
  },
  outdatedSummaryToMaxEra: {
    it: "ALL'ERA MASSIMA:",
    en: "TO THE LATEST AGE:",
  },
  outdatedSummaryButtonTitle: {
    it: "Riepilogo: cosa cambia aggiornando tutti gli edifici vecchi (era attuale ed era massima)",
    en: "Summary: what changes if you upgrade all old buildings (current age and latest age)",
  },
  outdatedSummaryEmpty: {
    it: "Tutti gli edifici della città sono già aggiornati all'era corrente.",
    en: "All buildings in the city are already up to date with the current age.",
  },
  outdatedSummaryAlreadyAtMax: {
    it: "Sei già all'ultima era gestita: nessun confronto aggiuntivo.",
    en: "You're already at the latest supported age: no extra comparison.",
  },
  outdatedSummaryUnchangedTitle: {
    it: "Statistiche invariate",
    en: "Unchanged stats",
  },
  upgradableBuildingsButton: {
    it: "EDIFICI AGGIORNABILI",
    en: "UPGRADABLE BUILDINGS",
  },
  showQiUsefulTitle: {
    it: "Nascondi edifici utili per le IQ",
    en: "Hide buildings useful for QI",
  },
  hideQiUsefulTitle: {
    it: "Mostra edifici utili per le IQ",
    en: "Show buildings useful for QI",
  },
  hideHistoricalAllyBuildingsTitle: {
    it: "Nascondi edifici che possono ospitare Alleati Storici",
    en: "Hide buildings with room for Historical Allies",
  },
  showHistoricalAllyBuildingsTitle: {
    it: "Mostra edifici che possono ospitare Alleati Storici",
    en: "Show buildings with room for Historical Allies",
  },
  hideMassAidBuildingsTitle: {
    it: "Nascondi edifici che producono frammenti di Auto-aiuto di massa",
    en: "Hide buildings that produce Mass Self-Aid fragments",
  },
  showMassAidBuildingsTitle: {
    it: "Mostra edifici che producono frammenti di Auto-aiuto di massa",
    en: "Show buildings that produce Mass Self-Aid fragments",
  },
  hideStoreBuildingBuildingsTitle: {
    it: "Nascondi edifici che producono frammenti di Immagazzina edificio",
    en: "Hide buildings that produce Store Building fragments",
  },
  showStoreBuildingBuildingsTitle: {
    it: "Mostra edifici che producono frammenti di Immagazzina edificio",
    en: "Show buildings that produce Store Building fragments",
  },
  hideGreatBuildingsTitle: {
    it: "Nascondi Grandi Edifici",
    en: "Hide Great Buildings",
  },
  showGreatBuildingsTitle: {
    it: "Mostra Grandi Edifici",
    en: "Show Great Buildings",
  },
  /** Tooltip del badge 🔒 (noRush(b), derivato da b.flags): testo ufficiale
   *  mostrato dal gioco stesso sull'edificio ("Instant production finish
   *  disabled"), non una parafrasi nostra. */
  noRushBadgeTitle: {
    it: "Completa istantaneamente produzione disabilitato",
    en: "Instant production finish disabled",
  },
  /** Tooltip del badge ciano (isEraMutable(b), derivato da b.flags bit 2):
   *  l'edificio si aggiorna automaticamente all'era corrente della città,
   *  senza bisogno di un kit di aggiornamento manuale. */
  eraMutableBadgeTitle: {
    it: "Era automatica: prende da solo l'era della tua città. Non si può portare a un'era precedente con il Kit Invecchiatore o il Kit di Inversione",
    en: "Auto age: it takes your city's age by itself. It can't be taken back to a previous age with the One Down Kit or the Reversion Kit",
  },
  daySuffix: {
    it: "g",
    en: "d",
  },
  viewOnWikiTitle: {
    it: (name: string, lang: string) => `Vedi ${name} su FoE Wiki (${lang})`,
    en: (name: string, lang: string) => `View ${name} on FoE Wiki (${lang})`,
  },
  // Placeholder nel popup immagine (👁️/? in cella nome) quando manca
  // l'hash: alcuni livelli intermedi di set a gradazione riusano lo sprite
  // di un livello precedente e non hanno un hash proprio nel CSV.
  noImageAvailable: {
    it: "Nessuna immagine disponibile",
    en: "No image available",
  },
  ownedAlliesCount: {
    it: "Alleati posseduti",
    en: "Owned allies",
  },
  // Niente emoji 🧩: il chiamante antepone iconFragment come <img>.
  fragmentsProducedTitle: {
    it: "Produce frammenti di:",
    en: "Produces fragments of:",
  },
  daFrammentiTitle: { it: "Si ottiene con i frammenti di", en: "Made from the fragments of" },
  daFrammentiRichiesti: { it: (n: number) => `${n} frammenti`, en: (n: number) => `${n} fragments` },
  daFrammentiEdificio: { it: (nome: string) => `Frammenti di ${nome}`, en: (nome: string) => `${nome} fragments` },
  daFrammentiScelta: { it: "a scelta fra:", en: "choice of:" },
  daFrammentiColProd: { it: "Edificio che produce i frammenti", en: "Building producing the fragments" },
  daFrammentiColGiorno: { it: "Framm/g", en: "Frag/d" },
  daFrammentiColCitta: { it: "Città", en: "City" },
  daFrammentiColInv: { it: "Invent.", en: "Invent." },
  daFrammentiColGiorni: { it: "Giorni x kit", en: "Days x kit" },
  // (kit: true = kit di selezione, false = frammenti dell'edificio stesso)
  daFrammentiCitta: {
    it: (f: number, g: number, kit: boolean) => `Con i tuoi edifici in città: ${f} ${f === 1 ? "frammento" : "frammenti"} al giorno → ${kit ? "un kit" : "un edificio"} ogni ${g} ${g === 1 ? "giorno" : "giorni"}.`,
    en: (f: number, g: number, kit: boolean) => `With your city buildings: ${f} ${f === 1 ? "fragment" : "fragments"} a day → ${kit ? "a kit" : "a building"} every ${g} ${g === 1 ? "day" : "days"}.`,
  },
  daFrammentiConInv: {
    it: (f: number, g: number, kit: boolean) => `Mettendo in città anche quelli in inventario: ${f} al giorno → ${kit ? "un kit" : "un edificio"} ogni ${g} ${g === 1 ? "giorno" : "giorni"}.`,
    en: (f: number, g: number, kit: boolean) => `Also placing the ones in your inventory: ${f} a day → ${kit ? "a kit" : "a building"} every ${g} ${g === 1 ? "day" : "days"}.`,
  },
  daFrammentiNessuno: { it: "Non hai edifici che producono questi frammenti.", en: "You have no buildings producing these fragments." },
  daFrammentiNota: {
    it: "Frammenti con gli edifici motivati; esclusi i forzieri a caso. In città contano solo gli edifici collegati alla strada.",
    en: "Fragments with motivated buildings; random chests excluded. In the city only buildings connected to a road count.",
  },
  r2FromFragments: { it: "Da frammenti", en: "From fragments" },
  r2FromFragmentsTitle: { it: "Edifici che si possono fabbricare con i frammenti prodotti da altri edifici", en: "Buildings you can make from fragments produced by other buildings" },
  selectionKitOptionsTitle: {
    it: "Opzioni del kit di selezione:",
    en: "Selection kit options:",
  },
  requiredKits: {
    it: "Kit necessari:",
    en: "Required kits:",
  },
  upgradableBadge: {
    it: "AGG.",
    en: "UPG.",
  },

  // ── Modale "Efficienza e Pesi" ────────────────────────────────────────
  // Solo edifici: il campo min EFF esiste nella tabella edifici (tab Info, Città,
  // Inventario), non nelle tabelle Alleati (prima il testo diceva "edifici o alleati").

  // ── Modale "Profili e Bacchetta Magica" ───────────────────────────────

  // ── Contatore "Alleati posseduti" (riga header tabella alleati) ──────
  alliesPlacedInCity: {
    it: "posizionati in città,",
    en: "placed in the city,",
  },
  alliesInInventory: {
    it: "in inventario e",
    en: "in inventory and",
  },
  alliesFragmented: {
    it: "frammentati)",
    en: "fragmented)",
  },
  allyLevelTitle: {
    it: "Livello alleato",
    en: "Ally level",
  },

  // ── Tooltip "edificio vecchio" (confronto era-su-era) ────────────────
  oldBuildingSingular: {
    it: "edificio vecchio",
    en: "old building",
  },
  oldBuildingPlural: {
    it: "edifici vecchi",
    en: "old buildings",
  },
  upgradeToEraTitle: {
    it: (era: string) => `✨ Se aggiorni a ${era}:`,
    en: (era: string) => `✨ If you upgrade to ${era}:`,
  },
  copySingular: {
    it: "copia",
    en: "copy",
  },
  copyPlural: {
    it: "copie",
    en: "copies",
  },
  fromEraWord: {
    it: "da",
    en: "from",
  },
  eraDiffSingular: {
    it: "-1 era",
    en: "-1 era",
  },
  eraDiffPlural: {
    it: (n: number) => `-${n} ere`,
    en: (n: number) => `-${n} eras`,
  },
  noProductionChanges: {
    it: "Nessuna variazione nelle produzioni.",
    en: "No production changes.",
  },
  goodsEraChangeNote: {
    it: (currentEra: string, oldEra: string) => `📦 I Beni prodotti saranno di ${currentEra} invece che di ${oldEra}.`,
    en: (currentEra: string, oldEra: string) => `📦 Goods produced will be from ${currentEra} instead of ${oldEra}.`,
  },
  upgradeKitsAvailable: {
    it: "Kit per aggiornare:",
    en: "Kits to upgrade:",
  },
  inInventoryCount: {
    it: (n: number) => `${n} in inventario`,
    en: (n: number) => `${n} in inventory`,
  },
  upgradableLabel: {
    it: "Aggiornabile",
    en: "Upgradable",
  },
  upgradeTargetLabel: {
    it: "Target:",
    en: "Target:",
  },
  upgradeBody: {
    it: "Puoi aggiornarlo con i kit di aggiornamento che hai in inventario.",
    en: "You can upgrade it with the upgrade kits you have in your inventory.",
  },
  upgradeAutoEraNote: {
    it: "passa automaticamente all'era attuale",
    en: "automatically moves to the current era",
  },

  // ── Secondo tooltip "Aggiornabile a:" (kit selection, edifici città) ─
  upgradableToLabel: {
    it: "Aggiornabile a:",
    en: "Upgradable to:",
  },
  kitsInInventoryLabel: {
    it: "Kit in inventario:",
    en: "Kits in inventory:",
  },

  // ── DIFF_FIELDS: etichette compatte del confronto era-su-era ─────────
  diffPopulation: {
    it: "Popolazione",
    en: "Population",
  },
  diffHappiness: {
    it: "Felicità",
    en: "Happiness",
  },
  diffGenAtkAtk: {
    it: "Att. attaccante",
    en: "Atk attacker",
  },
  diffGenDefAtk: {
    it: "Dif. attaccante",
    en: "Def attacker",
  },
  diffGenAtkDef: {
    it: "Att. difensore",
    en: "Atk defender",
  },
  diffGenDefDef: {
    it: "Dif. difensore",
    en: "Def defender",
  },
  diffGbgAtkAtk: {
    it: "Campi att. att.",
    en: "GBG atk atk.",
  },
  diffGbgDefAtk: {
    it: "Campi dif. att.",
    en: "GBG def atk.",
  },
  diffGbgAtkDef: {
    it: "Campi att. dif.",
    en: "GBG atk def.",
  },
  diffGbgDefDef: {
    it: "Campi dif. dif.",
    en: "GBG def def.",
  },
  diffGeAtkAtk: {
    it: "Sped. att. att.",
    en: "GE atk atk.",
  },
  diffGeDefAtk: {
    it: "Sped. dif. att.",
    en: "GE def atk.",
  },
  diffGeAtkDef: {
    it: "Sped. att. dif.",
    en: "GE atk def.",
  },
  diffGeDefDef: {
    it: "Sped. dif. dif.",
    en: "GE def def.",
  },
  diffIqAtkAtk: {
    it: "IQ att. att.",
    en: "QI atk atk.",
  },
  diffIqDefAtk: {
    it: "IQ dif. att.",
    en: "QI def atk.",
  },
  diffIqAtkDef: {
    it: "IQ att. dif.",
    en: "QI atk def.",
  },
  diffIqDefDef: {
    it: "IQ dif. dif.",
    en: "QI def def.",
  },
  diffIqCoinsBoost: {
    it: "IQ Monete %",
    en: "QI Coins %",
  },
  diffIqMaterialsBoost: {
    it: "IQ Materiali %",
    en: "QI Supplies %",
  },
  diffIqCoins: {
    it: "IQ Monete",
    en: "QI Coins",
  },
  diffIqMaterials: {
    it: "IQ Materiali",
    en: "QI Supplies",
  },
  diffIqGoods: {
    it: "IQ Beni",
    en: "QI Goods",
  },
  diffIqUnits: {
    it: "IQ Truppe",
    en: "QI Units",
  },
  diffIqActions: {
    it: "IQ Azioni",
    en: "QI Actions",
  },
  diffIqCapacity: {
    it: "IQ Capacità",
    en: "QI Capacity",
  },
  diffCoins: {
    it: "Monete",
    en: "Coins",
  },
  diffMaterials: {
    it: "Materiali",
    en: "Supplies",
  },
  diffMedals: {
    it: "Medaglie",
    en: "Medals",
  },
  diffForgePoints: {
    it: "Punti Forge",
    en: "Forge Points",
  },
  diffForgePointsBoost: {
    it: "Boost PF",
    en: "FP Boost",
  },
  diffRogues: {
    it: "Furfanti",
    en: "Rogues",
  },
  diffUnits: {
    it: "Truppe",
    en: "Units",
  },
  diffUnitsNextEra: {
    it: "Truppe era succ.",
    en: "Next era units",
  },
  diffGoods: {
    it: "Beni",
    en: "Goods",
  },
  diffGoodsPreviousEra: {
    it: "Beni era prec.",
    en: "Prev. era goods",
  },
  diffGoodsNextEra: {
    it: "Beni era succ.",
    en: "Next era goods",
  },
  diffGoodsSpecial: {
    it: "Beni Speciali",
    en: "Special Goods",
  },
  diffGoodsSpecialBoost: {
    it: "Beni Speciali Boost",
    en: "Special Goods Boost",
  },
  diffGoodsBoost: {
    it: "Boost Beni",
    en: "Goods Boost",
  },
  diffTreasuryGoods: {
    it: "Beni tesoreria",
    en: "Treasury Goods",
  },
  diffBlueprints: {
    it: "Progetti",
    en: "Blueprints",
  },
  diffMassAid: {
    it: "Aiuto di massa",
    en: "Mass Self-Aid",
  },
  diffOneUpKit: {
    it: "Kit modernizz.",
    en: "One Up Kit",
  },
  diffRenovationKit: {
    it: "Kit rinnovo",
    en: "Renovation Kit",
  },
  diffStoreBuilding: {
    it: "Immagazzina",
    en: "Store",
  },

  // ── Alert (bacchetta magica, export) ──────────────────────────────────
  clipboardEmptyAlert: {
    it: "Dati non validi: per importare la città consulta la Guida alla Bacchetta magica.",
    en: "Invalid data: to import your city, see the Magic Wand Guide.",
  },
  clipboardNotJsonScript: {
    it: "Dati non validi: negli appunti c'è il codice del bookmarklet, non i dati della città. Il bookmarklet va CLICCATO dalla barra dei preferiti mentre sei nel gioco, non copiato. Se lo hai creato incollando il codice a mano, ricrealo trascinando nei preferiti la bacchetta verde in alto a sinistra.",
    en: "Invalid data: the clipboard contains the bookmarklet code, not the city data. The bookmarklet must be CLICKED from the bookmarks bar while you are in the game, not copied. If you created it by pasting the code by hand, recreate it by dragging the green magic wand (top left) to your bookmarks bar.",
  },
  clipboardNotJsonTruncated: {
    it: (n: number) => `Dati non validi: negli appunti ci sono i dati del bookmarklet, ma incompleti o rovinati (${n.toLocaleString("it-IT")} caratteri). Chiudi il browser, riapri sia il gioco sia il tool e importa di nuovo la città (bookmarklet nel gioco, poi subito la bacchetta magica).`,
    en: (n: number) => `Invalid data: the clipboard contains the bookmarklet data, but incomplete or damaged (${n.toLocaleString("en-US")} characters). Close the browser, reopen both the game and the tool and import the city again (bookmarklet in the game, then the magic wand right away).`,
  },
  clipboardNotJsonUrl: {
    it: "Dati non validi: negli appunti c'è un indirizzo web, non i dati della città: il bookmarklet non ha copiato niente. Vai sulla pagina del gioco (con FoE Helper o Forge Hammer attivo), clicca il bookmarklet dalla barra dei preferiti e poi subito la bacchetta magica.",
    en: "Invalid data: the clipboard contains a web address, not the city data: the bookmarklet did not copy anything. Go to the game page (with FoE Helper or Forge Hammer active), click the bookmarklet from the bookmarks bar and then the magic wand right away.",
  },
  clipboardNotJsonOther: {
    it: (n: number) => `Dati non validi: negli appunti c'è un altro testo (${n.toLocaleString("it-IT")} caratteri), non i dati di gioco. Per importare la città consulta la Guida alla Bacchetta magica.`,
    en: (n: number) => `Invalid data: the clipboard contains some other text (${n.toLocaleString("en-US")} characters), not the game data. To import your city, see the Magic Wand Guide.`,
  },
  clipboardPermissionDeniedAlert: {
    it: "Import fallito: il browser ha negato a questo sito il permesso di leggere gli appunti. Alcuni browser (es. Vivaldi, Brave) lo bloccano di default. Prova a: 1) ricaricare la pagina e riprovare; 2) controllare le autorizzazioni del sito nelle impostazioni del browser (di solito in Impostazioni > Privacy/Sicurezza > Autorizzazioni sito, voce \"Appunti\") e abilitare manualmente l'accesso per foe-optimizer.com; 3) ricaricare e riprovare.",
    en: "Import failed: your browser denied this site permission to read the clipboard. Some browsers (e.g. Vivaldi, Brave) block it by default. Try: 1) reloading the page and trying again; 2) checking the site's permissions in your browser settings (usually under Settings > Privacy/Security > Site permissions, \"Clipboard\") and manually allowing access for foe-optimizer.com; 3) reload and retry.",
  },
  clipboardReadErrorAlert: {
    it: "Dati non validi: impossibile leggere la clipboard.",
    en: "Invalid data: unable to read the clipboard.",
  },
  bookmarkletInvalidFormat: {
    it: "Dati non validi: formato non riconosciuto.",
    en: "Invalid data: unrecognized format.",
  },
  bookmarkletMissingFields: {
    it: (fields: string) => `Dati non validi: mancano i campi ${fields}.`,
    en: (fields: string) => `Invalid data: missing fields ${fields}.`,
  },
  bookmarkletNoBuildings: {
    it: (helper: string) => `${helper} non ha ancora i dati della città: negli appunti non c'è nessun edificio (manca anche il municipio). La città non è stata creata né aggiornata.\n\nRicarica il gioco, apri di nuovo la città (o visita di nuovo il giocatore) e riprova con la bacchetta.`,
    en: (helper: string) => `${helper} doesn't have the city data yet: the clipboard contains no buildings (not even the town hall). The city was not created or updated.\n\nReload the game, open the city again (or visit the player again) and try the wand again.`,
  },
  importErrorAlert: {
    it: (detail: string) => `Errore durante l'importazione dei dati: non è cambiato nulla.\n\nDettaglio: ${detail}`,
    en: (detail: string) => `Error while importing data: nothing was changed.\n\nDetail: ${detail}`,
  },
  // ── Consigliere Gettoni Valore (tab Alleati, bacchetta v6) ──────────────
  allyMatrixSortTitle: { it: (r: string) => `Ordina per EFF ${r}`, en: (r: string) => `Sort by ${r} EFF` },
  allyMatrixOwnedTitle: {
    it: (r: string, n: number, u: number) => `${r}: possiedi ${n} ${n === 1 ? "copia" : "copie"}${u > 0 ? ` (${u} non posizionat${u === 1 ? "a" : "e"})` : ""}`,
    en: (r: string, n: number, u: number) => `${r}: you own ${n} ${n === 1 ? "copy" : "copies"}${u > 0 ? ` (${u} not placed)` : ""}`,
  },
  allyAdvisorTitle: { it: "Potenziale alleati e Gettoni Valore", en: "Ally potential and Valor Tokens" },
  allyAdvisorLegend: {
    it: "Celle: EFF al livello 100 per rarità, dal rosso (più bassa) al verde (più alta) su tutta la matrice. Riquadro bianco = rarità posseduta. Badge #n = posizione nella coda dei Gettoni Valore, sulla rarità di arrivo (verde = lo puoi già pagare con i gettoni posseduti). Bordo tratteggiato = rarità saltata da un'evoluzione multipla. Clicca sul nome per il dettaglio dei boost.",
    en: "Cells: level-100 EFF per rarity, from red (lowest) to green (highest) across the matrix. White frame = owned rarity. Badge #n = position in the Valor Token queue, on the target rarity (green = you can already afford it with your tokens). Dashed border = rarity skipped by a multi-step evolution. Click a name for the boost details.",
  },
  allyAdvisorStepTitle: {
    it: (rank: number, from: string, to: string, cost: string, gain: string, ratio: string) => `#${rank}: ${from} → ${to} — ${cost} gettoni, EFF +${gain}, ${ratio} EFF/gettone`,
    en: (rank: number, from: string, to: string, cost: string, gain: string, ratio: string) => `#${rank}: ${from} → ${to} — ${cost} tokens, EFF +${gain}, ${ratio} EFF/token`,
  },
  allyAdvisorBestNow: {
    it: (rank: number, name: string, cost: string) => `Con i gettoni attuali il passo migliore è il #${rank}, ${name} (${cost} gettoni); i badge verdi sono quelli che puoi già pagare.`,
    en: (rank: number, name: string, cost: string) => `With your current tokens the best step is #${rank}, ${name} (${cost} tokens); green badges are the ones you can already afford.`,
  },
  allyAdvisorColNext: { it: "Prossima evoluzione", en: "Next evolution" },
  allyAdvisorSortPriorityTitle: { it: "Ordina per priorità nella coda dei Gettoni Valore", en: "Sort by priority in the Valor Token queue" },
  allyAdvisorExpandTitle: { it: "Mostra/nascondi il dettaglio delle evoluzioni e dei boost", en: "Show/hide evolution and boost details" },
  allyAdvisorTokensShort: { it: "gettoni", en: "tokens" },
  allyAdvisorNoNext: { it: "— nessuna evoluzione utile", en: "— no useful evolution" },
  allyScrollsTitle: { it: "Potenziale alleati e Pergamene Eroiche", en: "Ally potential and Heroic Scrolls" },
  allyScrollsOwned: { it: "Pergamene Eroiche possedute", en: "Heroic Scrolls owned" },
  allyScrollsIntro: {
    it: "Ogni livello in più costa pergamene (di più ai livelli alti, fino al 100) e aumenta attacco e difesa dell'alleato. Ecco quali alleati militari far salire, e di quanti livelli, per il massimo aumento di attacco e difesa con le pergamene che hai: le colonne contano come nella colonna EFF, con i pesi attuali (la rarità resta quella di adesso).",
    en: "Each extra level costs scrolls (more at higher levels, up to 100) and raises the ally's attack and defense. Here is which military allies to level up, and by how many levels, for the largest attack and defense increase with the scrolls you have: columns count as in the EFF column, with the current weights (rarity stays as it is now).",
  },
  allyScrollsDeltaNote: { it: "Aumenti dei boost", en: "Boost increases" },
  allyScrollsTotal: { it: "Totale", en: "Total" },
  allyScrollsSummary: {
    it: (spese: string, n: number, g: string, resto: string) => `Spendi ${spese} pergamene su ${n === 1 ? "1 alleato" : `${n} alleati`}: efficienza +${g}. Ne avanzano ${resto}.`,
    en: (spese: string, n: number, g: string, resto: string) => `Spend ${spese} scrolls on ${n === 1 ? "1 ally" : `${n} allies`}: efficiency +${g}. ${resto} left over.`,
  },
  allyScrollsNotEnough: {
    it: (c: string) => `Le pergamene non bastano per nessun livello: il più economico ne costa ${c}.`,
    en: (c: string) => `Not enough scrolls for any level: the cheapest costs ${c}.`,
  },
  allyScrollsAllMax: { it: "I tuoi alleati militari sono tutti al livello massimo.", en: "All your military allies are at the maximum level." },
  allyScrollsApprox: {
    it: "Pergamene molte: calcolo veloce, il risultato può discostarsi di poco dall'ottimo.",
    en: "Many scrolls: fast calculation, the result may differ slightly from the optimum.",
  },
  allyScrollsColLevel: { it: "Livello", en: "Level" },
  allyScrollsColScrolls: { it: "Pergamene", en: "Scrolls" },
  allyScrollsColGain: { it: "Efficienza", en: "Efficiency" },
  allyAdvisorValorOwned: { it: "Gettoni Valore posseduti", en: "Valor Tokens owned" },
  allyAdvisorIntro: {
    it: (maxR: string) => `Ogni alleato militare posseduto è valutato al livello 100 (prima o poi verrà maxato), fino alla rarità ${maxR}: slot e Pergamene Eroiche non sono considerati vincoli, solo i Gettoni Valore. Le copie identiche (stesso alleato e rarità) sono una sola riga. L'efficienza usa gli stessi pesi della colonna EFF.`,
    en: (maxR: string) => `Every owned military ally is evaluated at level 100 (it will be maxed sooner or later), up to ${maxR} rarity: slots and Heroic Scrolls are not treated as constraints, only Valor Tokens. Identical copies (same ally and rarity) are a single row. Efficiency uses the same weights as the EFF column.`,
  },
  allyAdvisorQueueNext: {
    it: (name: string, missing: string) => `Prossimo obiettivo: ${name} (mancano ${missing} gettoni).`,
    en: (name: string, missing: string) => `Next target: ${name} (${missing} tokens missing).`,
  },
  allyAdvisorQueueAllAffordable: { it: "Hai gettoni sufficienti per tutta la coda.", en: "You have enough tokens for the whole queue." },
  allyAdvisorColAlly: { it: "Alleato", en: "Ally" },
  allyAdvisorColStep: { it: "Evoluzione", en: "Evolution" },
  allyAdvisorColTokens: { it: "Gettoni", en: "Tokens" },
  allyAdvisorColGain: { it: "EFF +", en: "EFF +" },
  allyAdvisorColRatio: { it: "EFF/gettone", en: "EFF/token" },
  allyAdvisorDeltaNote: { it: "Δ boost al livello 100 dopo l'evoluzione", en: "Δ boosts at level 100 after evolving" },
  allyAdvisorMultiStep: {
    it: (n: number) => `(${n} evoluzioni insieme: il passo intermedio da solo rende meno)`,
    en: (n: number) => `(${n} evolutions together: the intermediate step alone returns less)`,
  },
  allyAdvisorScienceTitle: { it: "Non valutati (alleati scienza)", en: "Not evaluated (science allies)" },
  allyAdvisorScienceNote: {
    it: "Il tool valuta solo le statistiche militari: per questi alleati solo dati di fatto, nessun consiglio.",
    en: "The tool only evaluates military stats: for these allies, facts only, no advice.",
  },
  allyAdvisorScienceFacts: {
    it: (pf: string, beni: string, beniP: string) => `al livello 100: ${pf} PF, ${beni} beni, ${beniP} beni era precedente.`,
    en: (pf: string, beni: string, beniP: string) => `at level 100: ${pf} FP, ${beni} goods, ${beniP} previous-age goods.`,
  },
  allyAdvisorFootnote: {
    it: (n: number) => `${n} alleati militari distinti valutati. Esclusi gli alleati frammentati (non ancora completi). La scelta di vendere un alleato è lasciata a te.`,
    en: (n: number) => `${n} distinct military allies evaluated. Fragmented allies (not yet complete) are excluded. Whether to sell an ally is up to you.`,
  },
  // v5: l'import è riuscito ma lo script non ha trovato alcune sezioni nell'helper.
  bookmarkletWarningsAlert: {
    it: (sections: string, helper: string) => `Importazione completata, ma l'helper (${helper}) non ha fornito alcune sezioni: ${sections}.\n\nPotrebbe essere cambiata la sua struttura dopo un aggiornamento: i dati importati sono incompleti. Segnalalo allo sviluppatore indicando helper e versione.`,
    en: (sections: string, helper: string) => `Import completed, but the helper (${helper}) did not provide some sections: ${sections}.\n\nIts structure may have changed after an update: the imported data is incomplete. Please report it to the developer, mentioning helper and version.`,
  },
  // ── Modale "Bacchetta magica obsoleta" (bookmarklet v1/v2 in uso) ─────
  bookmarkletOutdatedModalTitle: {
    it: "Bacchetta magica obsoleta",
    en: "Outdated magic wand",
  },
  bookmarkletOutdatedModalIntro: {
    it: "Import riuscito, ma hai usato una versione precedente della bacchetta magica: alcuni dati potrebbero mancare o non essere aggiornati.",
    en: "Import successful, but you used an older version of the magic wand: some data may be missing or outdated.",
  },
  bookmarkletOutdatedModalReimport: {
    it: "Infine, importa nuovamente la città.",
    en: "Finally, import the city again.",
  },
  bookmarkletOutdatedModalSteps: {
    // {elimina}…{/elimina} = in grassetto; {bacchetta} = il pulsante verde della testata (App.tsx)
    it: "Per aggiornarla: {elimina}elimina{/elimina} la vecchia bacchetta magica dalla barra dei preferiti, poi trascina di nuovo il pulsante {bacchetta} per creare quella aggiornata.",
    en: "To update it: {elimina}delete{/elimina} the old magic wand from your bookmarks bar, then drag the {bacchetta} button again to create the updated one.",
  },
  bookmarkletOutdatedModalButton: {
    it: "Ho capito",
    en: "Got it",
  },
  // ── Modale "Aggiornamento richiesto" (dati salvati obsoleti) ─────────
  outdatedModalTitle: {
    it: "Aggiornamento richiesto",
    en: "Update required",
  },
  outdatedModalIntro: {
    it: "È stata rilevata una versione obsoleta dei dati salvati.",
    en: "An outdated version of the saved data was detected.",
  },
  outdatedModalBody: {
    it: (action: string) => `A causa di un aggiornamento strutturale dell'applicazione, ${action} per garantire il corretto funzionamento.`,
    en: (action: string) => `Due to a structural update of the application, ${action} to ensure everything works correctly.`,
  },
  outdatedModalBodyEmphasis: {
    it: "tutti i profili attuali verranno rimossi",
    en: "all current profiles will be removed",
  },
  outdatedModalDetail: {
    it: "I dati della versione precedente non sono compatibili con questa versione e verranno rimossi. Dovrai reimportare i tuoi dati dal gioco tramite la bacchetta magica.",
    en: "Data from the previous version is not compatible with this version and will be removed. You'll need to re-import your game data using the magic wand.",
  },
  outdatedModalButton: {
    it: "Ho capito, pulisci tutto",
    en: "Got it, clear everything",
  },

  // ── Filtro rarità alleati (toggle Comune/Raro/Epico/Leggendario/ecc.) ─
  hideRarityTitle: {
    it: (rarity: string) => `Nascondi ${rarity}`,
    en: (rarity: string) => `Hide ${rarity}`,
  },
  showRarityTitle: {
    it: (rarity: string) => `Mostra ${rarity}`,
    en: (rarity: string) => `Show ${rarity}`,
  },
  fromInventoryLabel: {
    it: "Da inventario:",
    en: "From inventory:",
  },
  // ── Guida › Informazioni (prima modale "Chi sono · Contatti") ─────────────────────────────────────────────────────
  aboutServerItLabel: {
    it: "Server Italiano",
    en: "Italian Server",
  },
  aboutServerBetaLabel: {
    it: "Server Beta",
    en: "Beta Server",
  },
  // Testi alternativi degli avatar nell'AboutModal (prima fissi in italiano,
  // con "--" al posto del trattino lungo).
  aboutAvatarItAlt: {
    it: "Sdrushi — server italiano",
    en: "Sdrushi — Italian server",
  },
  aboutAvatarBetaAlt: {
    it: "Sdrushi — server beta",
    en: "Sdrushi — beta server",
  },
  aboutWorldLabel: {
    it: "Mondo",
    en: "World",
  },
  aboutPrivacyLabel: {
    it: "Informativa sulla privacy",
    en: "Privacy policy",
  },
  emptyAllySlotBadgeTitle: {
    it: "Slot alleato libero",
    en: "Empty ally slot",
  },
  filledAllySlotBadgeTitle: {
    it: (allyDisplayName: string) => `Alleato: ${allyDisplayName}`,
    en: (allyDisplayName: string) => `Ally: ${allyDisplayName}`,
  },
  showOnlyWithAllySlotTitle: {
    it: "Mostra solo gli edifici con uno slot alleato",
    en: "Show only buildings with an ally slot",
  },
  showOnlyWithFragmentsTitle: {
    it: "Mostra solo gli edifici che producono frammenti di edifici o di kit di selezione/aggiornamento",
    en: "Show only buildings that produce fragments of buildings or selection/upgrade kits",
  },
  showOnlyDeclassableTitle: {
    it: "Mostra solo gli edifici che portati all'Età del Bronzo con i kit danno gli stessi beni (era attuale, precedente e successiva) e gli stessi valori militari: per produrre beni di un'era vecchia senza perdere niente",
    en: "Show only the buildings that, taken to the Bronze Age with kits, give the same goods (current, previous and next age) and the same military values: to produce goods of an old age without losing anything",
  },
  showOnlyDeclassableDbTitle: {
    it: "Mostra solo gli edifici che portati all'Età del Bronzo con i kit danno gli stessi beni (era attuale, precedente e successiva) e gli stessi valori militari dell'era più recente",
    en: "Show only the buildings that, taken to the Bronze Age with kits, give the same goods (current, previous and next age) and the same military values as the latest age",
  },
  ageableLimitedWarning: {
    it: "Attenzione: edificio limitato / asceso. Se lo invecchi, alla scadenza riascendendolo torna all'era più alta che hai raggiunto e perdi l'invecchiamento. Per toglierli dall'elenco: Nascondi › Limitati / Ascesi",
    en: "Warning: limited / ascended building. If you age it down, when it expires re-ascending it brings it back to the highest age you reached and the aging is lost. To remove them from the list: Hide › Limited / Ascended",
  },
  declassableTooltipHeader: {
    it: "Edificio invecchiabile",
    en: "Ageable building",
  },
  declassableSame: {
    it: (era: string) => `Stessi beni e stessi valori militari anche all'${era}`,
    en: (era: string) => `Same goods and same military values in the ${era} too`,
  },
  declassablePopGainLabel: {
    it: "Risparmio",
    en: "Savings",
  },
  declassableKitSection: {
    it: "Kit necessario",
    en: "Required kit",
  },

  // ── Tabella edifici: export e placeholder ────────────────────────────
  exportSelectFirstTitle: {
    it: "Seleziona almeno un edificio",
    en: "Select at least one building",
  },
  exportSelectedCsvTitle: {
    it: (n: number) => `Esporta ${n} edifici in CSV`,
    en: (n: number) => `Export ${n} buildings to CSV`,
  },
  noBuildingsFound: {
    it: "Nessun edificio trovato.",
    en: "No buildings found.",
  },
  noCityImportedYet: {
    it: "Nessuna città importata. Usa la bacchetta magica in alto a sinistra",
    en: "No city imported yet. Use the magic wand in the top left",
  },
  noInventoryImportedYet: {
    it: "Nessun inventario importato. Usa la bacchetta magica in alto a sinistra",
    en: "No inventory imported yet. Use the magic wand in the top left",
  },
  noCityImportedYetMobile: {
    it: "Nessuna città importata. Da qui puoi caricare un file JSON della tua città dal selettore delle città (Importa da JSON); la bacchetta magica funziona solo dal computer",
    en: "No city imported yet. From here you can load a JSON file of your city from the city selector (Import from JSON); the magic wand works only on a computer",
  },
  noInventoryImportedYetMobile: {
    it: "Nessun inventario importato. L'inventario arriva con la bacchetta magica, che funziona solo dal computer",
    en: "No inventory imported yet. The inventory comes with the magic wand, which works only on a computer",
  },
  noImportedYetSuffix: {
    it: "per importare i tuoi dati da Forge of Empires.",
    en: "to import your data from Forge of Empires.",
  },
  /** Import riuscito ma l'inventario di gioco è davvero vuoto (comune a inizio
   *  partita) — distinto da noInventoryImportedYet (mai importato). Nessun
   *  CTA verso la bacchetta magica: qui l'azione giusta non è re-importare. */
  inventoryEmpty: {
    it: "Il tuo inventario è vuoto.",
    en: "Your inventory is empty.",
  },
  noAlliesFound: {
    it: "Nessun alleato trovato con questa ricerca.",
    en: "No allies found for this search.",
  },
  fabChoiceLabel: {
    it: "Scelta:",
    en: "Choice:",
  },
  r2JsonCityTip: { it: "Città importata da JSON", en: "City imported from JSON" },
  r2AvatarJson: { it: "Città da file JSON: l'avatar non è salvato nel file", en: "City from a JSON file: the avatar is not stored in the file" },
  avatarOutdatedTitle: {
    it: "Avatar non disponibile: stai usando una versione vecchia della bacchetta magica. Aggiorna il bookmarklet e reimporta i dati per vedere il tuo avatar.",
    en: "Avatar not available: you are using an old version of the magic wand. Update the bookmarklet and re-import your data to see your avatar.",
  },

  // ── Header gruppo Produzioni, tab Città ──────────────────────────────
  // Chiarisce che i valori delle righe si riferiscono all'era corrente del
  // giocatore (anche per le copie di ere precedenti — comportamento voluto,
  // il dettaglio per-era sta nel tooltip del triangolo "obsoleto").
  prodDbEraHint: {
    it: "Per vedere produzioni e valori di un'altra era, sceglila nel selettore Era del nastro (gruppo Era e ricerca). Clic qui per aprirlo.",
    en: "To see the productions and values of another era, pick it in the Era selector of the ribbon (Era and search group). Click here to open it.",
  },
  prodValuesOfEra: {
    it: (era: string) => `valori di ${era}`,
    en: (era: string) => `${era} values`,
  },

  // ── Avviso aggiornamento service worker (vedi src/registerSW.ts) ─────
  // Solo informativo: il reload è automatico, nessun pulsante di conferma.
  swUpdateAvailable: {
    it: "Nuova versione disponibile — aggiornamento in corso…",
    en: "New version available — updating…",
  },
  swUpdateWaiting: {
    it: "Nuova versione pronta: si installa quando finisci con Planner e Insediamenti, o se ricarichi la pagina.",
    en: "New version ready: it installs when you finish with Planner and Settlements, or if you reload the page.",
  },

  // ── Tab Pirati: toolbar (insediamenti/ui/PlannerInsediamento.tsx) ──────────────────
  piratiUndoTitle: {
    it: "Torna allo stato subito dopo l'ultimo import (o allo stato vuoto se non hai ancora importato)",
    en: "Revert to the state right after the last import (or the empty state if you haven't imported yet)",
  },
  piratiResetTitle: {
    it: "Riporta l'insediamento a com'è nel gioco: dall'estensione FoE Optimizer Bridge se ce l'ha, altrimenti dall'ultimo import; senza nessun import, allo scenario vuoto. Le modifiche e le soluzioni vanno perse",
    en: "Brings the settlement back to how it is in the game: from the FoE Optimizer Bridge extension if it has it, otherwise from the last import; with no import, to the empty scenario. Changes and solutions are lost",
  },
  piratiAddExpTitle: {
    it: "Sblocca una nuova espansione (area 4x4) dell'Insediamento",
    en: "Unlock a new expansion (4x4 area) of the Outpost",
  },
  piratiAddExpNoneTitle: {
    it: "Nessuna nuova espansione disponibile da sbloccare",
    en: "No new expansion available to unlock",
  },
  piratiRemoveExpTitle: {
    it: "Richiudi un'espansione (area 4x4) già sbloccata",
    en: "Close a previously unlocked expansion (4x4 area)",
  },
  piratiRemoveExpNoneTitle: {
    it: "Nessuna espansione richiudibile al momento",
    en: "No expansion can be closed right now",
  },
  piratiAreaLabel: { it: "Area", en: "Area" },
  piratiAreaOccupiedTitle: { it: "Area libera; tra parentesi occupata/totale", en: "Free area; in brackets occupied/total" },
  piratiAreaOccupiedWithObstaclesTitle: {
    it: (n: number) => `Area libera; tra parentesi occupata/totale (totale già senza ${n} caselle di ostacoli)`,
    en: (n: number) => `Free area; in brackets occupied/total (total already without ${n} obstacle tiles)`,
  },
  piratiPopLabel: { it: "Pop", en: "Pop" },
  piratiPopOccupiedTitle: { it: "Popolazione libera; tra parentesi usata/disponibile", en: "Free population; in brackets used/available" },
  piratiAreaExcessiveMessage: { it: "Area eccessiva", en: "Area exceeded" },
  piratiPopInsufficientMessage: { it: "Popolazione insufficiente", en: "Insufficient population" },
  insPremiOttimizza: { it: (cmd: string) => `Disposizione cambiata: premi ${cmd}`, en: (cmd: string) => `Layout changed: press ${cmd}` },

  // ── Tab Pirati: import (bacchetta magica, esiti runImport) ───────────
  piratiImportInvalidJson: {
    it: "JSON non valido: controlla di aver copiato tutto il testo dal bookmarklet.",
    en: "Invalid JSON: make sure you copied all the text from the bookmarklet.",
  },
  piratiImportInvalidStructure: {
    it: "Il JSON non ha la struttura attesa (servono i campi 'areas' e 'entities').",
    en: "The JSON doesn't have the expected structure (the 'areas' and 'entities' fields are required).",
  },
  piratiImportUnknownError: {
    it: "Errore sconosciuto durante l'import.",
    en: "Unknown error during import.",
  },
  piratiImportOutdatedBookmarklet: {
    it: "Stai usando una bacchetta magica vecchia. Cancellala dalla barra dei preferiti e ricreala.",
    en: "You're using an old magic wand bookmarklet. Delete it from your bookmarks bar and recreate it.",
  },
  piratiImportHelperUnsupported: {
    it: (helper: string) => `L'helper in uso (${helper}) non espone i dati dell'Insediamento dei Pirati: probabilmente la sua struttura è cambiata dopo un aggiornamento. Segnalalo allo sviluppatore indicando helper e versione.`,
    en: (helper: string) => `The helper in use (${helper}) does not expose the Pirate Outpost data: its structure has probably changed after an update. Please report it to the developer, mentioning helper and version.`,
  },
  piratiImportVisitOutpostFirst: {
    it: "Devi prima visitare il tuo Insediamento dei Pirati almeno una volta in questa sessione di gioco, poi riprova.",
    en: "You need to visit your Pirate Outpost at least once in this game session first, then try again.",
  },
  // Spezzata in prefix/suffix (invece di un'unica stringa) per incorniciare
  // l'icona Wand2 nel flusso della frase, stesso pattern di noCityImportedYet
  // + noImportedYetSuffix in App.tsx ("...in alto a sinistra [icona] per...").
  piratiImportHowToHintPrefix: {
    it: "Apri FoE, visita l'Insediamento dei Pirati, poi usa la bacchetta magica",
    en: "Open FoE, visit your Pirate Outpost, then use the magic wand",
  },
  piratiImportHowToHintSuffix: {
    it: "in alto a sinistra per importare i dati.",
    en: "in the top left to import your data.",
  },
  piratiImportUnsupportedFaction: {
    it: (faction: string) => faction === "Mughals" ? "Questo è l'insediamento Mughal: aprilo con il pulsante Mughal nel nastro."
      : faction === "Pirates" ? "Questo è l'Insediamento dei Pirati: aprilo con il pulsante Pirati nel nastro."
      : faction === "Polynesia" ? "Questo è l'insediamento della Polinesia: aprilo con il pulsante Polinesia nel nastro."
      : `L'insediamento importato (${faction}) non è ancora supportato: per ora ci sono Pirati, Mughal e Polinesia.`,
    en: (faction: string) => faction === "Mughals" ? "This is the Mughal settlement: open it with the Mughals button in the ribbon."
      : faction === "Pirates" ? "This is the Pirate Settlement: open it with the Pirates button in the ribbon."
      : faction === "Polynesia" ? "This is the Polynesia settlement: open it with the Polynesia button in the ribbon."
      : `The imported settlement (${faction}) is not supported yet: for now there are Pirates, Mughals and Polynesia.`,
  },
  piratiImportNoTownhall: {
    it: "Nei dati non c'è l'Ambasciata dei Pirati (H_Pirates_Townhall): assicurati di essere nell'insediamento dei Pirati quando usi la bacchetta.",
    en: "The data holds no Pirate Embassy (H_Pirates_Townhall): make sure you are in the Pirate settlement when you use the wand.",
  },
  piratiImportUnrecognized: {
    it: (count: number, ids: string) => `Importato, ma ${count} tipo/i di edificio non riconosciuto/i: ${ids}`,
    en: (count: number, ids: string) => `Imported, but ${count} unrecognized building type(s): ${ids}`,
  },

  // ── Tab Pirati: griglia/tooltip ────────────────────────────────────────
  piratiCellRemoveObstacleTitle: { it: "Clicca per rimuovere", en: "Click to remove" },
  piratiCellRestoreObstacleTitle: { it: "Ostacolo tolto: clicca per rimetterlo", en: "Obstacle removed: click to put it back" },
  piratiCellAddObstacleTitle: { it: "Clicca per segnare come ostacolo", en: "Click to mark as obstacle" },
  piratiMoveTownhallTitle: {
    it: "Trascina in un area libera per spostare",
    en: "Drag to a free area to move",
  },
  piratiMoveOrSwapTitle: {
    it: "Trascina per spostare o scambiare",
    en: "Drag to move or swap",
  },
  piratiDeleteBuildingTitle: { it: "Elimina edificio", en: "Delete building" },
  piratiExpansionObstacleTitle: {
    it: "Ostacolo presente in questa espansione (da un import)",
    en: "Obstacle present in this expansion (from an import)",
  },
  piratiExpansionAdd4x4: { it: "+ 4x4", en: "+ 4x4" },
  piratiExpansionRemoveLabel: { it: "Rimuovi", en: "Remove" },
  piratiExpansionLockedLabel: { it: "Vincolo", en: "Locked" },
  piratiExpansionLockedTitle: {
    it: "Rimuoverla isolerebbe altre espansioni dal resto della mappa.",
    en: "Removing it would isolate other expansions from the rest of the map.",
  },
  piratiExpansionLockedTownhallTitle: {
    it: "Contiene l'Ambasciata: spostala altrove prima di rimuovere questa espansione.",
    en: "It contains the Embassy: move it elsewhere before removing this expansion.",
  },
  // Esiti di removeExpansion quando il blocco richiuso conteneva edifici (vedi
  // layoutAfterBlockRemoval in PlannerInsediamento.tsx): spostati in uno spazio libero,
  // oppure usciti dalla mappa perché non c'era posto (conteggi invariati).
  piratiExpansionRemovedRelocated: {
    it: (n: number) => n === 1
      ? "Espansione rimossa: l'edificio al suo interno è stato spostato in uno spazio libero."
      : `Espansione rimossa: i ${n} edifici al suo interno sono stati spostati in uno spazio libero.`,
    en: (n: number) => n === 1
      ? "Expansion removed: the building inside it was moved to a free spot."
      : `Expansion removed: the ${n} buildings inside it were moved to free spots.`,
  },
  piratiExpansionRemovedUnplaced: {
    it: (n: number) => n === 1
      ? "Espansione rimossa: un edificio al suo interno non ha più posto ed è uscito dalla mappa (il conteggio resta). Premi Risolvi per ridisporre tutto."
      : `Espansione rimossa: ${n} edifici al suo interno non hanno più posto e sono usciti dalla mappa (i conteggi restano). Premi Risolvi per ridisporre tutto.`,
    en: (n: number) => n === 1
      ? "Expansion removed: a building inside it no longer fits and left the map (its count is kept). Press Solve to rearrange everything."
      : `Expansion removed: ${n} buildings inside it no longer fit and left the map (their counts are kept). Press Solve to rearrange everything.`,
  },
  piratiAddExpansionHint: {
    it: "Seleziona col mouse gli slot 4x4 verdi da sbloccare, anche più di uno; per finire premi di nuovo Aggiungi. Le ❌ semitrasparenti mostrano gli ostacoli già presenti in quell'area (da un import).",
    en: "Click the green 4x4 slots to unlock, as many as you need; press Add again when done. The semi-transparent ❌ show obstacles already present in that area (from an import).",
  },
  piratiRemoveExpansionHint: {
    it: "Seleziona col mouse le espansioni rosse da rimuovere, anche più di una; per finire premi di nuovo Rimuovi.",
    en: "Click the red expansions to remove, as many as you need; press Remove again when done.",
  },

  // ── Tab Pirati: pannello edifici (categorie) ──────────────────────────

  // ── Tab Pirati: nomi edifici (nome completo / etichetta breve in griglia) ──
  // shortName è pensato per restare leggibile dentro la cella della griglia
  // (spazio minimo): non è sempre la prima parola del nome completo, a
  // differenza del vecchio comportamento (name.split(" ")[0]) — scelto a
  // mano per lingua così anche l'inglese resta riconoscibile.
  piratiBuildingMunicipioShort: { it: "Ambasciata", en: "Embassy" },
  piratiBuildingPescatoreShort: { it: "Pesci", en: "Fish" },
  piratiBuildingSpezieShort: { it: "Spezie", en: "Spices" },
  piratiBuildingRumShort: { it: "Rum", en: "Rum" },
  piratiBuildingCannoniShort: { it: "Cannoni", en: "Cannons" },
  piratiBuildingAmacaShort: { it: "Amaca", en: "Hammock" },
  piratiBuildingCapannoShort: { it: "Capanno", en: "Small Shed" },
  piratiBuildingBaraccaShort: { it: "Baracca", en: "Barrack" },
  piratiBuildingMoloShort: { it: "Molo", en: "S. Pier" },
  piratiBuildingMoloLungoShort: { it: "M. Lungo", en: "Long Pier" },
  piratiBuildingMoloLargoShort: { it: "M. Largo", en: "W. Pier" },
  piratiBuildingGrandeMoloShort: { it: "Gr. Molo", en: "Big Pier" },
  piratiBuildingImbarcazioneShort: { it: "Imbarc.", en: "Small Cutter" },
  piratiBuildingBrigantinoShort: { it: "Brigantino", en: "Red Sailed Brig" },
  piratiBuildingGaleoneShort: { it: "Galeone", en: "Galleon" },
  // ── Planner (PlannerView, editorPonte, dueCorsie) ───────────────────
  plannerExperimental: { it: "sperimentale", en: "experimental" },
  plannerOptimize: { it: "▶ Ottimizza", en: "▶ Optimize" },
  plannerResumeTitle: {
    it: "La ricerca continua a cercare disposizioni migliori partendo da quelle mostrate (anche modificate a mano nell'editor o smussate)",
    en: "The search keeps looking for better layouts starting from the ones shown (also edited by hand in the editor or smoothed)",
  },
  plannerPause: { it: "⏸ Pausa", en: "⏸ Pause" },
  plannerPauseTitle: {
    it: "Mette in pausa la ricerca: puoi modificare le mappe nell'editor (✏ Modifica), smussare i bordi o completare",
    en: "Pauses the search: you can edit the maps in the editor (✏ Edit), smooth the edges or complete",
  },
  plannerSmooth: { it: "✨ Smussa", en: "✨ Smooth" },
  plannerSmoothTitle: {
    it: "Solo con la ricerca in pausa: sposta e scambia gli edifici con strada (strade invariate) per ridurre gli angoli di 90° del contorno e i buchi: il riempimento finale incastra meglio i pezzi piccoli. Continua finché non lo metti in pausa",
    en: "Only while the search is paused: moves and swaps road buildings (roads unchanged) to reduce the 90° corners of the outline and the holes, so the final fill fits small pieces better. Runs until you pause it",
  },
  plannerComplete: { it: "⏭ COMPLETA", en: "⏭ COMPLETE" },
  plannerCompleteTitle: {
    it: "Solo con la ricerca in pausa: chiude la ricerca su TUTTE le mappe (ciascuna tiene quella mostrata) e passa al riempimento con gli edifici senza strada",
    en: "Only while the search is paused: ends the search on ALL maps (each keeps the one shown) and moves on to filling with the buildings that need no road",
  },
  plannerFillResumeTitle: { it: "Riprende il riempimento", en: "Resumes the filling" },
  plannerFillPauseTitle: {
    it: "Mette in pausa il riempimento: nell'editor (✏ Modifica) puoi spostare gli edifici (le strade restano dove sono)",
    en: "Pauses the filling: in the editor (✏ Edit) you can move buildings (roads stay where they are)",
  },
  plannerUndoComplete: { it: "↩ Annulla completamento", en: "↩ Undo completion" },
  plannerUndoCompleteTitle: {
    it: "Interrompe il completamento e torna alla ricerca in pausa, con le disposizioni che c'erano quando hai premuto COMPLETA",
    en: "Stops the completion and goes back to the paused search, with the layouts there were when you pressed COMPLETE",
  },
  plannerUndoManual: { it: "↶ Annulla modifiche manuali", en: "↶ Undo manual edits" },
  plannerUndoManualTitle: {
    it: "Ripristina, sulle mappe modificate a mano, l'ultima disposizione trovata dall'ottimizzatore o dallo smussatore",
    en: "Restores, on the maps edited by hand, the last layout found by the optimizer or by the smoother",
  },
  plannerReset: { it: "↺ Reset", en: "↺ Reset" },
  plannerCpuGroup: { it: "Potenza del processore", en: "Processor power" },
  plannerCpuTitle: {
    it: (core: number, n: number, semi: number, lav: number, perc: number) => `Potenza del processore usata dal Planner: MAX ≈ 100%, MED ≈ 50%, MIN ≈ 25%.\nCore visti dal browser: ${core} · scenari: ${n} · ricerche per scenario: ${semi} · lavoro di ogni ricerca: ${lav}% → ricerche su ${perc}% dei core (più i thread del browser, es. la raccolta della memoria)`,
    en: (core: number, n: number, semi: number, lav: number, perc: number) => `Processor power used by the Planner: MAX ≈ 100%, MED ≈ 50%, MIN ≈ 25%.\nCores seen by the browser: ${core} · scenarios: ${n} · searches per scenario: ${semi} · work of each search: ${lav}% → searches on ${perc}% of the cores (plus the browser's threads, e.g. garbage collection)`,
  },
  plannerCityInfo: {
    it: (b: number, r: number) => `${b} edifici · ${r} strade`,
    en: (b: number, r: number) => `${b} buildings · ${r} roads`,
  },
  plannerMirrorChain: {
    it: "Non disponibile: in città ci sono edifici a catena in questa direzione (specchiati resterebbero scollegati dalla strada)",
    en: "Not available: the city has chain buildings in this direction (mirrored, they would be cut off from the road)",
  },
  plannerEditCity: { it: "Modifica città", en: "Edit city" },
  plannerEditCityTitle: {
    it: "Prima di ottimizzare: togli edifici della città e aggiungine altri dall'inventario o dal database. Le modifiche sono temporanee (Reset le azzera).",
    en: "Before optimizing: remove buildings from the city and add others from the inventory or the database. Changes are temporary (Reset clears them).",
  },
  plannerEditCityLocked: { it: "Metti in pausa o azzera il Planner per modificare la città.", en: "Pause or reset the Planner to edit the city." },
  plannerEditCityIntro: {
    it: "Togli edifici e aggiungine altri: il Planner disporrà la città modificata. Modifiche temporanee.",
    en: "Remove buildings and add others: the Planner will lay out the edited city. Temporary changes.",
  },
  plannerEditCityRestore: { it: "↺ Ripristina città", en: "↺ Restore city" },
  plannerEditCityRestarts: { it: "Cambiare la città riavvia il Planner.", en: "Changing the city restarts the Planner." },
  // ── Planner › Massimizza produzioni (02/12/2026) ───────────────────────
  mxIntro: { it: "Un obiettivo alla volta: cambiandolo, le scelte ripartono da zero", en: "One goal at a time: changing it resets your choices" },
  mxRegola: { it: "Solo città e inventario · GE e chi produce l'obiettivo non si toccano", en: "City and inventory only · Great Buildings and producers of the goal stay" },
  mxObiettivo: { it: "Obiettivo", en: "Goal" },
  mxObFsp: { it: "TPS", en: "FSP" },
  mxObTpm: { it: "Termina materiali", en: "Finish supplies" },
  mxObTpb: { it: "Termina beni", en: "Finish goods" },
  mxObBeniTitle: { it: "Beni dell'era, dell'era precedente e dell'era successiva", en: "Goods of the era, of the previous era and of the next era" },
  mxSacrificabili: { it: "Sacrificabili", en: "Expendable" },
  mxSacrificabiliNota: { it: (x: string) => `chi dà ${x} resta in città e qui non compare`, en: (x: string) => `buildings that give ${x} stay in the city and aren't listed` },
  mxDaInventario: { it: "Dall'inventario", en: "From the inventory" },
  mxDaInventarioNota: { it: (x: string) => `solo chi dà ${x}, tutte le ere`, en: (x: string) => `only buildings that give ${x}, all eras` },
  mxColEdificio: { it: "Edificio", en: "Building" },
  mxColArea: { it: "Area", en: "Area" },
  mxColEff: { it: "Eff.", en: "Eff." },
  mxColPop: { it: "Pop.", en: "Pop." },
  mxColCopie: { it: "Copie", en: "Copies" },
  mxColPerCasella: { it: (x: string) => `${x}/cas.`, en: (x: string) => `${x}/tile` },
  mxOrdina: { it: "Clic per ordinare", en: "Click to sort" },
  mxPerCas: { it: "/cas.", en: "/tile" },
  mxTogliTutte: { it: "Togli tutte le copie", en: "Remove all copies" },
  mxTogliUna: { it: "Togli una copia", en: "Remove one copy" },
  mxRimetti: { it: "Rimetti una copia", en: "Put one copy back" },
  mxAggiungiUna: { it: "Aggiungi una copia", en: "Add one copy" },
  mxTogliAggiunta: { it: "Togli una copia aggiunta", en: "Remove one added copy" },
  mxRimettiTutte: { it: "Rimetti tutte le copie", en: "Put all copies back" },
  mxTogliAggiunte: { it: "Togli tutte le copie aggiunte", en: "Remove all added copies" },
  mxAggiungiTutte: { it: "Aggiungi tutte le copie disponibili", en: "Add all available copies" },
  mxAlleato: { it: "alleato", en: "ally" },
  mxAlleatoTitle: { it: "Ospita un alleato: togliendolo lo perdi", en: "Hosts an ally: removing it loses the ally" },
  mxInattivo: { it: "inattivo", en: "inactive" },
  mxInattivoTitle: { it: "Evento finito: non produce più, togliendolo non perdi nulla", en: "Event over: it no longer produces, removing it costs nothing" },
  mxScollegato: { it: "scollegato", en: "not connected" },
  mxScollegatoTitle: { it: "Scollegato dalla strada: oggi non produce", en: "Not connected to a road: it doesn't produce now" },
  mxSetTitle: { it: "Fa parte di un set: togliendolo il set perde il bonus", en: "Part of a set: removing it loses the set bonus" },
  mxEraInferiore: { it: "Era inferiore alla tua", en: "Older than your era" },
  mxEffNota: {
    it: "L'efficienza (con i tuoi pesi) è solo un'informazione: decidi tu cosa togliere. « toglie tutte le copie della riga.",
    en: "Efficiency (with your weights) is only for information: you decide what to remove. « removes every copy in the row.",
  },
  mxEraNota: { it: "▼ era = copie di un'era inferiore alla tua: rendono meno.", en: "▼ era = copies from an era older than yours: they produce less." },
  mxMoltiplicatori: { it: "Moltiplicatori", en: "Multipliers" },
  mxNessunProduttore: { it: (x: string) => `Nessun edificio dell'inventario produce ${x}.`, en: (x: string) => `No inventory building produces ${x}.` },
  mxNessunSacrificabile: { it: "Nessun edificio da togliere.", en: "No buildings to remove." },
  mxAlGiorno: { it: (x: string) => `${x} al giorno`, en: (x: string) => `${x} per day` },
  mxFrammentiAlGiorno: { it: (x: string) => `Frammenti di ${x} al giorno`, en: (x: string) => `${x} fragments per day` },
  mxInteri: { it: (n: number) => `Interi al giorno (${n} frammenti l'uno)`, en: (n: number) => `Whole items per day (${n} fragments each)` },
  mxPopLibera: { it: "Popolazione libera", en: "Free population" },
  // ── Massimizza produzioni › TPS (03/12/2026) ──────────────────────────
  // Modifica & Massimizza › righe dei Campi (04/12/2026)
  mmSchedaCampi: { it: "Campi", en: "GBG" },
  mmSchedaSped: { it: "Sped", en: "GE" },
  mmSchedaSpedTitolo: { it: "Spedizioni", en: "Guild Expeditions" },
  tpsTuttoColSpedTotTitle: {
    it: "Quanto cambia il totale delle quattro statistiche delle Spedizioni, alleati compresi",
    en: "How the total of the four Guild Expedition stats changes, allies included",
  },
  campiSottotitolo: {
    it: "Generale + Campi con alleati, Castello e bonus dei GE, come in Città › Valori militari.",
    en: "General + GBG with allies, Castle and GB bonuses, as in City › Military values.",
  },
  campiAttRosso: { it: "Attacco attaccante", en: "Attacking army attack" },
  campiDifRosso: { it: "Difesa attaccante", en: "Attacking army defense" },
  campiAttBlu: { it: "Attacco difensore", en: "Defending army attack" },
  campiDifBlu: { it: "Difesa difensore", en: "Defending army defense" },
  campiTotale: { it: "Totale", en: "Total" },
  campiAlleatiEntrano: { it: "Alleati da mettere nelle stanze militari (i più forti nei Campi):", en: "Allies to put in the military rooms (strongest in GBG):" },
  campiAlleatiEscono: { it: "Alleati che restano senza stanza (non contano):", en: "Allies left without a room (they don't count):" },
  tpsColOggi: { it: "Oggi", en: "Today" },
  tpsColOggiTps: { it: "Oggi con TPS", en: "Today with FSPs" },
  tpsColOggiTpsTitle: { it: "Oggi, usando sul bersaglio i TPS che produci oggi", en: "Today, using on the target the FSPs you produce today" },
  tpsColDopo: { it: "Dopo le modifiche", en: "After the changes" },
  tpsColBersaglio: { it: "Bersaglio per i TPS", en: "Target for the FSPs" },
  tpsColBersaglioBreve: { it: "Bersaglio", en: "Target" },
  tpsColBersaglioTitle: {
    it: "L'edificio su cui usi i TPS. I numeri della colonna sono quanto rende 1 TPS (una raccolta del bersaglio).",
    en: "The building you use the FSPs on. The numbers in this column are what 1 FSP yields (one collection of the target).",
  },
  tpsColFinale: { it: "Finale", en: "Final" },
  tpsColFinaleTitle: {
    it: "Dopo le modifiche, usando sul bersaglio i TPS prodotti dopo",
    en: "After the changes, using on the target the FSPs produced afterwards",
  },
  tpsUso: { it: "Uso dei TPS", en: "Use of the FSPs" },
  tpsUsoPf: { it: "Per i Punti Forge", en: "For Forge Points" },
  tpsUsoBeni: { it: "Per i beni (totali)", en: "For goods (total)" },
  tpsUsoBeniP: { it: "Per i beni dell'era precedente", en: "For previous era goods" },
  tpsUsoBeniA: { it: "Per i beni della tua era", en: "For goods of your era" },
  tpsUsoBeniS: { it: "Per i beni dell'era successiva", en: "For next era goods" },
  tpsFonteDb: { it: "dal database", en: "from the database" },
  tpsCercaDb: { it: "Cerca nel database…", en: "Search the database…" },
  tpsNessunBersaglio: { it: "Nessun bersaglio", en: "No target" },
  tpsNessunBersaglioNota: {
    it: "Nessun edificio in città o in inventario produce questo: cercane uno nel database.",
    en: "No building in your city or inventory produces this: search the database for one.",
  },
  tpsAttenzione: { it: "Attenzione", en: "Warning" },
  tpsAttenzione1: {
    it: "Questo calcolatore è un esperimento e può sbagliare: dati degli edifici incompleti, stime dello spazio e della popolazione, regole del gioco che cambiano.",
    en: "This calculator is an experiment and can be wrong: incomplete building data, estimated space and population, game rules that change.",
  },
  tpsAttenzione2: {
    it: "Guarda solo i numeri: non sa se un edificio ti piace, se è raro, se ti serve per un set, per gli alleati o per un evento. Togliere decine o centinaia di edifici è quasi sempre irreversibile: quello che vendi o demolisci non torna indietro.",
    en: "It only looks at numbers: it doesn't know if you like a building, if it's rare, if you need it for a set, for allies or for an event. Removing dozens or hundreds of buildings is almost always irreversible: what you sell or demolish won't come back.",
  },
  tpsAttenzione3: {
    it: "Prima di stravolgere la città pensaci molto bene, controlla ogni modifica una per una e parti da poche. Sei tu a decidere: la responsabilità è tua.",
    en: "Before turning your city upside down think it over very carefully, check every change one by one and start with a few. You decide: the responsibility is yours.",
  },
  tpsLimitati: { it: "Includi gli edifici limitati", en: "Include limited buildings" },
  tpsLimitatiTitle: {
    it: "Spento: gli edifici limitati dell'inventario non si mettono. Producono molto ma solo per qualche giorno, poi scadono e la produzione cala: una città strutturale non dovrebbe contarci.",
    en: "Off: limited buildings from the inventory are not placed. They produce a lot but only for a few days, then they expire and production drops: a structural city shouldn't count on them.",
  },
  tpsTutto: { it: "Massimizza", en: "Maximize" },
  mmColTolti: { it: "Tolti", en: "Rem." },
  mmColToltiTitle: { it: "Edifici tolti dalla città", en: "Buildings removed from the city" },
  mmColMessi: { it: "Messi", en: "Plac." },
  mmColMessiTitle: { it: "Edifici messi dall'inventario", en: "Buildings placed from the inventory" },
  mmColToltiOltre: { it: "Gli edifici tolti superano i kit Immagazzina edificio ({kit}): bisogna demolirne {n}, perdendoli definitivamente", en: "The buildings removed exceed the Store Building kits ({kit}): {n} must be demolished and are lost for good" },
  mmKitImmTitle: { it: "Kit Immagazzina edificio in inventario: servono per togliere edifici dalla città senza venderli", en: "Store Building kits in the inventory: you need them to remove buildings from the city without selling them" },
  mmMaxMod: { it: "Modifiche massime:", en: "Max changes:" },
  mmMaxModZero: { it: "(nessun limite)", en: "(no limit)" },
  mmProdMin: { it: "Edifici di produzione:", en: "Production buildings:" },
  mmProdRiga: { it: "Edifici per materiali", en: "Supplies buildings" },
  mmProdRigaTitle: {
    it: "Edifici che producono materiali in tutte le durate (5 min … 1 giorno), collegati e attivi: quelli che contano per le missioni \"Porta a termine N produzioni da …\" e per Edifici di produzione",
    en: "Buildings producing supplies in every duration (5 min … 1 day), connected and active: the ones that count for the \"Complete N productions of …\" quests and for Production buildings",
  },
  mmProdOggi: { it: (n: string) => `in città: ${n}`, en: (n: string) => `in the city: ${n}` },
  mmProdAiutoTitle: { it: "Cos'è Edifici di produzione", en: "What Production buildings is" },
  mmProdAiuto: {
    it: [
      "Serve per le missioni degli eventi \"Porta a termine N produzioni da …\" (5 min, 15 min, 1 h, 4 h, 8 h, 1 giorno): contano solo gli edifici che producono materiali in tutte queste durate, cioè i laboratori delle ere e alcuni edifici evento (Neo Piazza degli Scacchi, Neo Globo con Fontana, Stagno Koi, Fucina di Wyverntide…).",
      "Spento: l'ottimizzatore non li considera e può toglierli come ogni altro edificio.",
      "Acceso: ogni soluzione ne ha in città almeno quanti indichi nel campo (all'accensione quanti ne hai oggi, così Massimizza non te ne fa perdere). Per arrivarci tiene quelli che ci sono, ne mette dall'inventario o costruisce Fabbri dell'Età del Bronzo (2×2), che tutti possono costruire: ogni volta sceglie quello che pesa meno sul Voto.",
      "\"In città\" sono quelli collegati e attivi di oggi; la tabella a sinistra mostra quanti ce ne sono dopo le modifiche (Edifici per materiali). Se il numero non si raggiunge (città piena, Tieni al 100%, IQ protette) non compare nessuna soluzione.",
    ].join("\n"),
    en: [
      "It's for the event quests \"Complete N productions of …\" (5 min, 15 min, 1 h, 4 h, 8 h, 1 day): only buildings producing supplies in all these durations count, that is the era workshops and some event buildings (Neo Checkmate Square, Neo Fountain Globe, Koi Pond, Wyverntide Forge…).",
      "Off: the optimizer ignores them and may remove them like any other building.",
      "On: every solution keeps in the city at least as many as the field says (when turned on, the ones you have today, so Maximize doesn't make you lose any). To get there it keeps the existing ones, places some from the inventory or builds Bronze Age Blacksmiths (2×2), which anyone can build: always the one that costs the Score the least.",
      "\"In the city\" counts today's connected and active ones; the table on the left shows how many there are after the changes (Supplies buildings). If the number can't be reached (full city, Keep at 100%, QI protected) no solution shows up.",
    ].join("\n"),
  },
  mmProdMinTitle: {
    it: "Per le missioni \"Porta a termine N produzioni da …\": le soluzioni hanno in città almeno tanti edifici che producono materiali in tutte le durate (laboratori delle ere, Neo Piazza degli Scacchi, Stagno Koi…), collegati e attivi. Può tenerli, metterli dall'inventario o costruire Fabbri dell'Età del Bronzo (2×2). Spento: non contano. Acceso con il numero di oggi: Massimizza non ne fa perdere",
    en: "For the \"Complete N productions of …\" quests: solutions keep in the city at least this many buildings producing supplies in every duration (era workshops, Neo Checkmate Square, Koi Pond…), connected and active. It can keep them, place them from the inventory or build Bronze Age Blacksmiths (2×2). Off: not counted. On with today's number: Maximize doesn't make you lose any",
  },
  // ── (08/12/2026, utente) Modifica & Massimizza › "?": come funziona Massimizza ──────────
  // Ogni riga dei gruppi è "termine|spiegazione" (il termine in grassetto); stesso ordine della
  // sezione #massimizza delle guide.
  mmAiutoApri: { it: "Come funziona Massimizza", en: "How Maximize works" },
  mmAiutoTitolo: { it: "Come funziona Massimizza", en: "How Maximize works" },
  mmAiutoIntro: {
    it: "Massimizza cerca il modo migliore di migliorare la tua città con quello che hai già: toglie alcuni edifici dalla città e mette al loro posto edifici del tuo inventario. Prova migliaia di combinazioni finché non ripremi il pulsante e intanto ti mostra le migliori a destra. Tiene conto dello spazio libero e della popolazione, ma non decide dove mettere gli edifici: quello lo fa il Planner. Nel gioco non cambia niente.",
    en: "Maximize looks for the best way to improve your city with what you already have: it removes some buildings from the city and places buildings from your inventory instead. It tries thousands of combinations until you press the button again, showing the best ones on the right as it goes. It takes free space and population into account, but it doesn't decide where the buildings go: the Planner does that. Nothing changes in the game.",
  },
  mmAiutoObiettiviTit: { it: "Cosa vuoi ottenere (PF, Beni, Campi, Sped)", en: "What you want (FP, Goods, GBG, GE)" },
  mmAiutoObiettivi: {
    it: [
      "Libera|non ti interessa: può anche scendere molto.",
      "Tieni|non deve scendere sotto quello che hai oggi (meno la tolleranza).",
      "Aumenta|come Tieni, e in più Massimizza cerca di farla crescere. Ne serve almeno una; se ne scegli più di una, contano alla pari.",
      "Campi e Sped|contano attacco e difesa, dell'esercito che attacca e di quello che difende, insieme; con Tieni nemmeno la più bassa delle quattro deve calare.",
      "⚖️ Bilancia|cerca anche di rendere quelle quattro statistiche il più possibile uguali. Con Libera è spento.",
      "Tolleranza Tieni|quanto può scendere quello che è su Tieni o Aumenta: 100% = mai sotto oggi, 95% = può perdere fino al 5%.",
      "Numero con la scatola|i kit Immagazzina edificio che hai: servono per togliere un edificio senza perderlo.",
    ].join("\n"),
    en: [
      "Free|you don't care: it can even drop a lot.",
      "Keep|it must not drop below what you have today (minus the tolerance).",
      "Raise|like Keep, and Maximize also tries to make it grow. You need at least one; if you pick more than one, they count the same.",
      "GBG and GE|attack and defense of the attacking and defending army count together; with Keep not even the lowest of the four may drop.",
      "⚖️ Balance|also tries to make those four stats as equal as possible. It's off with Free.",
      "Keep tolerance|how much what is on Keep or Raise may drop: 100% = never below today, 95% = it may lose up to 5%.",
      "Number with the box|the Store Building kits you have: you need them to remove a building without losing it.",
    ].join("\n"),
  },
  mmAiutoSoluzioniTit: { it: "Le soluzioni", en: "The solutions" },
  mmAiutoSoluzioni: {
    it: [
      "Una riga per numero di modifiche|per ogni numero di edifici tolti e messi resta la soluzione migliore: scegli il compromesso fra guadagno e fatica che preferisci.",
      "Tolti, Messi, Mod.|quanti edifici togli, quanti ne metti e il totale. Tolti in rosso: togli più edifici dei kit Immagazzina che hai (quelli in più vanno venduti).",
      "PF, Beni, Campi, Sped|quanto cambiano rispetto a oggi.",
      "Voto|quanto la soluzione fa crescere quello che hai messo su Aumenta, in punti: 100 è più o meno il massimo possibile. Passandoci sopra vedi da dove arriva.",
      "In cima, sopra la linea arancione|le migliori in assoluto per PF, Beni, Campi e Spedizioni, anche se hanno un Voto più basso.",
      "Un clic|carica la soluzione: nelle liste vedi cosa togliere e cosa mettere, e la tabella qui a sinistra mostra cosa cambia. Poi la puoi disporre col Planner.",
      "Ripremere Massimizza|la ricerca riparte dalle soluzioni trovate; Azzera i risultati la fa ripartire da zero; Salva e Carica risultati la riprendono un'altra volta.",
    ].join("\n"),
    en: [
      "One row per number of changes|for each number of buildings removed and placed the best solution stays: pick the trade-off between gain and effort you like.",
      "Rem., Plac., Chg.|how many buildings you remove, how many you place and the total. Rem. in red: you remove more buildings than the Store Building kits you have (the extra ones must be sold).",
      "FP, Goods, GBG, GE|how much they change compared with today.",
      "Score|how much the solution raises what you set to Raise, in points: 100 is about the best possible. Hover it to see where it comes from.",
      "At the top, above the orange line|the very best for FP, Goods, GBG and Guild Expeditions, even with a lower Score.",
      "One click|loads the solution: the lists show what to remove and what to place, and the table on the left shows what changes. Then you can lay it out with the Planner.",
      "Pressing Maximize again|the search restarts from the solutions found; Clear results starts from scratch; Save and Load results pick it up another time.",
    ].join("\n"),
  },
  mmAiutoLimitiTit: { it: "Limiti e protezioni", en: "Limits and protections" },
  mmAiutoLimiti: {
    it: [
      "Modifiche massime|al massimo quanti edifici togliere e mettere in tutto (0 = nessun limite).",
      "Proteggi IQ|le azioni e le statistiche delle Incursioni Quantiche accese non scendono sotto la percentuale scelta.",
      "Proteggi produzioni|non toglie gli edifici che danno frammenti dei kit accesi; il puzzle protegge tutti quelli che danno frammenti di qualsiasi cosa.",
      "Edifici di produzione|per le missioni \"Porta a termine N produzioni da …\": in città restano almeno tanti edifici che producono materiali in tutte le durate; se mancano mette quelli dell'inventario o costruisce Fabbri dell'Età del Bronzo. Acceso parte dal numero di oggi (quanti non perderne). Se il minimo non si raggiunge (Tieni al 100%, IQ protette, città piena) non compare nessuna soluzione.",
      "Proteggi gli edifici militari|non toglie la Tana dei furfanti, le caserme e gli altri edifici che addestrano truppe.",
      "Termina Prod. Spec.|conta anche quanto rende usare i TPS prodotti sull'edificio bersaglio scelto nella tabella.",
      "Edifici limitati|di solito esclusi, perché scadono; accendilo per usarli.",
      "Solo edifici senza strada|dall'inventario mette solo edifici che non chiedono strada: utile se la città è molto piena.",
      "Lucchetto dei beni|nella tabella, accanto ai beni delle ere passate: chiuso, non toglie chi produce i beni di quell'era.",
      "Sempre|rispetta il limite di copie degli edifici unici (es. Mercati Eterni) e non propone mai gli edifici dei set.",
    ].join("\n"),
    en: [
      "Max changes|at most how many buildings to remove and place in total (0 = no limit).",
      "Protect QI|the actions and stats of the Quantum Incursions turned on don't drop below the chosen percentage.",
      "Protect productions|it doesn't remove the buildings that give fragments of the kits turned on; the puzzle protects every building that gives fragments of anything.",
      "Production buildings|for the \"Complete N productions of …\" quests: the city keeps at least this many buildings producing supplies in every duration; if some are missing it places them from the inventory or builds Bronze Age Blacksmiths. When turned on it starts from today's number (so you lose none). If the minimum can't be reached (Keep at 100%, QI protected, full city) no solution shows up.",
      "Protect military buildings|it doesn't remove the Rogues' Den, the barracks and the other buildings that train troops.",
      "Using the FSPs produced|also counts what using the Finish Special Productions produced on the target building chosen in the table is worth.",
      "Limited buildings|usually left out, because they expire; turn it on to use them.",
      "Only buildings without road|from the inventory it only places buildings that need no road: useful if the city is very full.",
      "Goods padlock|in the table, next to the goods of past ages: closed, it doesn't remove the producers of that age's goods.",
      "Always|it respects the copy limit of unique buildings (e.g. Eternal Markets) and never suggests set buildings.",
    ].join("\n"),
  },
  mmAiutoConsigliTit: { it: "Consigli", en: "Tips" },
  mmAiutoConsigli: {
    it: [
      "Per iniziare|una sola statistica su Aumenta e le altre su Tieni.",
      "Pazienza|lascialo cercare almeno un paio di minuti: più cerca, migliori sono le soluzioni. Ogni ricerca ha una parte di caso, quindi due ricerche possono dare risultati un po' diversi.",
      "Prima di demolire|è uno strumento sperimentale: controlla sempre la soluzione nel Planner e nel gioco.",
    ].join("\n"),
    en: [
      "To start|just one stat on Raise and the others on Keep.",
      "Patience|let it search for at least a couple of minutes: the longer it searches, the better the solutions. Every search involves some chance, so two searches may give slightly different results.",
      "Before demolishing|it's an experimental tool: always check the solution in the Planner and in the game.",
    ].join("\n"),
  },
  mmAiutoGuida: { it: "Guida completa", en: "Full guide" },
  mmMaxModTitle: { it: "Al massimo quante modifiche (edifici tolti + edifici messi) può fare una soluzione: il motore cerca la migliore entro il limite. 0 = nessun limite", en: "At most how many changes (buildings removed + buildings placed) a solution can make: the engine looks for the best within the limit. 0 = no limit" },
  mmSenzaStrada: { it: "Includi solo edifici senza strada", en: "Include only buildings without road" },
  mmSenzaStradaTitle: { it: "Dall'inventario si mettono solo edifici che non richiedono strada: nelle città molto dense quelli con strada sono difficili da piazzare davvero", en: "Only buildings that don't need a road are placed from the inventory: in very dense cities those with a road are hard to actually place" },
  mmCkSalva: { it: "Salva risultati", en: "Save results" },
  mmCkSalvaTitle: { it: "Scarica un file con le soluzioni trovate e tutte le impostazioni del pannello, per continuare la ricerca un'altra volta", en: "Download a file with the solutions found and all the panel settings, to continue the search another time" },
  mmCkCarica: { it: "Carica risultati", en: "Load results" },
  mmCkCaricaTitle: { it: "Apre un file salvato: rimette le impostazioni e le soluzioni, ricalcolate con la città di adesso; MASSIMIZZA riparte da lì", en: "Open a saved file: restores the settings and the solutions, recalculated with the current city; MAXIMIZE continues from there" },
  mmAMano: { it: "✋ {n} modifiche fatte a mano: restano in tutte le soluzioni", en: "✋ {n} manual changes: they stay in every solution" },
  mmManoCambiate: { it: "Hai cambiato le modifiche fatte a mano: rilancia MASSIMIZZA per avere soluzioni che le tengano", en: "You changed the changes made by hand: run MAXIMIZE again to get solutions that keep them" },
  mmAManoTitle: { it: "Quello che hai tolto o aggiunto a mano in Modifica città c'è sempre: la ricerca parte da lì, conta il suo spazio e la sua popolazione, e cerca il resto. Il numero di modifiche delle soluzioni e il limite di modifiche contano solo quelle della ricerca.", en: "What you removed or added by hand in Edit city is always there: the search starts from it, counts its space and population, and looks for the rest. The number of changes of the solutions and the change limit count only the search's own changes." },
  mmLucchettoAperto: { it: "Metti il lucchetto: MASSIMIZZA non toglierà questo edificio (e non lo puoi togliere a mano)", en: "Lock: MAXIMIZE will not remove this building (and you cannot remove it by hand)" },
  mmLucchettoChiuso: { it: "Lucchetto chiuso: MASSIMIZZA non toglie questo edificio. Clic per toglierlo", en: "Locked: MAXIMIZE does not remove this building. Click to unlock" },
  mmLucchettiTutti: { it: "{n} edifici col lucchetto: clic per toglierli tutti", en: "{n} locked buildings: click to unlock them all" },
  mmLucchettiNessuno: { it: "Nessun edificio col lucchetto", en: "No locked buildings" },
  mmLucchettoOpzioni: { it: "Già protetto: MASSIMIZZA non lo toglie con le opzioni di adesso (GE, militari, produzioni protette, beni di ere bloccate…). Clic per bloccarlo comunque: resta bloccato anche se cambi le opzioni", en: "Already protected: MAXIMIZE does not remove it with the current options (GBs, military, protected productions, locked-era goods…). Click to lock it anyway: it stays locked even if you change the options" },
  mmCkAzzera: { it: "Azzera i risultati", en: "Clear results" },
  mmCkAzzeraTitle: { it: "Toglie le soluzioni dalla lista e azzera il tempo: la prossima ricerca riparte da zero (le impostazioni restano)", en: "Removes the solutions from the list and resets the time: the next search starts from scratch (settings stay)" },
  mmCkNonValido: { it: "File non valido", en: "Invalid file" },
  mmCkAltraCitta: { it: "Il file è di un'altra città ({nome})", en: "The file belongs to another city ({nome})" },
  mmCkCaricate: { it: "Caricate {n} soluzioni.", en: "{n} solutions loaded." },
  mmCkScartate: { it: "{n} non più valide: la città è cambiata.", en: "{n} no longer valid: the city has changed." },
  mmMixPf: { it: "PF", en: "FP" },
  plannerEditLimite: { it: (n: number) => `Non se ne possono mettere altri: in città ne ${n === 1 ? "sta al massimo uno" : `stanno al massimo ${n}`} di questa famiglia, a qualsiasi livello`, en: (n: number) => `No more can be placed: the city can hold at most ${n} of this family, at any level` },
  // (07/12/2026, utente) Massimizza: Libera, Tieni, Aumenta al posto degli slider
  mmModiTitle: { it: "Per ogni statistica: Libera = non conta, può anche scendere molto; Tieni = non sotto la tolleranza rispetto a oggi; Aumenta = come Tieni e in più farla crescere (più statistiche su Aumenta contano alla pari). Per Campi e Spedizioni conta il totale delle quattro statistiche, cercando di bilanciarle", en: "For each stat: Free = doesn't count, it may even drop a lot; Keep = not below the tolerance compared to today; Raise = like Keep and also make it grow (several stats set to Raise count equally). For GBG and Expeditions the total of the four stats counts, trying to balance them" },
  mmModoLibera: { it: "Libera", en: "Free" },
  mmBilanciaTitle: { it: "Bilancia: rende le quattro statistiche (attacco e difesa, rossi e blu) il più uguali possibile. Conta come un Aumenta in più; con Libera è spento", en: "Balance: makes the four stats (attack and defense, red and blue) as equal as possible. It counts as one more Raise; off with Free" },
  mmModoTieni: { it: "Tieni", en: "Keep" },
  mmModoAumenta: { it: "Aumenta", en: "Raise" },
  mmModoLiberaTitle: { it: "Non conta: può anche scendere molto", en: "Doesn't count: it may even drop a lot" },
  mmModoTieniTitle: { it: "Non deve scendere sotto la tolleranza rispetto a oggi", en: "Must not drop below the tolerance compared to today" },
  mmModoAumentaTitle: { it: "Non deve scendere sotto la tolleranza e Massimizza cerca di farla crescere", en: "Must not drop below the tolerance and Maximize tries to make it grow" },
  mmTolleranza: { it: "Tolleranza Tieni:", en: "Keep tolerance:" },
  mmTolleranzaTitle: { it: "Le statistiche su Tieni e Aumenta non scendono sotto questa percentuale di oggi (100% = mai sotto oggi)", en: "Stats set to Keep and Raise don't drop below this percentage of today (100% = never below today)" },
  mmNessunAumenta: { it: "Metti almeno una statistica su Aumenta o accendi un Bilancia", en: "Set at least one stat to Raise or turn on a Balance" },
  mmMixBeni: { it: "Beni", en: "Goods" },
  iqProteggi: { it: "Proteggi IQ:", en: "Protect QI:" },
  iqProteggiTitle: {
    it: "Incursioni Quantiche da non perdere: le soluzioni le tengono almeno alla soglia di oggi (si può anche togliere un edificio IQ se un altro lo sostituisce)",
    en: "Quantum Incursions values not to lose: the solutions keep them at least at the threshold of today (a QI building can be removed if another one replaces it)",
  },
  iqAzioni: { it: "Azioni", en: "Actions" },
  iqRosse: { it: "Rosse", en: "Red" },
  iqBlu: { it: "Blu", en: "Blue" },
  beniSbloccatiTitle: { it: "Clicca per proteggere: Massimizza non toglierà gli edifici della città che producono i beni di quest'era", en: "Click to protect: Maximize won't remove the city buildings that produce this age's goods" },
  beniBloccatiTitle: { it: "Protetti: Massimizza non toglie gli edifici della città che producono i beni di quest'era. Clicca per sbloccare", en: "Protected: Maximize doesn't remove the city buildings that produce this age's goods. Click to unlock" },
  protProd: { it: "Proteggi produzioni:", en: "Protect productions:" },
  protProdTitle: { it: "Le soluzioni non tolgono gli edifici della città che danno frammenti delle produzioni accese", en: "Solutions don't remove the city buildings that give fragments of the productions turned on" },
  protMil: { it: "Proteggi gli edifici militari", en: "Protect military buildings" },
  protMilTitle: { it: "Le soluzioni non tolgono gli edifici militari (Tana dei furfanti, caserme e gli altri che addestrano le truppe): non danno PF né Campi, ma servono per le battaglie.", en: "Solutions don't remove military buildings (Rogue Den, barracks and the others that train troops): they give no FP or GBG stats, but you need them for battles." },
  iqSoglia: { it: "Almeno questa percentuale dei valori IQ di oggi", en: "At least this percentage of today's QI values" },
  iqAzioniRiga: { it: "Azioni in più", en: "Extra actions" },
  iqSottotitolo: {
    it: "Incursioni Quantiche: azioni in più dagli edifici e attacco e difesa con i bonus dei GE, come in Città › Valori militari",
    en: "Quantum Incursions: extra actions from buildings and attack and defense with GB bonuses, as in City › Military values",
  },
  tpsUsaTps: { it: "Includi l'uso dei Termina Prod. Spec. prodotti", en: "Include using the FSPs produced" },
  tpsUsaTpsTitle: {
    it: "Acceso: la Differenza e Massimizza PF & beni contano anche i PF e i beni dei TPS prodotti usati sul bersaglio. Spento: solo la produzione della città.",
    en: "On: the Difference and Maximize FP & goods also count the FP and goods from using the FSPs produced on the target. Off: city production only.",
  },
  tpsTuttoFerma: { it: "Ferma", en: "Stop" },
  tpsTuttoTitle: {
    it: "Prova moltissime combinazioni fra edifici da togliere dalla città e da mettere dall'inventario, con popolazione e spazio che bastano, per far crescere le statistiche su Aumenta senza far scendere quelle su Tieni. Lo spazio è una stima (area più mezza strada): la verifica vera la fa il Planner",
    en: "Tries a great many combinations of buildings to remove from the city and to place from the inventory, with enough population and space, to raise the stats set to Raise without lowering those set to Keep. Space is an estimate (area plus half a road): the Planner does the real check",
  },
  tpsTuttoColModifiche: { it: "Modifiche", en: "Changes" },
  tpsTuttoColModificheCorto: { it: "Mod.", en: "Chg." },
  tpsTuttoColCampiTotTitle: {
    it: "Quanto cambia il totale delle quattro statistiche dei Campi, alleati compresi",
    en: "How the total of the four GBG stats changes, allies included",
  },
  tpsTuttoColBeni: { it: "Beni", en: "Goods" },
  tpsTuttoColVoto: { it: "Voto", en: "Score" },
  tpsTuttoColVotoTitle: {
    it: "Quanto crescono le statistiche su Aumenta, in punti: ognuna conta come frazione del massimo che si può ottenere puntando solo su quella, e più statistiche su Aumenta contano alla pari; 100 = il massimo su tutte. Per Campi e Spedizioni conta metà la statistica più bassa e metà il totale delle quattro",
    en: "How much the stats set to Raise grow, in points: each counts as a fraction of the most it can reach aiming at it alone, and several stats set to Raise count equally; 100 = the most on all of them. For GBG and GE half the lowest stat and half the total of the four count",
  },
  tpsTuttoVotoParti: { it: "PF {pf} · Beni {beni} · Campi {campi} · Sped {sped}", en: "FP {pf} · Goods {beni} · GBG {campi} · GE {sped}" },
  tpsTuttoVotoBilancia: { it: " · Bilancia Campi {c} · Bilancia Sped {s}", en: " · Balance GBG {c} · Balance GE {s}" },
  tpsTuttoScegli: { it: "Usa questa soluzione: sostituisce le modifiche della ricerca, quelle fatte a mano restano", en: "Use this solution: it replaces the search's changes, the ones made by hand stay" },
  tpsColDiff: { it: "Differenza", en: "Difference" },
  tpsColDiffTitle: { it: "Finale meno \"Oggi con TPS\": quanto guadagni (verde) o perdi (rosso) al giorno con le modifiche", en: "Final minus \"Today with FSPs\": what you gain (green) or lose (red) per day with the changes" },
  tpsColRendOggi: { it: "TPS oggi × bersaglio", en: "FSPs today × target" },
  tpsColRendDopo: { it: "TPS dopo × bersaglio", en: "FSPs after × target" },
  tpsColRendTitle: { it: "TPS al giorno (interi, con i decimali) moltiplicati per una raccolta del bersaglio", en: "FSPs per day (whole, with decimals) multiplied by one collection of the target" },
  mxCaselle: { it: "Caselle", en: "Tiles" },
  mxCaselleTitle: { it: "Caselle liberate meno caselle degli edifici aggiunti", en: "Tiles freed minus tiles of the added buildings" },
  mxSpazio: { it: (n: number) => `Mancano ${n} caselle: non è detto che il Planner riesca a liberarle`, en: (n: number) => `${n} tiles short: the Planner may not manage to free them` },
  mxPop: { it: "Popolazione insufficiente", en: "Not enough population" },
  mxPopNota: { it: "Senza popolazione gli edifici non si possono posizionare", en: "Without population the buildings can't be placed" },
  mxTitolo: { it: "Incrementa una produzione", en: "Boost a production" },
  mxApplica: { it: "Applica in Modifica", en: "Apply in Edit" },
  mxApplicaNota: { it: "Sostituisce le modifiche già presenti in Modifica", en: "Replaces the changes already in Edit" },
  plannerEditRemoved: { it: "Tolti:", en: "Removed:" },
  plannerEditAdded: { it: "Aggiunti:", en: "Added:" },
  plannerEditCells: { it: "celle", en: "cells" },
  plannerEditFree: { it: "Celle libere per le strade:", en: "Cells left for roads:" },
  plannerEditFreeNow: {
    it: (l: number, s: number) => `(oggi ${l}; la città usa ${s} strade)`,
    en: (l: number, s: number) => `(now ${l}; the city uses ${s} roads)`,
  },
  plannerEditWarnGe: {
    it: "Hai tolto un Grande Edificio: nel gioco non torna in inventario, eliminarlo è definitivo.",
    en: "You removed a Great Building: in the game it does not go back to the inventory, deleting it is permanent.",
  },
  plannerEditWarnChain: {
    it: (n: string) => `Anelli di catena senza il loro inizio (verranno trattati come edifici normali): ${n}.`,
    en: (n: string) => `Chain links without their start (they will be treated as normal buildings): ${n}.`,
  },
  plannerEditWarnNoSpace: {
    it: "Non c'è spazio: gli edifici occupano tutte le celle sbloccate.",
    en: "No space: the buildings take up all the unlocked cells.",
  },
  plannerEditWarnSpace: {
    it: (s: number, l: number, d: number) => `Spazio stretto: oggi la città usa ${s} strade, dopo le modifiche restano ${l} celle libere. Il Planner dovrebbe risparmiare almeno ${d} strade: non è detto che ci riesca, alcuni edifici potrebbero restare fuori.`,
    en: (s: number, l: number, d: number) => `Tight space: the city uses ${s} roads now, ${l} free cells are left after the changes. The Planner would have to save at least ${d} roads: it may not manage, some buildings may not fit.`,
  },
  plannerEditWarnMaybe: {
    it: (l: number, s: number) => `Sulla carta c'è spazio (${l} celle libere per le strade, oggi la città ne usa ${s}), ma non è detto che gli edifici aggiunti ci stiano: dipende da quanto il Planner riesce a ottimizzare.`,
    en: (l: number, s: number) => `On paper there is room (${l} free cells for roads, the city uses ${s} now), but the added buildings may not fit: it depends on how well the Planner can optimize.`,
  },
  plannerEditDeltaTitle: { it: "Cosa cambia con queste modifiche", en: "What these changes do" },
  plannerEditDeltaArea: { it: "Celle occupate dagli edifici", en: "Cells taken by buildings" },
  plannerEditDeltaEraMax: {
    it: (n: number, era: string) => `Valori all'era massima (${era}) per ${n} ${n === 1 ? "edificio" : "edifici"} del Database: la tua città è a un'altra era (o non è importata), i valori veri sono diversi.`,
    en: (n: number, era: string) => `Values at the highest age (${era}) for ${n} Database ${n === 1 ? "building" : "buildings"}: your city is at another age (or not imported), the real values are different.`,
  },
  plannerEditDeltaNoData: {
    it: (n: number) => `${n} ${n === 1 ? "edificio" : "edifici"} senza dati: nella tabella c'è solo la loro area.`,
    en: (n: number) => `${n} ${n === 1 ? "building" : "buildings"} without data: the table only counts their area.`,
  },
  plannerEditDeltaAllies: {
    it: (n: number) => `Negli edifici tolti ${n === 1 ? "c'è 1 alleato" : `ci sono ${n} alleati`}: i loro valori non sono nella tabella, ricordati di spostarli.`,
    en: (n: number) => `The removed buildings host ${n} ${n === 1 ? "ally" : "allies"}: their values are not in the table, remember to move them.`,
  },
  plannerEditInCity: { it: "In città", en: "In the city" },
  plannerEditSearch: { it: "Cerca…", en: "Search…" },
  plannerEditLevelLabel: { it: "Livello", en: "Level" },
  plannerEditAdd: { it: "Aggiungi", en: "Add" },
  plannerEditFromInventory: { it: "Inventario", en: "Inventory" },
  plannerSpaceTab: { it: "Spazio vuoto", en: "Empty space" },
  plannerSpaceIntro: { it: "Riserva un rettangolo delle misure esatte (larghezza × altezza, niente rotazione): il Planner lo dispone come un edificio esistente, con o senza strada. Sulla mappa ha il bordo verde (con strada) o blu (senza); nel PNG resta vuoto e non va nei file esportati.", en: "Reserve a rectangle of the exact size (width × height, no rotation): the Planner places it like an existing building, with or without road. On the map it has a green (with road) or blue (without) border; in the PNG it stays empty and it isn't exported." },
  plannerSpaceW: { it: "Larg.", en: "Width" },
  plannerSpaceH: { it: "Alt.", en: "Height" },
  plannerSpaceRoad: { it: "Con strada", en: "With road" },
  plannerSpaceAdd: { it: "Aggiungi", en: "Add" },
  plannerSpaceItem: { it: (w: number, h: number) => `Spazio vuoto ${w}×${h}`, en: (w: number, h: number) => `Empty space ${w}×${h}` },
  plannerSpaceWithRoad: { it: "con strada", en: "with road" },
  plannerSpaceNoRoad: { it: "senza strada", en: "without road" },
  plannerSpaceRemove: { it: "Togli questo spazio", en: "Remove this space" },
  plannerSpaceCount: { it: "Spazi vuoti:", en: "Empty spaces:" },
  plannerEditFromDatabase: { it: "Database", en: "Database" },
  plannerEditNoResults: { it: "Nessun edificio trovato.", en: "No buildings found." },
  plannerEditNoInventory: {
    it: "Inventario vuoto: importalo con la bacchetta magica.",
    en: "Empty inventory: import it with the magic wand.",
  },
  plannerEditTypeToSearch: {
    it: "Scrivi almeno 2 lettere per cercare nel database (anche Grandi Edifici, eventi, negozi).",
    en: "Type at least 2 letters to search the database (Great Buildings, events, shops too).",
  },
  plannerEditMoreResults: {
    it: (n: number) => `…e altri ${n}: affina la ricerca.`,
    en: (n: number) => `…and ${n} more: refine the search.`,
  },
  plannerPngChangesTitle: { it: "Modifiche alla città", en: "City changes" },
  plannerPngRemovedTitle: {
    it: (n: number, c: number) => `Tolti: ${n} ${n === 1 ? "edificio" : "edifici"} (−${c} celle)`,
    en: (n: number, c: number) => `Removed: ${n} ${n === 1 ? "building" : "buildings"} (−${c} cells)`,
  },
  plannerPngAddedTitle: {
    it: (n: number, c: number) => `Aggiunti: ${n} ${n === 1 ? "edificio" : "edifici"} (+${c} celle)`,
    en: (n: number, c: number) => `Added: ${n} ${n === 1 ? "building" : "buildings"} (+${c} cells)`,
  },
  plannerPngChangesNote: {
    it: "Sulla mappa gli edifici aggiunti hanno il bordo bianco.",
    en: "On the map, added buildings have a white border.",
  },
  plannerLevel: { it: (n: number) => `Liv. ${n}`, en: (n: number) => `Lv. ${n}` },
  plannerVideo: { it: "🎬 VIDEO TUTORIAL", en: "🎬 VIDEO TUTORIAL" },
  plannerVideoTitle: { it: "Video tutorial del Planner", en: "Planner video tutorial" },
  plannerImportJson: { it: "📂 Importa JSON", en: "📂 Import JSON" },
  plannerImportJsonTitle: {
    it: "Carica l'export JSON della mappa di un'altra città (pulsante JSON del pannello MAPPA) per provarci il Planner. Non viene salvato.",
    en: "Loads the JSON map export of another city (JSON button of the MAP panel) to try the Planner on it. It is not saved.",
  },
  plannerImportedTitle: { it: "Il Planner sta usando questa città importata", en: "The Planner is using this imported city" },
  plannerProfileCity: { it: "↩ Città del profilo", en: "↩ Profile city" },
  plannerJsonIgnored: {
    it: (n: number, ids: string) => `⚠️ ${n} ${n === 1 ? "pezzo saltato" : "pezzi saltati"} perché non ne conosco le dimensioni: ${ids}`,
    en: (n: number, ids: string) => `⚠️ ${n} ${n === 1 ? "piece" : "pieces"} skipped (unknown size): ${ids}`,
  },
  plannerUnsuitable: {
    it: "City Builder: città non adatta (servono almeno 4 edifici con strada e spazio attorno al municipio) — uso il motore semplice.",
    en: "City Builder: city not suitable (at least 4 road buildings and space around the town hall are needed) — using the simple engine.",
  },
  plannerSetsTitle: { it: "Set di edifici non gestiti.", en: "Building sets not supported." },
  plannerSetsBody: {
    it: (n: number) => `La città ha ${n === 1 ? "un edificio" : `${n} edifici`} di vecchi set a bonus di adiacenza (il bonus cresce con i pezzi diversi del set che si toccano): il Planner non li tiene vicini fra loro, quindi ${n === 1 ? "verrà disposto" : "verranno disposti"} come edifici normali e il bonus del set può andare perso.`,
    en: (n: number) => `Your city has ${n === 1 ? "a building" : `${n} buildings`} from old adjacency-bonus sets (the bonus grows with the different set pieces touching each other): the Planner does not keep them together, so ${n === 1 ? "it will be placed" : "they will be placed"} as normal buildings and the set bonus may be lost.`,
  },
  plannerSetsList: { it: "Edifici:", en: "Buildings:" },
  plannerClose: { it: "Chiudi", en: "Close" },
  plannerCloseNotice: { it: "Chiudi avviso", en: "Close notice" },
  plannerMilitaryTitle: { it: "Edifici militari.", en: "Military buildings." },
  plannerMilitaryIn: { it: "In città c'è", en: "Your city has" },
  plannerAnd: { it: "e", en: "and" },
  plannerMilitaryBody: {
    it: "che produce ogni 24 ore le truppe di un edificio militare anche se non è collegato alla strada. Scegli quali edifici militari collegare comunque alla strada (gli altri vengono trattati come edifici senza strada); cambiare una scelta riavvia il Planner.",
    en: "which produces the units of a military building every 24 hours even if it is not connected to a road. Choose which military buildings to connect to the road anyway (the others are treated as buildings without road); changing a choice restarts the Planner.",
  },
  plannerSwitchLocked: { it: "Ferma o azzera il Planner per cambiare", en: "Pause or reset the Planner to change it" },
  plannerSwitchOn: { it: "Collegato alla strada", en: "Connected to the road" },
  plannerSwitchOff: { it: "Senza strada", en: "No road" },
  plannerTwoLaneTag: { it: " (due corsie)", en: " (two lanes)" },
  plannerTwoLaneRoad: { it: "Strada asfaltata", en: "Two-lane road" },
  plannerScenarioConnector: { it: (n: number) => `Raccordo a ${n}`, en: (n: number) => `Connector ${n}` },
  plannerScenarioCurrent: { it: "Configurazione attuale", en: "Current layout" },
  plannerScenarioPinwheel: { it: "Girandola", en: "Pinwheel" },
  plannerScenarioPinwheel2: { it: "Girandola 2", en: "Pinwheel 2" },
  plannerPhaseTwoLane: { it: "Preparazione delle strade a due corsie…", en: "Preparing the two-lane roads…" },
  plannerPhaseStart: { it: (n: number) => `Scelta della partenza migliore (${n} prove)…`, en: (n: number) => `Choosing the best start (${n} trials)…` },
  plannerPhaseTownhall: { it: "Scelta della posizione del municipio…", en: "Choosing the town hall position…" },
  plannerPhaseTitle: { it: "Lo scenario sta preparando la ricerca: non è bloccato, sta lavorando", en: "The scenario is preparing the search: it isn't stuck, it's working" },
  plannerStatsPlaced: { it: "Con strada", en: "With road" },
  plannerStatsNoRoad: { it: "Senza strada", en: "Without road" },
  plannerMissingWithRoad: { it: "Edifici con strada non piazzati", en: "Buildings with road not placed" },
  plannerMissingNoRoad: { it: "Edifici senza strada non piazzati", en: "Buildings without road not placed" },
  plannerStatsRoads: { it: "Strade", en: "Roads" },
  plannerStatsCorners: { it: "Angoli", en: "Corners" },
  plannerStatsCornersTitle: {
    it: "Angoli di 90° del contorno di edifici e strade (esclusi quelli contro il bordo della mappa): meno angoli, riempimento più facile",
    en: "90° corners of the outline of buildings and roads (excluding those against the map border): fewer corners, easier filling",
  },
  plannerStatsLayouts: { it: "prove", en: "attempts" },
  plannerMoveAllTitle: { it: "Sposta l'intera città (edifici e strade) di una cella", en: "Moves the whole city (buildings and roads) by one cell" },
  plannerMirror: { it: "Specchia", en: "Mirror" },
  plannerMirrorTitle: {
    it: "Specchia l'intera città (edifici e strade): i collegamenti restano gli stessi",
    en: "Mirrors the whole city (buildings and roads): connections stay the same",
  },
  plannerMirrorH: { it: "Specchia in orizzontale (destra ↔ sinistra)", en: "Mirror horizontally (right ↔ left)" },
  plannerMirrorV: { it: "Specchia in verticale (alto ↔ basso)", en: "Mirror vertically (top ↔ bottom)" },
  plannerEdit: { it: "✏ Modifica", en: "✏ Edit" },
  plannerEditTitle: {
    it: "Apre la mappa nell'editor (nuova scheda): sposta e togli edifici e strade, poi \"Applica al Planner\"",
    en: "Opens the map in the editor (new tab): move and remove buildings and roads, then \"Apply to Planner\"",
  },
  plannerEditLockedTitle: {
    it: "Metti in pausa il Planner (⏸ Pausa) per modificare la mappa nell'editor",
    en: "Pause the Planner (⏸ Pause) to edit the map in the editor",
  },
  plannerJsonTitle: {
    it: "Scarica questo scenario in JSON (solo la città: edifici e strade). Si apre in Forge Hammer, nel Planner (Importa JSON) o tra le città (Importa da JSON)",
    en: "Downloads this scenario as JSON (city only: buildings and roads). It opens in Forge Hammer, in the Planner (Import JSON) or among the cities (Import from JSON)",
  },
  plannerDeleteTitle: {
    it: "Elimina questo scenario: la sua ricerca si ferma e le altre proseguono",
    en: "Deletes this scenario: its search stops and the others continue",
  },
  plannerPopupBlocked: {
    it: "Il browser ha bloccato la finestra dell'editor: consenti i popup per questo sito.",
    en: "The browser blocked the editor window: allow popups for this site.",
  },
  plannerEditorRestarted: {
    it: "Il Planner è stato azzerato o riavviato dopo l'apertura dell'editor: riaprilo con ✏ Modifica.",
    en: "The Planner was reset or restarted after the editor was opened: open it again with ✏ Edit.",
  },
  plannerEditorPauseFirst: {
    it: "Metti in pausa il Planner (⏸ Pausa) prima di applicare le modifiche.",
    en: "Pause the Planner (⏸ Pause) before applying the changes.",
  },
  plannerAppliedTo: { it: (n: string) => `Applicata a ${n}`, en: (n: string) => `Applied to ${n}` },
  // errori delle modifiche dall'editor (editorPonte.ts, dueCorsie.ts)
  plannerErrInvalidData: { it: (m: string) => `Dati non validi: ${m}`, en: (m: string) => `Invalid data: ${m}` },
  plannerErrNewBuilding: {
    it: (n: string) => `${n}: edificio nuovo o duplicato (il Planner usa solo gli edifici della città)`,
    en: (n: string) => `${n}: new or duplicated building (the Planner only uses the city's buildings)`,
  },
  plannerErrTownHallRemoved: { it: "Il municipio non si può togliere.", en: "The town hall cannot be removed." },
  plannerErrChainBroken: {
    it: (n: string) => `${n}: catena spezzata, sposta o togli tutti i suoi pezzi insieme.`,
    en: (n: string) => `${n}: broken chain, move or remove all its pieces together.`,
  },
  plannerErrChainLoose: {
    it: (n: string) => `${n}: anello staccato, va attaccato all'inizio di una catena o a un altro anello.`,
    en: (n: string) => `${n}: detached link, attach it to the start of a chain or to another link.`,
  },
  plannerErrChainRingRemoved: {
    it: (n: string) => `${n}: anello tolto da solo; rimettilo in una catena oppure togli anche l'inizio di una catena.`,
    en: (n: string) => `${n}: link removed on its own; put it back in a chain or also remove the start of a chain.`,
  },
  plannerErrChainShape: {
    it: (n: string) => `${n}: catena montata in una forma che il Planner non gestisce.`,
    en: (n: string) => `${n}: chain assembled in a shape the Planner does not handle.`,
  },
  plannerErrRoad: { it: "strada", en: "road" },
  plannerErrOthers: { it: (n: number) => ` e altri ${n}`, en: (n: number) => ` and ${n} more` },
  plannerErrOutside: { it: (l: string) => `Fuori dall'area sbloccata: ${l}.`, en: (l: string) => `Outside the unlocked area: ${l}.` },
  plannerErrOverlap: { it: (l: string) => `Sovrapposti: ${l}.`, en: (l: string) => `Overlapping: ${l}.` },
  plannerErrFillRoads: {
    it: "Durante il completamento le strade devono restare dove sono.",
    en: "During the completion the roads must stay where they are.",
  },
  plannerErrFillTownHall: {
    it: "Durante il completamento il municipio deve restare dov'è.",
    en: "During the completion the town hall must stay where it is.",
  },
  plannerErrFillMissing: {
    it: "Durante il completamento gli edifici con strada si possono spostare ma non togliere o aggiungere.",
    en: "During the completion road buildings can be moved but not removed or added.",
  },
  plannerErrDetached: {
    it: (l: string) => `Edifici con strada non attaccati a una strada: ${l}.`,
    en: (l: string) => `Road buildings not attached to a road: ${l}.`,
  },
  plannerErrTwoLaneMisaligned: {
    it: "Strade a due corsie sfalsate: due blocchi 2×2 che si toccano devono essere allineati.",
    en: "Misaligned two-lane roads: two touching 2×2 blocks must be aligned.",
  },
  plannerErrTwoLaneDisconnected: {
    it: "Strade a due corsie non collegate al municipio (direttamente o tramite altri blocchi 2×2 allineati).",
    en: "Two-lane roads not connected to the town hall (directly or through other aligned 2×2 blocks).",
  },
  plannerErrTwoLaneDetached: {
    it: (l: string) => `Edifici che richiedono due corsie senza una strada 2×2 collegata accanto: ${l}.`,
    en: (l: string) => `Buildings requiring two lanes without a connected 2×2 road next to them: ${l}.`,
  },
  // ── Database › Kit (13/12/2026) ──
  kcCatalogo: { it: "Kit", en: "Kits" },
  kcFiltriHelp: { it: "Tipo di kit (aggiornamento o selezione), rarità e origine: prodotto da edifici (se ne raccolgono i frammenti) oppure solo da eventi e negozio.", en: "Kit type (upgrade or selection), rarity and origin: produced by buildings (you collect their fragments) or only from events and the shop." },
  kcTipoAgg: { it: "Aggiornamento", en: "Upgrade" },
  kcTipoSel: { it: "Selezione", en: "Selection" },
  kcTipoRid: { it: "Riduzione", en: "Shrink" },
  kcRaritaBase: { it: "Base", en: "Basic" },
  kcRaritaArgento: { it: "Argento", en: "Silver" },
  kcRaritaOro: { it: "Oro", en: "Golden" },
  kcRaritaPlatino: { it: "Platino", en: "Platinum" },
  kcRaritaAsceso: { it: "Asceso", en: "Ascended" },
  kcOrigineTutti: { it: "Tutti", en: "All" },
  kcOrigineEdifici: { it: "Da edifici", en: "From buildings" },
  kcOrigineEventi: { it: "Solo eventi/negozio", en: "Events/shop only" },
  kcAzzera: { it: "Azzera", en: "Reset" },
  kcContati: { it: (n: string, tot: string) => `Kit visualizzati: ${n}/${tot}`, en: (n: string, tot: string) => `Kits shown: ${n}/${tot}` },
  kcColNome: { it: "Kit", en: "Kit" },
  kcColTipo: { it: "Tipo", en: "Type" },
  kcColCosaFa: { it: "Cosa fa", en: "What it does" },
  kcColFrammenti: { it: "Frammenti", en: "Fragments" },
  kcColProdotto: { it: "Prodotto da", en: "Produced by" },
  kcCosaAgg: { it: (da: string, a: string, n: number) => `${da} → ${a} (${n} ${n === 1 ? "livello" : "livelli"})`, en: (da: string, a: string, n: number) => `${da} → ${a} (${n} ${n === 1 ? "level" : "levels"})` },
  kcOAltri: { it: (n: string, k: number) => `${n} o ${k === 1 ? "un altro" : `altri ${k}`}`, en: (n: string, k: number) => `${n} or ${k === 1 ? "1 other" : `${k} others`}` },
  kcAltri: { it: (n: number) => `e altri ${n}`, en: (n: number) => `and ${n} more` },
  kcSoloEventi: { it: "solo da eventi/negozio", en: "events/shop only" },
  kcViaSelezione: { it: "tramite kit di selezione", en: "via selection kit" },
  kcViaSelezioneLungo: { it: "nessun edificio direttamente: si ottiene da un kit di selezione", en: "no building directly: it comes from a selection kit" },
  kcNEdifici: { it: (n: number) => `${n} ${n === 1 ? "edificio" : "edifici"}`, en: (n: number) => `${n} ${n === 1 ? "building" : "buildings"}` },
  kcNessuno: { it: "Nessun kit con questi filtri.", en: "No kits match these filters." },
  kcPerRaccolta: { it: (n: string) => `${n} per raccolta`, en: (n: string) => `${n} per collection` },
  kcRaccolte: { it: (n: string) => `${n} raccolte per un kit`, en: (n: string) => `${n} collections per kit` },
  kcLivelli: { it: "Livelli dell'edificio", en: "Building levels" },
  kcUnLivello: { it: "Ogni kit fa salire l'edificio di un livello.", en: "Each kit raises the building by one level." },
  kcOpzioni: { it: "Puoi scegliere tra", en: "You can choose between" },
  kcProduttori: { it: "Chi ne produce i frammenti", en: "Who produces its fragments" },
  kcProduttoriN: { it: (n: string) => `Chi ne produce i frammenti (${n} per un kit)`, en: (n: string) => `Who produces its fragments (${n} per kit)` },
  kcDaSelezione: { it: "Si ottiene anche da", en: "Also obtained from" },
  kcCercaEdificio: { it: "Cerca edificio", en: "Find building" },
  kcCercaEdificioPh: { it: "Scrivi il nome e scegli dall'elenco", en: "Type the name and pick from the list" },
  kcSuggerimento: { it: "Clicca su un kit per vederne il dettaglio, oppure cerca un edificio per sapere come ottenerlo e come aggiornarlo.", en: "Click a kit to see its details, or find a building to learn how to get it and how to upgrade it." },
  kcComeSiOttiene: { it: "Come si ottiene", en: "How to get it" },
  kcNessunKitEdificio: { it: "Nessun kit né frammenti noti: solo da eventi/negozio.", en: "No known kit or fragments: events/shop only." },
  kcInSelezione: { it: "Scegliendolo da un kit di selezione:", en: "By picking it from a selection kit:" },
  kcDaAggiornamento: { it: "Aggiornando il livello precedente:", en: "By upgrading the previous level:" },
  kcFrammentiEdificio: { it: (n: string) => `Raccogliendo i suoi frammenti (${n} per l'edificio):`, en: (n: string) => `By collecting its fragments (${n} for the building):` },
  kcAggiornabile: { it: "È aggiornabile?", en: "Can it be upgraded?" },
  kcNonAggiornabile: { it: "No, è l'ultimo livello (o non ha kit di aggiornamento).", en: "No, it is the last level (or has no upgrade kit)." },
  kcSi: { it: "Sì:", en: "Yes:" },
  kcRiducibile: { it: "Si può ridurre:", en: "Can be shrunk:" },
  kcIndietro: { it: "Indietro", en: "Back" },
  kcCatena: { it: "Catena dei livelli", en: "Level chain" },
  kcFrammentiKit: { it: (n: string) => `${n} frammenti per un kit`, en: (n: string) => `${n} fragments per kit` },
} as const;

/** Stringhe identiche in italiano e inglese: una sola entry, niente da
 *  tradurre due volte (es. termini gaming/tecnici già condivisi). */
const UI_STRINGS_SHARED = {
  tabInfo: "Info",
  debugLabel: "Debug",
  effHelpSigmaTitle: "Σ Sigma",
  inInventoryBadge: "INV",
} as const;

export type UiKey = keyof typeof UI_STRINGS;
type UiSharedKey = keyof typeof UI_STRINGS_SHARED;

export function t(key: UiSharedKey): string;
export function t(key: UiKey, lang: UiLang, ...args: unknown[]): string;
export function t(key: UiKey | UiSharedKey, lang?: UiLang, ...args: unknown[]): string {
  if (key in UI_STRINGS_SHARED) {
    return UI_STRINGS_SHARED[key as UiSharedKey];
  }
  const entry = UI_STRINGS[key as UiKey];
  const resolved = entry[lang as UiLang] ?? entry.en;
  return typeof resolved === "function"
    ? (resolved as (...a: unknown[]) => string)(...args)
    : resolved;
}

/**
 * Titoli/alt delle colonne bonus militari: seguono tutti lo stesso schema
 * "{Attacco|Difesa} {rosso|blu} (Sezione)", spesso con prefisso "Σ" per le
 * varianti sigma — 16 colonne per il blocco Generale/Campi/Spedizioni, e si
 * ripete identico per le colonne IQ. Componendo i pezzi invece di scrivere
 * ~30 frasi quasi identiche, una correzione (es. di terminologia) si fa in
 * un punto solo.
 */
type BoostSide = "atk" | "def";
type BoostColor = "red" | "blue";

const BOOST_SIDE: Record<BoostSide, Record<UiLang, string>> = {
  atk: { it: "Attacco", en: "Attack" },
  def: { it: "Difesa", en: "Defense" },
};
const BOOST_COLOR: Record<BoostColor, Record<UiLang, string>> = {
  red: { it: "Rosso", en: "Red" },
  blue: { it: "Blu", en: "Blue" },
};

/** Es. boostTitle("it", "atk", "red", "Generale") -> "Attacco Rosso (Generale)"
 *  Es. boostTitle("en", "def", "blue", "GBG", true) -> "Σ Blue Defense (Gen+GBG)" */
export function boostTitle(lang: UiLang, side: BoostSide, color: BoostColor, section: string, sigma = false): string {
  const base = lang === "en"
  ? `${BOOST_COLOR[color][lang]} ${BOOST_SIDE[side][lang]}`
  : `${BOOST_SIDE[side][lang]} ${BOOST_COLOR[color][lang]}`;
  return sigma ? `Σ ${base} (${section})` : `${base} (${section})`;
}
