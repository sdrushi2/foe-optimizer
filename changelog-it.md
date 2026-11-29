# Novità di FoE Optimizer

## Versione 2.032 (29/11/2026)
### Novità
- Estensione FoE Optimizer Bridge 0.11.0: le tue città arrivano anche a gioco chiuso (l'estensione ne conserva l'ultima copia), così aprendo il tool vuoto le ritrovi subito. Il tool vuoto apre da solo la prima città che arriva, prima le tue

### Aggiornamenti
- Estensione FoE Optimizer Bridge 0.11.0, revisione completa: non fa più scattare il gioco. I dati degli edifici (63 MB, mandati la prima volta e dopo ogni aggiornamento del gioco) partono a piccoli pezzi nei momenti liberi: prima bloccavano il gioco per decine di volte fino a mezzo secondo. Anche la lettura della versione del gioco, all'avvio, non causa più scatti
- Estensione FoE Optimizer Bridge: molto meno lavoro in sottofondo. La copia della tua città non viene riscritta se non è cambiata, i dati degli edifici arrivano al tool una volta sola e il gioco prepara la città solo quando serve
- Estensione FoE Optimizer Bridge: nel menu il mondo resta visibile anche con nomi lunghi, un mondo nuovo compare anche a menu aperto e da tastiera Esc annulla la conferma della ✕
- Insediamenti: l'avviso "ancora in sviluppo" compare anche nei Pirati (Il planner dei Pirati/dei Mughal è ancora in sviluppo ed è incompleto)
- Estensione FoE Optimizer Bridge: nel menu LIVE compare solo con il gioco aperto (la città arriva in diretta) e non è più un pulsante; per fermare una città c'è il suo interruttore
- Estensione FoE Optimizer Bridge: nel menu la ✕ per togliere una città (tue e visitate) è sempre visibile, a destra dell'interruttore (spenta per la tua città con il gioco di quel mondo aperto)
- Estensione FoE Optimizer Bridge: nel menu la riga dell'insediamento c'è sempre, anche a gioco chiuso, e dice se l'estensione lo ha memorizzato; l'insediamento memorizzato arriva nel tool anche a gioco chiuso e non si perde ricaricando il gioco

### Correzioni
- Insediamenti: ogni città ha il suo insediamento, come l'inventario. Selezionando una città visitata compariva l'insediamento della tua città dello stesso mondo; ora per le città visitate (e per le tue città senza un insediamento attivo) tutti gli insediamenti sono vuoti
- Estensione FoE Optimizer Bridge: l'import poteva fallire dopo un minuto di attesa se il tool chiedeva insieme i dati degli edifici e la città (per esempio importando e tornando subito sulla scheda del tool)
- Estensione FoE Optimizer Bridge: se Chrome sospendeva l'estensione mentre arrivavano i dati degli edifici, l'import restava bloccato finché non cambiavi qualcosa nel gioco
- Estensione FoE Optimizer Bridge: la copia della tua città poteva perdersi chiudendo il browser subito dopo una modifica, o non venire mai salvata giocando senza pause
- Estensione FoE Optimizer Bridge: dopo un aggiornamento dell'estensione il tool tornava collegato solo dopo qualche secondo e a volte svuotava la lista delle città
- Eliminando le città dall'estensione e poi dal tool (Elimina tutte le città) il tool le reimportava da una copia rimasta in memoria. Ora tornano solo quelle che l'estensione ha ancora

---

## Versione 2.031 (28/11/2026)
### Novità
- Insediamenti: il tool apre da solo l'insediamento attivo della città selezionata (una città per mondo, un insediamento per città) e lo segna con un puntino verde sul suo badge nel nastro. Gli altri tipi restano apribili per pianificare a mano
- Insediamenti › Mughal, Ottimizza diplomazia: scegli il livello da sbloccare nella barra dell'Ambasciata, come nel gioco, e il tool trova il modo più rapido per arrivarci. Toglie meno edifici grandi possibile, fa meno lavori possibile e costruisce solo Canali d'acqua e Vialetti, contando anche i bonus delle catene. La soluzione migliore è segnata con una stella

### Aggiornamenti
- Insediamenti › Mughal: un ottimizzatore alla volta. Dopo Ottimizza rupie, Ottimizza diplomazia resta spento (e viceversa) finché non premi Reset; così la diplomazia parte sempre dall'insediamento del gioco. Reset è spento finché non c'è niente da azzerare
- Insediamenti: nella legenda le stesse sezioni per tutti (Edifici residenziali, Edifici per i beni, Diplomazia e Rupie/Dobloni, Solo Diplomazia) e, per gli edifici della diplomazia che producono anche la valuta, la produzione da 5 ore (la più usata) invece di quella da 20 ore
- Insediamenti: senza un insediamento importato (configurazione vuota di partenza) Blocca l'Ambasciata è spento e non cliccabile: gli ottimizzatori spostano l'Ambasciata liberamente. La tua scelta torna valida dopo l'import
- Insediamenti › Mughal, Ottimizza (ora Ottimizza rupie): funziona come nel Planner (Ottimizza rupie, Pausa, riprende da dove era) e mostra tutte le soluzioni trovate. Non propone mai più strade di quante ne puoi comprare né soluzioni che non producono più di adesso
- Insediamenti › Mughal: ottimizzatori più veloci (Ottimizza rupie circa 3 volte) e soluzioni della diplomazia con meno lavori, perché strade ed edifici restano al loro posto quando possono
- Insediamenti › Mughal: gli edifici sulla mappa non si spostano più a mano, lo fanno gli ottimizzatori. A mano restano ostacoli, espansioni e il numero delle manifatture
- Insediamenti › Mughal: nuova opzione Blocca l'Ambasciata, accesa di base, per non farla spostare dagli ottimizzatori
- Insediamenti: nella legenda gli edifici hanno il nome completo del gioco (per esempio Risaia invece di Riso, Galeone Blackwater invece di Galeone); passando sul nome si legge anche quando è troppo lungo
- Insediamenti: Reset riporta l'insediamento a com'è nel gioco (dall'estensione o dall'ultimo import) invece che allo scenario vuoto
- Estensione FoE Optimizer Bridge: le città visitate accese nell'estensione arrivano in qualunque scheda del tool, senza cambiare la città selezionata

### Correzioni
- Insediamenti con l'estensione FoE Optimizer Bridge: scegliendo una città il cui mondo non ha (più) un insediamento, per esempio abbandonato, restava quello di un'altra città. Ora si vede l'insediamento vuoto
- Insediamenti con l'estensione FoE Optimizer Bridge: dopo aver ricaricato la pagina l'insediamento partiva dalla disposizione vuota. Ora si importa subito

---

## Versione 2.030 (27/11/2026)
### Novità
- L'estensione FoE Optimizer Bridge è sul Chrome Web Store (anche per Edge, Brave e Opera, Firefox in arrivo): porta qui da sola la tua città mentre giochi. Se non l'hai, l'indicatore OFF accanto alla bacchetta spiega cosa fa e dove installarla
- Menu delle città: si può scaricare ogni città in JSON, completa o solo la mappa, ed eliminare tutte le città in una volta
- Database › Tools › Editor: apre l'editor della città vuoto, con Importa JSON e Salva JSON
- Importa da JSON riconosce la città completa, con inventario e alleati

### Aggiornamenti
- Estensione FoE Optimizer Bridge 0.10: arrivano anche le città visitate che accendi nel menu dell'estensione
- Insediamenti › Mughal, Ottimizza: usa anche Chhatri, Baldacchino e Chahar bagh se sbloccati
- Opzioni › Backup: Esporta backup e Ripristina backup salvano e ripristinano tutto, città e impostazioni
- I file scaricati cominciano con il nome della città e i JSON contengono avatar e mondo

### Correzioni
- Correzioni all'import dei JSON nel Planner e al JSON della Mappa

---

## Versione 2.029 (26/11/2026)
### Novità
- Insediamenti › Mughal: confronto fra la mappa del gioco e quella nuova, con il riepilogo di cosa togliere, spostare e costruire
- Insediamenti: diplomazia totale accanto a POP
- Alleati: gruppo Visualizza per nascondere le colonne e Somma beni come nelle tabelle degli edifici

### Aggiornamenti
- Estensione FoE Optimizer Bridge: rimettendo LIVE dopo la pausa il tool reimporta tutto

---

## Versione 2.028 (25/11/2026)
### Novità
- Insediamenti: nuovo insediamento Mughal, con import, espansioni, edifici sbloccati e Rupie
- Insediamenti › Mughal: Ottimizza (prima versione) cerca la disposizione con più rupie e meno strade
- Insediamenti: con l'estensione FoE Optimizer Bridge l'insediamento si aggiorna da solo mentre giochi
- Insediamenti: la legenda degli edifici è una tabella con dimensioni, popolazione, diplomazia e valuta

### Aggiornamenti
- Da telefono e tablet la bacchetta non compare più, perché lì non può funzionare

---

## Versione 2.027 (24/11/2026)
### Novità
- FoE Optimizer Bridge, prima versione dell'estensione che collega il gioco al tool: la tua città si aggiorna da sola a ogni modifica, senza bacchetta. Accanto alla bacchetta l'indicatore LIVE / PAUSA / OFF

---

## Versione 2.026 (23/11/2026)
### Aggiornamenti
- Calcolatore GE: Grandi Edifici preferiti per mondo (con le tue città importate), nome breve e posti da mettere nel testo da copiare, testo modificabile e chat ORO 50%
- Planner: video tutorial anche in inglese

### Correzioni
- Planner, Raccordi: con città piccole in un'area grande la ricerca non partiva

---

## Versione 2.025 (22/11/2026)
### Aggiornamenti
- Database, Città e Inventario: pulsante Calc. GE nel gruppo Tools

---

## Versione 2.024 (21/11/2026)
### Aggiornamenti
- Planner: migliorati gli scenari con le strade a due corsie (Raccordi e Girandola), meno strade e meno edifici fuori nelle città grandi
- Planner: avviso e interruttori per gli anelli staccati dalle loro catene, e Smussa sposta anche gli anelli fra catene
- Il sito si apre più in fretta, soprattutto da telefono

### Correzioni
- Planner: dopo aver cambiato le catene nell'editor la ricerca non ripartiva

---

## Versione 2.023 (20/11/2026)
### Novità
- Database: selettore Era, per vedere gli edifici con i valori di qualsiasi era

### Aggiornamenti
- Tabelle edifici: la pagina si apre e risponde molto più in fretta

---

## Versione 2.022 (19/11/2026)
### Aggiornamenti
- Planner: elenco degli edifici non ancora piazzati
- Menu delle città: barra dello spazio occupato nel browser

### Correzioni
- Planner: avvio molto più veloce nelle città con tanti edifici piccoli uguali, e strade a due corsie migliori
- Bacchetta: la città di un vicino non ancora caricata da FoE Helper non viene più salvata vuota

---

## Versione 2.021 (18/11/2026)
### Aggiornamenti
- Tabelle edifici: Somma beni unisce i beni delle tre ere in una colonna
- Planner: "pettine verticale" per le città con molti edifici orizzontali, con molte strade in meno

### Correzioni
- Planner: niente più quadrati di 4 strade, e le strade sul bordo della mappa si evitano

---

## Versione 2.020 (17/11/2026)
### Aggiornamenti
- Planner: completamento e Smussa più veloci, e meno buchi sparsi dopo COMPLETA

### Correzioni
- Planner: l'Ippodromo ha entrambe le teste collegate alla strada

---

## Versione 2.019 (16/11/2026)
### Aggiornamenti
- Città e Inventario: "Edifici visualizzati" conta tutte le copie

---

## Versione 2.018 (15/11/2026)
### Correzioni
- Planner: al completamento non restano più fuori edifici grandi quando lo spazio basta

---

## Versione 2.016 (13/11/2026)
### Novità
- Città, Inventario e Database: icona e filtro per gli edifici che si fabbricano con i frammenti prodotti da altri edifici

---

## Versione 2.014 (11/11/2026)
### Novità
- Planner, Modifica città: tabella con cosa cambia in area, strade, popolazione, valori militari e produzioni
- Calcolatore GE: barra di avanzamento del GE come nel gioco

### Correzioni
- Dopo un aggiornamento la pagina poteva restare bianca: ora il tool si ripara da solo

---

## Versione 2.013 (10/11/2026)
### Novità
- Città, Inventario e Database: la colonna EFF può misurare militari, beni, Punti Forge o beni di gilda per casella
- Nuove colonne Boost monete, Boost materiali e Boost medaglie
- "Declassabili" diventa "Invecchiabili", con il filtro anche nell'Inventario

### Correzioni
- Alleati scienza: PF e beni sono quelli del loro livello

---

## Versione 2.012 (09/11/2026)
### Novità
- Planner: interruttori per gli edifici scollegati in città e Smussa automatico quando l'ottimizzatore si ferma
- Calcolatore GE: PF già versati e posti in pericolo, come in FoE Helper
- Gli edifici scollegati dalla strada non contano più nei valori militari e nelle produzioni

---

## Versione 2.011 (08/11/2026)
### Novità
- Nuova bacchetta (va ricreata): importa il livello del Castello, che conta in produzione e valori militari
- Città: filtri Era e Beni dell'era
- Città › Statistiche › Produzione: beni divisi per era e dettaglio di chi produce cosa

---

## Versione 2.010 (07/11/2026)
### Novità
- Inventario: filtri Era e Beni dell'era
- Grandi Edifici: report con bonus, costi e costo di sblocco livello per livello

---

## Versione 2.009 (06/11/2026)
### Novità
- Nuovo Calcolatore dei Grandi Edifici (foe-optimizer.com/ge)
- Città: bonus moltiplicativi dei Grandi Edifici applicati a valori militari ed efficienza

---

## Versione 2.008 (05/11/2026)
### Novità
- Database: catalogo dei Grandi Edifici, con selettore del livello e tier Rame / Oro

---

## Versione 2.006 (03/11/2026)
### Novità
- Filtro Produzione: secondo clic per vedere gli edifici che NON producono una risorsa

### Aggiornamenti
- Edifici dei set: contano tutti i bonus del set

---

## Versione 2.005 (02/11/2026)
### Novità
- Alleati: pannello Pergamene, che dice quali alleati far salire di livello

### Aggiornamenti
- Nuova bacchetta (va ricreata): le città dello stesso giocatore su mondi diversi restano separate
- Doppio clic sul nome della città per rinominarla

---

## Versione 2.001 (29/10/2026)
### Novità
- Nascondi / Mostra solo: nuova voce "Richiede strada"

---

## Versione 2.000 (28/10/2026)
### Novità
- NUOVA VERSIONE 2.0: interfaccia rinnovata, con le schede in alto e il nastro dei comandi
- Città salvate: le tue città, le visitate e quelle da JSON nel selettore in alto
- Import ed export delle città in JSON, compatibili con FoE Helper e Forge Hammer
- Planner: rete "a pettine" per le città con tante strade a due corsie
- Colonna Medaglie, catalogo degli alleati nel Database, tema chiaro e scuro
- Niente pubblicità, cookie né tracciamento

---

## Versione 1.296 (23/10/2026)
### Novità
- Planner: nuovo scenario "Configurazione attuale"
- "Modifica città" per provare la città togliendo e aggiungendo edifici

---

## Versione 1.295 (22/10/2026)
### Novità
- Video tutorial del Planner

---

## Versione 1.294 (21/10/2026)
### Novità
- Planner: supporto alle strade a due corsie; scelta degli edifici militari da collegare; nuovo scenario Raccordo a 5; scelta della potenza della CPU (MIN/MED/MAX); traduzione in inglese

---

## Versione 1.293 (20/10/2026)
### Aggiornamenti
- Planner: più ricerche in parallelo, meno strade

---

## Versione 1.292 (19/10/2026)
### Novità
- Nuovo EDITOR della città
### Aggiornamenti
- Planner: città più compatta

---

## Versione 1.289 (16/10/2026)
### Novità
- Planner: supporto alle "catene" di edifici

---

## Versione 1.288 (15/10/2026)
### Aggiornamenti
- Planner: nuova rifinitura e correzioni di bug

---

## Versione 1.287 (14/10/2026)
### Novità
- Planner: nuovo layout "girandola", correzioni, nuovo colore dei pulsanti

---

## Versione 1.286 (13/10/2026)
### Aggiornamenti
- Planner: aggiornamenti e correzioni (efficienza stradale, smussatura)

---

## Versione 1.285 (12/10/2026)
### Novità
- PLANNER: nuovo planner di città che calcola il piazzamento degli edifici minimizzando le strade

---

## Versione 1.283 (10/10/2026)
### Novità
- Nuovo pannello "Potenziale alleati e Gettoni Valore" (tab Alleati)
### Aggiornamenti
- Il bookmarklet importa anche il magazzino risorse
### Correzioni
- Correzioni all'ottimizzatore dell'inventario

---

## Versione 1.275 (02/10/2026)
### Aggiornamenti
- Nuova versione del bookmarklet
### Correzioni
- Correzioni all'import dell'Avamposto e allo strumento Pirati

---

## Versione 1.272 (29/09/2026)
### Correzioni
- Correzione al bookmarklet

---

## Versione 1.271 (28/09/2026)
### Aggiornamenti
- Aiuti, guida e informativa privacy aggiornati
### Correzioni
- Correzioni di vari bug

---

## Versione 1.260 (17/09/2026)
### Aggiornamenti
- Ritocchi estetici

---

## Versione 1.255 (12/09/2026)
### Correzioni
- Correzione per gli edifici "AllAge"

---

## Versione 1.247 (04/09/2026)
### Correzioni
- Correzioni di bug e miglioramenti all'ottimizzatore dell'inventario

---

## Versione 1.239 (27/08/2026)
### Novità
- Supporto ai "Beni speciali"
### Correzioni
- Correzioni al layout su smartphone

---

## Versione 1.238 (26/08/2026)
### Aggiornamenti
- Più sicurezza e privacy (bookmarklet e dati salvati nel browser)
- Aggiornamento dati SAD

---

## Versione 1.236 (24/08/2026)
### Novità
- PIRATI: nuovo strumento per pianificare l'Insediamento dei Pirati (import dell'Avamposto Culturale) e correzioni

---

## Versione 1.235 (23/08/2026)
### Novità
- Riconosciuti gli edifici che cambiano con l'era

---

## Versione 1.232 (20/08/2026)
### Novità
- Opzione per nascondere gli elementi 🚫
### Aggiornamenti
- Ritocchi estetici

---

## Versione 1.229 (17/08/2026)
### Aggiornamenti
- Bookmarklet e testi aggiornati

---

## Versione 1.228 (16/08/2026)
### Aggiornamenti
- Edificio "FSB" disattivato

---

## Versione 1.227 (15/08/2026)
### Aggiornamenti
- Kit aggiornati e miglioramenti all'ottimizzatore

---

## Versione 1.226 (14/08/2026)
### Aggiornamenti
- Nuova era "Stellar Age: Discovery" di default

---

## Versione 1.225 (13/08/2026)
### Novità
- Pieno supporto a Forge Hammer (oltre a FoE Helper)
- Nuovo pannello "ERA ->"
### Aggiornamenti
- Guide aggiornate

---

## Versione 1.224 (12/08/2026)
### Aggiornamenti
- Il bookmarklet importa anche il nome del giocatore

---

## Versione 1.223 (11/08/2026)
### Novità
- Export della città in PNG
### Aggiornamenti
- Gestione alleati aggiornata

---

## Versione 1.215 (03/08/2026)
### Aggiornamenti
- Nuovi edifici e kit

---

## Versione 1.212 (31/07/2026)
### Aggiornamenti
- Mappa della città migliorata

---

## Versione 1.210 (29/07/2026)
### Correzioni
- Gestione delle strade corretta

---

## Versione 1.208 (27/07/2026)
### Novità
- Edifici unici (non ottenibili da kit)
- Supporto a SAD
### Aggiornamenti
- Intestazioni delle tab
- Ritocchi estetici

---

## Versione 1.205 (24/07/2026)
### Aggiornamenti
- Ritocchi estetici

---

## Versione 1.204 (23/07/2026)
### Aggiornamenti
- Nuovi edifici e ritocchi estetici

---

## Versione 1.203 (22/07/2026)
### Novità
- La tab Città può mostrare anche l'inventario
- Ordinamento delle colonne
### Correzioni
- Correzioni di stile

---

## Versione 1.202 (21/07/2026)
### Novità
- Badge frammenti (mostra cosa produce un edificio)
- Efficienza delle strade
### Aggiornamenti
- Orientamento orizzontale

---

## Versione 1.201 (20/07/2026)
### Aggiornamenti
- Nuove icone dell'app
### Correzioni
- Correzioni (inventario, ottimizzatore)

---

## Versione 1.200 (19/07/2026)
### Aggiornamenti
- Ritocchi grafici e nuove icone

---

## Versione 1.198 (17/07/2026)
### Aggiornamenti
- Ritocchi all'interfaccia e ai testi

---

## Versione 1.196 (15/07/2026)
### Aggiornamenti
- Nuovo bookmarklet

---

## Versione 1.195 (14/07/2026)
### Aggiornamenti
- Nuova icona per iPhone/iPad

---

## Versione 1.194 (13/07/2026)
### Novità
- Informativa sulla privacy

---

## Versione 1.192 (11/07/2026)
### Correzioni
- Correzioni (inventario, dati degli edifici, aggiornamento dell'app)

---

## Versione 1.190 (09/07/2026)
### Novità
- Guida online (italiano e inglese)
- Pagina di errore 404

---

## Versione 1.188 (07/07/2026)
### Aggiornamenti
- Il filtro sugli edifici viene ora ricordato

---

## Versione 1.183 (02/07/2026)
### Aggiornamenti
- Ritocchi estetici

---

## Versione 1.182 (01/07/2026)
### Novità
- Filtro per slot degli alleati
### Aggiornamenti
- Ricerca più fluida

---

## Versione 1.181 (30/06/2026)
### Novità
- Rilevamento degli edifici "declassabili"
- Avatar del giocatore nella barra della città
### Aggiornamenti
- Migliore gestione degli alleati

---

## Versione 1.180 (29/06/2026)
### Novità
- PRIMA VERSIONE: database degli edifici, import di città e inventario, ottimizzatore dell'inventario, alleati, profili, installabile come app
