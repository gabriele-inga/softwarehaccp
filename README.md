# Registri HACCP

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

- Al primo avvio vengono caricati i **dati demo**: l'azienda "Trattoria da Esempio S.r.l." con la
  sede "Via Roma 1" (Cucina, Magazzino, Sala, Bar) e quattro utenti, tutti con password
  `demo-haccp-2026`:
  - `giulia@esempio.it` (Responsabile HACCP) e `ahmed@esempio.it` (Dipendente): accesso diretto;
  - `marco@esempio.it` (Amministratore) e `rossi@esempio.it` (Consulente): hanno la verifica in due
    passaggi; il terminale stampa la chiave da aggiungere a un'app di autenticazione e alcuni
    codici di backup (ognuno vale una volta). Le credenziali restano in `.demo/credenziali.json`;
    `pnpm demo:dati` (a demo avviata) le ristampa.
- Puoi anche creare un account nuovo da **Registrati**. Le email (conferma dell'indirizzo, recupero
  password) **non vengono inviate**: il terminale di `pnpm demo` le stampa con il collegamento da
  aprire nel browser.
- I dati restano in `.demo/` tra un avvio e l'altro. `Ctrl+C` ferma tutto;
  `pnpm demo:reset` (a demo ferma) cancella i dati e fa ripartire da zero.
- Vista smartphone: strumenti per sviluppatori del browser, modalità dispositivo (es. 360×740).
- Documentazione dell'API: <http://localhost:5173/api/docs>.

`pnpm demo` avvia PostgreSQL 16 incorporato, applica le migrazioni e lancia api, worker e web
con una configurazione di sviluppo (chiavi di esempio, email nel terminale, file su disco in
`.demo/file`). **Non usarlo in produzione**: il comando rifiuta `NODE_ENV=production`.
Le porte 3000 e 5173 devono essere libere (chiudi un eventuale `pnpm dev`).

## Sviluppo

Comandi completi (test, lint, migrazioni, E2E) in `CLAUDE.md`, sezione "Comandi del progetto".
