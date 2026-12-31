# FoE Optimizer Bridge — pubblicazione

Sorgente dell'estensione in `foe-bridge/` (istruzioni d'uso: `foe-bridge/README.md`).

## Creare i pacchetti

```
py estensione/build.py
```

Gli zip finiscono in `estensione/build/` (non va in git); quelli delle versioni precedenti
restano:

- `foe-optimizer-bridge-<ver>-store.zip` → Chrome Web Store
- `foe-optimizer-bridge-<ver>-amo.zip` → addons.mozilla.org (Firefox)

Il codice è lo stesso; cambia solo il manifest: niente `localhost`, e per Firefox la pagina
di eventi (`background.scripts`) al posto del service worker, l'id gecko e le versioni
minime (Firefox 140, Android 142). `istruzioni.txt`, i due README, i file nascosti e
quelli di sistema restano fuori. La build si ferma con un messaggio se nel manifest di uno store resta
`localhost`, se la versione non è valida o se manca un file citato dal manifest.

Per provare l'estensione mentre la sviluppi non serve uno zip: in Chrome
(`chrome://extensions`, modalità sviluppatore) "Carica estensione non pacchettizzata" e scegli
la cartella `foe-bridge/`. Quella versione accede anche al sito su localhost. Per controllare
il pacchetto Firefox: `npx addons-linter build/foe-optimizer-bridge-<ver>-amo.zip` (0 errori,
0 avvisi alla 1.0.2).

## Pubblicare un aggiornamento

1. Alza `version` in `foe-bridge/manifest.json` (gli store rifiutano un numero uguale o più
   basso) e aggiorna la riga in testa a `istruzioni.txt` e la sezione "Versioni" dei README.
   `version_name` è facoltativo: se c'è, il menu e il monitor mostrano quello.
2. `py estensione/build.py`.
3. Chrome: Dashboard per sviluppatori › Pacchetto › Carica nuovo pacchetto (`-store.zip`),
   poi Invia per la revisione.
4. Firefox: addons.mozilla.org › Nuova versione (`-amo.zip`); codice sorgente: No (il codice
   non è trasformato).
5. Non cambiare l'id gecko `bridge@foe-optimizer.com` ed evita permessi nuovi (revisione
   più lunga, estensione disattivata finché l'utente non li accetta).

## Permessi (giustificazioni per la revisione)

- `host_permissions` `https://*.forgeofempires.com/*`: legge la città nella pagina del gioco
  (dati già in memoria negli helper FoE Helper / Forge Hammer; nessuna richiesta al server).
- `host_permissions` `https://foe-optimizer.com/*`: passa la città al sito FoE Optimizer.
- `storage`: interruttori del menu, mondi, copie delle città.
- `unlimitedStorage`: copie delle città (~1 MB l'una, fino a 10 visitate per mondo più le
  proprie: oltre i 10 MB di `storage.local`) e definizioni degli edifici in IndexedDB
  (~63 MB per versione del gioco, ultime 3, fino a 6 se servono ancora a una città ricordata).
- `scripting`: inietta gli script nelle schede del gioco e del sito già aperte quando
  l'estensione viene installata, aggiornata o riattivata (senza, restano scollegate finché
  non si ricaricano).

Privacy: https://foe-optimizer.com/privacy-bridge.html (`public/privacy-bridge.html`).
Immagini delle schede in `store/`.
