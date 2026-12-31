# FoE Optimizer Bridge

*English: [README.en.md](README.en.md)*

Una piccola estensione, separata da FoE Optimizer. Quando la tua città cambia nel gioco
(edifici spostati, piazzati, venduti, migliorati, oggetti comprati nello shop, alleati
assemblati…) la legge da FoE Helper o Forge Hammer e la passa a FoE Optimizer, che si
aggiorna senza la bacchetta. Passa anche le città che visiti, se le accendi nel menu.

**Solo lettura.** Non modifica le funzioni del gioco, non intercetta il traffico e non
manda richieste al server del gioco (l'unica lettura fuori dagli helper è la versione del
client, vedi Debug). Usa soltanto l'estensione helper che hai già,
**FoE Helper o Forge Hammer** (ne può essere attiva una sola): i suoi eventi interni
`CityMapUpdated` e `InventoryUpdated` e le sue risposte per `InventoryService` e
`AllyService`, poi legge i dati della città (`MainParser` in FoE Helper, `FH.Main` in
Forge Hammer: gli stessi dati che legge la bacchetta). Uno dei due è indispensabile.

**Città visitate**: quando visiti la città di un altro giocatore il bridge legge la
risposta del gioco alla visita (`OtherPlayerService.visitPlayer`, la stessa che leggono
FoE Helper e Forge Hammer) e ne fa il pacchetto della bacchetta in visita (mappa,
espansioni, nome e avatar; niente inventario né alleati). L'estensione ricorda le ultime
10 città visitate di ogni mondo; in FoE Optimizer vanno solo quelle che accendi nel menu.

**Le tue città anche a gioco chiuso**: l'estensione conserva l'ultima copia di ogni tua
città (salvata al massimo 5 secondi dopo una modifica), con il suo insediamento. Aprendo FoE
Optimizer con il gioco chiuso arriva quella copia, come le città visitate accese; il tool
la usa solo per creare una città che non ha ancora (una che ha già aspetta il gioco
aperto). Con il gioco aperto arriva sempre la città fresca. La ✕ del mondo nel menu toglie
anche la copia.

## Browser

Chrome e gli altri browser basati su Chromium (**Edge, Opera, Brave, Vivaldi**), dal
[Chrome Web Store](https://chromewebstore.google.com/detail/eedhjnglkiejoklcpnmgdbklblojhmgn).
**Firefox 140 o più recente**, da [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/foe-optimizer-bridge/):
stesso codice, cambia solo il manifest (pagina di eventi al posto del service worker, id per
Firefox). **Safari no**: richiederebbe una conversione con gli strumenti Apple. Dal telefono
non è supportata. FoE Helper o Forge Hammer
devono essere installati nello stesso browser.

## Installazione

Dal **Chrome Web Store** o da **addons.mozilla.org**: "Aggiungi" e basta. Le schede del gioco e di FoE Optimizer già
aperte si collegano da sole (non serve ricaricarle); gli aggiornamenti arrivano da soli.

**A mano** (versioni di prova, sviluppo):

1. Scompatta in una cartella che non sposterai (per esempio `D:\FOE\foe-optimizer-bridge`).
2. Apri `chrome://extensions` (Edge: `edge://extensions`, Opera: `opera://extensions`,
   Brave: `brave://extensions`, Vivaldi: `vivaldi://extensions`).
3. Attiva la **Modalità sviluppatore** (in alto a destra in Chrome; in Edge è nella
   colonna di sinistra).
4. **Carica estensione non pacchettizzata** → scegli la cartella `foe-optimizer-bridge`.
5. Fatto: le schede già aperte si collegano da sole. Questa versione accede anche a
   FoE Optimizer su `localhost` (quella degli store no).

Per una nuova versione a mano: sostituisci i file nella cartella e premi ↻ sulla scheda
dell'estensione in `chrome://extensions`. Le schede del gioco e di FoE Optimizer aperte
si ricollegano da sole, in pochi istanti.

## Come funziona

- **Fotografie leggere.** Un secondo dopo l'ultima modifica il gioco manda il pacchetto
  della bacchetta senza le definizioni degli edifici (~1 MB, pochi ms).
- **Niente doppioni.** Se un segnale del gioco non cambia nulla (pacchetto identico) la
  città non viene rimandata.
- **Le definizioni degli edifici** (`CityEntities`, ~63 MB, troppe per un solo messaggio
  di Chrome) le conserva l'estensione (IndexedDB, ultime 3 versioni, fino a 6 se servono
  ancora a una città ricordata). La loro firma è il
  codice di versione del file dei metadati del gioco. Il gioco le manda solo quando
  l'estensione non le ha per quella versione: di solito **una volta per aggiornamento del
  gioco**, pochi secondi dopo il caricamento. Le prepara a piccoli pezzi (pochi millisecondi
  l'uno, meno di un fotogramma) nei momenti in cui il browser è libero e le manda in parti
  da mezzo MB: nessun blocco percepibile, ci vuole solo qualche secondo in sottofondo.
- **FoE Optimizer** mostra accanto alla bacchetta **LIVE** (verde: collegato; giallo: in
  attesa del gioco), **PAUSA** (l'hai messo in pausa cliccando l'indicatore del tool; un
  altro clic lo riprende) oppure **OFF** (estensione assente, disattivata o che non
  risponde). Importa la città quando guardi la sua scheda (lo stesso import della
  bacchetta) e chiede le definizioni solo per quel mondo, dalla copia dell'estensione
  (anche a gioco chiuso). Le tiene in memoria finché la sua scheda è aperta: gli import
  successivi non le richiedono più.
- **Cosa va a FoE Optimizer** lo decidono gli interruttori del menu (sotto): la tua città
  (accesa all'inizio) e le città visitate che accendi. Le città visitate accese e le copie
  delle tue città arrivano anche dalla copia salvata nell'estensione (aprendo il tool,
  riprendendo dalla pausa del tool, dopo "Elimina tutte le città" nel tool), senza
  rivisitarle.
- **Leggera.** Nelle pagine di FoE Optimizer l'estensione manda un segnale di presenza ogni
  15 secondi; nella pagina del gioco non fa nulla finché la città non cambia (o finché
  FoE Optimizer, aprendosi o tornando in primo piano, non chiede una fotografia).

## Il menu

Clicca l'icona dell'estensione per aprire il menu: due gruppi di righe, come una tabella,
sempre presenti (con una riga di spiegazione quando sono vuoti). **Le tue città** (una riga
per mondo, prima quelli aperti) e **Città visitate** (tutti i mondi, dalla più recente).
Il menu segue la lingua del browser: italiano se il browser è in italiano, inglese negli
altri casi. Il selettore **IT | EN** nella testata lo cambia (la scelta resta salvata). Il monitor e il log restano in inglese.

- **La riga di un mondo**: l'avatar della tua città (o la lettera del mondo, β per la Beta),
  il giocatore, il mondo, **LIVE**, l'interruttore della tua città e la ✕. L'helper e
  l'ultimo aggiornamento sono nel suggerimento (passando il mouse).
- **La seconda riga** dice se l'estensione ha memorizzato l'**insediamento** della città:
  "Insediamento Mughal" in verde, oppure "Nessun insediamento" in grigio. Gli helper leggono
  l'insediamento solo quando lo apri nel gioco: entraci una volta e l'estensione lo
  memorizza con la città (anche ricaricando il gioco non lo perde; lo toglie quando
  l'insediamento è finito) e arriva in FoE Optimizer con la città, anche a gioco chiuso. Se non
  hai un insediamento la riga resta "Nessun insediamento". Con il gioco aperto, se c'è un
  problema la seconda riga dice quello: cosa manca (ricarica il gioco, aspetta l'helper…),
  FoE Helper e Forge Hammer attivi insieme, oppure la città arriva ma il tool non la può
  importare (l'helper non indica più il file delle definizioni: si usa la bacchetta e si
  manda il report).
- **LIVE** è solo un'indicazione: c'è quando il gioco di quel mondo è aperto e la tua città
  (accesa) arriva in diretta.
- **L'interruttore** della riga è quello della tua città: acceso all'inizio; spento, la
  città non va in FoE Optimizer (dove resta com'è).
- **Clic sulla riga** (o Invio): se il gioco è già aperto su quel mondo la sua scheda passa
  in primo piano, altrimenti il gioco si apre su quel mondo. Prima della prima partita non
  c'è nessuna riga (l'estensione non può sapere server e lingua), solo una breve nota.
- **La ✕** (sempre visibile, a destra dell'interruttore; spenta con il gioco di quel mondo
  aperto, che rimanderebbe subito la città) toglie subito la tua città di quel mondo
  dall'estensione, con la sua copia e le definizioni degli edifici che non servono più (le
  definizioni sono per versione del gioco: due mondi live di solito le condividono, la Beta
  no; restano quelle usate da un altro mondo, da una scheda del gioco aperta o da una città
  visitata salvata). Le città visitate di quel mondo restano nel loro gruppo. La tua città
  torna da sola quando giochi di nuovo su quel mondo, e il gioco rimanda le definizioni una
  volta, in sottofondo.
- **Città visitate**: le ultime 10 di ogni mondo, tutte insieme dalla più recente, con il
  mondo accanto al nome, l'avatar e "visitata … fa"; il **pallino verde** segna quella che
  stai visitando ora. L'interruttore (spento all'inizio) la porta subito in FoE Optimizer e
  la tiene aggiornata a ogni visita; spento, in FoE Optimizer resta com'è. Dall'undicesima
  visita in poi esce la più vecchia spenta (le accese restano sempre). La ✕ (sempre
  visibile, con una conferma nella riga) la toglie solo dall'estensione: in FoE Optimizer
  resta.
- **Elimina tutte**, sulla riga del titolo delle città visitate (con una conferma sulla
  stessa riga), toglie tutte le città visitate dall'estensione, anche quelle accese; in FoE
  Optimizer restano.
- Togliendo tutto (le ✕ delle tue città, "Elimina tutte" delle visitate) l'estensione torna
  vuota come appena installata. Le città in FoE Optimizer restano (si cancellano dal tool).
- **Il numero sull'icona** dell'estensione è quante città ricorda l'estensione (tue e
  visitate, tutti i mondi): da 1 a 9, poi "9+"; con nessuna città non c'è.
- **Apri FoE Optimizer ↗** (sotto la testata): porta in primo piano la scheda del tool usata
  per ultima (online o su localhost), altrimenti apre il sito. **Monitor**: la pagina di
  prova.
- Il menu si aggiorna da solo se cambia qualcosa mentre è aperto (una nuova visita, un nuovo
  mondo). Da tastiera: Tab tra i comandi, Invio o Spazio per usarli, Esc annulla una
  conferma.

## Debug

Il menu mostra, sulla riga di ogni gioco aperto, se il bridge funziona lì, quale helper
usa e quando la città è stata aggiornata l'ultima volta (oppure cosa manca: "ricarica il
gioco", "in attesa di FoE Helper o Forge Hammer"…).

Il **Monitor** (debug, in inglese) mostra:

- **Game tabs**: mondo, helper e sua versione, versione dello script del bridge nella
  scheda (in rosso se diversa dall'estensione: ricarica il gioco), mappa attiva, ultima
  fotografia (motivo, tempo di preparazione), ultimo stato;
- le pagine collegate (FoE Optimizer, monitor);
- **Stored definitions**: le definizioni salvate (firma, versione del gioco, dimensione,
  data). La versione del client (per esempio 1.348.aac04d6, quella scritta all'avvio del
  gioco) non c'è negli helper: si legge dallo script del gioco già caricato, dalla copia
  nella cache del browser, una volta per versione. Se quella copia non c'è più, il browser
  riscarica lo stesso file dal CDN di InnoGames (i file statici del gioco), mai dal server
  del gioco. La ricerca della versione nel file dura pochi millisecondi. Va con le
  definizioni che il gioco usa: si aggiunge anche a quelle salvate prima, e se un
  aggiornamento del client tiene le stesse definizioni compaiono tutte e due (per esempio
  `game 1.348.aac04d6 / 1.349.…`). Compare anche sotto il mondo in **Game tabs**;
- **Cities received**: le città ricevute (anche quelle spente, segnate "not sent to FoE
  Optimizer"), con l'elenco delle modifiche a ogni pacchetto;
- il **log** (le righe che iniziano con "·" sono passaggi dell'estensione; le righe
  ripetute diventano una sola riga con "×N").

**Copy debug report** copia tutto questo come testo (versioni, browser, schede del gioco,
definizioni salvate, mondi, interruttori, città, log) da incollare in una segnalazione.

## Prova con il monitor

1. Apri il gioco con FoE Helper o Forge Hammer attivo e aspetta che la città sia caricata.
2. Clicca l'icona dell'estensione, poi **Monitor**: si apre il **monitor**.
3. Compare la tua città (nome, server, numero di edifici).
4. Sposta, piazza, vendi o migliora un edificio nel gioco: dopo circa un secondo il
   monitor mostra il nuovo pacchetto e l'elenco delle modifiche.
5. Torna sulla scheda di FoE Optimizer: dopo circa 2 secondi la città è aggiornata.
6. **Clear stored definitions** fa rivedere il primo caricamento (spariscono anche le
   città mostrate, che tornano subito con una fotografia nuova); **Clear log** svuota il log.

## Casi particolari

- **FoE Helper e Forge Hammer attivi insieme**: non possono mai funzionare insieme
  (installano entrambi un proprio proxy sulle richieste del gioco). Il bridge allora non manda nulla e il menu e il monitor lo dicono: disattivane
  uno in `chrome://extensions` e ricarica il gioco.
- **Cambio di helper** durante una sessione (ne disattivi uno, attivi l'altro, ricarichi
  il gioco): il bridge si aggancia a quello attivo; le definizioni salvate restano valide.
- **Avamposti, Incursioni Quantiche, CdG**: il bridge legge la tua città principale (con il
  suo insediamento) e le città che visiti; le altre mappe non passano da lì.
- **Più account sullo stesso mondo**: ognuno ha la sua riga in "Le tue città",
  riconosciuta dall'id del giocatore.
- **Lo stesso mondo aperto in due schede**: vale la scheda dove hai giocato per ultima; l'altra
  ha la città di quando è stata caricata e viene ignorata.
- **Più mondi aperti** (per esempio Beta e live): ogni scheda manda la sua città; FoE
  Optimizer le tiene separate.
- **Estensione aggiornata, disattivata o riattivata**: FoE Optimizer mostra subito OFF
  quando l'estensione si spegne; quando torna, le schede aperte si ricollegano da sole.
- **Altre pagine su localhost** (un altro progetto in sviluppo, solo nella versione caricata
  a mano): l'estensione entra anche lì ma resta muta finché la pagina non si presenta come
  FoE Optimizer: le pagine che non si presentano non ricevono città, nomi o definizioni. Non
  è un controllo d'accesso (una pagina locale che si presentasse apposta riceverebbe tutto):
  evita solo che le altre pagine li ricevano senza saperlo.
- **Finestre in incognito**: l'estensione funziona lì solo se lo permetti
  (`chrome://extensions` → Dettagli → Consenti in modalità in incognito).
- **Aggiornamento del gioco**: le definizioni degli edifici hanno una nuova firma e si
  chiedono di nuovo al gioco, in sottofondo; si tengono le ultime 3 versioni (fino a 6 se
  servono ancora a una città ricordata).

## Permessi

- **Accesso ai siti** `*.forgeofempires.com` (leggere la città nella pagina del gioco) e
  `foe-optimizer.com` (passarla al tool); la versione caricata a mano anche `localhost`.
- **storage** e **unlimitedStorage**: interruttori, copie delle città (circa 1 MB l'una: le
  tue e fino a 10 visitate per mondo superano presto i 10 MB concessi senza questo
  permesso) e le definizioni degli edifici (~63 MB per versione del gioco), che così il
  browser non cancella quando ha poco spazio.
- **scripting**: collegare le schede del gioco e del tool già aperte quando l'estensione
  viene installata, aggiornata o riattivata, senza doverle ricaricare.

## File

- `game-main.js` – nella pagina del gioco, accanto a FoE Helper o Forge Hammer: legge e
  prepara il pacchetto.
- `game-relay.js` – passa i messaggi tra la pagina del gioco e l'estensione.
- `background.js` – inoltra i pacchetti, conserva le definizioni, gli interruttori, le
  copie delle città e il numero sull'icona.
- `tool.js` – nella pagina di FoE Optimizer: segnale di presenza, pacchetti via
  `postMessage`.
- `popup.html` / `popup.js` – il menu che si apre dall'icona dell'estensione (italiano e
  inglese).
- `monitor.html` / `monitor.js` – pagina di prova (in inglese).
- `_locales/` – la descrizione dell'estensione in italiano e inglese (in `chrome://extensions`
  compare nella lingua del browser, in inglese per le lingue diverse dall'italiano).
- `icons/` – l'icona di FoE Optimizer (16, 32, 48, 128 px).
- `README.md` (italiano) / `README.en.md` (inglese) – questa guida (non va negli store).
- `istruzioni.txt` – istruzioni brevi per chi prova l'estensione (non va negli store).

## Versioni

- **1.0.4** – il menu parte nella lingua del browser (italiano o inglese) e la descrizione
  dell'estensione è in inglese per le altre lingue; le copie delle città non sono più leggibili
  dagli script nelle pagine (Chrome e simili); se il browser chiude l'archivio delle
  definizioni, l'estensione lo riapre da sola.
- **1.0.3** – la città si aggiorna anche per le modifiche nell'insediamento e il livello del
  Castello; l'insediamento memorizzato arriva nel tool anche dal gioco appena aperto, e quello
  finito sparisce subito; con Forge Hammer le espansioni comprate arrivano senza ricaricare il
  gioco; una seconda scheda dello stesso mondo non rimette la città vecchia; import che non si
  bloccano più su una città senza definizioni; il menu si aggiorna mentre è aperto e scrive per
  intero cosa manca; eliminando le città si tolgono anche le definizioni che non servono più.
- **1.0.2** – ricaricando il gioco (F5) l'insediamento memorizzato non si perde più: resta
  finché non lo riapri, e si toglie solo quando è finito (valuta, popolazione e beni a zero).
- **1.0.1** – il menu non dice più "Bridge non attivo qui · ricarica il gioco" per un gioco
  lasciato a lungo in secondo piano: lo stato delle schede resta anche quando Chrome ferma il
  service worker, e una scheda messa in pausa da Chrome mostra "Scheda in pausa · aprila per
  aggiornare". Nuova descrizione breve negli store.
- **1.0.0** – prima versione stabile: la 0.11 dopo la revisione completa e le prove sul
  gioco vero, senza altre modifiche.
- **0.11.1** – una pagina di FoE Optimizer che torna con Indietro/Avanti del browser si
  ricollega subito; niente più "Unchecked runtime.lastError" negli errori dell'estensione.
- **0.11.0** – revisione completa: le definizioni e la versione del gioco si leggono e si
  mandano a piccoli pezzi nei momenti liberi (il gioco non scatta più); molto meno lavoro e
  meno scritture in sottofondo; import che non si bloccano più (richieste ravvicinate,
  service worker sospeso a metà invio); copia della tua città salvata in modo sicuro;
  le pagine di FoE Optimizer si ricollegano subito dopo un aggiornamento
  dell'estensione; una fotografia in meno chiesta al gioco quando si apre il tool; le
  definizioni chieste per un import non si perdono più se il tool chiede subito dopo una
  fotografia; menu: il mondo resta visibile anche con nomi lunghi, focus da tastiera
  conservato, Esc annulla le conferme; il monitor tiene sveglia l'estensione mentre è
  aperto.
- **0.10.8** – una città tolta dall'estensione viene dimenticata anche dal tool aperto.
- **0.10.7** – ✕ del mondo spenta mentre il suo gioco è aperto.
- **0.10.6** – ✕ delle città visitate sempre visibile.
- **0.10.5** – insediamento memorizzato con la città, mostrato anche a gioco chiuso.
- **0.10.3** – tolta la pausa del mondo (la fa l'interruttore della città); LIVE è solo
  un'indicazione.
- **0.10.1–0.10.2** – le tue città anche a gioco chiuso (copia salvata, definizioni dalla
  copia dell'estensione); insediamento nel menu.
- **0.10.0** – città visitate, interruttori nel menu, numero sull'icona.
