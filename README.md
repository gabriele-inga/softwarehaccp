# Registri HACCP

[![CI](https://github.com/gabriele-inga/softwarehaccp/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/gabriele-inga/softwarehaccp/actions/workflows/ci.yml)

Software per la gestione dei registri di autocontrollo HACCP (multi-azienda, multi-sede),
pensato per l'uso da smartphone e tablet. Il software supporta il lavoro del consulente e
dell'azienda: non è "certificato HACCP" e non garantisce la conformità normativa.

Stato del progetto, backlog e decisioni: `FEATURES.md`, `PROGRESS.md`, `docs/`.

## Provare la demo in locale

Serve solo **Node.js 22** e **pnpm 9** (niente Docker, niente `.env`):

```bash
corepack enable        # oppure: npm i -g pnpm@9
pnpm install
pnpm demo
```

Poi apri <http://localhost:5173>.

**Aggiornare la copia sul tuo computer.** Il codice nuovo arriva solo con `git pull` (dalla cartella
del progetto, sul ramo `master`), seguito da `pnpm install`. Il banner di `pnpm demo` mostra la
versione in esecuzione (es. `versione 518a3f6 del 30/09/2026`): deve coincidere con l'ultimo commit
su GitHub. Se vedi ancora la vecchia pagina "Benvenuto… le sezioni si attiveranno man mano", stai
usando una copia vecchia: fai `git pull` e riavvia `pnpm demo` (non `pnpm dev`).

- Al primo avvio vengono caricati i **dati demo**: l'azienda "Trattoria da Esempio S.r.l." con la
  sede "Via Roma 1" (Cucina, Magazzino, Sala, Bar) e quattro utenti, tutti con password
  `demo-haccp-2026`:
  `giulia@esempio.it` (Responsabile HACCP), `ahmed@esempio.it` (Dipendente), `marco@esempio.it`
  (Amministratore) e `rossi@esempio.it` (Consulente), tutti con accesso diretto. Le credenziali
  restano in `.demo/credenziali.json`; `pnpm demo:dati` (a demo avviata) le ristampa.
- Verifica in due passaggi con **codice via email** (F-236): l'Amministratore la attiva per i ruoli
  che sceglie in **Impostazioni › Dati dell'azienda**; nella demo è spenta per tutti. Se la provi,
  il codice arriva nel terminale di `pnpm demo` come le altre email.
- I dati demo comprendono un mese di registrazioni delle temperature (con due fuori limite che
  hanno aperto una non conformità, una già chiusa), il piano HACCP con la prima versione approvata
  e una revisione in bozza, documenti e attestati in scadenza. Tutti i limiti e i valori sono
  **di esempio** (segnati "ESEMPIO" nell'app) e vanno definiti dal consulente HACCP.
- Con l'ambiente di sviluppo (`.env`, `pnpm dev`) gli stessi dati si caricano con
  `pnpm db:seed:demo` (api avviata; credenziali in `.seed-demo/credenziali.json`; rilanciarlo non
  duplica nulla; rifiutato con `NODE_ENV=production`).
- Puoi anche creare un account nuovo da **Registrati**. Le email (conferma dell'indirizzo, recupero
  password) **non vengono inviate**: il terminale di `pnpm demo` le stampa con il collegamento da
  aprire nel browser.
- I dati restano in `.demo/` tra un avvio e l'altro. `Ctrl+C` ferma tutto;
  `pnpm demo:reset` (a demo ferma) cancella i dati e fa ripartire da zero.
- Al primo ingresso di ogni utente parte il giro guidato (F-277). Si rifà quando si vuole da
  Impostazioni (sul telefono Menu), sotto «Aiuto», senza creare un altro account.
- Se avevi già avviato una versione precedente della demo, esegui `pnpm demo:reset` per avere i
  dati nuovi (storico, gravità, non conformità).
- PDF (Altro → "Le mie esportazioni"): il worker li stampa con Chromium. Se non è già
  presente sul computer, installalo una volta con
  `pnpm --filter @haccp/e2e exec playwright install chromium` (oppure indica un Chromium
  esistente con `CHROMIUM_PATH`).
- Vista smartphone: strumenti per sviluppatori del browser, modalità dispositivo (es. 360×740).
- Documentazione dell'API: <http://localhost:5173/api/docs>.

### Cosa provare

I limiti, le frequenze e le gravità dei dati demo sono **valori di ESEMPIO**, da far definire al
consulente HACCP: l'interfaccia li segnala come tali.

1. **Ahmed** (Dipendente, da smartphone): "Controlli di oggi" mostra i controlli da fare (i punti
   demo vanno controllati alle 8:00 e alle 16:00, con una finestra di 2 ore). Tocca un controllo,
   scrivi la temperatura con il tastierino e premi **Conferma**. Con un valore fuori limite
   (es. `9` sul Frigo carni) devi scegliere l'azione correttiva e si apre da sola una
   **non conformità**. Da "Oggi" anche il **ricevimento merci** (fornitore, prodotto, lotto,
   checklist, foto del DDT), le **pulizie** da segnare insieme, le **postazioni infestanti**
   (esito "Attività rilevata" ⇒ non conformità), il **controllo scadenze** per area, gli **oli di
   frittura**, **cottura e raffreddamento** (durata calcolata dagli orari), i **controlli acqua** con il
   referto in PDF, l'**abbattimento e bonifica** del pesce e **Scansiona QR**.
2. **Giulia** (Responsabile HACCP): il **cruscotto** con l'indice di completamento, le NC per
   gravità e le scadenze; la **campanella** delle notifiche (fuori limite, NC aperte); le
   **non conformità** (trattamento, verifica di efficacia, chiusura con firma); i **documenti**
   con versioni e l'**approvazione con firma** delle bozze del manuale.
3. **Registri**: lo storico con i filtri; apri una registrazione per vedere le versioni e
   **correggerla** (con il motivo; entro 60 minuti chi l'ha fatta, poi serve la Responsabile).
4. **Altro**: dati dell'azienda, sedi e locali, **addetti e Responsabile HACCP**, **fornitori**,
   punti di controllo (limiti, frequenze, etichette QR in PDF), **modelli di registro** (editor
   con anteprima), **piano pulizie** (modificabile), **controllo infestanti** (postazioni e
   planimetria), **attrezzature** (scheda con QR, punti collegati, piani di
   manutenzione e interventi), **formazione** (attestati con scadenza), **piano HACCP** (sezioni, fasi di processo, analisi dei pericoli con
   matrice di esempio, punti critici, revisioni con approvazione firmata e confronto), **riferimenti normativi** (catalogo vuoto), gravità delle NC, **persone** (inviti, anche Auditor a scadenza, **permessi** per sede e PIN), **dispositivi
   condivisi**, profilo e sicurezza.
5. **Anna Rossi** (Consulente): **I miei clienti** con due aziende e il semaforo; con un tocco si
   passa all'altra azienda senza un nuovo accesso.
6. **Tablet condiviso**: Marco crea un dispositivo in Altro › Dispositivi condivisi e ottiene un
   codice; apri `http://localhost:5173/dispositivo` (meglio in un'altra finestra anonima),
   digita il codice, scegli **Ahmed** o **Giulia** e il PIN `1234` (solo demo): vedi solo la
   sede del tablet e dopo 10 minuti di inattività si torna a "Chi sei?".
7. **Nuova azienda**: registrati con un'email nuova, crea l'azienda e segui l'**avvio guidato**
   in 4 passi (sedi, persone, registri).

`pnpm demo` avvia PostgreSQL 16 incorporato, applica le migrazioni e lancia api, worker e web
con una configurazione di sviluppo (chiavi di esempio, email nel terminale, file su disco in
`.demo/file`). **Non usarlo in produzione**: il comando rifiuta `NODE_ENV=production`.
Le porte 3000 e 5173 devono essere libere (chiudi un eventuale `pnpm dev`).

## Sviluppo

Comandi completi (test, lint, migrazioni, E2E) in `CLAUDE.md`, sezione "Comandi del progetto".

## Integrazione continua

La CI (`.github/workflows/ci.yml`, GitHub Actions) gira a ogni push su `master`, su ogni pull
request e a mano ("Run workflow"). Lo stato è nel badge in cima a questo file e nella scheda
**Actions** del repository. Job, in parallelo:

- **Lint, typecheck e test**: `pnpm lint`, `pnpm typecheck`, `pnpm test` con PostgreSQL 16 come
  servizio (`DATABASE_URL_TEST` + `DATABASE_ADMIN_URL`: ogni pacchetto ricrea e migra il proprio
  DB di test) e Chromium per i test dei PDF;
- **Build della PWA**: `pnpm --filter @haccp/web build`;
- **E2E**: `pnpm e2e` (desktop e mobile 360×740, PostgreSQL embedded); se fallisce, il report di
  Playwright resta scaricabile per 7 giorni tra gli artefatti del run;
- **Installazione sul VPS** (workflow a parte, `.github/workflows/vps.yml`: su `master` e sulle
  PR che cambiano `infra/`, le dipendenze o la configurazione di api e worker):
  `infra/vps/prova.sh` installa da zero sul runner Ubuntu 24.04 con `infra/vps/installa.sh` e
  controlla `/ready`, PWA e header, porte solo locali, file, PDF e un secondo giro come
  aggiornamento (F-333);
- **Audit delle dipendenze**: `pnpm audit --audit-level high` (fallisce con vulnerabilità alte o
  critiche; una dipendenza indiretta vulnerabile si corregge con `pnpm.overrides` in
  `package.json`).

Node arriva da `.nvmrc`, pnpm da `packageManager`; la cache dello store pnpm è attiva in tutti i
job.

## Produzione su VPS

Senza container, su un VPS Ubuntu 24.04 in UE: `sudo infra/vps/installa.sh` installa PostgreSQL
16, Caddy, Node 22 e Chromium e avvia api e worker con systemd (F-333). Guida in
[`infra/README.md`](infra/README.md).

