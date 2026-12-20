# Sito di presentazione (veloCCP)

Il sito pubblico che presenta il programma: Home, Servizi, Per chi è, Prezzi, richiesta di demo.
È un progetto a sé, fatto con Astro: **non** fa parte del workspace pnpm del programma e ha le sue
dipendenze (`npm`, non `pnpm`).

## Da dove viene

Copiato il 20/12/2026 dal repository `Roby2708/sitoVELOCCP`, commit `863de0b`. Sono stati copiati
solo i file che servono a compilare, provare e pubblicare il sito:

- `src/`, `public/`, `tests/`, i file di configurazione e `.env.example`;
- `lavoro/pubblicazione.md`: la guida per metterlo online;
- `lavoro/qualita/concorrenti.md`: l'analisi dei concorrenti, letta da una prova della pagina Prezzi.

Non sono stati copiati: le note di lavoro, le schermate dei siti concorrenti, i materiali grafici di
partenza e la configurazione degli strumenti di sviluppo. Restano nel repository di origine.

Finché esistono due copie, **una sola va modificata**: decidere quale, altrimenti divergono.

## Comandi (dentro `sito/`)

```bash
npm ci            # dipendenze
npm run dev       # sviluppo su http://localhost:4321
npm run build     # controllo dei tipi e compilazione in dist/
npm test          # prove del modulo di richiesta demo
npm start         # avvia il sito compilato (legge .env)
```

Serve **Node 22.23.4 o più recente**: con una versione più vecchia `npm run build` si ferma subito
(Astro la rifiuta). Il programma si accontenta di Node 22 qualsiasi, il sito no.

Configurazione: copia `.env.example` in `.env` e compila i valori. Il file `.env` non va mai messo
nel repository. La pubblicazione è spiegata in `lavoro/pubblicazione.md`: dominio, hosting e
servizio email non sono ancora decisi, e l'invio delle email non è mai stato provato con un
servizio vero.

## Controlli automatici

La CI del repository **non** compila e non prova il sito: `pnpm lint` lo esclude
(`.prettierignore`, `eslint.config.js`). Le prove si lanciano a mano con i comandi qui sopra.
