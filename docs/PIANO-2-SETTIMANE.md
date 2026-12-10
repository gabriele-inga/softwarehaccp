# PIANO-2-SETTIMANE.md — Parità funzionale con TraceLab + estensioni HACCP

> Da copiare in `docs/PIANO-2-SETTIMANE.md` del repo. Scritto il **2026-12-10**. Scadenza ipotizzata: **2026-12-24** (11 giorni lavorativi, vedi §11).
> Le parti marcate **[DA CONFERMARE]** sono assunzioni mie: correggetele oggi prima di partire.

---

## 0. Sintesi e due scoperte che cambiano il piano

1. **Il SaaS da replicare è TraceLab** (`consulenzaetichettealimentari.it`): etichettatura alimentare, calcolo nutrizionale e allergeni, tracciabilità lotti, richiami, food cost. **Non è un software di registri HACCP.** Il vostro repo invece è un SaaS HACCP già molto avanzato.
2. **Il repo non è una "base": è un prodotto quasi completo.** Da `FEATURES.md`: 136 feature `[x]`, 16 `[ ]`, 21 `[!]` (bloccate da domande al consulente; dal 2026-12-10 quelle normative si sbloccano con ricerche documentate, §8 ter), 1 `[~]`. Stack già scelto, multi-tenant con RLS, audit log, CI, E2E, PDF dal worker, PWA, già presenti tabella fornitori, materie prime/lotti, preparazioni, ricerca lotto e richiamo, modalità ispezione.

**Conseguenza:** non si parte da zero e non si cambia stack. Il lavoro è:
- (a) **restyling** del front-end passando dal design system (`packages/ui`), non pagina per pagina;
- (b) **aggiungere i moduli TraceLab che mancano**: ricette/prodotti con nutrienti, calcolo nutrizionale, allergeni, etichette (PDF, barcode, QR), spedizioni/clienti, food cost, report;
- (c) **aggiungere le funzioni HACCP richieste**: manuali di autocontrollo, pulsante di emergenza e **tutto ciò che le Linee guida HACCP (Word) richiedono e il repo non ha** (§8 bis: 17 nuove feature);
- (d) farlo **in due, in parallelo, senza conflitti**, con il ciclo a feature già descritto in `CLAUDE.md`.

---

## 0 bis. Come si usa questo file con Claude (non basta incollarlo)

Il file è un **piano per voi due**, non un prompt unico. Incollarlo intero in una sessione spreca contesto e Claude lo eseguirebbe tutto insieme, senza i vostri controlli. Si usa così:

1. **Mettetelo nel repo** (`docs/PIANO-2-SETTIMANE.md`) dentro il PR iniziale di §10. Da lì in poi `CLAUDE.md` lo richiama in una riga e Claude lo legge **solo quando serve**.
2. **Una fase = una sessione con un prompt breve**, in plan mode, che punta alla sezione giusta (esempi sotto). Controllate il piano, poi approvate.
3. **Cosa fa Claude e cosa fate voi:**

| Lo fa Claude (con il vostro controllo) | Lo fate voi |
|---|---|
| Discovery del portale con Claude in Chrome, audit del repo, PR iniziale, `CODEOWNERS`, template, backlog, issue con `gh`, implementazione feature, test, review, scansioni di sicurezza | Conferma delle assunzioni §1, login al portale e Termini di servizio, impostazioni GitHub (branch protection), revisione delle ricerche normative di Claude, scelta grafica, approvazione dei piani, merge delle PR, verifica a mano dei flussi |

**Prompt di avvio (sessione 1, plan mode):**
```
Leggi CLAUDE.md e docs/PIANO-2-SETTIMANE.md (solo §0, §1, §6, §7, §10).
Sono la corsia <A|B>. Prepara il piano per la PR iniziale anti-conflitto del §10:
split di i18n/it.ts e demo/dati.ts, blocchi per corsia nei file caldi, docs/backlog/, docs/progress/,
CODEOWNERS (espandi le graffe e verifica i percorsi reali con ls), .gitattributes, template PR,
addendum CLAUDE.md del §7.4. Non scrivere codice finché non approvo il piano.
```

**Prompt per ogni feature (sessioni successive):**
```
Corsia <A|B>. Segui l'addendum "Lavoro in parallelo" di CLAUDE.md.
Prendi la prima feature [ ] della mia corsia e proponi il piano (plan mode): file toccati, migrazioni, test, rischi di conflitto, ricerche normative necessarie (docs/ricerche/). Aspetta il mio ok.
```

## 1. Assunzioni da confermare oggi

| # | Assunzione | Perché conta |
|---|---|---|
| A1 | "Scadenza 2 settimane" = **versione dimostrabile** (locale/staging) con i moduli sotto in MUST e SHOULD. Il Percorso 5 (pubblicazione, Q-113, TLS, SLA) **resta sospeso**. | Il repo ha 21 feature bloccate; non si sbloccano in 2 settimane |
| A2 | Il repo GitHub è **privato**. | Contiene riferimenti a un prodotto terzo |
| A3 | ~~Consulente HACCP/etichettatura raggiungibile per le domande normative.~~ **Superata (2026-12-10):** niente domande al consulente; le scelte normative si risolvono con ricerche online documentate (§8 ter). | `CLAUDE.md` vieta di inventare limiti, durate, arrotondamenti: servono fonti |
| A4 | Avete un account (trial) sul portale TraceLab e potete usarlo per studiare le funzioni. | Vedi §4 e §5 |
| A5 | Persona A e Persona B hanno ciascuna il proprio Claude Max. | Limiti d'uso separati |
| A6 | L'etichettatura **UE** è la priorità; USA/Canada/Australia sono "COULD". | Sono lavoro regolatorio pesante e da validare |

---

## 2. Mappa funzionale: TraceLab vs repo attuale

Elenco ricavato **solo dalla pagina pubblica** (landing). La discovery nel portale (§4) lo completerà. Stato del repo ricavato da `FEATURES.md`.

| Funzione TraceLab | Stato nel repo | Azione |
|---|---|---|
| Fornitori | ✅ F-038 | Estendere solo se la discovery lo richiede |
| Materie prime e arrivo merci con lotto/scadenza | ✅ F-139, F-140 | Estendere con **nutrienti, allergeni, costo** |
| Ricette / prodotti con quantità | 🟡 F-142 (ricette "ingredienti predefiniti" per le preparazioni) | Estendere: resa, porzione, semilavorati annidati |
| Lotti di produzione | 🟡 F-142 (preparazioni con lotto interno) | Estendere: codici lotto con schema, prodotto finito |
| Tracciabilità monte/valle e richiamo | 🟡 F-143 (fino alle preparazioni) | Estendere a **spedizioni e clienti**; simulazione richiamo; blocco lotti |
| Spedizioni e anagrafica clienti | ❌ | Nuovo |
| Calcolo nutrizionale (100 g/porzione/resa) | ❌ | Nuovo (motore puro in `packages/shared`) |
| 14 allergeni, tracce, matrice | ❌ F-102 `[!]` (Q-014) | Nuovo; verificare se Q-014 riguarda solo l'elenco, che è fissato dal regolamento UE |
| Etichetta UE (ingredienti in ordine ponderale, allergeni in grassetto, nutrizionale, lotto, scadenza) | ❌ F-144 `[!]`, F-145 `[ ]` | Nuovo: etichette **di prodotto**, distinte dalle etichette interne di F-144 |
| >10 formati, editor visuale, multilingua | ❌ | Formati = SHOULD; editor = COULD |
| Barcode EAN-13 / GS1-128, GS1 Digital Link, QR e-label | ❌ (esiste solo il QR dei punti di controllo, F-036/F-170) | Nuovo |
| Stampa A4 / termica a rotolo | ❌ F-145 `[ ]` | Nuovo |
| Etichette USA / Canada / AU-NZ | ❌ | COULD |
| Food cost, margini, prezzo consigliato | ❌ | Nuovo |
| Report e statistiche, CSV/PDF | 🟡 F-074/F-099 (HACCP) | Aggiungere report produzione/fornitori/vendite |
| Ruoli, permessi, log attività | ✅ F-021, audit F-081 | Solo nuovi permessi per i nuovi moduli |
| Multi-azienda / white label | 🟡 F-023 ✅, F-110 `[ ]` | COULD |
| API REST con token | ❌ F-112 `[ ]` | COULD |
| Backup, export dati | 🟡 F-080 ✅, F-091 `[~]` | Nessuna azione nuova |
| Piani e prova 14 giorni | ❌ F-108/F-154 `[!]` | WON'T (fuori scadenza) |
| "In arrivo" su TraceLab: banche dati ingredienti, foto lotti, assistente AI | ❌ / F-151 `[!]` | COULD (banca dati) / WON'T (AI) |

**Funzioni HACCP richieste da voi (non in TraceLab):**

| Funzione | Stato nel repo |
|---|---|
| Manuali di autocontrollo | 🟡 F-060…F-064 (piano HACCP) ✅; **F-174 Manuale HACCP `[ ]`** (modelli: Q-115) |
| Pulsante di emergenza | ❌ non presente (esiste solo il pulsante "Ispezione in corso", F-148) |

---

## 3. Stack: confermato, non si cambia

Lo stack attuale è già quello giusto per un SaaS multi-tenant di questo tipo. Riscriverlo costerebbe più dell'intera scadenza.

| Livello | Scelta (già nel repo) | Perché va bene |
|---|---|---|
| Linguaggio / monorepo | TypeScript, pnpm workspaces | Un solo linguaggio; tipi condivisi front/back (`packages/shared`) |
| Front-end | React + Vite PWA, TanStack Router, Tailwind + shadcn/ui | Mobile-first/offline, design system controllabile |
| Back-end | Fastify | Veloce, schema-first, plugin |
| DB | PostgreSQL 16 + Drizzle, **RLS per tenant/sede** | L'isolamento multi-tenant a livello DB è la cosa più importante per un SaaS |
| Auth | Better Auth | Già integrata con audit |
| Job / PDF | worker + Chromium (Playwright) da modelli HTML | **Le etichette si fanno qui:** HTML/CSS → PDF al millimetro |
| File | S3 compatibile (SeaweedFS), ClamAV | Già in produzione-compose |
| Test | Vitest, Playwright, CI GitHub Actions | Rete di sicurezza per due persone |

**Aggiunte consigliate solo per i nuovi moduli** (verificare licenza e manutenzione prima di installare):

| Esigenza | Libreria / scelta | Note |
|---|---|---|
| Calcoli nutrizionali e costi senza errori float | `decimal.js` (o `big.js`) nel motore; `numeric` in PostgreSQL | **Mai `number` per quantità e costi** |
| Test del motore di calcolo | `fast-check` (property-based) oltre ai test a esempi | Il calcolo è il cuore del rischio |
| Barcode | `bwip-js` (EAN-13, GS1-128, DataMatrix/QR GS1) | Genera SVG, utilizzabile nei modelli PDF |
| QR | libreria già in uso per F-036/F-170 | Riutilizzare |
| Editor visuale etichette (COULD) | `react-konva` oppure editor SVG proprio | Decidere solo se si arriva a F-308 |
| Banca dati ingredienti (COULD) | Dati pubblici con licenza verificata (es. USDA FoodData Central, tabelle CREA, Open Food Facts) | **Verificare licenza e attribuzione di ognuna.** Non copiare i dati di TraceLab |

**Regole sui dati normativi** (arrotondamenti nutrizionali, valori di riferimento, elenco allergeni):
- stanno in **file di dati versionati**, con citazione della fonte (articolo/allegato del regolamento), non sparsi nel codice;
- ogni valore è marcato `// ESEMPIO – fonte: docs/ricerche/F-XXX-<tema>.md` e resta configurabile (regola di `CLAUDE.md`);
- la fonte viene da una ricerca online documentata (§8 ter), non da domande al consulente; nessuna schermata dice "conforme" o "a norma".

---

## 4. Discovery del SaaS: ibrido, non screenshot manuali

**Non** mandare screenshot di ogni pagina a mano e **non** lasciare Claude Code a navigare il sito mentre scrive codice. Due fasi:

**Fase A — Discovery (oggi, ~1 ora per persona).** Claude in Chrome (o Playwright MCP) esplora il portale **in sola lettura per le parti reali**, con il vostro account trial, e scrive **documentazione**, non codice:

- `docs/reference/tracelab/<modulo>.md` per ogni area: scopo, funzioni, campi dei form (nome, tipo, obbligatorio, validazioni), azioni, stati (vuoto/errore/caricamento), flussi, permessi, entità e relazioni dedotte;
- `docs/reference/tracelab/img/<modulo>-<pagina>.png`: uno screenshot per pagina, solo di riferimento interno;
- un indice `docs/reference/tracelab/INDEX.md` con l'elenco delle pagine esplorate e quelle non raggiunte.

**Fase B — Implementazione.** Claude Code lavora dagli **spec in markdown + screenshot salvati**, non dal sito live. Motivi: meno token, nessuna deriva tra sessioni, entrambi gli sviluppatori hanno gli stessi riferimenti, e potete correggere lo spec prima di scrivere codice. È lo stesso metodo che il repo ha già usato il 2026-09-30 per l'analisi del concorrente Norma (vedi `PROGRESS.md`).

**Verifica visiva:** Playwright apre **la vostra** app, fa screenshot e confronta con il riferimento solo per **struttura e funzionalità**. La grafica è vostra (§6.8), non una copia pixel per pixel.

**Divisione della discovery:**
- Persona A: tracciabilità, arrivi, lotti, spedizioni, clienti, richiami, food cost, report, impostazioni/ruoli.
- Persona B: materie prime (nutrienti/allergeni), ricette/prodotti, calcolo nutrizionale, etichette (formati, editor, export estero), barcode/QR.

### Prompt di discovery (da incollare in Claude in Chrome)

```
Sei in modalità DISCOVERY, non scrivere codice dell'applicazione.
Sei loggato sul portale TraceLab con il mio account di prova. Esplora SOLO queste aree: <ELENCO AREE>.
Per ogni pagina:
1. Elenca funzioni, azioni (pulsanti, menu), campi dei form (nome, tipo, obbligatorio, validazioni visibili), tabelle (colonne, filtri, ordinamenti), stati (vuoto, errore, caricamento).
2. Descrivi i flussi (es. "crea ricetta → aggiungi ingredienti → calcola → crea etichetta") passo per passo.
3. Deduci entità e relazioni (modello dati) e i permessi che sembrano esistere.
4. Fai uno screenshot e salvalo in docs/reference/tracelab/img/<modulo>-<pagina>.png.
Scrivi un file docs/reference/tracelab/<modulo>.md per area con questa struttura:
Scopo · Pagine · Campi · Azioni · Flussi · Modello dati dedotto · Casi limite · Domande aperte.
Regole: NON copiare testi di marketing, loghi o grafica; descrivi le funzioni con parole tue.
NON modificare né cancellare dati esistenti; crea solo dati di prova chiaramente marcati "TEST".
NON inserire né salvare password, token o dati personali nei file.
Alla fine aggiorna docs/reference/tracelab/INDEX.md con pagine esplorate e pagine non raggiunte.
```

---

## 5. Limiti legali e normativi

- **Replicate le funzionalità, non gli asset:** niente testi, loghi, nome "TraceLab", grafica, modelli di etichetta identici, schemi o database di ingredienti del servizio. Controllate i **Termini di servizio** del portale: spesso vietano reverse engineering e scraping. Studiare le funzioni con il vostro account è diverso dal copiare contenuti.
- Le **etichette alimentari hanno conseguenze legali**. Il software calcola e impagina; **la responsabilità resta dell'operatore**. In interfaccia ed export usate formule come "calcolo automatico, da verificare" (coerente con Q-022 di `CLAUDE.md`).
- **Nessun valore normativo inventato** (regola già in `CLAUDE.md`): arrotondamenti, tolleranze, valori di riferimento, durate, soglie → dati con fonte, da ricerca documentata (§8 ter), configurabili.
- Il **pulsante di emergenza** non sostituisce le procedure legali dell'azienda né contatta autorità per conto suo (§9).

---

## 6. Lavorare in due senza conflitti

### 6.1 Principio

- **Giorni 1–2: divisione per strato** perché il design system è una dipendenza condivisa e bloccante (A = front-end/design, B = contratti dati e motore di calcolo).
- **Dal giorno 3: divisione per moduli verticali** (DB + API + UI + test). Ognuno possiede cartelle proprie, indicate in `CODEOWNERS`.
- **IDs e backlog separati per corsia** (A = `F-2xx`, B = `F-3xx`): nessun ID duplicato, nessuna riga contesa in `FEATURES.md`.

### 6.2 Corsie

| Corsia | Chi | Moduli posseduti |
|---|---|---|
| **A** | Persona A | Design system, shell, restyling delle pagine esistenti · lotti di produzione, spedizioni, clienti, richiami, food cost, report · **pulsante di emergenza** · **manuale di autocontrollo** |
| **B** | Persona B | Ricette/prodotti, materie prime estese (nutrienti/allergeni/costi), motore nutrizionale, allergeni, **etichette** (UE, formati, barcode, QR, stampa), poi export estero/editor |

Dipendenze tra corsie (B → A): food cost (A) usa ricette e costi (B); spedizioni (A) usano i prodotti (B). Per questo **B pubblica i contratti dati entro fine giorno 2** (§6.5).

### 6.3 File "caldi" del vostro repo (dove nascono i conflitti)

Ricavati da `CLAUDE.md` e `FEATURES.md`:

| File / area | Problema | Mitigazione |
|---|---|---|
| `PROGRESS.md` (≈230 KB, append) | Due voci aggiunte alla stessa riga finale = conflitto garantito | **Una voce = un file** in `docs/progress/AAAA-MM-GG-F-XXX.md`; `PROGRESS.md` diventa archivio (si dice in `CLAUDE.md`) |
| `FEATURES.md` (≈140 KB) | Stato modificato in righe diverse si fonde bene; **nuove feature in coda** no | Le feature del Percorso 6 vivono in `docs/backlog/corsia-a.md` e `corsia-b.md`; in `FEATURES.md` solo un puntatore. Ognuno cambia solo il proprio file |
| `apps/web/src/i18n/it.ts` (tutti i testi UI in un file, c'è un test che vieta testo nei `.tsx`) | Tutti aggiungono stringhe qui | Dividere **in un PR iniziale** in `i18n/it/<modulo>.ts` ricomposti da `it.ts` |
| `demo/dati.ts` | Ogni feature lo estende | Dividere in `demo/dati/<modulo>.ts` |
| `apps/api/src/app.ts` (registrazione rotte) | Righe adiacenti | Blocchi separati per corsia con commenti `// ── corsia A ──` / `// ── corsia B ──` (ognuno aggiunge solo nel proprio blocco, con riga vuota di separazione) |
| `packages/db/src/{schema,index}.ts`, `packages/shared/src/index.ts` | Export condivisi | Stessa tecnica dei blocchi per corsia |
| `packages/db/src/rls.test.ts`, `isolamento.test.ts` (`GRANT_ATTESI`) | Ogni tabella nuova li tocca | Blocchi per corsia |
| Migrazioni Drizzle (`packages/db/migrations/NNNN_*.sql` + journal) | Stesso numero generato da due persone | PR **solo-migrazione**, piccole, mergiate entro 24 ore. Chi merge per secondo: rebase, **scarta la propria migrazione, rigenera** (`pnpm db:generate`), non fonde il journal a mano |
| `apps/web/src/{router,navigazione}.tsx` | Voci di menu | Blocchi per corsia |
| `pnpm-lock.yaml`, `package.json` | Dipendenze | Dipendenza nuova = PR dedicata subito + messaggio in chat; in caso di conflitto sul lock: `pnpm install` lo risolve, non si edita a mano |
| `docs/05`, `docs/06` (schema, API) | Ogni feature aggiorna | Una sezione per modulo, in fondo con intestazione propria; oppure `docs/05-<modulo>.md` |
| Porte e cartelle dati locali: api :3000, web :5173, E2E :3100/:5174, `.demo/`, `.pgdata/` | Due worktree sullo stesso PC si pestano | Su ogni PC **una sola demo/E2E alla volta**, oppure parametrizzare le porte con un offset (task del PR iniziale, §10) |

### 6.4 Regole git

1. **Mai commit diretti su `main`**: ogni feature è un branch `feat/F-XXX-nome` e una **PR piccola** (una feature di taglia S/M = una PR).
2. **Rebase su `origin/main` prima di ogni feature** (`git fetch && git rebase origin/main`) e prima di aprire la PR.
3. **Merge su `main` almeno una volta al giorno** per corsia; squash merge, messaggio `feat(F-XXX): descrizione` (come da `CLAUDE.md`).
4. **Un branch = una sessione Claude.** Mai due sessioni sullo stesso branch.
5. **Review incrociata**: l'altra persona approva. Una review con `/review` di Claude è un di più, non un sostituto.
6. `git config rerere.enabled true` (Git ricorda come avete risolto un conflitto).
7. Contratti prima del codice: schema DB e tipi condivisi si mergiano **per primi**.

### 6.5 Contratti da mergiare per primi (fine giorno 2)

B pubblica su `main`: schema e RLS di `ricetta`, `ricetta_ingrediente`, estensione `materia_prima` (nutrienti, allergeni, tracce, costo), `cliente`, `spedizione`, `spedizione_riga`, tipi in `packages/shared`, stub delle rotte. A pubblica: schema di `emergenza_*`, `manuale_*`, `costo_*` e i token del design system. Dopo, ognuno costruisce sopra senza toccare lo schema dell'altro.

### 6.6 Git worktree (più sessioni Claude sullo stesso PC)

```bash
git fetch origin
git worktree add ../haccp-F-204 -b feat/F-204-lotti-produzione origin/main
cd ../haccp-F-204 && pnpm install
claude        # sessione dedicata a questa feature
# a fine lavoro
git worktree remove ../haccp-F-204
```

Attenzione a porte e cartelle dati (§6.3, ultima riga).

### 6.7 Branch protection su `main` (impostazioni GitHub)

- Require a pull request before merging, **1 approvazione**
- **Require review from Code Owners**
- Require status checks (il workflow CI esistente `ci.yml`: lint, typecheck, test, build, E2E)
- Require branches to be up to date before merging
- Block force pushes; **linear history** (squash merge)

### 6.8 Restyling senza toccare ogni pagina

Il repo ha già Tailwind, shadcn/ui e token. Quindi:

1. **Direzione visiva** (mezz'ora, insieme): 2–3 riferimenti, palette, tipografia, densità. Evitare l'aspetto "template".
2. **Token e primitive in `packages/ui`** (colori, spaziature, raggi, ombre, tipografia, stati verde/giallo/rosso **sempre con icona e testo**) e nuova **shell** (sidebar, header, selettore azienda/sede).
3. Le pagine esistenti cambiano **in automatico** dove usano le primitive; poi restyling pagina per pagina per **aree** (Oggi/registri → NC/documenti/cruscotto → piano HACCP/formazione/impostazioni).
4. Controllo con Playwright: screenshot desktop **e** mobile 360×740 (progetti già presenti), contrasto e accessibilità (esiste `e2e/test/accessibilita.spec.ts`).
5. Il restyling si fa **mentre B non tocca il front-end** (giorni 1–2); da lì B usa già le nuove primitive.

---

## 7. File pronti da copiare

### 7.1 `.github/CODEOWNERS`

Sostituite `@UTENTE-A` e `@UTENTE-B` con i vostri username GitHub. Vale **l'ultima regola che corrisponde**, quindi le regole generali stanno in alto. Con più proprietari su una riga basta l'approvazione di **uno** (l'autore non può approvare la propria PR, quindi con due persone è sempre la review dell'altro).

```
# ── Default: qualunque dei due ───────────────────────────────
*                                    @UTENTE-A @UTENTE-B

# ── Infrastruttura e regole: entrambi ────────────────────────
/.github/                            @UTENTE-A @UTENTE-B
/infra/                              @UTENTE-A @UTENTE-B
/CLAUDE.md                           @UTENTE-A @UTENTE-B
/docs/                               @UTENTE-A @UTENTE-B
/packages/db/migrations/             @UTENTE-A @UTENTE-B
/e2e/                                @UTENTE-A @UTENTE-B
/.claude/                            @UTENTE-A @UTENTE-B
/apps/api/src/sicurezza/             @UTENTE-A @UTENTE-B

# ── Corsia A: design system, tracciabilità, emergenza, manuali ──
/packages/ui/                        @UTENTE-A
/apps/web/src/componenti/            @UTENTE-A
/apps/web/src/pagine/lotti/          @UTENTE-A
/apps/web/src/pagine/{spedizioni,clienti,foodcost,report,emergenza,manuali,strumenti,analisi,igiene,riesame,procedure}/  @UTENTE-A
/apps/api/src/{lotti,spedizioni,clienti,foodcost,report,emergenza,manuali}/   @UTENTE-A
/packages/db/src/{lotti,preparazioni,spedizioni,foodcost,emergenza,manuali}.ts @UTENTE-A
/packages/shared/src/{lotti,spedizioni,foodcost,emergenza,manuali}.ts          @UTENTE-A
/docs/backlog/corsia-a.md            @UTENTE-A
/demo/dati/{lotti,spedizioni,foodcost,emergenza,manuali}.ts                    @UTENTE-A

# ── Corsia B: ricette, nutrizione, allergeni, etichette ─────
/apps/web/src/pagine/{ricette,materie-prime,nutrizione,allergeni,etichette}/   @UTENTE-B
/apps/api/src/{ricette,materie-prime,nutrizione,allergeni,etichette}/          @UTENTE-B
/apps/worker/src/etichette*          @UTENTE-B
/packages/pdf-templates/             @UTENTE-B
/packages/db/src/{ricette,nutrizione,allergeni,etichette}.ts                   @UTENTE-B
/packages/shared/src/{ricette,nutrizione,allergeni,etichette}.ts               @UTENTE-B
/packages/shared/src/dati-normativi/ @UTENTE-B
/docs/backlog/corsia-b.md            @UTENTE-B
/demo/dati/{ricette,nutrizione,etichette}.ts                                   @UTENTE-B
```

> **Nota:** le sintassi con parentesi graffe `{a,b}` **non sono supportate** da CODEOWNERS (che usa il glob di `.gitignore`). Se Claude Code genera il file, chiedetegli di **espandere ogni riga con graffe in una riga per cartella**. I percorsi sopra sono indicativi: controllate i nomi reali delle cartelle (`apps/web/src/pagine/…`) con `ls` prima di salvare.
>
> Il modulo "ricette" oggi vive in `pagine/lotti/` (F-142). Decisione D1 dell'audit (§10): spostarlo in `ricette/` (corsia B) oppure estenderlo sul posto. Fino ad allora la cartella resta di A e B concorda le modifiche.

### 7.2 `.gitattributes`

```
pnpm-lock.yaml   -diff
* text=auto eol=lf
```

(In caso di conflitto sul lock: `pnpm install`.)

### 7.3 `.github/pull_request_template.md`

```markdown
## Feature
F-XXX — nome (corsia A/B)

## Cosa cambia
-

## Definition of Done (CLAUDE.md)
- [ ] lint + typecheck + test passano
- [ ] migrazioni applicabili da zero (se presenti: PR solo-migrazione?)
- [ ] isolamento tenant/sede e permessi lato backend verificati, con test
- [ ] audit log scritto per le operazioni sui registri
- [ ] testi in italiano (file i18n del modulo), usabile da smartphone
- [ ] valori normativi solo con fonte (`docs/ricerche/`) e configurabili; nessuna dicitura "conforme/certificato"
- [ ] file caldi toccati solo nel blocco della mia corsia
- [ ] voce in docs/progress/ e stato aggiornato nel backlog della corsia
```

### 7.4 Aggiunta a `CLAUDE.md` (da incollare dopo "Protocollo di ogni iterazione")

```markdown
## Lavoro in parallelo di due persone (dal 2026-12-10)

Questo repo è sviluppato da due persone contemporaneamente. Queste regole **prevalgono** sul protocollo generale dove sono in conflitto.

1. **Corsia.** Leggi `CLAUDE.local.md` (non versionato): contiene `CORSIA = A` oppure `CORSIA = B`. Se manca, chiedilo e non procedere.
2. **Backlog.** Le feature del **Percorso 6** sono in `docs/backlog/corsia-a.md` (ID `F-2xx`) e `docs/backlog/corsia-b.md` (ID `F-3xx`). Prendi la **prima `[ ]` della tua corsia** con dipendenze `[x]` **su `main`**. Se una dipendenza è dell'altra corsia e non è su `main`, segna `[!]` con "attende F-XXX (corsia X)" e passa alla successiva. Il Percorso 6 ha precedenza sul Percorso 4 residuo e sul 5. F-174 si fa dentro il Percorso 6 (base di F-210).
3. **Stato e diario.** Aggiorna solo il backlog della tua corsia. La voce di diario va in un **nuovo file** `docs/progress/AAAA-MM-GG-F-XXX.md` (stesso formato); **non modificare `PROGRESS.md`** (archivio).
4. **Git.** Un branch per feature (`feat/F-XXX-nome`), `git fetch && git rebase origin/main` prima di iniziare e prima della PR, **mai push su `main`**, PR piccola con il template. Un'iterazione = fino a 3 feature (non 5) in PR separate.
5. **File caldi.** In `app.ts`, `schema.ts`, `index.ts`, router, navigazione, `rls.test.ts`, `isolamento.test.ts`, `demo/dati/` aggiungi solo **nel blocco della tua corsia**. Stringhe UI nel file `i18n/it/<modulo>.ts` del tuo modulo.
6. **Migrazioni.** Le modifiche di schema vanno in una **PR a parte**, piccola. Se dopo il rebase la tua migrazione collide, scartala e rigenerala con `pnpm db:generate`; non fondere il journal a mano.
7. **Cartelle altrui.** Non modificare file di proprietà dell'altra corsia (vedi `.github/CODEOWNERS`): apri una issue o chiedi a voce.
8. **Dipendenze npm.** Una nuova dipendenza = PR dedicata subito, poi avvisa nella chat del team.
9. **Dati normativi.** Arrotondamenti, valori di riferimento, elenchi legali e contenuti dei manuali/procedure vanno in file di dati con fonte (vedi "Regole normative" e `docs/ricerche/README.md`). Niente domande al consulente: ricerca documentata quando la feature arriva al suo turno.
10. **Più worktree sullo stesso PC.** Ogni worktree usa un `HACCP_OFFSET_PORTE` diverso (multiplo di 10) per `pnpm demo` e `pnpm e2e`.
```

### 7.5 `CLAUDE.local.md` (ognuno sul proprio PC; aggiungere a `.gitignore`)

```markdown
CORSIA = A    # oppure B
```
Verificate con `/memory` che il file venga caricato; se la vostra versione di Claude Code non lo carica, importatelo da `CLAUDE.md` con `@` verso un file nella vostra home.

---

## 8. Backlog del Percorso 6 (da copiare in `docs/backlog/`)

Taglie: S ≤ 2 h · M ≈ mezza giornata · L ≈ una giornata. **Priorità:** M = MUST, S = SHOULD, C = COULD. Claude espande in plan mode i criteri di accettazione di ogni feature seguendo il formato di `FEATURES.md` (dipende da, criteri, test, file).

### Corsia A — `docs/backlog/corsia-a.md`

| ID | Feature | Taglia | Pri. | Dipende da | Criteri essenziali |
|---|---|---|---|---|---|
| F-200 | Design system: token, tipografia, primitive `packages/ui`, nuova shell | L | M | — | Token documentati; shell nuova mobile + desktop; E2E esistenti verdi; screenshot confrontati |
| F-201 | Restyling: Oggi, compilazione, registri | M | M | F-200 | Nessuna regressione E2E; contrasto e accessibilità verificati |
| F-202 | Restyling: NC, documenti, cruscotto, lotti | M | M | F-200 | Idem |
| F-203 | Restyling: piano HACCP, formazione, impostazioni, onboarding | M | S | F-200 | Idem |
| F-174 | Manuale HACCP dell'azienda (già nel backlog `FEATURES.md`) | M | M | F-055, F-056, F-058, F-164, F-166 | Come da `FEATURES.md`; base di F-210 |
| F-204 | Lotti di produzione con codice lotto da schema configurabile | M | M | F-142, F-300 | Schema codice per azienda (data, progressivo, prodotto); unicità per tenant; test concorrenza sul progressivo |
| F-205 | Clienti e spedizioni con lotti | M | M | F-204, F-300 | Anagrafica clienti; spedizione con righe prodotto/lotto/quantità; isolamento tenant/sede; audit |
| F-206 | Albero di tracciabilità fino ai clienti, simulazione di richiamo, blocco lotti | L | M | F-143, F-205 | Monte e valle su più livelli fino ai clienti; elenco esportabile CSV/PDF; blocco lotto impedisce selezione in produzione/spedizione; simulazione marcata come tale |
| F-207 | Food cost: costo ricetta/lotto, margini, prezzo consigliato | M | M | F-300, F-301, F-204 | Calcolo con `decimal.js`; costo d'acquisto per lotto; margine obiettivo configurabile; test sugli arrotondamenti |
| F-208 | Report e statistiche (produzione, fornitori, spedizioni) + CSV/PDF | M | S | F-205, F-207 | Filtri per periodo/sede; export con isolamento tenant |
| F-209 | **Pulsante di emergenza** (specifica in §9.1) | L | M | F-094 (Web Push) opzionale, F-148, F-206 | Vedi §9.1 |
| F-210 | **Manuale di autocontrollo** per tipologia di attività (specifica in §9.2) | L | M | F-174, F-060…F-064 | Vedi §9.2 |
| F-211 | **Hardening di sicurezza dei moduli di A** con agente dedicato (§12 bis) | M | M | F-206, F-209, F-210 | Modello delle minacce; suite avversariale su permessi/IDOR/tenant; scansioni senza finding alti aperti; un test di regressione per ogni finding corretto |

### Corsia B — `docs/backlog/corsia-b.md`

| ID | Feature | Taglia | Pri. | Dipende da | Criteri essenziali |
|---|---|---|---|---|---|
| F-300 | Ricette/prodotti: ingredienti, quantità, resa dopo cottura, porzione, semilavorati annidati | L | M | F-139, F-142 | **Contratto pubblicato entro il giorno 2**; ciclo di annidamento vietato (test); tenant/sede, audit |
| F-301 | Materie prime estese: nutrienti per 100 g, allergeni, tracce, costo d'acquisto | M | M | F-139 | Campi con unità e fonte; allergeni da elenco di dati; dati mancanti segnalati |
| F-302 | Motore di calcolo nutrizionale (100 g, porzione, resa) | L | M | F-300, F-301 | Funzione pura in `packages/shared`; `decimal.js`; test a esempi + `fast-check`; **regole di arrotondamento in file di dati con fonte**, marcate "da validare" |
| F-303 | Allergeni: elenco, evidenza nell'elenco ingredienti, tracce, matrice banco/ristorazione | M | M | F-300, F-301 | Elenco dei 14 come dato con fonte; semilavorati propagano gli allergeni; export PDF matrice. Sblocca F-102 (§8 ter) |
| F-304 | Etichetta UE di prodotto: modello dati e PDF (formato completo) | L | M | F-302, F-303 | Ingredienti in ordine ponderale (con le regole come dato); lotto, scadenza, peso; PDF dal worker; "calcolo automatico, da verificare" |
| F-305 | Formati aggiuntivi: retro, sfuso, confezioni piccole, peso variabile | M | S | F-304 | Almeno 3 formati; ogni formato = modello HTML in `pdf-templates` |
| F-306 | Barcode EAN-13 / GS1-128 e GS1 Digital Link | M | S | F-304 | `bwip-js`; validazione cifra di controllo; test sui codici |
| F-307 | Stampa: A4 multi-etichetta e rotolo | M | S | F-304, F-145 | Estende F-145; ristampa con traccia in audit |
| F-309 | e-label: pagina pubblica del prodotto via QR | M | S | F-304 | URL con token opaco, sola lettura, nessun dato interno; revocabile |
| F-312 | Import/export CSV di materie prime e ricette | S | S | F-300, F-301 | Anteprima e errori per riga; mai sovrascrive senza conferma |
| F-314 | **Hardening di sicurezza dei moduli di B** (etichette, PDF, import, e-label pubblica) (§12 bis) | M | M | F-304, F-309, F-312 | Nessuna iniezione nei modelli HTML→PDF; CSV con protezione da formula injection; e-label senza dati interni; test di regressione per ogni finding |
| F-308 | Editor visuale delle etichette | L | C | F-304 | Solo se avanzano giorni |
| F-310 | Etichette USA / Canada / Australia-NZ | L | C | F-304, F-302 | Ricerca documentata sulle norme di ciascun paese prima di implementare |
| F-311 | Etichette multilingua | M | C | F-304 | Traduzioni dei testi di etichetta come dati |
| F-313 | Banca dati ingredienti importabile | M | C | F-301 | Solo fonti con licenza verificata; attribuzione |

**WON'T in questa scadenza:** piani a pagamento e prova (F-108, F-154), assistente AI (F-151), SSO (F-111), database dedicato (F-117), SLA (F-118), tutto il Percorso 5. White label (F-110) e API pubblica (F-112) solo se avanza tempo dopo i SHOULD.

---

## 8 bis. Gap analysis: Linee guida HACCP (Word) contro le feature del repo

Fonte: `Linee_guida_complete_HACCP_in_Italia.docx` (26 sezioni + riferimenti), confrontato punto per punto con i titoli e i criteri di accettazione di `FEATURES.md`.

> **Attenzione alla fonte.** Il Word ha parti ripetute o rimaste a metà (la sezione 11 sugli allergeni riprende il testo della rintracciabilità; la sezione 23 contiene la tabella della 21 G; la sezione 22 compare due volte; nella sezione 1 c'è una frase troncata sul Reg. 853/2004) e cita date e riferimenti "al 2026". Va bene come **elenco di requisiti da coprire**, ma ogni contenuto normativo va **verificato con una ricerca documentata** sulle fonti primarie prima di diventare un testo del software (§8 ter, regola di `CLAUDE.md`).

### 8 bis.1 Cosa è già coperto

| Sezione del Word | Coperta da |
|---|---|
| 3, 4, 21 A/B/F/G · Piano, 7 principi, analisi pericoli, CCP, limiti, monitoraggio, azioni, verifica | F-060 (sezioni), F-061 e F-096 (fasi e diagramma), F-062 (matrice pericoli), F-063 (CCP/CP), F-064 (revisioni con approvazione), F-152 (proposte di aggiornamento) |
| 5 · Pulizia e sanificazione | F-041, F-155, F-168 (parziale: vedi 8 bis.2, voce 7) |
| 7 · Temperature (frigoriferi, congelatori, cottura, raffreddamento) | F-039, F-045, F-044, F-147 (abbattimento) |
| 8 · Ricevimento merci con decisione sulle anomalie | F-040 (esito: respinto/accettato con riserva), F-139, F-140 |
| 10 · Rintracciabilità | F-139, F-140, F-142, F-143 (e in questo piano F-204…F-206) |
| 13 · Infestanti | F-042, F-156 |
| 15 · Acqua | F-046 |
| 17 · Formazione del personale | F-059, F-158 (scadenze inserite a mano, Q-015) |
| 18 · Registrazioni | F-026…F-033, F-049, F-169 |
| 19 · Non conformità e azioni correttive | F-050…F-054, F-138 |
| 20 · Verifica interna | F-098, F-163 (audit interni) |
| 21 A · Dati dell'impresa | F-017, F-171 (titolare, SCIA, REA) |
| 21 D · Responsabili e mansioni | F-019 (mansione, storico Responsabile HACCP) |
| 23 · Cosa controlla l'ASL | F-148 (modalità ispezione), F-172 (QR organo di controllo), F-079 (pacchetto) |
| 6 · Attrezzature e manutenzione | F-047, F-048, F-157 |
| 25 · Distinzione piano / formazione / attestato / MCP | F-065 (riferimenti, catalogo vuoto di default) |

### 8 bis.2 Cosa manca o è solo parziale (da aggiungere)

| # | Requisito dal Word | Stato nel repo | Nuova feature |
|---|---|---|---|
| 1 | **Igiene personale** (§5): lavaggio mani, abbigliamento, gestione ferite e sintomi, esclusione temporanea dalla manipolazione | ❌ nessuna traccia | **F-220** |
| 2 | **Taratura e verifica degli strumenti** (§18, §22.20, checklist §26) | ❌ nessuna traccia | **F-221** |
| 3 | **Analisi microbiologiche** (§16): alimenti, tamponi, acqua, ambiente, piano di campionamento motivato dal rischio, referti | ❌ nessuna traccia | **F-222** |
| 4 | **Scongelamento**, **mantenimento caldo / esposizione / somministrazione**, **trasporto** (§7, §22) | ❌ | **F-223** |
| 5 | **Gestione rifiuti** (§14) | ❌ | **F-224** |
| 6 | **Detergenti**: prodotto, dosaggio/concentrazione, risciacquo, verifica (§5, checklist "prodotti detergenti identificati") | 🟡 F-041 ha solo superficie, prodotto, metodo | **F-225** |
| 7 | **Planimetria con flussi e attrezzature** (§21 C) | 🟡 solo planimetria degli infestanti (F-156) | **F-226** |
| 8 | **Organigramma** (§21 D) | 🟡 elenco addetti, non organigramma | **F-227** |
| 9 | **Verifica periodica documentata** del manuale (§20) | ❌ (F-152 segnala solo le modifiche) | **F-228** |
| 10 | **Checklist pratica prima di un controllo** (§26) | 🟡 audit interni (F-098) e ispezione (F-148), ma non una preparazione guidata | **F-229** |
| 11 | **Profilo regionale**: formazione e adempimenti dipendono dalla Regione (§17, nota finale) | ❌ | **F-230** |
| 12 | **Catalogo delle 26 procedure operative** (§22) | 🟡 libreria modelli (F-164) senza catalogo; F-104 bloccata | **F-231** |
| 13 | **Qualifica dei fornitori**: identificazione, autorizzazioni, prodotti, trasporto, affidabilità, NC (§9) | ❌ **F-101 `[!]` (Q-012)** | **F-232** (sblocco con struttura configurabile) |
| 14 | **Allergeni nel quotidiano**: ingredienti, allergeni presenti, sostituzioni, contaminazioni possibili, pulizia, **comunicazione al consumatore** (§11) | ❌ **F-102/F-103 `[!]` (Q-014)** | **F-320** (estende F-303) |
| 15 | **Contaminazione crociata** (§12): crudo→cotto, allergene→altro, separazione, utensili dedicati | ❌ nessuna traccia | **F-321** |
| 16 | **Descrizione dei prodotti** (§21 E): ingredienti, processo, confezionamento, conservazione, uso, allergeni, durata | ❌ | **F-322** (nasce dalle ricette di F-300) |
| 17 | **Cultura della sicurezza alimentare** (Reg. 2021/382, §11, §17, §20) | ❌ **F-107 `[!]` (Q-023)** | **F-233** (sblocco con struttura) |
| 18 | **Riferimenti normativi precaricati** (7 regolamenti e MCP del Ministero citati) | ❌ **F-105 `[!]` (Q-001)** | Sblocco: caricare l'elenco come catalogo "esempio" da validare |
| 19 | **Stoccaggio** (§22.5): organizzazione magazzino/frigo, FIFO/FEFO | 🟡 F-043 (scadenze), F-146 `[ ]` (giacenze) | Dentro F-231 e F-146 |
| 20 | **Ritiro/richiamo** come procedura (§22.22) | 🟡 F-143 (ricerca lotto) | Dentro F-209 e F-206 (già in piano) |

### 8 bis.3 Nuove feature (da copiare nei backlog di corsia)

Stesso formato di §8; Claude espande i criteri in plan mode. **Vincolo comune:** nessun limite, frequenza, dosaggio, criterio microbiologico o procedura precaricati come "normativi": solo struttura e valori d'esempio con fonte (`// ESEMPIO – fonte: docs/ricerche/…`, §8 ter); tutti configurabili per azienda/sede; nessuna dicitura "a norma".

**Corsia A (`docs/backlog/corsia-a.md`)**

| ID | Feature | Taglia | Criteri essenziali |
|---|---|---|---|
| F-220 | Igiene del personale: procedura e registro | M | Template di registro (igiene, abbigliamento, ferite) e stato "idoneo/non idoneo alla manipolazione" con data; **dati di salute ridotti al minimo** (niente diagnosi), visibili solo a chi ha il permesso; avviso al responsabile; NC facoltativa. Ricerca su cosa si può conservare (art. 9 GDPR, Garante) |
| F-221 | Taratura e verifica degli strumenti di misura | M | Anagrafica strumenti (termometri, sonde, bilance) collegata alle attrezzature (F-047); verifica con data, esito, tolleranza **configurabile**, certificato allegato; scadenza nel cruscotto e notifiche (F-070); strumento scaduto o fuori tolleranza ⇒ avviso e NC; i registri di temperatura mostrano lo strumento usato |
| F-222 | Analisi microbiologiche e di laboratorio | L | Piano di campionamento (tipo: alimento, tampone, acqua, ambiente; punto o prodotto; frequenza configurabile; **motivazione collegata a un pericolo** di F-062); registro degli esiti con referto allegato; valutazione **solo sui criteri inseriti dal consulente** (nessun criterio precaricato: il Reg. 2073/2005 compare solo come riferimento); esito non soddisfacente ⇒ NC; scadenze del piano; test di isolamento |
| F-223 | Template a evento: scongelamento, mantenimento caldo/esposizione, trasporto | M | Tre template strutturali sul motore di F-026, senza limiti precaricati; durata calcolata dove serve; temperatura facoltativa; collegabili a lotti (F-142) |
| F-224 | Gestione rifiuti: piano e registro | S | Contenitori, frequenza di svuotamento (configurabile), deposito, pulizia; registro degli svuotamenti sul motore dei registri |
| F-225 | Piano pulizie: prodotti, dosaggi e verifica | S | Anagrafica prodotti detergenti/sanificanti (nome, scheda allegata, dosaggio e tempo di contatto **inseriti dal consulente**); collegamento alle voci di F-041; risciacquo e verifica come campi; storico per addetto (F-173) |
| F-226 | Planimetria della sede con flussi e attrezzature | M | Pianta caricata per locale (riusa F-156), posizionamento di attrezzature e punti, frecce di flusso; inclusa nel manuale e nell'ispezione |
| F-227 | Organigramma e responsabilità | S | Vista generata da addetti e ruoli (F-019); esportabile nel manuale |
| F-228 | Riesame periodico documentato del piano/manuale | S | Scadenza del riesame **configurabile (nessun default)**, registro del riesame (esito, modifiche, firma), avviso (F-070), collegato alle proposte di F-152 |
| F-229 | Preparazione al controllo (autovalutazione) | M | Le voci della checklist §26 del Word calcolate dai dati (piano approvato e aggiornato, registri attesi eseguiti, attestati e strumenti in corso, NC aperte, documenti in scadenza…); dove non automatizzabile "da verificare a mano"; **mai** etichette come "conforme" (stessa regola di F-073) |
| F-230 | Profilo regionale | S | Regione dell'azienda; requisiti formativi e adempimenti regionali **inseriti dal consulente** (testo, link, allegato, scadenza); mostrati in formazione e onboarding |
| F-231 | Catalogo delle procedure operative | M | Le 26 procedure del §22 del Word come modelli strutturali marcati "esempio", collegati a registri e sezioni del piano; base di F-210; applicabili per tipologia di attività (alimenta F-104) |
| F-232 | Qualifica fornitori (sblocca F-101) | M | Criteri di qualifica **configurabili** dal consulente (identificazione, autorizzazioni e documenti con scadenza, tipologia prodotti, condizioni di trasporto, valutazione, storico NC); stato del fornitore; il ricevimento (F-040) mostra lo stato |
| F-233 | Cultura della sicurezza alimentare (sblocca F-107) | S | Sezione del piano con evidenze, comunicazioni e verifiche **strutturali**, senza testi normativi; inclusa nell'export del piano |

**Corsia B (`docs/backlog/corsia-b.md`)**

| ID | Feature | Taglia | Criteri essenziali |
|---|---|---|---|
| F-320 | Allergeni nel quotidiano e comunicazione al consumatore | M | Estende F-303: per piatto/preparazione/menu, ingredienti, allergeni, sostituzioni, tracce; **scheda e cartello allergeni** stampabili (PDF) con data e versione; cambio di ricetta ⇒ revisione segnalata. Con F-303 porta allo sblocco di F-102 (§8 ter) |
| F-321 | Matrice della contaminazione crociata | M | Coppie sorgente→destinazione (crudo→cotto, allergene→altro, utensile→pronto), misura (separazione spaziale/temporale, utensili o contenitori dedicati, pulizia) e responsabile; collegata ai pericoli di F-062 e alle pulizie di F-225 |
| F-322 | Scheda prodotto per il manuale | M | Dalle ricette di F-300 e dagli allergeni di F-303: ingredienti, processo, confezionamento, conservazione, destinazione d'uso, allergeni, durata (**valore inserito dal consulente**); confluisce nel manuale (F-210) e nel piano |

### 8 bis.4 ~~Sblocchi da chiedere al consulente~~ (superato)

Dal 2026-12-10 **non si fanno domande al consulente**. Gli sblocchi previsti qui (F-101, F-102/F-103, F-104, F-105, F-107 e i dubbi di F-220, F-221, F-222, F-230) passano alle **ricerche documentate** del §8 ter, fatte quando la feature arriva al suo turno. Nel frattempo vale quanto già scritto: campi configurabili, nessun valore precaricato senza fonte.

### 8 bis.5 Impatto sul calendario: onestà sulla capacità

Con queste 17 feature il totale supera la capacità di due persone in 11 giorni (le sole feature S/M di A valgono circa 5 giorni, e A ha già design system, tracciabilità, emergenza, manuale e sicurezza). **Non si può fare tutto entro il 23/12.** Proposta di priorità, da confermare oggi:

| Priorità | Feature | Motivo |
|---|---|---|
| **MUST** | F-221 strumenti, F-222 analisi, F-320 allergeni, F-231 procedure (con F-210), F-228 riesame, F-229 preparazione al controllo | Sono ciò che il Word indica come oggetto di controllo e che il repo non ha |
| **SHOULD** | F-220 igiene, F-223 template a evento, F-225 detergenti, F-232 fornitori, F-321 contaminazione crociata, F-322 scheda prodotto | Completano il manuale |
| **COULD** | F-224 rifiuti, F-226 planimetria, F-227 organigramma, F-230 regionale, F-233 cultura | Utili, a basso rischio di rinvio |

Per far posto ai MUST, **ordine dei tagli** se a G5 siete indietro: prima i COULD di TraceLab (F-308, F-310, F-311, F-313), poi F-203 (restyling residuo), poi i COULD qui sopra, poi i SHOULD di TraceLab (F-305…F-307, F-309, F-312). Valutate anche una **release 1 il 23/12** (MUST di entrambe le liste) e una **release 2 a gennaio** con il resto: è più onesto che promettere tutto.

---

### 8 ter. Feature bloccate dalle domande al consulente: sblocco con ricerche online (dal 2026-12-10)

**Decisione (2026-12-10):** le domande al consulente non si fanno. Le feature `[!]` di `FEATURES.md` bloccate da una scelta **normativa** entrano nel Percorso 6, assegnate a una corsia, e si implementano **dopo una ricerca online approfondita** al posto della risposta del consulente. La ricerca si fa **quando arriva il turno della feature** nel backlog di corsia, non prima e non tutta insieme: così è fresca e mirata.

**Procedura per ogni feature (in plan mode, una sessione):**
1. **Ricerca** (WebSearch in modalità estesa, più giri se servono): fonti primarie prima di tutto (EUR-Lex con i testi consolidati, Gazzetta Ufficiale, Ministero della Salute, EFSA, Garante privacy, siti regionali, linee guida di settore validate dal Ministero); fonti secondarie solo a supporto.
2. **Documento** `docs/ricerche/F-XXX-<tema>.md` nel formato di `docs/ricerche/README.md`: domanda, fonti con URL e data, citazioni, cosa le norme **non** fissano, scelte per il software, limiti.
3. **Piano** della feature con i criteri di `FEATURES.md` riletti così: "definito/validato dal consulente" ⇒ "ricavato dalla ricerca, con fonte, configurabile per azienda/sede".
4. **Implementazione**: valori in file di dati con `// ESEMPIO – fonte: docs/ricerche/…`; dove la norma non fissa nulla il campo resta vuoto e configurabile; nessuna dicitura "a norma", "conforme" o "certificato".
5. **PR unica** (ricerca + codice); l'altra persona rivede prima di tutto la ricerca.

**Assegnazione** (lo stato si segue in `docs/backlog/corsia-*.md`, sezione 3):

| Feature | Era bloccata da | Corsia | Dopo | Oggetto della ricerca |
|---|---|---|---|---|
| F-101 Qualifica fornitori | Q-012 | A | F-232 | Criteri di qualifica dei fornitori (Reg. 852/2004, Reg. 178/2002 art. 18, linee guida di settore) |
| F-107 Cultura della sicurezza alimentare | Q-023 | A | F-233 | Evidenze e verifiche (Reg. (UE) 2021/382) |
| F-105 Catalogo riferimenti normativi | Q-001 | A | F-065 | Elenco dei riferimenti con link ufficiali e data di verifica |
| F-104 Template per tipologia di attività | Q-205 | A | F-231 | Prerequisiti e registri tipici per tipologia (linee guida di settore) |
| F-153 Piano HACCP guidato | Q-205 | A | F-104 | Struttura del piano per tipologia; testi solo bozze da approvare |
| F-106 Retention e archiviazione | Q-005 | A | F-080 | Tempi di conservazione (norme HACCP, civilistiche, GDPR) |
| F-084 Utente cessato e pseudonimizzazione | Q-024, Q-005 | A | F-106 | Conservazione vs. minimizzazione (GDPR, Garante) |
| F-089 Disclaimer definitivo | Q-022 | A | — | Formulazioni di limitazione di responsabilità; da far rileggere a un legale prima della pubblicazione |
| F-102 Matrice allergeni | Q-014 | B | F-303, F-320 | Reg. 1169/2011 (art. 9, 21, 44, All. II) e norme nazionali sui non preimballati |
| F-103 Etichette interne delle preparazioni | Q-014 | B | F-102 | Contenuti tipici delle etichette interne nella ristorazione |
| F-144 Etichette di produzione e abbattimento | Q-014, Q-026 | B | F-103, F-304 | Dati per abbattimento e bonifica (Reg. 853/2004 All. III sez. VIII) |

**Restano fuori** (bloccate da scelte di prodotto, business o infrastruttura, non normative; già WON'T al §8): F-093 (TLS/pubblicazione), F-108 e F-154 (piani a pagamento), F-109 (lingue), F-113 (sensori), F-114 (provider di firma FEA/FEQ), F-115 (SMS/WhatsApp), F-118 (SLA), F-141 e F-151 (fornitore AI).

**Capacità:** queste 11 feature si aggiungono in coda ai backlog di corsia, dopo MUST e SHOULD (§8 bis.5). Realisticamente entrano nella **release 2 di gennaio**, salvo F-101, F-102 e F-107 che arrivano subito dopo F-232, F-320 e F-233 e costano poco in più.

**Limite da dire chiaro:** una ricerca fatta da Claude non è un parere professionale. Prima della **pubblicazione** (Percorso 5) i documenti di `docs/ricerche/` vanno fatti rileggere a un professionista; fino ad allora i valori restano esempi con fonte, configurabili, e l'interfaccia dice "da verificare".

---

## 9. Specifiche delle funzioni HACCP richieste

> I contenuti normativi e le procedure **non li inventa Claude**: vengono da ricerche documentate (§8 ter) e sono configurabili in azienda (regola di `CLAUDE.md`). Il software fornisce la **struttura** e un **esempio marcato**.

### 9.1 F-209 Pulsante di emergenza

**Idea:** un pulsante sempre raggiungibile (come "Ispezione in corso", F-148) che avvia una **procedura di emergenza** per la sede, la guida passo per passo, registra tutto e avvisa le persone giuste.

- **Tipi di emergenza configurabili per azienda/sede** (esempi marcati "esempio"): guasto frigorifero/blackout, sospetta contaminazione o intossicazione, allergene non dichiarato, richiamo di un prodotto, altro. Il consulente aggiunge/modifica i tipi.
- **Procedura per tipo** (checklist configurabile dal consulente): passi, responsabile, contatti utili. Nessun testo precaricato presentato come "a norma".
- **Attivazione in due passaggi** (conferma anti-pressione accidentale), con motivo/nota. Disponibile da smartphone, anche dal dispositivo condiviso.
- **Effetti:** apre una **NC** (riusa F-051/F-052) con gravità configurata, scrive nell'**audit log**, avvia una **timeline** dell'evento (chi ha fatto cosa e quando, con foto/allegati).
- **Notifiche:** ai ruoli configurati (responsabile, consulente) via **in-app** (F-066) ed **email** (F-071); **Web Push** (F-094) se disponibile. SMS/WhatsApp = F-115, bloccata: non in questa scadenza.
- **Collegamento alla tracciabilità:** dal tipo "richiamo/sospetta contaminazione" si apre la **ricerca lotto** (F-143/F-206) con blocco dei lotti coinvolti e simulazione/elenco clienti.
- **Chiusura** con verifica e firma (riusa F-053/F-035) e **report PDF** dell'evento (riusa F-076).
- **Test:** isolamento tenant/sede, permessi lato backend, audit, doppia conferma, nessuna dicitura di conformità, E2E mobile.
- **Ricerca documentata (§8 ter), all'avvio di F-209:** tipi di emergenza e procedure per tipologia di attività; chi va avvisato e in che ordine; testi e tempi che il cliente deve poter configurare.

### 9.2 F-210 Manuale di autocontrollo

**Idea:** generare e mantenere il **manuale di autocontrollo** dell'azienda a partire da modelli strutturali, con versioni e approvazione, in continuità con F-174 e il piano HACCP (F-060…F-064).

- **Struttura ricavata dalle Linee guida (Word, §21):** dati dell'impresa, descrizione attività, planimetria (F-226), organigramma (F-227), descrizione prodotti (F-322), diagramma di flusso, analisi dei pericoli, procedure (catalogo F-231), registri, verifica periodica (F-228).
- **Modelli per tipologia di attività** (ristorazione, bar, gastronomia, laboratorio, negozio…): scheletro di sezioni (descrizione attività, planimetria, prerequisiti come pulizia, infestanti, acqua, formazione, manutenzione, rintracciabilità, allergeni, rifiuti; piano HACCP; procedure; moduli collegati). I **contenuti** sono di esempio, marcati, con fonte dalla ricerca documentata (§8 ter, F-104).
- **Compilazione guidata** dai dati già presenti nel sistema (anagrafica, sedi, attrezzature, fornitori, piano HACCP, registri, formazione): campi precompilati, modificabili.
- **Una sola versione in vigore**, storico versioni (F-056), **approvazione con firma** (F-058), generazione **PDF** (F-076) con intestazione dell'azienda.
- **Collegamenti:** moduli e registri richiamati dal manuale si aprono dal manuale; il manuale compare nella modalità ispezione e nel pacchetto per l'organo di controllo (F-148, F-172).
- **Caricamento di un manuale proprio** (PDF/Word) come alternativa (già in F-174).
- **Test:** isolamento tenant/sede, permessi `documenti`, audit, versione unica in vigore, nessuna dicitura "a norma".

### 9.3 Altre idee (non pianificate, valutare dopo)

Matrice allergeni stampabile per il banco (parte di F-303), avvisi di richiamo/allerta alimentare pubblicati da fonti ufficiali (solo se esiste un feed con licenza chiara), checklist di ispezione preconfigurate (F-098 esiste).

---

## 10. Programma di oggi pomeriggio (giovedì 10 dicembre)

| Orario | Attività | Chi |
|---|---|---|
| 0:00–0:20 | Conferma assunzioni §1, nomi corsie, username GitHub per CODEOWNERS | Insieme |
| 0:20–1:20 | **Discovery TraceLab** con Claude in Chrome (§4), ognuno sulle proprie aree. In parallelo, in un'altra sessione, l'**audit del repo** in plan mode (vedi prompt sotto) | A e B |
| 1:20–2:20 | **PR iniziale anti-conflitto** (una sola persona, B se A è occupata con la direzione visiva): split di `i18n/it.ts` e `demo/dati.ts`, blocchi per corsia nei file caldi, `docs/backlog/` e `docs/progress/`, `CODEOWNERS`, `.gitattributes`, template PR, addendum `CLAUDE.md`, parametrizzazione porte (offset) se mancante. **Nessuno parte con feature prima del merge.** | Una persona + review dell'altra |
| 1:20–2:20 | Direzione visiva (riferimenti, palette, tipografia) | L'altra persona |
| 2:20–2:50 | Impostazioni GitHub: branch protection, review da Code Owners; `CLAUDE.local.md` su entrambi i PC; creazione issue/Project dal backlog (con `gh`) | Insieme |
| 2:50–3:40 | Primi contratti: B apre la PR di schema `ricetta`/`materia_prima`/`cliente`/`spedizione`; A inizia i token del design system | A e B |
| 3:40–4:00 | Review incrociata, merge, `git pull` su entrambi, primo task assegnato a ciascuno | Insieme |

### Prompt di audit del repo (plan mode, sessione dedicata)

```
Plan mode. Leggi CLAUDE.md, FEATURES.md (ultime sezioni), docs/04..docs/10 e docs/reference/tracelab/*.
Confronta le funzioni di TraceLab con quanto esiste nel repo e rispondi in docs/audit-tracelab.md:
1. Per ogni funzione TraceLab: presente / parziale / mancante, con i file del repo.
2. Decisioni da prendere (D1…Dn), tra cui: D1 estendere il modulo ricette di pagine/lotti o crearne uno nuovo;
   D2 prodotto finito = preparazione estesa o entità nuova; D3 dove vivono i dati normativi (packages/shared/src/dati-normativi).
3. Entità e tabelle nuove, con tenant_id/sede_id e RLS (checklist docs/05), e rotte /t/:tenantId/...
4. Rischi di conflitto tra corsie A e B (file caldi toccati).
Non scrivere codice e non toccare altro. Proponi, non decidere.
```

---

## 11. Calendario (11 giorni lavorativi)

Il 24 dicembre è la vigilia di Natale: **trattate il 23 come vera scadenza** e il 24 come buffer.

| Giorno | Data | Corsia A | Corsia B | Insieme |
|---|---|---|---|---|
| G1 | gio 10/12 (pomeriggio) | Direzione visiva, token | Contratti dati | Programma §10 |
| G2 | ven 11/12 | **F-200** shell + primitive (merge a fine giornata) | **F-300, F-301** contratti e schema (merge a fine giornata); inizio F-302 | Stand-up 10 min, review incrociata |
| G3 | lun 14/12 | F-201 restyling Oggi/registri; F-174 | F-300 UI/API, F-301 UI; F-302 | Stand-up; **D1–D3 chiuse** |
| G4 | mar 15/12 | F-202 restyling; F-204 lotti di produzione | F-302 motore, test `fast-check` | Stand-up |
| G5 | mer 16/12 | F-205 clienti e spedizioni | F-303 allergeni | Stand-up; **controllo onesto a metà percorso** (§13) |
| G6 | gio 17/12 | F-206 albero, richiamo, blocco lotti | F-304 etichetta UE (PDF) | Stand-up |
| G7 | ven 18/12 | F-206 chiusura; F-207 food cost | F-304 chiusura; F-306 barcode | Stand-up; **sicurezza: primo giro red team sui moduli chiusi (§12 bis)** |
| G8 | lun 21/12 | **F-209 pulsante di emergenza** | F-305 formati, F-307 stampa | Stand-up |
| G9 | mar 22/12 | **F-210 manuale di autocontrollo**; F-211 hardening | F-309 e-label, F-312 import/export; F-314 hardening | Stand-up; **secondo giro sicurezza (livelli 3 e 4)** |
| G10 | mer 23/12 | F-208 report; F-203 restyling residuo; bug | Bug, rifinitura etichette | **Tutti i SHOULD chiusi.** Giro E2E completo (mobile + desktop), dati demo coerenti, aggiornamento README |
| G11 | gio 24/12 | **Buffer. Niente di nuovo.** | **Buffer.** | Merge finale, tag di versione |

Il weekend è buffer facoltativo, non pianificato.

---

## 12. Best practice con Claude Code (e uso di Max)

- **Plan mode prima, codice dopo** per ogni feature non banale; rivedete il piano.
- **Una feature, un branch, una sessione.** `/clear` tra una feature e l'altra: il contesto lungo degrada la qualità e consuma più usage.
- **`CLAUDE.md` corto e vero:** le regole di questo file vanno in `CLAUDE.md`, il resto resta nei documenti linkati (non incollate qui l'intero piano).
- **Subagent** per ricerche in sola lettura e review in parallelo, senza sporcare il contesto principale.
- **Comandi personalizzati** in `.claude/commands/`: `/nuova-feature` (legge la propria corsia, rebase, plan), `/verifica-ui` (Playwright desktop + mobile con screenshot), `/pr` (controlla DoD e apre la PR col template).
- **Hook** per lint/format dopo ogni modifica, e un controllo che blocchi i push su `main`.
- **Test come rete di sicurezza:** il repo ha già Vitest, test di isolamento tenant, E2E. Per il motore nutrizionale aggiungete test a esempi **e** property-based.
- **Max e limiti d'uso:** ognuno ha il proprio account e i propri limiti, che si consumano su finestre di tempo e sono condivisi con chat e altri strumenti. Pianificate separati i momenti pesanti (discovery con browser, grandi refactor, E2E ripetuti). Usate il modello più capace per piano, audit, motore di calcolo e parti normative; uno più leggero per UI ripetitiva e restyling di pagine simili.
- **Sicurezza come passo fisso:** sub-agente `security-reviewer` su ogni PR e giri di red team locali (§12 bis).
- **Non fidatevi del "fatto" di Claude:** verificate a mano i flussi principali e guardate gli screenshot.

---

## 12 bis. Sicurezza: farci attaccare da un agente (solo in casa nostra)

Il repo parte già bene: RLS per tenant, test di isolamento automatici su ogni rotta `/t/:tenantId/...`, header CSP, header `X-Requested-With` sulle mutazioni, ClamAV sugli upload, `pnpm audit` in CI. I **nuovi moduli** però aggiungono superfici nuove: HTML→PDF con dati dell'utente, import CSV, pagina pubblica e-label, spedizioni con dati di terzi, pulsante di emergenza. Ogni corsia le testa da sola con un agente dedicato.

### 12 bis.1 Regole d'ingaggio (non negoziabili)

- Si attacca **solo** l'app locale (`pnpm demo` / E2E) o uno staging vostro, con **dati finti**. **Mai** il portale TraceLab, siti di terzi o ambienti con dati reali.
- L'agente di attacco non ha credenziali di produzione né accesso a segreti reali; gira in un worktree separato e non può fare push.
- I finding si correggono con le PR normali (§6.4) e **ogni finding corretto ha un test di regressione**.
- Questo **non sostituisce** un penetration test professionale: prima di pubblicare (Percorso 5, che qui resta sospeso) va fatto da una terza parte.

### 12 bis.2 Quattro livelli, dal più economico

| Livello | Cosa | Strumenti |
|---|---|---|
| 1. Modello delle minacce | Per ogni nuovo modulo, in plan mode: asset, attori, entry point, minacce (STRIDE), controlli esistenti e mancanti → `docs/security/threat-<modulo>.md` | Claude in plan mode |
| 2. Revisione statica | Sub-agente **in sola lettura** che esamina il diff di ogni PR con una checklist (sotto) e il comando `/security-review` se presente nella vostra versione di Claude Code | `.claude/agents/security-reviewer.md`; Semgrep, `gitleaks`, `pnpm audit`, Trivy sulle immagini Docker (verificare disponibilità e licenze) |
| 3. Test dinamici avversariali | Agente "red team" che scrive ed esegue **test automatici** (Vitest/Playwright) contro l'istanza locale: due tenant, più ruoli, tentativi di accesso incrociato | Suite in `apps/api/src/sicurezza/` e `e2e/test/sicurezza.spec.ts` |
| 4. Scanner dinamico | Scansione automatica dell'istanza locale | OWASP ZAP in modalità baseline (Docker) contro `localhost`, report in `docs/security/zap-AAAA-MM-GG.md` |

### 12 bis.3 Checklist per il revisore e per il red team (specifica del vostro progetto)

1. **Isolamento tenant/sede (IDOR):** per ogni nuova rotta, utente del tenant B che usa ID di risorse del tenant A (GET, PUT, DELETE, rotte annidate, download file, export, QR/token). Atteso: 404 e nessun dato. Estendere `apps/api/src/tenant/isolamento.test.ts`.
2. **Matrice permessi:** ogni rotta × ogni ruolo (operatore, responsabile, consulente, auditor scaduto, utente sospeso, tenant sospeso/disdetto). Atteso: negato **lato backend**, non solo nascosto in UI.
3. **Mass assignment:** campi extra nel body (`tenant_id`, `sede_id`, `ruolo`, `stato`) ignorati o rifiutati.
4. **HTML→PDF (etichette, manuale, report):** input con tag/script/stili/URL; tentativi di far leggere file locali o fare richieste di rete dal Chromium del worker (SSRF, `file://`). Il rendering deve usare dati escapati, **niente JavaScript**, rete bloccata.
5. **Import CSV:** formula injection (`=`, `+`, `-`, `@` all'inizio cella) negli export, file enormi, encoding strani, righe duplicate.
6. **Upload:** tipo reale del file, dimensione, nomi con percorsi, file infetti (ClamAV con il file di test EICAR), download sempre con tipo e disposizione sicuri.
7. **e-label pubblica e link con token:** token non indovinabili, revocabili, durata limitata, **nessun dato interno** (costi, fornitori, lotti di altri), rate limit, niente enumerazione.
8. **Pulsante di emergenza:** attivazione solo da utenti autorizzati, doppia conferma, rate limit anti-abuso, notifiche senza dati sensibili nei testi, audit sempre scritto.
9. **Sessioni e CSRF:** header `X-Requested-With` obbligatorio sulle mutazioni, cookie `HttpOnly`/`Secure`/`SameSite`, logout, PIN del dispositivo condiviso con blocco dopo tentativi.
10. **Iniezioni:** query solo tramite `withTenant`/`withUtente`; nessuna concatenazione SQL; XSS nei campi liberi (nomi, note, descrizioni di emergenza) in UI, PDF ed email.
11. **Segreti e log:** niente segreti nel repo (`gitleaks`), niente password/token/PIN nei log e nell'audit, messaggi d'errore senza dettagli interni.
12. **Dipendenze e immagini:** `pnpm audit`, nuove librerie (barcode, calcolo) controllate prima di aggiungerle; Trivy sulle immagini Docker.
13. **Limiti di frequenza e dimensioni** su rotte costose (calcolo, generazione PDF, ricerca lotto, import).

### 12 bis.4 Sub-agente di revisione (da salvare come `.claude/agents/security-reviewer.md`)

```markdown
---
name: security-reviewer
description: Revisore di sicurezza in sola lettura. Usalo su ogni PR e su ogni nuovo modulo prima del merge.
tools: Read, Grep, Glob, Bash
---
Sei un revisore di sicurezza per un SaaS multi-tenant (TypeScript, Fastify, PostgreSQL con RLS, React).
Esamina SOLO il diff indicato e i file toccati. Non modificare file.
Controlla la checklist in docs/PIANO-2-SETTIMANE.md §12 bis.3 e le regole di CLAUDE.md.
Per ogni problema riporta: gravità (critica/alta/media/bassa), file e riga, scenario di attacco in due righe,
correzione proposta e il test di regressione da scrivere. Se non trovi problemi, dillo e elenca cosa hai verificato.
Non inventare vulnerabilità: se non sei sicuro, segnalalo come "da verificare".
```

### 12 bis.5 Prompt per l'agente red team (sessione dedicata, worktree separato)

```
Modalità red team, SOLO sull'istanza locale (pnpm demo) con dati finti. Mai altri host.
Modulo da attaccare: <modulo>. Leggi docs/security/threat-<modulo>.md.
1. Crea due tenant e utenti di ruoli diversi con i dati demo.
2. Scrivi test automatici (Vitest/Playwright) in apps/api/src/sicurezza/ e e2e/test/sicurezza.spec.ts che tentino gli attacchi della checklist §12 bis.3.
3. Eseguili. Per ogni test che FALLISCE (cioè l'attacco riesce) apri un finding in docs/security/findings/<AAAA-MM-GG>-<id>.md con gravità, passi per riprodurre, impatto.
4. Non correggere nulla in questa sessione: i fix si fanno in PR separate dopo la mia approvazione.
```

### 12 bis.6 Quando si fa

- **Oggi:** aggiungere il sub-agente e il livello 1 (modello delle minacce) ai primi PR dei contratti (§6.5).
- **Ogni PR:** livello 2 (revisore statico) prima della review dell'altra persona.
- **G7 (ven 18/12):** primo giro di livello 3 sui moduli già chiusi.
- **G9–G10 (22–23/12):** secondo giro completo (livelli 3 e 4), fix, test di regressione. **Niente moduli nuovi dopo il 22.**
- **Finding critici/alti aperti = blocco della versione.** Medi/bassi vanno nel backlog con data.

---

## 13. Controlli e rischi

**Controllo onesto a metà percorso (G5):** percentuale di feature MUST chiuse vs giorni rimasti. Se siete indietro, **tagliate prima i SHOULD e i COULD, poi parte del restyling di F-203; non tagliate** il motore nutrizionale, l'etichetta UE, la tracciabilità fino ai clienti, il pulsante di emergenza e il manuale (sono i differenzianti).

| Rischio | Probabilità | Mitigazione |
|---|---|---|
| Scope troppo grande per 11 giorni | Alta | MoSCoW §8; tagli decisi a G5 |
| Una ricerca online porta a un valore sbagliato o superato | Media | Solo fonti primarie con data; valori marcati "esempio" e configurabili; rilettura di un professionista prima della pubblicazione (§8 ter) |
| Conflitti su schema/migrazioni | Media | PR solo-migrazione entro 24 ore; contratti per primi (§6.5) |
| Restyling che rompe E2E | Media | Primitive centrali, E2E nella CI, screenshot di confronto |
| Errori di calcolo nutrizionale | Media | `decimal.js`, test a esempi + property-based, regole di arrotondamento da ricerca documentata; avvertenza "da verificare" |
| Etichette percepite come "conformi per garanzia" | Media | Nessuna dicitura di garanzia (regola Q-022) |
| ToS del portale studiato | Bassa | Controllo preventivo (§5); niente copia di contenuti |
| Scope HACCP aggiuntivo (§8 bis) oltre la capacità | Alta | MUST/SHOULD/COULD in §8 bis.5; release 1 il 23/12, release 2 a gennaio |
| Vulnerabilità non trovate dall'agente (falsa sicurezza) | Media | Quattro livelli §12 bis; pentest professionale prima di qualsiasi pubblicazione |
| Limiti d'uso di Claude Max esauriti a metà giornata | Media | Task piccoli, `/clear`, modello adatto al compito, E2E non in loop |
