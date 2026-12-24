# FoE Optimizer

Webapp per Forge of Empires (foe-optimizer.com): Preact, TypeScript, Vite, Tailwind. Rispondi in italiano.

Prima di lavorare sul codice carica la skill `foe-optimizer`: ha architettura, regole del gioco e
invarianti, divise per argomento. Il diario delle modifiche è `docs/V2.md`: è enorme, cercaci per parola
chiave. Se si contraddicono vince il codice, poi `docs/V2.md`, poi la skill.

## Metodo

- Modifica non banale: spiega il problema, proponi l'approccio e aspetta un "Procedi" prima di toccare i file.
  Bug evidenti e richieste piccole e chiare: sistemali subito.
- Fix mirati, non riscritture.
- Non affermare regole del gioco non verificate: chiedi.
- Resoconto finale sempre scritto: cosa è cambiato, cosa hai provato, cosa resta da fare.
- **Mai commit né push**: li fa l'utente con GitHub Desktop. Non eliminare file senza chiedere.
- Prima di modificare guarda `git status`: ci possono essere modifiche dell'utente non ancora salvate.

## Verifica, in proporzione alla modifica

Una volta sola a fine richiesta, non dopo ogni ritocco.

- **Niente** per changelog, `docs/V2.md`, guide, o sole classi CSS (colori, spaziature).
- **Testi in `ui-strings.ts`**: `node node_modules/typescript/bin/tsc --noEmit -p .`
- **Codice `.ts` / `.tsx`**, anche una riga: `tsc` come sopra e `node node_modules/eslint/bin/eslint.js src`
- **Dati, configurazione, service worker, icone, file o import nuovi**: anche `node node_modules/vite/bin/vite.js build`.
  Con file o import nuovi anche `npx -y madge@8 --circular --extensions ts,tsx --ts-config tsconfig.json src` e `npm run knip`.
- **Prova nella pagina** se cambia qualcosa di visibile o un comando. Per i ritocchi grafici basta che guardi l'utente.
- **Prova in inglese** solo con testi nuovi o cambiati in spazi stretti, o con un pannello nuovo quando è finito.
- `check-all.bat` lo lancia l'utente prima del commit: ha delle pause e rifà `npm ci`.

## Nello stesso giro

- `docs/V2.md`: nota tecnica sopra l'ULTIMO `## Prossimi passi` (il testo compare anche in cima al file).
- `changelog-it.md` e `changelog-en.md`: solo ciò che l'utente finale nota, una riga breve.
- `public/guida.html` e `public/guide.html`: se cambia un comando, con le stesse etichette di `ui-strings.ts`.

## Attenzione

- Mantieni i fine riga di ogni file (molti CRLF, altri LF).
- Testi dell'interfaccia sempre in italiano e inglese in `src/data/ui-strings.ts`.
- Non modificare a mano `public/data/` (lo scrive la pipeline) né `src/theme-light.css` (generato).
- La struttura del payload di `BOOKMARKLET_JS` è un contratto con le bacchette già salvate: non cambiarla.
- `estensione/` è il Bridge: solo lettura del gioco, nessuna richiesta al suo server.
