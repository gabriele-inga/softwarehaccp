# FEATURES.md — Backlog del progetto

Legenda stato: `[ ]` da fare · `[~]` in corso · `[x]` completata · `[!]` bloccata (motivo nella feature; `DOMANDE_CONSULENTE.md` è un archivio)

> **Dal 2026-12-10 — Percorso 6 (lavoro in due, corsie A e B).** Le feature nuove e il loro stato stanno in `docs/backlog/corsia-a.md` e `docs/backlog/corsia-b.md`, il diario in `docs/progress/` (regole: `CLAUDE.md`, "Lavoro in parallelo"; piano: `docs/PIANO-2-SETTIMANE.md`). Questo file non riceve più feature nuove. Le `[!]` normative qui sotto (F-084, F-089, F-101…F-107, F-144, F-153) sono assegnate a una corsia e si sbloccano con una **ricerca documentata** (`docs/ricerche/`) quando arriva il loro turno: il loro stato si segue nel backlog di corsia.
Complessità: **S** ≈ ≤ 2 h · **M** ≈ mezza giornata · **L** ≈ una giornata.

Regole:
- Ogni feature deve essere implementabile in **una sessione** (indicativamente < 1 giorno di lavoro). Se è più grande, spezzala.
- Ordine = priorità. Claude prende sempre la prima `[ ]` con dipendenze soddisfatte, **dando precedenza al "Percorso prioritario" attivo** qui sotto finché ha feature disponibili (oggi il percorso 4 "Programma completo in locale"; il percorso 5 "Pubblicazione" solo dopo).
- Le feature si aggiungono, non si cancellano. Se una diventa inutile: `[x] ANNULLATA – motivo`.
- **Regola `[!]`:** una feature è bloccata solo se richiede una scelta normativa/professionale non ancora presa. Se la feature si limita a rendere un valore **configurabile** (senza fissarlo), non è bloccata: la configurabilità è la risposta di default. Dal 2026-12-10 le scelte normative non si chiedono al consulente: si fa una ricerca documentata (`docs/ricerche/`) quando la feature arriva al suo turno.
- Riferimenti: architettura `docs/04`, schema `docs/05`, API `docs/06`, UI `docs/07`, permessi `docs/08`, notifiche/audit `docs/09`, sicurezza `docs/10`.

## ★ Percorso prioritario — Demo locale

Obiettivo: una **prima demo usabile su `localhost`, senza Docker**, con un solo comando (`pnpm demo`): si accede con utenti dimostrativi, si sceglie azienda e sede, si configurano i punti di controllo, si compila un controllo di temperatura dalla schermata "Oggi", si consulta lo storico e si gestisce la non conformità che nasce da un valore fuori limite.

Regola: finché in questo elenco c'è una feature `[ ]` con dipendenze soddisfatte, il loop prende **la prima di questo elenco** (anche se nel backlog sotto viene dopo); quando il percorso è esaurito o bloccato si torna all'ordine normale del backlog. Da F-136 in poi ogni feature del percorso che aggiunge dati mostrabili estende anche i dati demo (`pnpm demo:dati`) e, se aggiunge una pagina, un test E2E.

1. F-133 Email di sviluppo senza Docker
2. F-134 Storage locale su disco per sviluppo e demo
3. F-135 Comando unico `pnpm demo`
4. F-017 Anagrafica azienda
5. F-119 Ragione sociale delle aziende in `/me`
6. F-125 Selettore azienda/sede nell'intestazione della shell
7. F-018 Sedi e locali
8. F-136 Dati demo locali
9. F-026 Motore modelli di registro (backend)
10. F-028 Punti di controllo per sede
11. F-039 Template: temperature frigoriferi e congelatori
12. F-137 Pagine di configurazione dei punti di controllo
13. F-029 Pianificazione: controlli attesi e mancati
14. F-030 API registrazione
15. F-032 Schermata "Oggi" operatore
16. F-033 Compilazione rapida mobile
17. F-031 Correzione registrazione versionata
18. F-049 Consultazione registri
19. F-050 Gravità NC configurabili
20. F-051 Non conformità: apertura manuale e workflow
21. F-052 NC automatica da registrazione fuori limite

### ★ Percorso prioritario 2 — Demo completa (dal 2026-09-30)

Obiettivo: rendere la demo presentabile a un cliente: foto sulle registrazioni, NC con allegati, chiusura con verifica e firma, inviti dei colleghi, cruscotto del responsabile. Stessa regola del percorso precedente (ora esaurito): si prende la prima `[ ]` di questo elenco con dipendenze soddisfatte; ogni feature estende i dati demo e, se aggiunge una pagina, un test E2E.

1. F-034 Foto sulle registrazioni
2. F-054 Allegati e storico NC
3. F-035 Firma elettronica semplice
4. F-053 Azione correttiva, verifica efficacia, chiusura con firma
5. F-020 Inviti utenti, ruoli e assegnazione sedi
6. F-055 Archivio documenti
7. F-057 Scadenze documenti
8. F-072 Dashboard responsabile/admin

### ★ Percorso prioritario 3 — Demo ricca (dal 2026-09-30, esaurito il 2026-09-30)

Obiettivo: completare i moduli che un cliente si aspetta di vedere in una demo (percorso 2 esaurito). Stessa regola dei percorsi precedenti.

1. F-073 Indice di completamento dei controlli
2. F-056 Versionamento documenti
3. F-058 Approvazione documenti con firma
4. F-038 Fornitori (anagrafica semplice)
5. F-040 Template: ricevimento merci
6. F-041 Template: pulizie e sanificazioni (piano pulizie)
7. F-036 QR code dei punti di controllo
8. F-066 Centro notifiche in-app

### ★ Percorso prioritario 4 — Programma completo in locale (dal 2026-10-01)

Obiettivo: **prima un programma completo e dimostrabile in locale** (`pnpm demo`), poi la pubblicazione. Contiene tutte le funzioni dell'applicazione (anagrafica e permessi, registri e template, manutenzioni, formazione, piano HACCP, avvisi, export, tracciabilità, funzioni Pro mostrabili). Ogni feature estende anche `demo/dati.ts` con dati di esempio, così ciò che si fa è visibile nella demo. Niente lavoro di messa in produzione finché questo percorso ha feature disponibili. **Priorità del cliente (2026-10-06):** F-164 → F-168 (moduli vuoti, PDF compilato, archivio per categoria, pulizia e sanificazione distinte) vengono prima delle feature successive dell'elenco. Le feature `[!]` si saltano (dal 2026-12-10 quelle normative passano ai backlog di corsia, vedi in testa).

1. F-019 Addetti
2. F-021 Permessi configurabili per sede e funzionalità
3. F-024 Ruolo Auditor con accesso a scadenza
4. F-023 Consulente multi-azienda: "I miei clienti"
5. F-025 Wizard di onboarding nuova azienda
6. F-022 Dispositivo condiviso e login operatore con PIN
7. F-027 Editor modelli di registro (UI consulente)
8. F-155 Modifica delle voci del piano pulizie
9. F-042 Template: controllo infestanti
10. F-156 Planimetria infestanti nella compilazione
11. F-043 Template: controllo scadenze prodotti
12. F-044 Template: oli di frittura
13. F-045 Template: cottura e raffreddamento
14. F-046 Template: controlli acqua
15. F-147 Template: abbattimento e bonifica dei prodotti ittici
16. F-047 Attrezzature
17. F-048 Manutenzioni programmate e interventi
18. F-157 Scadenze delle manutenzioni nel cruscotto e notifiche
19. F-138 NC automatica anche dalle correzioni
20. F-059 Formazione del personale
21. F-158 Download degli attestati solo per chi vede l'addetto
22. F-060 Piano HACCP: struttura a sezioni e descrizione attività
23. F-065 Riferimenti normativi: catalogo e associazioni
24. F-159 Riferimenti normativi nell'editor dei modelli di registro
25. F-061 Fasi di processo e diagramma
26. F-062 Analisi dei pericoli con matrice configurabile
27. F-160 Modifica dei pericoli nell'interfaccia del piano
28. F-063 CCP/CP: limiti, monitoraggio, azioni, verifiche
29. F-064 Revisioni del piano con approvazione
30. F-152 Proposte di aggiornamento del piano dalle modifiche operative
31. F-067 Regole di notifica configurabili
32. F-068 Alert controlli non effettuati
33. F-161 Avviso controllo in scadenza
34. F-069 Alert valori fuori limite
35. F-070 Alert scadenze (documenti, formazione, manutenzioni)
36. F-071 Notifiche email, digest e preferenze
37. F-074 Andamento storico
38. F-075 Vista multi-sede e semaforo clienti
39. F-076 Infrastruttura export PDF
40. F-162 Pulizia delle esportazioni scadute
41. F-077 Export PDF registri per periodo
42. F-078 Export PDF piano HACCP
43. F-079 Export NC e pacchetto ispezione
44. F-080 Export completo dei dati dell'azienda
45. F-081 Consultazione audit log
46. F-124 Consultazione degli eventi di accesso
47. F-139 Materie prime e lotti al ricevimento
48. F-140 Archivio dei DDT con foto al ricevimento
49. F-142 Preparazioni e tracciabilità dei lotti
50. F-143 Ricerca di un lotto e richiamo
51. F-148 Modalità ispezione
52. F-097 Calendario attività
53. F-098 Audit interni con checklist (verifiche)
54. F-163 Audit interni nel calendario e nella modalità ispezione
55. F-164 Libreria dei modelli di documento (priorità 2026-10-06)
56. F-165 Moduli vuoti da scaricare in PDF (priorità 1)
57. F-166 Compila il modello e genera il PDF (priorità 2)
58. F-167 Documenti compilati nell'archivio per categoria (priorità 3)
59. F-168 Pulizia e sanificazione distinte (priorità 4)
60. F-099 Report avanzati e confronto tra sedi
61. F-096 Editor grafico dei diagrammi di flusso
62. F-037 Offline base: coda e sincronizzazione
63. F-095 Offline completo
64. F-083 Pagine informative e privacy (segnaposto)
65. F-086 Seed demo "Trattoria da Esempio"
66. F-169 Inserimento tardivo di un controllo mancato (scoperta in F-087)
67. F-170 QR sul frigorifero leggibile con la fotocamera del telefono (richiesta 2026-10-09)
68. F-171 Dati del titolare, SCIA e visura camerale (richiesta 2026-10-09)
69. F-172 Accesso dell'organo di controllo con QR in sola lettura (richiesta 2026-10-09)
70. F-173 Storico di pulizie e sanificazioni per addetto (richiesta 2026-10-09)
71. F-174 Manuale HACCP dell'azienda (richiesta 2026-10-09)

### ★ Percorso 5 — Pubblicazione della web app (dopo il percorso 4)

Obiettivo: rendere pubblicabile il programma già completo: osservabilità, CI, sicurezza, test trasversali, Docker di produzione, backup, monitoraggio, notifiche push. Si inizia **solo a percorso 4 esaurito**. Bloccate fino alle risposte: F-093 (Q-113, esposizione pubblica e TLS; sbloccata e fatta il 2026-12-14 sul VPS senza container), F-089 (disclaimer definitivo). Dopo questo percorso si segue l'ordine normale del backlog (Pro/Enterprise rimanenti).

1. F-015 Logging strutturato, health check, error tracking
2. F-016 CI GitHub Actions
3. F-082 Hardening sicurezza
4. F-085 Suite di isolamento tenant e sede
5. F-087 Test E2E dei flussi principali
6. F-088 Audit accessibilità e usabilità mobile
7. F-100 Antivirus sugli upload
8. F-090 Docker Compose di produzione self-hosted
9. F-091 Backup e restore testati
10. F-092 Monitoraggio di produzione
11. F-094 Notifiche Web Push

---

## Fase 0 — Fondamenta

### [x] F-001 Setup progetto e toolchain · M
- Dipende da: —
- Criteri di accettazione:
  - Monorepo pnpm (`apps/web`, `apps/api`, `apps/worker`, `packages/shared`, `packages/db`, `packages/ui`) avviabile con un comando (`pnpm dev`)
  - Lint (ESLint + Prettier), typecheck (`tsc --noEmit`, strict) e test (Vitest) configurati e funzionanti con almeno un test di esempio per pacchetto
  - `infra/docker-compose.dev.yml` con PostgreSQL 16 (+ DB di test separato); `.env.example` documentato
  - Sezione "Comandi del progetto" in CLAUDE.md verificata e aggiornata
- Completata il: 2026-09-29 · File: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc.json`, `.env.example`, `infra/docker-compose.dev.yml`, `infra/postgres/init/01-db-test.sql`, `apps/{api,worker,web}/**`, `packages/{shared,db,ui}/**`, `CLAUDE.md`
- Nota: la compose non è stata avviata perché Docker non è installato (Q-112); va verificata prima di F-002.

### [x] F-002 Schema DB multi-tenant di base (tenant, sede, utente) · M
- Dipende da: F-001
- Criteri di accettazione:
  - Migrazione iniziale (Drizzle, SQL versionato) con `tenant`, `sede`, `utente`, `membership`, `membership_sede`; ruoli DB `app_owner` / `app_user` (senza BYPASSRLS)
  - RLS `ENABLE` + `FORCE` + policy `tenant_isolation` e `sede_scope`; helper `withTenant(ctx, fn)` che imposta `app.tenant_id`, `app.user_id`, `app.sedi` con `set_config(..., true)`
  - Test che dimostra che un tenant non vede (né scrive) i dati di un altro e che senza contesto non si vede nessuna riga
  - Test che l'ambito sede limita le righe visibili
  - Migrazioni applicabili da zero (`db:reset && db:migrate`)
- Completata il: 2026-09-29 · File: `packages/db/src/{schema,client,contesto,amministrazione,config}.ts`, `packages/db/src/rls.test.ts`, `packages/db/migrations/000{0,1,2}_*.sql`, `packages/db/scripts/*`, `packages/db/test/setup-globale.ts`, `packages/db/{drizzle,vitest}.config.ts`, `.env.example`, `docs/04`, `docs/05`, `CLAUDE.md`
- Nota: senza Docker, Postgres 16 reale via `embedded-postgres` (test e `pnpm db:locale`). `membership` ha la RLS (con lettura delle proprie membership via `withUtente`), diversamente dalla prima stesura di docs/04.

### [x] F-003 Autenticazione email/password e sessioni (backend) · M
- Dipende da: F-002
- Criteri di accettazione:
  - Better Auth integrato in Fastify: registrazione, login, logout, sessione su cookie httpOnly/Secure/SameSite=Lax, password argon2id (min 12 caratteri)
  - `GET /me` restituisce utente e membership attive (escluse quelle scadute/revocate)
  - Test di integrazione: login ok, password errata → 401 con messaggio generico, sessione revocata non valida
- Completata il: 2026-09-29 · File: `apps/api/src/{app,main,config,errori}.ts`, `apps/api/src/auth/{auth,rotte,password}.ts` (+ test), `apps/api/test/*`, `apps/api/vitest.config.ts`, `packages/db/src/{schema,accessi,index}.ts`, `packages/db/migrations/000{3_auth,4_grant_auth}.sql`, `packages/db/test/setup-globale.ts`, `packages/db/scripts/pg-embedded.ts`, `packages/shared/src/auth.ts`, `.env.example`, `docs/05`, `docs/06`
- Nota: anche l'header anti-CSRF `X-Requested-With: haccp` è già imposto su tutte le mutazioni (F-082 resta per rate limit, header di sicurezza e password compromesse).

### [x] F-004 Membership, ruoli e autorizzazione backend · M
- Dipende da: F-003
- Criteri di accettazione:
  - `packages/shared/src/permessi.ts` con matrice default, tetti per ruolo, livelli L/S/G + flag A come da `docs/08`
  - Middleware che risolve `/t/:tenantId` → contesto (`ctx`) validando la membership attiva; `can(ctx, funz, livello, sedeId)` usato nei service
  - Test di matrice completi (ogni ruolo × funzionalità) e test: tenant non membro → 404, permesso insufficiente → 403
- Completata il: 2026-09-29 · File: `packages/shared/src/permessi.ts` (+ test), `apps/api/src/tenant/ambito.ts` (+ test), `apps/api/src/{app,errori}.ts`, `apps/api/src/auth/rotte.ts`, `apps/api/test/app-test.ts`, `packages/db/src/{accessi,index,rls.test}.ts`, `packages/db/migrations/0005_membership_sede_propria.sql`, `docs/04`, `docs/05`, `docs/06`, `docs/08`
- Nota: gli override (`permesso_override`) sono già gestiti dalla logica ma la tabella arriva con F-021 (per ora `ctx.override = []`). Nuova rotta `GET /t/:t/contesto` per la UI.

### [x] F-005 Audit log append-only con catena hash · M
- Dipende da: F-002
- Criteri di accettazione:
  - Tabella `audit_log` con RLS; `app_user` solo INSERT/SELECT; trigger che blocca UPDATE/DELETE
  - Funzione `audit(tx, ctx, {azione, entita, prima, dopo, motivo})` con diff dei campi, esclusione dei segreti, hash concatenato per tenant (lock advisory)
  - Test: l'audit viene scritto nella stessa transazione (rollback ⇒ nessun audit); la manomissione di una riga viene rilevata dalla verifica della catena
- Completata il: 2026-09-29 · File: `packages/db/src/{audit,schema,index}.ts`, `packages/db/src/{audit,rls}.test.ts`, `packages/db/migrations/0006_audit_log_tabelle.sql`, `packages/db/migrations/0007_audit_log.sql`, `docs/05`, `docs/09`
- Nota: catena calcolata dal trigger `audit_log_catena` (SECURITY DEFINER) con testa in `audit_catena`; ordine per `progressivo`. `tenant_id` è obbligatorio: gli eventi senza tenant di F-121 vanno progettati lì (catena di piattaforma separata). `audit()` non restituisce la riga (chi ha ambito sede limitato può non poterla rileggere).

### [x] F-121 Eventi di accesso nell'audit log · S
- Dipende da: F-003, F-005
- Criteri di accettazione:
  - Registrazione, login riuscito/fallito e logout scritti nell'audit (docs/09 "Accessi"), senza password né token, con l'email solo per i tentativi falliti
  - Gli eventi senza tenant finiscono in una catena di piattaforma separata o con `tenant_id` nullo, secondo il disegno di F-005
  - Test: un login fallito lascia una riga di audit e nessuna sessione
- Completata il: 2026-09-29 · File: `packages/db/src/{audit-accessi,schema,index}.ts`, `packages/db/src/audit-accessi.test.ts`, `packages/db/migrations/0008_audit_accessi_tabelle.sql`, `packages/db/migrations/0009_audit_accessi.sql`, `apps/api/src/auth/rotte.ts`, `apps/api/src/auth/audit-accessi.test.ts`, `apps/api/src/richiesta.ts`, `apps/api/src/tenant/ambito.ts`, `docs/05`, `docs/09`
- Nota: tabella `audit_accessi` con catena di piattaforma unica (non `tenant_id` nullo); `app_user` solo INSERT, la consultazione degli accessi è della piattaforma (nessuna UI finora).

### [x] F-122 Stato del tenant nell'ambito `/t/:tenantId` · S
- Dipende da: F-004
- Criteri di accettazione:
  - Un tenant `disdetto` non è più accessibile (404) anche con membership attiva; un tenant `sospeso` resta in sola lettura (mutazioni → 403 con codice dedicato), coerente con la feature di sospensione per mancato pagamento
  - Lo stato è letto nella stessa risoluzione del contesto (nessuna query aggiuntiva per richiesta oltre a quella della membership)
  - Test: tenant disdetto → 404; tenant sospeso → GET 200, POST 403
- Completata il: 2026-09-29 · File: `packages/db/migrations/0010_tenant_membro.sql`, `packages/db/src/{accessi,rls.test}.ts`, `apps/api/src/tenant/ambito.ts` (+ test), `docs/04`, `docs/05`, `docs/06`, `docs/10`
- Nota: stato letto con un JOIN nella query della membership grazie alla policy di sola lettura `tenant_membro` (attiva solo senza `app.tenant_id`). Codice `TENANT_SOSPESO`; `/contesto` riporta `statoTenant` e `soloLettura`. Il periodo di sola lettura dopo la disdetta (Q-204) usa lo stato `sospeso`.

### [x] F-006 Shell frontend PWA · M
- Dipende da: F-001
- Criteri di accettazione:
  - React + Vite + TanStack Router, Tailwind + shadcn/ui, design token (neutri + stati verde/giallo/rosso con icona e testo)
  - vite-plugin-pwa: manifest, service worker, installabile; i18next con locale `it` e nessun testo hardcoded nei componenti
  - Layout responsive: barra inferiore su mobile, sidebar su desktop; test axe senza violazioni gravi sulla pagina demo
- Completata il: 2026-09-29 · File: `apps/web/src/{App,main,router,navigazione}.tsx?`, `apps/web/src/componenti/Shell.tsx`, `apps/web/src/pagine/*.tsx`, `apps/web/src/i18n/*`, `apps/web/src/stili.css`, `apps/web/src/test/{apri.tsx,setup.ts}`, `apps/web/src/{App,accessibilita}.test.tsx`, `apps/web/src/testi-hardcoded.test.ts`, `apps/web/{vite.config.ts,index.html,package.json}`, `apps/web/public/*`, `packages/ui/src/{classi,Pulsante,IndicatoreStato,index}.ts*`, `packages/ui/src/tema.css` (+ test), `docs/04`, `CLAUDE.md`
- Nota: le voci di navigazione (Registri, NC, Documenti, Altro) portano a pagine "in preparazione" fuori da `/t/:t/`: vanno spostate sotto il tenant quando esiste la scelta dell'azienda (F-017/F-023). Il divieto di testo hardcoded è un test (AST TypeScript), non una regola ESLint (la config ESLint è protetta).

### [x] F-125 Selettore azienda/sede nell'intestazione della shell · S
- Dipende da: F-006, F-007, F-119
- Criteri di accettazione:
  - Selettore azienda/sede sempre visibile in alto (docs/07 "Linee guida UI"), alimentato da `/me` e `/t/:t/contesto`; le rotte dei moduli sotto `/t/$tenantId/`
  - Le voci della navigazione dipendono dal ruolo e dai permessi del contesto (nessuna voce per funzioni non consentite)
  - Test: cambio azienda ⇒ URL e contesto aggiornati; voce nascosta se permesso `nessuno`
- Completata il: 2026-09-30 · File: `apps/web/src/componenti/{Shell,SelettoreAzienda}.tsx`, `apps/web/src/navigazione.ts`, `apps/web/src/pagine/{PaginaIngresso,PaginaInizioAzienda,PaginaAltro,PaginaInPreparazione}.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `apps/web/src/App.test.tsx`, `e2e/test/accesso.spec.ts`
- Nota: il selettore della **sede** passa a F-018 (serve l'elenco delle sedi, che nasce lì)

### [x] F-007 Client API tipizzato, OpenAPI e gestione errori · S
- Dipende da: F-003, F-006
- Criteri di accettazione:
  - OpenAPI generato dagli schemi Zod (`/api/docs` solo in dev)
  - Client TanStack Query con tipi condivisi, header anti-CSRF, gestione uniforme di errori (401 → login, 403/404 → messaggi in italiano)
  - Test unitari del mapping degli errori
- Completata il: 2026-09-29 · File: `packages/shared/src/api.ts`, `apps/api/src/{schemi,errori,app,config,main}.ts` (+ `schemi.test.ts`, `config.test.ts`), `apps/api/src/auth/rotte.ts`, `apps/api/src/tenant/ambito.ts`, `apps/web/src/api/{client,errori,query}.ts` (+ test), `apps/web/src/{accesso.ts,accesso.test.tsx,App.tsx,main.tsx,router.tsx}`, `apps/web/src/componenti/AvvisoErrore.tsx`, `apps/web/src/pagine/PaginaAccesso.tsx`, `apps/web/src/i18n/it.ts`, `.env.example`, `docs/06`
- Nota: `/accesso` è un segnaposto (il login arriva con F-010) che riceve `?ritorno=` validato (solo percorsi interni). Variabile `API_DOCS` per forzare l'OpenAPI on/off.

### [x] F-008 Job queue e scheduler (pg-boss) · S
- Dipende da: F-002
- Criteri di accettazione:
  - `apps/worker` avvia pg-boss; helper per job ricorrenti (cron) e job per tenant eseguiti dentro `withTenant`
  - Retry con backoff e dead-letter loggata
  - Test di integrazione: un job accodato viene eseguito una sola volta
- Completata il: 2026-09-29 · File: `apps/worker/src/{worker,coda,log,jobs,main}.ts`, `apps/worker/src/worker.test.ts`, `apps/worker/{vitest.config.ts,test/setup-globale.ts}`, `packages/db/src/{coda,amministrazione,index}.ts`, `packages/db/scripts/pg-embedded.ts`, `docs/05`
- Nota: schema `pgboss` installato da `db:migrate` come `app_owner`; a runtime `app_user` ha solo DML. Nuovi job: definirli con `definisciJob`/`jobPerTenant` e aggiungerli a `apps/worker/src/jobs.ts`.

### [x] F-120 Pulizia periodica di sessioni e token di verifica scaduti · S
- Dipende da: F-008
- Criteri di accettazione:
  - Job ricorrente che elimina da `sessione` e `verifica_auth` le righe scadute da più di N giorni (N configurabile, ESEMPIO 30 come in docs/10)
  - Test: righe scadute oltre la soglia eliminate, sessioni valide e scadute da poco intatte
- Completata il: 2026-09-29 · File: `packages/db/src/pulizia.ts` (+ test), `packages/db/src/index.ts`, `apps/worker/src/{pulizia-auth,config,jobs,main}.ts` (+ `pulizia-auth.test.ts`, `config.test.ts`), `.env.example`, `docs/10`

### [x] F-126 Job ricorrenti estesi a tutti i tenant (fan-out) · S
- Dipende da: F-008
- Criteri di accettazione:
  - Helper del worker che, da un job ricorrente, accoda un job per tenant per ogni tenant non disdetto (idempotente per finestra: `singletonKey` o equivalente)
  - L'elenco dei tenant si legge senza dare ad `app_user` la lettura di `tenant` fuori contesto (es. funzione `SECURITY DEFINER` che restituisce solo gli id)
  - Test: un tenant ⇒ un job; tenant disdetto escluso; doppia esecuzione del cron nella stessa finestra ⇒ nessun duplicato
- Completata il: 2026-09-29 · File: `packages/db/migrations/0011_tenant_da_elaborare.sql`, `packages/db/src/tenant-attivi.ts` (+ test), `apps/worker/src/{coda,worker}.ts`, `apps/worker/src/fan-out.test.ts`, `docs/05`
- Nota: uso `jobSuTuttiITenant({ nome, cron, job, dati, finestraSecondi })`; registrare nel worker sia il job di fan-out sia il job per tenant.

### [x] F-127 Audit delle operazioni eseguite dai job di sistema · S
- Dipende da: F-008, F-005
- Criteri di accettazione:
  - I job per tenant girano con l'utente di sistema `UTENTE_SISTEMA` (uuid nullo), che non esiste in `utente`: `audit()` deve scrivere `utente_id` nullo e marcare l'attore come sistema (es. `metadati`/colonna `attore`) senza rompere la FK né la catena
  - Test: voce di audit scritta da un job con attore "sistema", catena valida
- Completata il: 2026-09-29 · File: `packages/db/migrations/{0012_audit_attore,0013_audit_attore_catena}.sql`, `packages/db/src/{schema,contesto,audit,index}.ts` (+ `audit.test.ts`), `apps/worker/src/coda.ts` (+ `worker.test.ts`), `docs/05`, `docs/09`

### [x] F-123 Verifica periodica e ancoraggio esterno della catena di audit · S
- Dipende da: F-005, F-008, F-126
- Criteri di accettazione:
  - Job settimanale (docs/09 "Garanzie" punto 3) che esegue `verificaCatenaAudit` per ogni tenant e `verificaCatenaAccessi` per la catena di piattaforma degli accessi (F-121) e, se trova un anello rotto, avvisa l'operatore piattaforma
  - Lo stesso job salva la testa della catena (tenant, progressivo, hash, data) fuori dal DB applicativo (es. log/backup off-site), così una riscrittura coerente dell'intera catena da superutente resta rilevabile
  - Test: catena manomessa ⇒ avviso generato; testa salvata confrontata con quella attuale ⇒ discrepanza rilevata
- Completata il: 2026-09-29 · File: `packages/db/migrations/0014_audit_ancoraggio.sql`, `packages/db/src/{ancoraggio,index}.ts`, `apps/worker/src/{verifica-audit,archivio-ancore,jobs,config,coda}.ts` (+ `verifica-audit.test.ts`, `config.test.ts`), `.env.example`, `.gitignore`, `docs/04`, `docs/09`

### [x] F-128 Email all'operatore piattaforma per gli allarmi di integrità dell'audit · S
- Dipende da: F-009, F-123
- Criteri di accettazione:
  - Implementazione di `Avvisa` (F-123) che, oltre al log, invia un'email all'indirizzo dell'operatore piattaforma configurato (`OPERATORE_EMAIL`), senza dati personali (solo catena, progressivo, tipo di problema)
  - Un solo invio per allarme e per settimana (idempotente), errori di invio ritentati dalla coda
  - Test con Mailpit/transport finto: catena manomessa ⇒ email inviata; catena integra ⇒ nessuna email
- Completata il: 2026-09-29 · File: `packages/shared/src/email.ts`, `apps/worker/src/{verifica-audit,jobs,config}.ts`, `apps/worker/src/email/{modelli,invio}.ts`, `apps/worker/src/allarme-audit.test.ts`, `apps/worker/vitest.config.ts`, `.env.example`, `docs/09`

### [x] F-009 Invio email transazionali · S
- Dipende da: F-008
- Criteri di accettazione:
  - Nodemailer via SMTP configurabile; Mailpit in `docker-compose.dev.yml`
  - Template base in italiano (layout, footer senza diciture di certificazione) e invio tramite job
  - Test: l'email arriva a Mailpit (o a un trasporto mock) con oggetto e link corretti
- Completata il: 2026-09-29 · File: `packages/shared/src/email.ts`, `packages/db/src/accessi.ts`, `apps/worker/src/email/{modelli,invio}.ts` (+ `email.test.ts`), `apps/worker/src/{config,jobs}.ts` (+ test), `infra/docker-compose.dev.yml`, `.env.example`, `docs/04`
- Nota: per inviare un'email si accoda un job `email` con `schemaJobEmail` di `@haccp/shared`; per un nuovo tipo di email si aggiunge il modello in `MODELLI_EMAIL` e in `apps/worker/src/email/modelli.ts`.

### [x] F-010 UI accesso: login, logout, registrazione, recupero password · S
- Dipende da: F-007, F-009
- Criteri di accettazione:
  - Pagine `/accedi`, `/registrati`, `/recupero-password` in italiano, usabili a 360 px
  - Verifica email e reset password via link monouso a scadenza
  - Test di componente: login ok / errore generico / reset completato
- Completata il: 2026-09-29 · File: `apps/api/src/auth/{auth,rotte}.ts` (+ `recupero.test.ts`), `apps/api/{src/main.ts,test/app-test.ts}`, `packages/shared/src/{auth,email}.ts`, `packages/db/src/{coda,audit,audit-accessi,schema,index}.ts`, `packages/db/migrations/0015_audit_accessi_reset_password.sql`, `apps/worker/src/{worker.ts,email/modelli.ts}` (+ test), `apps/web/src/pagine/accesso/*` (+ `accesso.test.tsx`), `apps/web/src/componenti/Campo.tsx`, `apps/web/src/{router.tsx,accesso.ts,api/errori.ts,i18n/it.ts}`, `docs/06`, `docs/09`

### [x] F-129 Reinvio del link di verifica email e avviso "email non confermata" · S
- Dipende da: F-010
- Criteri di accettazione:
  - `POST /auth/email/reinvia` (autenticato, rate limit) che accoda di nuovo l'email `verifica_email`; nessun invio se l'email è già verificata
  - Nella shell, avviso non bloccante per l'utente con email non confermata, con pulsante "Invia di nuovo"
  - Durate dei link (1 h reset, 24 h verifica) definite in un solo punto e usate da api, testi email e UI
  - Test: reinvio accodato, nessun reinvio se già verificata, avviso visibile solo se non verificata
- Completata il: 2026-09-30 · File: `packages/shared/src/auth.ts` (`VALIDITA_LINK_ORE`, `ATTESA_REINVIO_VERIFICA_SECONDI`), `apps/api/src/auth/{auth,rotte,recupero.test}.ts`, `apps/worker/src/email/modelli.ts`, `apps/web/src/componenti/{AvvisoEmailNonConfermata,AvvisoEmailNonConfermata.test,Shell}.tsx`, `apps/web/src/api/query.ts` (`querySessione`), `apps/web/src/accesso.ts`, `apps/web/src/pagine/accesso/{PaginaRecuperoPassword,PaginaVerificaEmail}.tsx`, `apps/web/src/i18n/it.ts`, `docs/06-api.md`

### [x] F-130 Recupero della 2FA: nuovi codici di backup e reset assistito · S
- Dipende da: F-011
- Criteri di accettazione:
  - L'utente con 2FA attiva può generare nuovi codici di backup (con un codice valido): i precedenti smettono di valere; evento in `audit_accessi`
  - Reset della 2FA di un utente che ha perso telefono e codici, eseguito dall'operatore piattaforma con verifica dell'identità fuori banda: la 2FA torna "da attivare", tutte le sessioni dell'utente vengono chiuse, evento in `audit_accessi` con l'operatore
  - La gestione della 2FA si sposta nella pagina `/profilo` (docs/07)
  - Test: codici vecchi rifiutati dopo la rigenerazione; dopo il reset nessuna sessione e attivazione di nuovo richiesta
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0051_audit_accessi_operatore,0052_audit_accessi_hash_operatore}.sql`, `packages/db/src/{audit-accessi,due-fattori,schema}.ts` (+ test), `apps/api/src/auth/due-fattori/{rotte,reset}.ts` (+ test), `apps/api/src/ops/reset-due-fattori.ts`, `apps/web/src/pagine/{PaginaProfilo,PaginaDueFattori,PaginaAltro}.tsx` (+ test), `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `e2e/test/{profilo.spec,fixture}.ts`, `docs/06`, `docs/09`

### [x] F-131 Pulizia dei caricamenti non confermati · S
- Dipende da: F-012, F-008
- Criteri di accettazione:
  - Job del worker (per tenant, fan-out) che elimina oggetto e riga dei file rimasti `in_attesa` oltre un periodo configurabile (parametro tecnico)
  - Eliminazione registrata nel log del job; nessun file `caricato` viene mai toccato
  - Test: file in attesa vecchio eliminato (storage e DB), file recente e file confermati intatti
- Completata il: 2026-09-30 · File: `apps/worker/src/{pulizia-caricamenti,storage,config,jobs}.ts` (+ test), `packages/db/src/file.ts`, `.env.example`

### [x] F-132 Limite di storage del piano sui caricamenti · S
- Dipende da: F-012, F-013
- Criteri di accettazione:
  - `upload-url` rifiuta con 422 `LIMITE_PIANO` un file che porterebbe lo spazio usato dall'azienda oltre `limiti.storageGb` del piano (somma dei file caricati e in attesa, calcolata su tutto il tenant anche per chi vede solo alcune sedi)
  - Spazio usato e limite esposti per la UI
  - Test: oltre il limite ⇒ 422; piano senza limite ⇒ nessun blocco
- Completata il: 2026-10-01 · File: `packages/db/migrations/0053_spazio_file.sql`, `packages/db/src/file.ts`, `packages/shared/src/piani.ts`, `apps/api/src/file/rotte.ts` (+ `spazio.test.ts`), `apps/web/src/pagine/PaginaAltro.tsx` (+ test), `apps/web/src/i18n/it.ts`, `docs/06`

### [x] F-133 Email di sviluppo senza Docker · S
- Dipende da: F-009
- Criteri di accettazione:
  - Fuori produzione, con `SMTP_URL=console://` (default quando `SMTP_URL` manca in sviluppo) il worker non invia: stampa nel terminale destinatario, oggetto, testo e **collegamento** dell'email, così verifica email e recupero password si provano senza Mailpit
  - In produzione `console://` è rifiutato all'avvio
  - Test: modello `verifica_email` stampato con il link; configurazione rifiutata in produzione
- Completata il: 2026-09-30 · File: `apps/worker/src/email/console.ts` (+ test), `apps/worker/src/{config,jobs}.ts`, `apps/worker/src/config.test.ts`, `.env.example`

### [x] F-134 Storage locale su disco per sviluppo e demo · S
- Dipende da: F-012
- Criteri di accettazione:
  - Implementazione di `ArchivioFile` su una cartella locale (`FILE_CARTELLA`, default `.file-locali/`), usata fuori produzione quando `S3_ENDPOINT` non è impostato; le variabili `S3_*` diventano facoltative in sviluppo
  - URL firmati (HMAC, scadenza ≤ 5 min) serviti dall'api stessa per PUT e GET, con gli stessi controlli dell'S3 (tipo firmato, scadenza, niente path traversal)
  - Test: caricamento e scaricamento completi, URL scaduto o manomesso rifiutato, chiave con `..` rifiutata; in produzione lo storage locale non si attiva
- Completata il: 2026-09-30 · File: `apps/api/src/file/archivio-locale.ts` (+ test), `apps/api/src/{app,config,main}.ts`, `apps/api/src/config.test.ts`, `.env.example`, `.gitignore`, `docs/04`

### [x] F-135 Comando unico `pnpm demo` · S
- Dipende da: F-133, F-134
- Criteri di accettazione:
  - `pnpm demo` avvia senza Docker PostgreSQL embedded (dati persistenti in `.demo/`), applica le migrazioni, carica i dati demo se disponibili e avvia api, worker e web; stampa l'indirizzo e le credenziali demo
  - Nessun `.env` richiesto: valori di sviluppo impostati dal comando (mai usabile con `NODE_ENV=production`); `pnpm demo:reset` riparte da zero
  - Documentato in `README.md` ("Provare la demo in locale") e in CLAUDE.md; E2E che avvia l'ambiente demo e fa login
- Completata il: 2026-09-30 · File: `demo/{package.json,tsconfig.json,ambiente.ts,avvia.ts,reset.ts}`, `e2e/server.ts`, `packages/db/src/amministrazione.ts` (`assicuraDatabase`), `packages/db/package.json`, `apps/{api,worker}/src/main.ts`, `apps/worker/src/worker.ts`, `package.json`, `pnpm-workspace.yaml`, `README.md`, `CLAUDE.md`
- Nota: "carica i dati demo se disponibili" arriva con F-136 (per ora la demo parte vuota e si crea un account)

### [x] F-136 Dati demo locali · S
- Dipende da: F-135, F-018
- Criteri di accettazione:
  - `pnpm demo:dati` (chiamato da `pnpm demo`, idempotente, rifiutato in produzione) crea "Trattoria da Esempio" (docs/03) con una sede e i locali, e utenti demo con password note: Amministratore (2FA già attiva, segreto TOTP e codici di backup stampati per aggiungerla all'app), Responsabile HACCP, Dipendente, Consulente
  - Le feature successive del percorso demo lo estendono con i propri dati (punti di controllo, registrazioni, NC); ogni valore HACCP è marcato `// ESEMPIO – da definire dal consulente HACCP` e mostrato come "ESEMPIO" in UI
  - Test: doppia esecuzione senza duplicati; login E2E con ciascun utente demo
- Completata il: 2026-09-30 · File: `demo/{dati,dati-cli,totp,avvia}.ts`, `demo/package.json`, `e2e/{server,ambiente}.ts`, `e2e/test/{fixture,demo.spec}.ts`, `package.json`, `README.md`, `CLAUDE.md`
- Nota: nessun valore HACCP ancora (i punti di controllo arrivano con F-028/F-039, che estenderanno `demo/dati.ts`)

### [x] F-137 Pagine di configurazione dei punti di controllo · M
- Dipende da: F-028, F-039, F-125
- Criteri di accettazione:
  - Pagine per chi ha `config_registri:G`: elenco punti di controllo della sede con badge "Configurazione incompleta", creazione da template (anche guidata per più apparecchi), modifica di limiti, frequenza e azioni correttive; nessun valore precompilato
  - Avviso in pagina che limiti e frequenze vanno definiti dal consulente HACCP
  - Test: Dipendente senza accesso (voce assente e 403 dall'api); E2E mobile di creazione e configurazione di un punto
- Completata il: 2026-09-30 · File: `apps/web/src/pagine/punti/{PaginaPunti,PaginaPunto,StatoPunto,modulo-punto}.ts(x)` (+ test), `apps/web/src/api/query.ts`, `apps/web/src/api/errori.ts`, `apps/web/src/pagine/PaginaAltro.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `e2e/test/punti.spec.ts`

### [x] F-011 2FA TOTP per Amministratore e Consulente · S
- Dipende da: F-010, F-004
- Criteri di accettazione:
  - Attivazione con QR + codice di verifica, codici di backup (hash), segreto cifrato AES-256-GCM
  - Login obbligatoriamente in due fasi per chi ha ruolo Admin/Consulente in almeno un tenant; attivazione forzata al primo accesso
  - Test: senza codice valido nessuna sessione; attivazione e disattivazione scritte nell'audit log
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0016_due_fattori,0017_due_fattori_rls}.sql`, `packages/db/src/{due-fattori,accessi,audit-accessi,schema}.ts` (+ test), `packages/shared/src/{api,auth}.ts`, `apps/api/src/auth/due-fattori/{totp,cifratura,servizio,rotte}.ts` (+ test), `apps/api/src/auth/{auth,rotte}.ts`, `apps/api/src/tenant/ambito.ts`, `apps/api/src/config.ts`, `apps/web/src/pagine/{PaginaDueFattori,due-fattori.test}.tsx`, `apps/web/src/pagine/accesso/PaginaAccedi.tsx`, `apps/web/src/componenti/{ObbligoDueFattori,Shell}.tsx`, `apps/web/src/api/errori.ts`, `apps/web/src/i18n/it.ts`, `.env.example`, `docs/05`, `docs/06`, `docs/09`, `docs/10`

### [x] F-012 Storage file S3/MinIO · M
- Dipende da: F-004, F-005
- Criteri di accettazione:
  - MinIO in `docker-compose.dev.yml`; tabelle `file` e `allegato` con RLS
  - Upload in due fasi (URL firmato → conferma con SHA-256, controllo MIME/magic bytes/dimensione), download con URL firmato ≤ 5 min dopo il controllo permessi
  - Test: un file di un altro tenant non è scaricabile (404); tipo non ammesso rifiutato; upload e download scritti nell'audit log
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0018_file_allegato,0019_file_allegato_rls}.sql`, `packages/db/src/{file,schema}.ts` (+ `file.test.ts`, `rls.test.ts`), `packages/shared/src/api.ts`, `apps/api/src/file/{archivio,rotte,tipi}.ts` (+ test), `apps/api/src/{app,config,main}.ts`, `apps/api/test/{app-test,archivio-memoria}.ts`, `infra/docker-compose.dev.yml`, `.env.example`, `docs/04`, `docs/05`, `docs/06`
- Nota: MinIO nella compose non provato (Docker assente, Q-112); l'adattatore S3 è verificato contro un server S3 finto in-process

### [x] F-013 Feature flag per tenant e piano · S
- Dipende da: F-004
- Criteri di accettazione:
  - `tenant.piano` + `feature_flags` con helper `haFunzione(ctx, flag)` lato server e hook lato client
  - Limiti ESEMPIO per piano (sedi, storage) in un unico file di configurazione marcato `// ESEMPIO – da definire (Q-203)`
  - Test: endpoint di una funzione non inclusa → 403 con codice `FUNZIONE_NON_INCLUSA`
- Completata il: 2026-09-30 · File: `packages/shared/src/piani.ts` (+ test), `packages/shared/src/api.ts`, `packages/db/migrations/0020_tenant_piano.sql`, `packages/db/src/{schema,accessi}.ts`, `apps/api/src/tenant/ambito.ts` (+ test), `apps/web/src/api/funzioni.ts` (+ test), `docs/05`, `docs/06`, `docs/11`

### [x] F-014 Setup test E2E (Playwright) · S
- Dipende da: F-010
- Criteri di accettazione:
  - Playwright con progetti desktop e mobile (viewport 360×740), avvio automatico di api+web su DB di test
  - Fixture per creare tenant/utenti via API; almeno un test E2E di login verde
  - Script `pnpm e2e` documentato in CLAUDE.md
- Completata il: 2026-09-30 · File: `e2e/{package.json,tsconfig.json,playwright.config.ts,ambiente.ts,server.ts}`, `e2e/test/{fixture,accesso.spec}.ts`, `apps/web/vite.config.ts` (`API_PROXY_TARGET`), `package.json` (`pnpm e2e`), `pnpm-workspace.yaml`, `.gitignore`, `.prettierignore`, `CLAUDE.md`, `docs/04`

### [x] F-015 Logging strutturato, health check, error tracking · S
- Dipende da: F-001
- Criteri di accettazione:
  - pino con request-id, tenant_id e user_id; nessun dato personale oltre agli id; redazione di cookie/authorization
  - `/health` (processo) e `/ready` (DB + storage) per api; heartbeat del worker
  - Integrazione Sentry/GlitchTip attivabile da env (disattivata di default)
- Completata il: 2026-10-06 · File: `packages/shared/src/{errori-remoti,index}.ts` (+ test), `packages/db/src/{client,index}.ts`, `apps/api/src/{osservabilita,errori,app,config,main}.ts` (+ test `osservabilita.test.ts`, `config.test.ts`), `apps/api/src/tenant/ambito.ts`, `apps/api/src/file/{archivio,archivio-locale}.ts`, `apps/api/test/{app-test,archivio-memoria}.ts`, `apps/worker/src/{battito,verifica-battito,worker,config,main}.ts` (+ test `battito.test.ts`, `worker.test.ts`, `config.test.ts`), `apps/worker/package.json`, `.env.example`, `docs/06`

### [x] F-016 CI GitHub Actions · S
- Dipende da: F-014
- Criteri di accettazione:
  - Workflow: install, lint, typecheck, test (con Postgres service), E2E, build
  - `pnpm audit` con soglia high; cache pnpm
  - Stato della CI documentato in README
- Completata il: 2026-10-06 · File: `.github/workflows/ci.yml`, `package.json` (`pnpm.overrides`), `pnpm-lock.yaml`, `README.md`, `CLAUDE.md`

---

## MVP-1 — Accessi e anagrafica

### [x] F-017 Anagrafica azienda · M
- Dipende da: F-004, F-005, F-006
- Criteri di accettazione:
  - Creazione azienda (`POST /tenant`, chi crea diventa Admin) e modifica (ragione sociale, P.IVA, CF, tipologia di attività, logo)
  - Validazione **formale** di P.IVA e CF (checksum) senza verifiche esterne
  - Solo `anagrafica:G` può modificare (test 403); modifiche nell'audit log con prima/dopo; pagina usabile da smartphone
  - Chi accede senza aziende vede la pagina "Crea la tua azienda" (percorso demo; il wizard completo resta F-025)
- Completata il: 2026-09-30 · File: `packages/shared/src/anagrafica.ts` (+ test), `packages/db/src/azienda.ts` (+ test), `packages/db/migrations/0021_tenant_logo_fk.sql`, `apps/api/src/azienda/rotte.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/pagine/azienda/{PaginaCreaAzienda,PaginaAzienda,campi}.tsx` (+ test), `apps/web/src/api/{file,query}.ts`, `apps/web/src/componenti/{ObbligoAzienda,ObbligoDueFattori,Shell}.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `e2e/test/azienda.spec.ts`, `docs/06`

### [x] F-119 Ragione sociale delle aziende in `/me` · S
- Dipende da: F-017
- Criteri di accettazione:
  - `GET /me` restituisce per ogni membership anche ragione sociale e stato dell'azienda (serve al selettore azienda)
  - La lettura avviene senza allargare la RLS di `tenant` dentro `withTenant` (es. funzione `SECURITY DEFINER` limitata alle membership attive dell'utente del contesto, o policy di sola lettura attiva solo senza `app.tenant_id`)
  - Test: si vedono solo le aziende con membership attiva; dentro un contesto tenant resta visibile solo quel tenant
- Completata il: 2026-09-30 · File: `packages/db/src/accessi.ts` (+ `azienda.test.ts`), `packages/shared/src/api.ts`, `apps/api/src/auth/auth.test.ts`, test web con i nuovi campi, `docs/06`
- Nota: la policy `tenant_membro` (F-122, migrazione `0010`) già soddisfa il secondo criterio e i relativi test RLS; resta da esporre ragione sociale e stato in `/me` ed escludere (o marcare) i tenant `disdetto`, coerentemente con l'ambito `/t/` che per essi risponde 404.

### [x] F-018 Sedi e locali · M
- Dipende da: F-017
- Criteri di accettazione:
  - CRUD sedi (con archiviazione, mai cancellazione) e locali/aree ordinabili
  - Numero di sedi limitato dal piano (F-013) con messaggio chiaro
  - Selettore della sede nell'intestazione accanto a quello dell'azienda (da F-125), con le sole sedi dell'ambito dell'utente
  - Test cross-tenant e di ambito sede (utente limitato a sede A non vede la sede B); audit log
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0022_locale,0023_locale_rls}.sql`, `packages/db/src/{sedi,schema}.ts` (+ test), `packages/shared/src/sedi.ts`, `apps/api/src/sedi/rotte.ts` (+ test), `apps/api/src/tenant/ambito.ts` (`contestoAudit`), `apps/web/src/pagine/sedi/*`, `apps/web/src/api/{query,sede-corrente}.ts`, `apps/web/src/componenti/{SelettoreSede,Shell}.tsx`, `apps/web/src/i18n/it.ts`, `docs/05`, `docs/06`

### [x] F-019 Addetti · S
- Dipende da: F-018
- Criteri di accettazione:
  - CRUD addetti (nome, cognome, mansione, sedi, attivo/data cessazione), collegamento facoltativo a un utente
  - Storico del Responsabile HACCP (aziendale o per sede) con date dal/al
  - Test di isolamento tenant e audit log
- Completata il: 2026-10-01 · File: `packages/db/migrations/{0054_addetti,0055_addetti_rls}.sql`, `packages/db/src/{addetti,schema}.ts`, `packages/shared/src/addetti.ts`, `apps/api/src/addetti/rotte.ts` (+ test), `apps/web/src/pagine/addetti/PaginaAddetti.tsx` (+ test), `apps/web/src/api/addetti.ts`, `apps/web/src/pagine/punti/PaginaPunti.tsx`, `demo/dati.ts`, `e2e/test/addetti.spec.ts`, `docs/06`

### [x] F-020 Inviti utenti, ruoli e assegnazione sedi · M
- Dipende da: F-009, F-018
- Criteri di accettazione:
  - Invito via email con ruolo e sedi, token monouso a scadenza; accettazione con creazione account o collegamento a uno esistente
  - Modifica ruolo/sedi e revoca (chiude le sessioni su quel tenant); regole: niente auto-modifica, non si rimuove l'ultimo Admin, solo un Admin crea Admin
  - Test di tutte le regole di sicurezza di `docs/08`; audit log
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0040_invito,0041_invito_rls}.sql`, `packages/db/src/{persone,schema}.ts`, `packages/shared/src/{persone,email,auth}.ts`, `apps/api/src/persone/rotte.ts` (+ test), `apps/api/src/{app,main}.ts`, `apps/worker/src/email/{invio,modelli}.ts` (+ test), `apps/web/src/pagine/persone/{PaginaPersone,PaginaInvito,SceltaSedi}.tsx` (+ test), `apps/web/src/pagine/{PaginaAltro,accesso/PaginaRegistrati,accesso/PaginaAccedi}.tsx`, `apps/web/src/api/{persone,errori}.ts`, `apps/web/src/{router,accesso}.ts*`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/{persone.spec,fixture}.ts`, `docs/05`, `docs/06`
- Nota: l'auditor (membership a tempo) si invita con F-024; il limite "chi concede non concede più di quanto possiede" sui permessi fini arriva con F-021

### [x] F-021 Permessi configurabili per sede e funzionalità · M
- Dipende da: F-020
- Criteri di accettazione:
  - `permesso_override` per (membership, sede|tutte, funzionalità) con UI a matrice
  - Risoluzione override → default → tetto del ruolo; non si concede più di quanto si possiede
  - Test: un override riduce e amplia i permessi entro il tetto; il tentativo di superarlo → 422; audit log
- Completata il: 2026-10-01 · File: `packages/db/migrations/{0056_permessi_override,0057_permessi_override_rls}.sql`, `packages/db/src/{permessi,accessi,schema}.ts`, `packages/shared/src/persone.ts`, `apps/api/src/persone/rotte.ts` (+ `permessi.test.ts`), `apps/api/src/tenant/ambito.ts`, `apps/web/src/pagine/persone/{Permessi,PaginaPersone}.tsx` (+ test), `apps/web/src/api/persone.ts`, `apps/web/src/i18n/it.ts`, `docs/06`

### [x] F-022 Dispositivo condiviso e login operatore con PIN · M
- Dipende da: F-020
- Criteri di accettazione:
  - Abbinamento del tablet a una sede con codice monouso generato dall'Admin; revoca del dispositivo
  - Schermata "Chi sei?" + PIN (argon2id), sessione breve con timeout di inattività configurabile per sede, lockout dopo N tentativi (ESEMPIO)
  - La sessione PIN vede solo la sede del dispositivo (test); login PIN e fallimenti nell'audit log
- Completata il: 2026-10-01 · File: `packages/db/migrations/{0059_dispositivi,0060_dispositivi_rls,0061_audit_accessi_pin}.sql`, `packages/db/src/{dispositivi,audit-accessi,schema}.ts`, `packages/shared/src/dispositivi.ts`, `apps/api/src/dispositivi/rotte.ts` (+ test), `apps/api/src/tenant/ambito.ts`, `apps/web/src/pagine/dispositivi/*` (+ test), `apps/web/src/pagine/persone/ImpostaPin.tsx`, `apps/web/src/{accesso,api/errori}.ts`, `demo/dati.ts`, `README.md`, `e2e/test/{dispositivo.spec,fixture}.ts`, `docs/06`

### [x] F-023 Consulente multi-azienda: "I miei clienti" · M
- Dipende da: F-020
- Criteri di accettazione:
  - `GET /consulente/clienti` con semaforo di sintesi per azienda (all'inizio: numero di sedi e stato configurazione; gli altri indicatori si agganciano in F-075)
  - Cambio azienda dal selettore in alto senza nuovo login; il contesto tenant cambia davvero (test: nessun dato del cliente A visibile dopo il passaggio a B)
  - Pagina W-04 usabile da smartphone
- Completata il: 2026-10-01 · File: `packages/db/src/clienti.ts`, `packages/shared/src/persone.ts`, `apps/api/src/consulente/rotte.ts` (+ `clienti.test.ts`), `apps/web/src/pagine/clienti/PaginaClienti.tsx` (+ test), `apps/web/src/pagine/PaginaAltro.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/clienti.spec.ts`, `docs/06`

### [x] F-024 Ruolo Auditor con accesso a scadenza · S
- Dipende da: F-021
- Criteri di accettazione:
  - Invito auditor con `valido_al` obbligatorio e sedi selezionate; sola lettura (tetto)
  - Dopo la scadenza ogni richiesta viene rifiutata e la membership passa a `sospeso` (job)
  - Test: scrittura negata anche con override; accesso dopo la scadenza negato; audit log
- Completata il: 2026-10-01 · File: `packages/db/migrations/0058_invito_valido_al.sql`, `packages/db/src/{persone,schema}.ts`, `packages/shared/src/persone.ts`, `apps/api/src/persone/rotte.ts` (+ test), `apps/worker/src/scadenza-accessi.ts` (+ test), `apps/web/src/pagine/persone/PaginaPersone.tsx` (+ test), `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `docs/06`

### [x] F-025 Wizard di onboarding nuova azienda · M
- Dipende da: F-017, F-018, F-020
- Criteri di accettazione:
  - Wizard in 4 passi (azienda, sedi/locali, persone/inviti, avvio) come UF-01, riprendibile
  - Avviso esplicito che limiti e frequenze vanno definiti dal consulente; nessun valore HACCP precompilato
  - Test E2E mobile del wizard completo
- Completata il: 2026-10-01 · File: `apps/web/src/pagine/avvio/PaginaAvvio.tsx` (+ test), `apps/web/src/pagine/{PaginaInizioAzienda,azienda/PaginaCreaAzienda}.tsx` (+ test), `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `e2e/test/{avvio,demo}.spec.ts`

---

## MVP-2 — Registri e compilazione

### [x] F-026 Motore modelli di registro (backend) · M
- Dipende da: F-004, F-005
- Criteri di accettazione:
  - `modello_registro` con campi jsonb (numero+unità, sì/no, scelta singola/multipla, testo, data, foto, firma) validati da Zod; versionamento a ogni modifica
  - Template di sistema **strutturali** (senza limiti) copiati nel tenant su richiesta
  - Test di validazione di ogni tipo di campo; audit log sulle modifiche
- Completata il: 2026-09-30 · File: `packages/shared/src/registri.ts` (+ test), `packages/db/migrations/{0024_modello_registro,0025_modello_registro_rls}.sql`, `packages/db/src/{modelli,schema}.ts` (+ test), `apps/api/src/registri/modelli.ts` (+ test), `apps/api/src/app.ts`, `demo/dati.ts`, `docs/05`, `docs/06`

### [x] F-027 Editor modelli di registro (UI consulente) · M
- Dipende da: F-026, F-006
- Criteri di accettazione:
  - Creazione/modifica modelli personalizzati ("altri controlli configurabili") con anteprima del form
  - Solo `config_registri:G` (test backend 403 per il Dipendente)
  - Usabile da tablet; testi in italiano
- Completata il: 2026-10-01 · File: `apps/web/src/pagine/modelli/{PaginaModelli.tsx,modulo-modello.ts}` (+ test), `apps/web/src/api/modelli.ts`, `apps/web/src/pagine/PaginaAltro.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`

### [x] F-028 Punti di controllo per sede · M
- Dipende da: F-026, F-018
- Criteri di accettazione:
  - CRUD punti di controllo (sede, locale, modello, attrezzatura), limiti per campo **senza default**, frequenza ricorrente/a evento con finestra, azioni correttive predefinite, flag NC automatica + gravità, codice CCP/CP facoltativo
  - `configurato=false` finché mancano limiti o frequenza; badge "Configurazione incompleta"
  - Funzione pura `valutaLimiti(valori, limiti)` in `packages/shared` con test esaustivi; modifiche dei limiti nell'audit log con prima/dopo
- Completata il: 2026-09-30 · File: `packages/shared/src/punti.ts` (+ test), `packages/db/migrations/{0026_punto_controllo,0027_punto_controllo_rls}.sql`, `packages/db/src/{punti,schema}.ts` (+ test), `apps/api/src/registri/punti.ts` (+ test), `apps/api/src/app.ts`, `docs/05`, `docs/06`
- Nota: il badge "Configurazione incompleta" in interfaccia arriva con le pagine di F-137 (l'api espone già `configurato`)

### [x] F-029 Pianificazione: controlli attesi e mancati · M
- Dipende da: F-028, F-008
- Criteri di accettazione:
  - Funzione pura che espande la frequenza in finestre (fuso `Europe/Rome`, cambio ora legale gestito) con test
  - Job che genera i `controllo_atteso` dei prossimi N giorni (idempotente) e marca `mancato` alla fine della finestra
  - Test: cambio di frequenza → le finestre future vengono rigenerate, quelle passate no; isolamento tenant nel job
- Completata il: 2026-09-30 · File: `packages/shared/src/{pianificazione,fuso}.ts` (+ test), `packages/db/migrations/{0029_controllo_atteso,0030_controllo_atteso_rls}.sql`, `packages/db/src/{pianificazione,schema}.ts` (+ test), `apps/worker/src/pianificazione.ts` (+ test), `apps/worker/src/jobs.ts`, `apps/api/src/registri/{pianifica,punti}.ts` (+ test), `docs/05`

### [x] F-030 API registrazione · M
- Dipende da: F-028, F-005
- Criteri di accettazione:
  - `POST /registrazioni` idempotente sull'id del client; valida i valori sul modello, calcola esito e campi fuori limite, collega il controllo atteso
  - Doppio timestamp (`eseguita_il` / `ricevuta_il`), flag `tardiva` con motivo obbligatorio oltre la soglia configurata; azione correttiva obbligatoria se fuori limite
  - Immutabilità (trigger) + hash della registrazione; audit log; test di permesso e di isolamento tenant/sede
- Completata il: 2026-09-30 · File: `packages/shared/src/{registrazioni,sedi,pianificazione}.ts`, `packages/db/migrations/{0031_registrazione,0032_registrazione_rls}.sql`, `packages/db/src/{registrazioni,pianificazione,sedi,schema}.ts` (+ test), `apps/api/src/registri/registrazioni.ts` (+ test), `apps/api/src/sedi/rotte.ts`, `apps/web/src/pagine/sedi/CampiSede.tsx`, `apps/web/src/i18n/it.ts`, `docs/05`, `docs/06`

### [x] F-031 Correzione registrazione versionata · S
- Dipende da: F-030
- Criteri di accettazione:
  - `POST /registrazioni/:id/correzioni` crea una nuova versione con `sostituisce_id` e motivo obbligatorio; l'originale resta consultabile
  - Finestra di correzione configurabile per sede (default ESEMPIO); oltre la finestra serve il flag `A`
  - Test: UPDATE diretto bloccato; correzione fuori finestra senza A → 403; audit log
- Completata il: 2026-09-30 · File: `packages/db/migrations/0033_correzioni.sql`, `packages/db/src/{registrazioni,schema,sedi}.ts` (+ test), `packages/shared/src/{registrazioni,sedi}.ts`, `apps/api/src/registri/registrazioni.ts` (+ test), `apps/api/src/sedi/rotte.ts`, `apps/web/src/pagine/sedi/CampiSede.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `docs/05`, `docs/06`
- Nota: il pulsante "Correggi" e la catena delle versioni in interfaccia arrivano con lo storico (F-049)

### [x] F-032 Schermata "Oggi" operatore · M
- Dipende da: F-029, F-030
- Criteri di accettazione:
  - `GET /oggi` + pagina W-01: da fare ora / mancati / fatti / a evento, con stati verde/giallo/rosso + icona
  - Si aggiorna dopo ogni registrazione senza ricaricare
  - Test E2E mobile: la lista riflette i controlli attesi della sede del dispositivo
- Completata il: 2026-09-30 · File: `packages/shared/src/{registrazioni,pianificazione}.ts`, `packages/db/src/registrazioni.ts`, `apps/api/src/registri/registrazioni.ts` (+ test), `apps/web/src/pagine/{PaginaOggi,PaginaInizioAzienda}.tsx`, `apps/web/src/pagine/oggi.test.tsx`, `apps/web/src/api/registrazioni.ts`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `e2e/test/{oggi.spec,fixture,accesso.spec,demo.spec}.ts`, `docs/06`
- Nota: le righe portano alla compilazione `/t/$tenantId/compila/$puntoId`, per ora un segnaposto fino a F-033

### [x] F-033 Compilazione rapida mobile · M
- Dipende da: F-032
- Criteri di accettazione:
  - Form W-02 generato dal modello; tastierino numerico con virgola; feedback immediato nei/fuori limite
  - Fuori limite → scelta obbligatoria dell'azione correttiva (predefinite + "Altro")
  - Test E2E: compilazione di una temperatura in ≤ 3 interazioni dopo l'apertura del form
- Completata il: 2026-09-30 · File: `packages/shared/src/registrazioni.ts`, `apps/api/src/registri/registrazioni.ts` (+ test), `apps/web/src/pagine/compila/{PaginaCompila.tsx,modulo-compila.ts}` (+ test), `apps/web/src/api/{registrazioni,errori}.ts`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `e2e/test/compila.spec.ts`, `apps/api/src/auth/due-fattori/due-fattori.test.ts`, `docs/06`
- Nota: i campi foto e firma del modello non compaiono ancora nel form (F-034, F-035)

### [x] F-034 Foto sulle registrazioni · S
- Dipende da: F-033, F-012
- Criteri di accettazione:
  - Scatto da fotocamera o galleria, compressione lato client (max ESEMPIO 1600 px), anteprima e rimozione prima di confermare
  - Allegati visibili nel dettaglio della registrazione; avviso "Non fotografare persone"
  - Test: foto allegata solo a una registrazione dello stesso tenant
- Completata il: 2026-09-30 · File: `apps/web/src/pagine/compila/{CampoFoto,ModuloCompilazione,PaginaCompila}.tsx`, `apps/web/src/pagine/compila/modulo-compila.ts` (+ test), `apps/web/src/pagine/registri/PaginaRegistrazione.tsx`, `apps/web/src/i18n/it.ts`, `apps/api/src/registri/foto.test.ts`, `e2e/test/foto.spec.ts`
- Nota: niente foto nei dati demo (si aggiungono dalla demo stessa)

### [x] F-035 Firma elettronica semplice · M
- Dipende da: F-012, F-005
- Criteri di accettazione:
  - Tabella `firma` append-only; `POST /firme` calcola lo SHA-256 del JSON canonico dell'entità e richiede la ri-autenticazione (password/PIN) se la sessione è più vecchia di N minuti
  - Componente UI con conferma e firma grafometrica facoltativa (canvas → PNG)
  - Test: firma su un contenuto poi modificato → la verifica dell'hash fallisce; in UI mai "firma digitale/qualificata"
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0038_firma,0039_firma_rls}.sql`, `packages/db/src/{firme,schema}.ts`, `packages/shared/src/firme.ts` (+ test), `apps/api/src/firme/{servizio,rotte}.ts` (+ test), `apps/web/src/componenti/Firma.tsx` (+ test), `apps/web/src/api/{firme,errori}.ts`, `apps/web/src/i18n/it.ts`, `docs/06`
- Nota: la password si chiede sempre (più severo di "se la sessione è più vecchia di N minuti"); usata nell'interfaccia dalla chiusura delle NC (F-053)

### [x] F-036 QR code dei punti di controllo · M
- Dipende da: F-033
- Criteri di accettazione:
  - PDF di etichette stampabili (A4, più etichette per foglio) con nome del punto e QR con token opaco
  - Scansione in-app (BarcodeDetector con fallback zxing) → apre il form; `GET /qr/:token` rispetta i permessi (404 se non accessibile)
  - Test: un token di un altro tenant non apre nulla
- Completata il: 2026-09-30 · File: `apps/api/src/registri/qr.ts` (+ test), `apps/api/src/{app,main}.ts`, `packages/db/src/punti.ts`, `apps/web/src/pagine/qr/*` (+ test), `apps/web/src/pagine/{PaginaOggi,punti/PaginaPunti}.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `e2e/test/{qr.spec,fixture}.ts`, `docs/06`; dipendenze `pdf-lib` (api), `@zxing/browser` (web)

### [x] F-037 Offline base: coda e sincronizzazione · L
- Dipende da: F-033
- Criteri di accettazione:
  - Registrazioni salvate in IndexedDB quando offline, banner con il contatore; sync automatica alla riconnessione tramite `POST /registrazioni/sync`
  - Idempotenza: un doppio invio non crea duplicati (test); `offline=true` e timestamp del dispositivo conservati
  - Test E2E con rete disattivata → riattivata: la registrazione compare nello storico
- Completata il: 2026-10-06 · File: `packages/shared/src/registrazioni.ts`, `apps/api/src/registri/registrazioni.ts` (+ test `sync.test.ts`), `apps/web/src/offline/coda.ts` (+ test), `apps/web/src/componenti/{BannerCoda,Shell}.tsx`, `apps/web/src/api/registrazioni.ts`, `apps/web/src/pagine/compila/PaginaCompila.tsx`, `apps/web/src/i18n/it.ts`, `e2e/test/offline.spec.ts`, `docs/06`

### [x] F-038 Fornitori (anagrafica semplice) · S
- Dipende da: F-018
- Criteri di accettazione:
  - CRUD fornitori (ragione sociale, P.IVA facoltativa con validazione formale, categorie, contatti, note, attivo)
  - Ricerca per nome; selezionabili nei registri
  - Test di isolamento tenant; audit log
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0045_fornitori,0046_fornitori_rls}.sql`, `packages/db/src/{fornitori,schema}.ts`, `packages/shared/src/{fornitori,registri,registrazioni}.ts` (+ test), `apps/api/src/fornitori/rotte.ts` (+ test), `apps/api/src/registri/registrazioni.ts`, `apps/web/src/pagine/fornitori/PaginaFornitori.tsx` (+ test), `apps/web/src/pagine/compila/{ModuloCompilazione.tsx,modulo-compila.ts}` (+ test), `apps/web/src/api/fornitori.ts`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/fornitori.spec.ts`, `docs/06`

### [x] F-039 Template: temperature frigoriferi e congelatori · S
- Dipende da: F-028
- Criteri di accettazione:
  - Template strutturale (campo temperatura °C, note, foto) senza limiti né frequenze
  - Creazione guidata di più punti di controllo (uno per apparecchio)
  - Test: il template creato non contiene valori limite
- Completata il: 2026-09-30 · File: `packages/shared/src/{registri,punti}.ts`, `packages/db/migrations/0028_punto_valori_esempio.sql`, `packages/db/src/{modelli,punti,schema}.ts`, `apps/api/src/registri/punti.ts` (+ test), `demo/dati.ts`, `e2e/test/demo.spec.ts`, `docs/05`, `docs/06`

### [x] F-040 Template: ricevimento merci · S
- Dipende da: F-028, F-038
- Criteri di accettazione:
  - Template a evento con fornitore, prodotto/lotto, scadenza, temperatura facoltativa, checklist configurabile (imballo, etichetta, DDT…), esito, foto del DDT
  - Esito non conforme → azione (respinto/accettato con riserva/altro, elenco configurabile)
  - Test di compilazione a evento dalla schermata "Oggi"
- Completata il: 2026-09-30 · File: `packages/shared/src/registri.ts` (+ test), `apps/api/src/registri/ricevimento.test.ts`, `apps/api/src/fornitori/fornitori.test.ts`, `demo/dati.ts`, `e2e/test/{fornitori,demo}.spec.ts`

### [x] F-041 Template: pulizie e sanificazioni (piano pulizie) · M
- Dipende da: F-028
- Criteri di accettazione:
  - Voci del piano pulizie per locale (superficie/attrezzatura, prodotto, metodo) collegate a punti di controllo con frequenza configurabile
  - Compilazione rapida multipla ("segna come eseguite" le voci selezionate)
  - Test: ogni voce genera controlli attesi separati
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0047_piano_pulizie,0048_piano_pulizie_rls}.sql`, `packages/db/src/{piano-pulizie,schema}.ts`, `packages/shared/src/piano-pulizie.ts`, `apps/api/src/registri/{piano-pulizie,punti}.ts` (+ test), `apps/web/src/pagine/pulizie/*` (+ test), `apps/web/src/pagine/{PaginaOggi,PaginaAltro}.tsx`, `apps/web/src/api/pulizie.ts`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/{pulizie,demo}.spec.ts`, `docs/06`


### [x] F-155 Modifica delle voci del piano pulizie · S
- Dipende da: F-041
- Criteri di accettazione:
  - Modifica di superficie, locale, prodotto e metodo di una voce (il nome del punto collegato si aggiorna), con audit prima/dopo
  - Test di permesso (config_registri gestione) e ambito di sede
- Completata il: 2026-10-01 · File: `packages/shared/src/piano-pulizie.ts`, `packages/db/src/{piano-pulizie,index}.ts`, `apps/api/src/registri/piano-pulizie.ts` (+ test), `apps/web/src/api/pulizie.ts`, `apps/web/src/pagine/pulizie/PaginaPianoPulizie.tsx` (+ test), `apps/web/src/i18n/it.ts`, `docs/06`

### [x] F-042 Template: controllo infestanti · S
- Dipende da: F-028, F-012
- Criteri di accettazione:
  - Postazioni configurabili per sede con esito (nessuna attività / attività rilevata → NC) e caricamento dei rapportini della ditta
  - Planimetria come allegato immagine
  - Test: l'esito "attività rilevata" è non conforme
- Completata il: 2026-10-01 · File: `packages/shared/src/{registri,infestanti,index}.ts`, `packages/db/migrations/0062_planimetria_infestanti.sql`, `packages/db/src/{sedi,schema,index}.ts`, `apps/api/src/registri/{infestanti,punti}.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/pagine/infestanti/*` (+ test), `apps/web/src/api/infestanti.ts`, `apps/web/src/pagine/PaginaAltro.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `README.md`, `docs/05`, `docs/06`


### [x] F-156 Planimetria infestanti nella compilazione · S
- Dipende da: F-042
- Criteri di accettazione:
  - Nella compilazione di una postazione infestanti è visibile la planimetria della sede (se caricata)
  - Test web
- Completata il: 2026-10-01 · File: `packages/shared/src/registrazioni.ts`, `apps/api/src/registri/registrazioni.ts`, `apps/api/src/registri/infestanti.test.ts`, `apps/web/src/pagine/compila/PaginaCompila.tsx` (+ test), `apps/web/src/i18n/it.ts`, `docs/06`

### [x] F-043 Template: controllo scadenze prodotti · S
- Dipende da: F-028
- Criteri di accettazione:
  - Checklist per area (es. frigo, dispensa) con esito ed elenco dei prodotti eliminati (testo)
  - Esito non conforme apre una NC se configurato
  - Test del template
- Completata il: 2026-10-01 · File: `packages/shared/src/registri.ts` (+ test), `apps/api/src/registri/scadenze.test.ts`, `demo/dati.ts`, `e2e/test/demo.spec.ts`, `README.md`

### [x] F-044 Template: oli di frittura · S
- Dipende da: F-028
- Criteri di accettazione:
  - Campi: friggitrice (attrezzatura), tipo di controllo, valore misurato facoltativo, cambio olio sì/no; soglia vuota di default
  - Senza soglia configurata non c'è valutazione automatica
  - Test del template
- Completata il: 2026-10-01 · File: `packages/shared/src/registri.ts` (+ test), `apps/api/src/registri/olio.test.ts`, `demo/dati.ts`, `e2e/test/demo.spec.ts`, `README.md`

### [x] F-045 Template: cottura e raffreddamento · S
- Dipende da: F-028
- Criteri di accettazione:
  - Processo/prodotto, coppie tempo/temperatura configurabili (inizio/fine), durata calcolata
  - Nessun valore precaricato; valutazione solo sui limiti definiti
  - Test del calcolo della durata e della valutazione
- Completata il: 2026-10-01 · File: `packages/shared/src/{registri,punti}.ts` (+ test), `apps/api/src/registri/registrazioni.ts`, `apps/api/src/registri/cottura.test.ts`, `apps/web/src/pagine/compila/{ModuloCompilazione.tsx,modulo-compila.ts}` (+ test), `apps/web/src/pagine/modelli/{PaginaModelli.tsx,modulo-modello.ts}` (+ test), `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/demo.spec.ts`, `README.md`, `docs/05`, `docs/06`

### [x] F-046 Template: controlli acqua · S
- Dipende da: F-028, F-012
- Criteri di accettazione:
  - Registro con allegato del referto, data del prelievo, laboratorio, parametri configurabili (nessuno precaricato), esito
  - Frequenza configurabile o a evento
  - Test del template
- Completata il: 2026-10-01 · File: `packages/shared/src/registri.ts` (+ test), `apps/api/src/registri/registrazioni.ts`, `apps/api/src/registri/acqua.test.ts`, `apps/web/src/pagine/compila/{CampoAllegato,ModuloCompilazione}.tsx`, `apps/web/src/pagine/compila/modulo-compila.ts`, `apps/web/src/pagine/compila/compila.test.tsx`, `apps/web/src/pagine/registri/{PaginaRegistrazione,Valori}.tsx`, `apps/web/src/pagine/modelli/PaginaModelli.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/demo.spec.ts`, `README.md`, `docs/05`, `docs/06`

### [x] F-047 Attrezzature · S
- Dipende da: F-018, F-036
- Criteri di accettazione:
  - CRUD attrezzature per sede/locale con QR proprio; collegamento facoltativo ai punti di controllo
  - Scheda con storico interventi (vuota finché non c'è F-048)
  - Test di isolamento sede
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0063_attrezzatura,0064_attrezzatura_rls}.sql`, `packages/db/src/{attrezzature,punti,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/{attrezzature,punti,index}.ts`, `apps/api/src/attrezzature/*` (+ test), `apps/api/src/registri/{punti,qr}.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/api/attrezzature.ts`, `apps/web/src/pagine/attrezzature/*` (+ test), `apps/web/src/pagine/qr/PaginaQr.tsx`, `apps/web/src/pagine/PaginaAltro.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `README.md`, `docs/05`, `docs/06`

### [x] F-048 Manutenzioni programmate e interventi · M
- Dipende da: F-047, F-029
- Criteri di accettazione:
  - Piani di manutenzione con frequenza configurabile e prossima data; interventi programmati/straordinari con esito, esecutore, allegati
  - Intervento con esito negativo → apertura NC facoltativa
  - Test: la registrazione di un intervento programmato aggiorna la prossima data; audit log
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0065_manutenzioni,0066_manutenzioni_rls}.sql`, `packages/db/src/{manutenzioni,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/{manutenzioni,attrezzature,index}.ts` (+ test), `apps/api/src/attrezzature/{manutenzioni,rotte}.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/api/attrezzature.ts`, `apps/web/src/pagine/attrezzature/{Manutenzioni,PaginaAttrezzatura}.tsx` (+ test), `apps/web/src/pagine/compila/CampoAllegato.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `README.md`, `docs/05`, `docs/06`


### [x] F-157 Scadenze delle manutenzioni nel cruscotto e notifiche · S
- Dipende da: F-048, F-066
- Criteri di accettazione:
  - Il cruscotto mostra i piani di manutenzione scaduti o in scadenza (finestra configurabile, nessun default normativo)
  - Notifica ai responsabili quando un piano è scaduto, una sola volta per scadenza
  - Test api e web
- Completata il: 2026-10-02 · File: `packages/db/migrations/0067_manutenzione_scadenze.sql`, `packages/db/src/{manutenzioni,schema,index}.ts`, `packages/shared/src/{manutenzioni,documenti,dashboard}.ts`, `apps/api/src/attrezzature/manutenzioni.ts` (+ test), `apps/api/src/documenti/rotte.ts`, `apps/api/src/dashboard/rotte.ts`, `apps/worker/src/{scadenze-manutenzioni,jobs}.ts` (+ test), `apps/web/src/pagine/attrezzature/Manutenzioni.tsx` (+ test), `apps/web/src/pagine/documenti/PaginaDocumenti.tsx` (+ test), `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `docs/05`, `docs/06`

### [x] F-049 Consultazione registri · M
- Dipende da: F-031
- Criteri di accettazione:
  - Storico con filtri (sede, punto, periodo, esito, tardive, offline) e dettaglio con catena delle versioni
  - Paginazione a cursore; vista tabellare su desktop, a schede su mobile
  - Test: l'utente vede solo le sedi del suo ambito
- Completata il: 2026-09-30 · File: `packages/shared/src/registrazioni.ts`, `packages/db/src/registrazioni.ts`, `apps/api/src/registri/registrazioni.ts` (+ test), `apps/web/src/pagine/registri/{PaginaRegistri,PaginaRegistrazione,Valori}.tsx` (+ test), `apps/web/src/pagine/compila/{ModuloCompilazione,PaginaCompila}.tsx`, `apps/web/src/pagine/compila/modulo-compila.ts`, `apps/web/src/pagine/PaginaOggi.tsx`, `apps/web/src/api/{registrazioni,errori}.ts`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/{registri,compila}.spec.ts`, `docs/06`
- Nota: la sede è quella corrente dell'intestazione; il filtro per punto compare a chi legge la configurazione dei registri

---

## MVP-3 — Non conformità, documenti, formazione

### [x] F-050 Gravità NC configurabili · S
- Dipende da: F-017
- Criteri di accettazione:
  - Elenco gravità per tenant (nome, ordine, colore giallo/rosso), nessun elenco imposto (Q-019)
  - Solo `nc:G`; audit log
  - Test di isolamento tenant
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0034_gravita_nc,0035_gravita_nc_rls}.sql`, `packages/db/src/{gravita,schema,punti}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/{nc,punti}.ts`, `apps/api/src/nc/gravita.ts` (+ test), `apps/api/src/registri/punti.ts`, `apps/api/test/scenario.ts`, `apps/web/src/pagine/nc/PaginaGravita.tsx` (+ test), `apps/web/src/pagine/{PaginaAltro,punti/PaginaPunto}.tsx`, `apps/web/src/api/nc.ts`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/gravita.spec.ts`, `docs/05`, `docs/06`

### [x] F-051 Non conformità: apertura manuale e workflow · M
- Dipende da: F-050, F-005
- Criteri di accettazione:
  - NC con codice progressivo `NC-AAAA-NNNN` per tenant (contatore con lock), stati `aperta → in_trattamento → in_verifica → chiusa` (+ `annullata`)
  - Transizioni valide solo secondo la macchina a stati (funzione pura testata); `nc_evento` per ogni passaggio
  - Test di permesso (Dipendente apre ma non chiude), di isolamento, audit log
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0036_non_conformita,0037_non_conformita_rls}.sql`, `packages/db/src/{nc,schema}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/nc.ts` (+ test), `apps/api/src/nc/{servizio,rotte}.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/pagine/nc/{PaginaNc,PaginaNuovaNc,PaginaDettaglioNc,campi,comune}.tsx` (+ test), `apps/web/src/api/{nc,errori}.ts`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/nc.spec.ts`, `docs/05`, `docs/06`
- Nota: la chiusura richiede per ora solo il flag `A`; verifica di efficacia e firma arrivano con F-053

### [x] F-052 NC automatica da registrazione fuori limite · S
- Dipende da: F-051, F-030
- Criteri di accettazione:
  - Registrazione fuori limite su un punto con `apre_nc_auto=true` → NC `automatica` nella stessa transazione, collegata alla registrazione, con l'azione immediata
  - Nessuna NC se il flag è falso o se il punto non è configurato
  - Test di entrambi i casi e dell'idempotenza (un sync ripetuto non duplica la NC)
- Completata il: 2026-09-30 · File: `packages/shared/src/{punti,registrazioni}.ts` (+ test), `apps/api/src/registri/registrazioni.ts`, `apps/api/src/nc/nc.test.ts`, `apps/web/src/pagine/compila/PaginaCompila.tsx` (+ test), `apps/web/src/pagine/registri/PaginaRegistrazione.tsx` (+ test), `apps/web/src/i18n/it.ts`, `e2e/{server,ambiente,playwright.config}.ts`, `e2e/test/{nc-automatica.spec,fixture}.ts`, `README.md`, `docs/06`
- Nota: una correzione (F-031) che porta fuori limite non apre una NC (vedi F-138)

### [x] F-138 NC automatica anche dalle correzioni · S
- Dipende da: F-052, F-031
- Criteri di accettazione:
  - Una correzione che rende fuori limite una registrazione nei limiti apre la NC automatica (se il punto lo prevede e la catena non ne ha già una); da definire con il consulente se una correzione che rientra nei limiti debba proporre l'annullamento della NC (Q-019)
  - Test: correzione fuori limite ⇒ una sola NC per catena
- Completata il: 2026-10-02 · File: `apps/api/src/registri/registrazioni.ts`, `apps/api/src/registri/correzioni-nc.test.ts`, `DOMANDE_CONSULENTE.md` (Q-019), `docs/06`
- Nota: l'eventuale annullamento della NC quando la correzione rientra nei limiti resta da decidere con il consulente (Q-019): oggi la NC resta aperta

### [x] F-053 Azione correttiva, verifica efficacia, chiusura con firma · M
- Dipende da: F-051, F-035
- Criteri di accettazione:
  - Campi causa, azione correttiva, responsabile, scadenza dell'azione; verifica efficace/non efficace
  - Chiusura solo con verifica "efficace" + firma di chi ha il flag `A`; "non efficace" riporta a `in_trattamento`
  - Pagina W-05 su mobile; test della regola di chiusura
- Completata il: 2026-09-30 · File: `packages/shared/src/nc.ts`, `apps/api/src/nc/{rotte,servizio}.ts` (+ test), `apps/web/src/pagine/nc/PaginaDettaglioNc.tsx` (+ test), `apps/web/src/api/{nc,errori}.ts`, `apps/web/src/i18n/it.ts`, `e2e/test/nc.spec.ts`, `docs/06`

### [x] F-054 Allegati e storico NC · S
- Dipende da: F-051, F-012
- Criteri di accettazione:
  - Foto e file allegabili in ogni stato (non dopo la chiusura), commenti
  - Storico cronologico leggibile da `nc_evento`
  - Elenco NC con filtri (stato, gravità, sede, periodo); test di isolamento sede
- Completata il: 2026-09-30 · File: `packages/shared/src/nc.ts`, `packages/db/src/nc.ts`, `apps/api/src/nc/rotte.ts` (+ `allegati.test.ts`), `apps/web/src/pagine/nc/{PaginaNc,PaginaDettaglioNc}.tsx` (+ test), `apps/web/src/api/nc.ts`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/nc.spec.ts`, `docs/06`

### [x] F-055 Archivio documenti · M
- Dipende da: F-012
- Criteri di accettazione:
  - Categorie configurabili (con preavviso di scadenza e flag di approvazione) e documenti aziendali o per sede
  - Ricerca per titolo, filtri per categoria/sede/scadenza; download con audit
  - Test di isolamento tenant e sede
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0042_documenti,0043_documenti_rls}.sql`, `packages/db/src/{documenti,schema}.ts`, `packages/shared/src/documenti.ts` (+ test), `apps/api/src/documenti/rotte.ts` (+ test), `apps/web/src/pagine/documenti/*` (+ test), `apps/web/src/api/documenti.ts`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/documenti.spec.ts`, `docs/06`
- Nota: stato della scadenza (valido / in scadenza / scaduto) già calcolato qui; F-057 aggiunge `GET /scadenze` unificato

### [x] F-056 Versionamento documenti · S
- Dipende da: F-055
- Criteri di accettazione:
  - Nuova versione sullo stesso documento; versioni precedenti consultabili e scaricabili, mai eliminate
  - Numero di versione progressivo, autore, data, note
  - Test: la versione corrente cambia solo all'approvazione se la categoria la richiede
- Completata il: 2026-09-30 · File: `packages/shared/src/documenti.ts`, `apps/api/src/documenti/rotte.ts` (+ test), `apps/web/src/pagine/documenti/{NuovaVersione,PaginaDocumento}.tsx` (+ test), `apps/web/src/api/documenti.ts`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/documenti.spec.ts`, `docs/06`

### [x] F-057 Scadenze documenti · S
- Dipende da: F-055
- Criteri di accettazione:
  - Data di scadenza facoltativa; stato calcolato valido / in scadenza (entro il preavviso) / scaduto
  - `GET /scadenze` unificato (documenti; gli altri tipi si aggiungono in F-059 e F-048)
  - Test del calcolo dello stato ai bordi (giorno stesso, preavviso esatto)
- Completata il: 2026-09-30 · File: `packages/shared/src/documenti.ts` (+ test), `apps/api/src/documenti/rotte.ts` (+ test), `apps/web/src/pagine/documenti/PaginaDocumenti.tsx` (+ test), `apps/web/src/api/documenti.ts`, `apps/web/src/i18n/it.ts`, `e2e/test/documenti.spec.ts`, `docs/06`

### [x] F-058 Approvazione documenti con firma · S
- Dipende da: F-056, F-035
- Criteri di accettazione:
  - Versione in `bozza` → approvata/rifiutata con firma elettronica semplice da chi ha `documenti:A`
  - Rifiuto con nota obbligatoria
  - Test di permesso e audit log
- Completata il: 2026-09-30 · File: `packages/db/migrations/0044_firma_rifiuta.sql`, `packages/db/src/{documenti,schema}.ts`, `packages/shared/src/{documenti,firme}.ts`, `apps/api/src/documenti/rotte.ts` (+ test), `apps/api/src/firme/{servizio,rotte}.ts`, `apps/web/src/pagine/documenti/{Approvazione,PaginaDocumento}.tsx` (+ test), `apps/web/src/api/{documenti,firme}.ts`, `apps/web/src/componenti/Firma.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/approvazione.spec.ts`, `docs/06`

### [x] F-059 Formazione del personale · S
- Dipende da: F-019, F-012
- Criteri di accettazione:
  - Attestati per addetto (tipo, ente, data di rilascio, **scadenza inserita a mano**, file); nessuna validità calcolata (Q-015)
  - Scadenze incluse in `GET /scadenze`
  - Il Dipendente vede solo i propri attestati (test); audit log
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0068_formazione,0069_formazione_rls}.sql`, `packages/db/src/{formazione,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/{formazione,documenti,index}.ts`, `apps/api/src/formazione/*` (+ test), `apps/api/src/{documenti,dashboard}/rotte.ts`, `apps/api/src/app.ts`, `apps/web/src/api/formazione.ts`, `apps/web/src/pagine/formazione/*` (+ test), `apps/web/src/pagine/documenti/PaginaDocumenti.tsx`, `apps/web/src/pagine/compila/CampoAllegato.tsx`, `apps/web/src/pagine/PaginaAltro.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `README.md`, `docs/05`, `docs/06`

---

## MVP-4 — Piano HACCP


### [x] F-158 Download degli attestati solo per chi vede l'addetto · S
- Dipende da: F-059
- Criteri di accettazione:
  - Il download del file di un attestato è consentito solo a chi vede l'attestato (Dipendente: solo i propri)
  - Test api
- Completata il: 2026-10-02 · File: `packages/db/src/{formazione,index}.ts`, `apps/api/src/formazione/rotte.ts` (+ test), `apps/api/src/file/rotte.ts`, `docs/06`

### [x] F-060 Piano HACCP: struttura a sezioni e descrizione attività · M
- Dipende da: F-018, F-005
- Criteri di accettazione:
  - Piano aziendale o per sede con versione in `bozza`; sezioni configurabili (titolo, contenuto markdown sanitizzato, ordine)
  - Modello di sezioni di partenza **senza contenuti normativi**; ogni sezione è modificabile/eliminabile
  - Modificabile solo in `bozza` (test); audit log
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0070_piano_haccp,0071_piano_haccp_rls}.sql`, `packages/db/src/{piano-haccp,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/{piano-haccp,index}.ts` (+ test), `apps/api/src/piano/rotte.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/api/piano.ts`, `apps/web/src/componenti/Markdown.tsx`, `apps/web/src/pagine/piano/*` (+ test), `apps/web/src/pagine/PaginaAltro.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `README.md`, `docs/05`, `docs/06`

### [x] F-061 Fasi di processo e diagramma · M
- Dipende da: F-060, F-012
- Criteri di accettazione:
  - Elenco ordinato di fasi con predecessori (diagramma testuale) e visualizzazione a lista/frecce su mobile
  - Upload del diagramma come immagine/PDF
  - Test di ordinamento e di validazione dei predecessori (niente cicli)
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0074_fasi_processo,0075_fasi_processo_rls}.sql`, `packages/db/src/{piano-haccp,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/piano-haccp.ts` (+ test), `apps/api/src/piano/{fasi,rotte,riferimenti}.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/api/piano.ts`, `apps/web/src/pagine/piano/{Fasi,PaginaPiano}.tsx` (+ test), `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `docs/05`, `docs/06`

### [x] F-062 Analisi dei pericoli con matrice configurabile · M
- Dipende da: F-061
- Criteri di accettazione:
  - Matrice rischio per tenant (assi e soglie definiti dal consulente); pericoli per fase con categoria, descrizione, valutazione, significativo sì/no, misure di controllo
  - Il sistema **non** classifica automaticamente CCP/CP (Q-003); la valutazione mostra solo il valore della matrice
  - Test del calcolo della matrice con configurazioni diverse
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0076_pericoli,0077_pericoli_rls}.sql`, `packages/db/src/{piano-haccp,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/{pericoli,piano-haccp,index}.ts` (+ test), `apps/api/src/piano/{pericoli,rotte}.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/api/piano.ts`, `apps/web/src/pagine/piano/{Pericoli,PaginaMatrice,PaginaPiano,matrice}.tsx/.ts` (+ test), `apps/web/src/pagine/PaginaAltro.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `README.md`, `docs/05`, `docs/06`
- Nota: modifica in linea dei pericoli con F-160


### [x] F-160 Modifica dei pericoli nell'interfaccia del piano · S
- Dipende da: F-062
- Criteri di accettazione:
  - Nella bozza un pericolo si modifica in linea (fase, categoria, descrizione, valutazione, significativo, misure)
  - Test web
- Completata il: 2026-10-02 · File: `apps/web/src/pagine/piano/Pericoli.tsx`, `apps/web/src/pagine/piano/piano.test.tsx`, `apps/web/src/api/piano.ts`, `apps/web/src/i18n/it.ts`

### [x] F-063 CCP/CP: limiti, monitoraggio, azioni, verifiche · M
- Dipende da: F-062, F-028
- Criteri di accettazione:
  - Punti critici con tipo CCP/CP/altro scelto dal consulente, codice stabile, limiti critici, monitoraggio, azioni correttive, verifiche, responsabile
  - Collegamento ai punti di controllo operativi tramite codice e vista "collegato a N punti di controllo"
  - Test: il collegamento sopravvive a una nuova versione del piano
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0078_punti_critici,0079_punti_critici_rls}.sql`, `packages/db/src/{piano-haccp,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/{pericoli,piano-haccp}.ts`, `apps/api/src/piano/{punti-critici,rotte,riferimenti}.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/api/piano.ts`, `apps/web/src/pagine/piano/{PuntiCritici,PaginaPiano}.tsx` (+ test), `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `docs/05`, `docs/06`

### [x] F-064 Revisioni del piano con approvazione · L
- Dipende da: F-063, F-035
- Criteri di accettazione:
  - Nuova revisione = copia profonda della versione approvata; workflow bozza → in approvazione → approvata/rifiutata; la precedente diventa `superata`
  - All'approvazione: snapshot jsonb immutabile + hash + firma di chi ha `piano:A`
  - Confronto tra due versioni (sezioni/fasi/pericoli/CCP aggiunti, modificati, rimossi)
  - Test: una versione approvata non è modificabile; audit log di ogni transizione
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0080_piano_revisioni,0081_piano_snapshot_immutabile}.sql`, `packages/db/src/{piano-haccp,schema,index}.ts`, `packages/shared/src/{revisioni-piano,piano-haccp,firme,index}.ts` (+ test), `apps/api/src/piano/{revisioni,snapshot,rotte}.ts` (+ test), `apps/api/src/firme/servizio.ts`, `apps/api/src/app.ts`, `apps/web/src/api/piano.ts`, `apps/web/src/pagine/piano/{Revisioni,PaginaPiano}.tsx` (+ test), `apps/web/src/i18n/it.ts`, `README.md`, `docs/05`, `docs/06`

### [x] F-065 Riferimenti normativi: catalogo e associazioni · S
- Dipende da: F-060
- Criteri di accettazione:
  - Catalogo per tenant, **vuoto di default** (Q-001): titolo, estremi, articolo, URL, note
  - Associazione a sezioni, fasi, CCP/CP e modelli di registro; mostrati negli export del piano
  - Test di isolamento tenant
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0072_riferimenti,0073_riferimenti_rls}.sql`, `packages/db/src/{riferimenti,piano-haccp,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/{riferimenti,piano-haccp,index}.ts`, `apps/api/src/piano/{riferimenti,rotte}.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/api/riferimenti.ts`, `apps/web/src/pagine/piano/{PaginaRiferimenti,PaginaPiano}.tsx` (+ test), `apps/web/src/pagine/PaginaAltro.tsx`, `apps/web/src/router.tsx`, `apps/web/src/i18n/it.ts`, `docs/05`, `docs/06`
- Nota: fasi e CCP/CP si collegano con F-061/F-063 (oggi 422 `TIPO_NON_DISPONIBILE`); i riferimenti negli export arrivano con F-078; il collegamento ai modelli di registro è nell'api, l'interfaccia nell'editor dei modelli è in F-159

---

## MVP-5 — Notifiche e dashboard


### [x] F-159 Riferimenti normativi nell'editor dei modelli di registro · S
- Dipende da: F-065, F-027
- Criteri di accettazione:
  - Nell'editor dei modelli si scelgono i riferimenti del catalogo collegati al modello (api F-065)
  - Test web
- Completata il: 2026-10-02 · File: `apps/web/src/pagine/modelli/PaginaModelli.tsx` (+ test), `apps/web/src/api/riferimenti.ts`, `apps/web/src/i18n/it.ts`

### [x] F-066 Centro notifiche in-app · M
- Dipende da: F-004, F-006, F-008
- Criteri di accettazione:
  - Tabella `notifica` con dedup (utente, chiave); badge con contatore, lista, segna come letta/tutte lette, link profondo
  - Outbox + job `notifiche.smista` che risolve i destinatari rispettando permessi e ambito sede
  - Test: nessuna notifica a un utente senza accesso alla sede; niente duplicati
- Completata il: 2026-09-30 · File: `packages/db/migrations/{0049_notifiche,0050_notifiche_rls}.sql`, `packages/db/src/{notifiche,schema}.ts`, `packages/shared/src/notifiche.ts`, `apps/api/src/notifiche/rotte.ts` (+ test), `apps/api/src/{registri/registrazioni,nc/servizio,nc/rotte}.ts`, `apps/worker/src/notifiche.ts` (+ test), `apps/web/src/componenti/{Campanella,Shell}.tsx`, `apps/web/src/pagine/notifiche/*` (+ test), `apps/web/src/api/notifiche.ts`, `e2e/test/{notifiche.spec,fixture}.ts`, `docs/06`, `docs/09`

### [x] F-067 Regole di notifica configurabili · M
- Dipende da: F-066
- Criteri di accettazione:
  - `regola_notifica` per evento/sede: destinatari (ruoli/utenti), canali, anticipo in giorni/minuti; default marcati ESEMPIO
  - UI in impostazioni; solo `notifiche:G`
  - Test di risoluzione delle regole (regola di sede prevale su quella aziendale)
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0084_regole_notifica,0085_regole_notifica_rls}.sql`, `packages/db/src/{notifiche,schema}.ts`, `packages/shared/src/notifiche.ts`, `apps/api/src/notifiche/regole.ts` (+ test), `apps/worker/src/{notifiche,scadenze-manutenzioni}.ts` (+ test), `apps/web/src/pagine/notifiche/PaginaRegole.tsx` (+ test), `apps/web/src/api/regole-notifica.ts`, `docs/05`, `docs/06`. Il canale email si salva già nella regola ma l'invio arriva con F-071

### [x] F-068 Alert controlli non effettuati · S
- Dipende da: F-067, F-029
- Criteri di accettazione:
  - Evento `controllo.mancato` quando un controllo atteso diventa mancato; opzionale `controllo.in_scadenza`
  - Nessun alert per punti non configurati
  - Test end-to-end del job → notifica
- Completata il: 2026-10-02 · File: `packages/db/src/pianificazione.ts` (+ test), `packages/shared/src/notifiche.ts`, `apps/worker/src/{pianificazione,jobs}.ts` (+ test), `apps/web/src/i18n/it.ts`, `docs/09`. `controllo.in_scadenza` spostato in F-161

### [x] F-161 Avviso controllo in scadenza · S
- Dipende da: F-068
- Criteri di accettazione:
  - Evento `controllo.in_scadenza` (spento di default) con anticipo dalla regola di notifica, una sola volta per finestra (flag sul controllo atteso)
  - Destinatari predefiniti d'esempio: dipendenti della sede; nessun avviso per punti non configurati
  - Test del job con anticipo e senza regola
- Completata il: 2026-10-02 · File: `packages/db/migrations/0086_controllo_in_scadenza.sql`, `packages/db/src/{pianificazione,schema}.ts`, `packages/shared/src/notifiche.ts`, `apps/worker/src/pianificazione.ts` (+ test), `apps/web/src/pagine/notifiche/PaginaRegole.tsx` (+ test), `docs/05`, `docs/09`

### [x] F-069 Alert valori fuori limite · S
- Dipende da: F-067, F-030
- Criteri di accettazione:
  - Evento `valore.fuori_limite` subito dopo il commit della registrazione (anche da sync offline)
  - Contenuto: punto, valore, limite, link alla registrazione/NC
  - Test: una registrazione conforme non genera alert
- Completata il: 2026-10-02 · File: `apps/api/src/{app,main}.ts`, `apps/api/src/registri/registrazioni.ts`, `apps/api/src/notifiche/notifiche.test.ts`, `apps/api/test/app-test.ts`, `packages/shared/src/notifiche.ts`, `apps/worker/src/notifiche.ts`, `docs/09`

### [x] F-070 Alert scadenze (documenti, formazione, manutenzioni) · S
- Dipende da: F-067, F-057, F-059, F-048
- Criteri di accettazione:
  - Job giornaliero che emette `*.in_scadenza` / `*.scaduto` secondo gli anticipi configurati
  - Dedup per soglia (una notifica per soglia, non una al giorno)
  - Test con date simulate
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0087_scadenze_avvisate,0088_scadenze_avvisate_rls}.sql`, `packages/db/src/{scadenze,notifiche,manutenzioni,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/notifiche.ts`, `apps/worker/src/{scadenze,jobs}.ts` (+ test, sostituisce `scadenze-manutenzioni`), `apps/web/src/pagine/notifiche/PaginaRegole.tsx` (+ test), `apps/web/src/i18n/it.ts`, `docs/05`, `docs/09`

### [x] F-071 Notifiche email, digest e preferenze · M
- Dipende da: F-067, F-009
- Criteri di accettazione:
  - Email immediate per gli eventi configurati, digest giornaliero (un solo digest per il consulente multi-cliente)
  - Preferenze per utente (evento × canale, orario del digest), link di disiscrizione dal digest
  - Test: il contenuto dell'email non include dati oltre titolo e link; retry con backoff
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0089_notifiche_email,0090_notifiche_email_rls}.sql`, `packages/db/src/{notifiche,schema,index}.ts` (+ `notifiche-email.test.ts`), `packages/shared/src/{notifiche,email,pianificazione}.ts`, `apps/worker/src/{notifiche-email,jobs}.ts` (+ test), `apps/worker/src/email/modelli.ts`, `apps/api/src/notifiche/preferenze.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/pagine/notifiche/{PreferenzeNotifiche,PaginaDisiscrizioneDigest}.tsx` (+ test), `apps/web/src/pagine/PaginaProfilo.tsx`, `apps/web/src/{router,accesso}.ts*`, `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `docs/05`, `docs/06`, `docs/09`

### [x] F-072 Dashboard responsabile/admin · M
- Dipende da: F-032, F-051, F-057
- Criteri di accettazione:
  - Riquadri W-03: eseguiti/attesi, mancati, NC aperte (per gravità), fuori limite, in scadenza, configurazione incompleta — per sede e periodo
  - Ogni riquadro porta alla lista filtrata
  - Test delle query di aggregazione con isolamento tenant/sede; caricamento < 1 s sui dati del seed
- Completata il: 2026-09-30 · File: `packages/db/src/dashboard.ts`, `packages/shared/src/dashboard.ts`, `apps/api/src/dashboard/rotte.ts` (+ test), `apps/api/src/documenti/rotte.ts`, `apps/web/src/pagine/{PaginaDashboard,PaginaInizioAzienda,PaginaOggi}.tsx` (+ test), `apps/web/src/api/dashboard.ts`, `apps/web/src/router.tsx`, `apps/web/src/pagine/registri/PaginaRegistri.tsx`, `apps/web/src/i18n/it.ts`, `e2e/test/dashboard.spec.ts`, `docs/06`
- Nota: indice di completamento e andamento sono F-073/F-074

### [x] F-073 Indice di completamento dei controlli · S
- Dipende da: F-072
- Criteri di accettazione:
  - Indice = controlli eseguiti in finestra / controlli attesi, per periodo e sede (definizione in una funzione pura testata; Q-025)
  - Etichetta "Indice di completamento" (mai "conformità") e nota esplicativa in pagina
  - Test sui casi limite (zero attesi, tardivi conteggiati a parte)
- Completata il: 2026-09-30 · File: `packages/shared/src/dashboard.ts` (`indiceCompletamento`), `packages/db/src/dashboard.ts`, `apps/api/src/dashboard/rotte.ts`, `apps/web/src/pagine/dashboard/PaginaDashboard.tsx`, `apps/web/src/i18n/it.ts`, `e2e/test/dashboard.spec.ts`

### [x] F-074 Andamento storico · M
- Dipende da: F-073
- Criteri di accettazione:
  - Grafici per giorno/settimana/mese: indice di completamento, NC aperte/chiuse, fuori limite
  - Grafici accessibili (tabella alternativa, non solo colore)
  - Test dell'endpoint delle serie
- Completata il: 2026-10-02 · File: `packages/shared/src/dashboard.ts` (+ test), `packages/db/src/{dashboard,index}.ts`, `apps/api/src/dashboard/{rotte,dashboard.test}.ts`, `apps/web/src/pagine/{Andamento,PaginaDashboard}.tsx`, `apps/web/src/pagine/dashboard.test.tsx`, `apps/web/src/api/dashboard.ts`, `apps/web/src/i18n/it.ts`, `docs/06`

### [x] F-075 Vista multi-sede e semaforo clienti · S
- Dipende da: F-072, F-023
- Criteri di accettazione:
  - Dashboard aggregata per Admin multi-sede (una riga per sede)
  - "I miei clienti" del consulente con mancati, NC aperte e scadenze per azienda
  - Test: aggregati calcolati solo su tenant/sedi accessibili
- Completata il: 2026-10-02 · File: `packages/shared/src/{dashboard,persone}.ts`, `packages/db/src/clienti.ts`, `apps/api/src/dashboard/{rotte,dashboard.test}.ts`, `apps/api/src/consulente/clienti.test.ts`, `apps/web/src/pagine/{TutteLeSedi,PaginaDashboard}.tsx`, `apps/web/src/pagine/clienti/PaginaClienti.tsx` (+ test), `apps/web/src/pagine/dashboard.test.tsx`, `apps/web/src/api/dashboard.ts`, `apps/web/src/i18n/it.ts`, `docs/06`

---

## MVP-6 — Export, audit, GDPR

### [x] F-076 Infrastruttura export PDF · M
- Dipende da: F-008, F-012
- Criteri di accettazione:
  - Worker con Chromium (Playwright) che genera PDF da template HTML (`packages/pdf-templates`), logo aziendale, intestazione, numerazione pagine
  - Piè di pagina con data/ora di generazione, hash SHA-256 e disclaimer provvisorio (Q-022, testo in un unico file di configurazione)
  - `export_job` con stato e link a scadenza; test di generazione di un PDF di prova; export nell'audit log
- Completata il: 2026-10-02 · File: `packages/pdf-templates/*` (+ test), `packages/db/migrations/{0091_export_job,0092_export_job_rls}.sql`, `packages/db/src/{export,schema,index}.ts`, `packages/shared/src/export.ts`, `apps/worker/src/{export,pdf,storage,config,jobs}.ts` (+ test), `apps/api/src/export/rotte.ts` (+ test), `apps/api/src/{app,main}.ts`, `apps/api/test/app-test.ts`, `apps/web/src/pagine/export/*` (+ test), `apps/web/src/api/export.ts`, `apps/web/src/{router,i18n/it}.ts*`, `apps/web/src/pagine/PaginaAltro.tsx`, `README.md`, `docs/05`, `docs/06`. Pulizia dei PDF scaduti in F-162

### [x] F-162 Pulizia delle esportazioni scadute · S
- Dipende da: F-076
- Criteri di accettazione:
  - Job del worker che elimina dallo storage e dalla tabella `file` i PDF delle esportazioni scadute (la richiesta resta, senza file)
  - Le richieste rimaste `in_coda`/`in_corso` troppo a lungo passano in `errore`
  - Test del job e dell'isolamento tenant
- Completata il: 2026-10-02 · File: `packages/db/src/{export,index}.ts`, `apps/worker/src/{pulizia-export,jobs}.ts` (+ test), `docs/05`

### [x] F-077 Export PDF registri per periodo · M
- Dipende da: F-076, F-049
- Criteri di accettazione:
  - PDF per sede e intervallo, raggruppato per registro/punto, con esito, autore, orari, versioni corrette e flag tardivo/offline
  - Dati limitati all'ambito dell'utente
  - Test su un periodo con correzioni (la correzione è mostrata insieme all'originale)
- Completata il: 2026-10-02 · File: `packages/pdf-templates/src/{documento,registri,index}.ts` (+ test), `packages/shared/src/export.ts`, `packages/db/src/{registrazioni,index}.ts`, `apps/worker/src/{export,export-registri}.ts` (+ test), `apps/api/src/export/rotte.ts` (+ test), `apps/web/src/pagine/registri/{EsportaRegistri,PaginaRegistri}.tsx` (+ test), `apps/web/src/pagine/export/PaginaEsportazioni.tsx`, `apps/web/src/i18n/it.ts`, `docs/06`

### [x] F-078 Export PDF piano HACCP · M
- Dipende da: F-076, F-064
- Criteri di accettazione:
  - PDF di una versione (bozza con filigrana "BOZZA", approvata con dati della firma e hash dello snapshot)
  - Sezioni, fasi, analisi pericoli, CCP/CP, riferimenti normativi, storico revisioni
  - Test: il PDF di una versione approvata è riproducibile (stesso hash dei contenuti)
- Completata il: 2026-10-02 · File: `packages/pdf-templates/src/{piano,index}.ts` (+ test), `packages/db/src/{piano-snapshot,index}.ts` (snapshot spostato dall'api), `packages/shared/src/export.ts`, `apps/worker/src/{export,export-piano}.ts` (+ test), `apps/api/src/export/rotte.ts` (+ test), `apps/api/src/{piano/revisioni,firme/servizio}.ts`, `apps/web/src/pagine/piano/{EsportaPiano,PaginaPiano}.tsx` (+ test), `apps/web/src/pagine/export/PaginaEsportazioni.tsx`, `apps/web/src/i18n/it.ts`, `docs/06`

### [x] F-079 Export NC e pacchetto ispezione · M
- Dipende da: F-077, F-054
- Criteri di accettazione:
  - PDF delle NC di un periodo con storico e allegati elencati
  - Pacchetto ispezione ZIP: piano in vigore, registri, NC, elenco documenti validi (+ file), manifest con hash di ogni file
  - Test del contenuto dello ZIP; accessibile all'Auditor se concesso
- Completata il: 2026-10-02 · File: `packages/pdf-templates/src/{nc,documenti,index}.ts`, `packages/shared/src/export.ts`, `packages/db/src/nc.ts`, `apps/worker/src/{export,export-nc,export-pacchetto}.ts` (+ test), `apps/worker/package.json` (fflate), `apps/api/src/export/rotte.ts` (+ test), `apps/web/src/pagine/export/PaginaEsportazioni.tsx` (+ test), `apps/web/src/i18n/it.ts`, `README.md`, `docs/06`

### [x] F-080 Export completo dei dati dell'azienda · M
- Dipende da: F-076, F-055
- Criteri di accettazione:
  - ZIP con JSON/CSV di tutte le tabelle del tenant + file + PDF principali; solo Amministratore
  - Export dei dati personali di un singolo utente (JSON)
  - Test: l'export non contiene righe di altri tenant né segreti (hash password/PIN, token)
- Completata il: 2026-10-02 · File: `packages/db/migrations/0093_dati_personali.sql`, `packages/db/src/{export-completo,accessi,index}.ts`, `packages/shared/src/export.ts`, `apps/worker/src/{export,export-completo}.ts` (+ test), `apps/api/src/export/rotte.ts` (+ test), `apps/api/src/persone/dati-personali.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/pagine/export/PaginaEsportazioni.tsx` (+ test), `apps/web/src/pagine/PaginaProfilo.tsx`, `apps/web/src/i18n/it.ts`, `docs/06`

### [x] F-081 Consultazione audit log · S
- Dipende da: F-005, F-021
- Criteri di accettazione:
  - Pagina con filtri (utente, entità, azione, periodo), dettaglio prima/dopo, export CSV
  - `GET /audit/verifica` + job settimanale di verifica della catena con alert all'operatore piattaforma
  - Test di permesso (solo `audit:L`) e di isolamento
- Completata il: 2026-10-02 · File: `packages/db/src/{audit,index}.ts`, `packages/shared/src/audit-log.ts`, `apps/api/src/audit/rotte.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/pagine/audit/PaginaAudit.tsx` (+ test), `apps/web/src/api/audit.ts`, `apps/web/src/{router,i18n/it}.ts*`, `apps/web/src/pagine/PaginaAltro.tsx`, `docs/06`. Job settimanale di verifica già presente (F-123/F-128)

### [x] F-124 Consultazione degli eventi di accesso · S
- Dipende da: F-121, F-010
- Criteri di accettazione:
  - "I miei accessi": ogni utente vede i propri ultimi login/logout (data, IP, dispositivo dal user agent) tramite una funzione `SECURITY DEFINER` filtrata sull'utente della sessione (`app_user` non legge `audit_accessi`)
  - Consultazione completa (con i login falliti e le email tentate) riservata all'operatore piattaforma, fuori dalle rotte dei tenant
  - Test: un utente non vede gli eventi di altri né i tentativi falliti
- Completata il: 2026-10-02 · File: `packages/db/migrations/0094_accessi_operatore.sql`, `packages/db/src/{accessi,index}.ts` (+ `accessi-propri.test.ts`), `packages/shared/src/user-agent.ts` (+ test), `apps/api/src/persone/dati-personali.ts` (+ test), `apps/api/src/ops/accessi.ts`, `apps/api/package.json`, `apps/web/src/pagine/notifiche/MieiAccessi.tsx`, `apps/web/src/pagine/PaginaProfilo.tsx`, `apps/web/src/i18n/it.ts`, `docs/06`

### [x] F-082 Hardening sicurezza · S
- Dipende da: F-010
- Criteri di accettazione:
  - Rate limit su login/reset/PIN, lockout, header (CSP, HSTS, frame-ancestors, Permissions-Policy), anti-CSRF verificato su tutte le mutazioni
  - Lista locale di password compromesse
  - Test automatici su header, CSRF e rate limit
- Completata il: 2026-10-06 · File: `packages/shared/src/{password-comuni,auth,index}.ts` (+ test), `apps/api/src/{sicurezza,app,config,main}.ts` (+ test `sicurezza.test.ts`, `config.test.ts`), `apps/api/test/app-test.ts`, `apps/web/src/sicurezza-web.ts` (+ test), `apps/web/vite.config.ts`, `demo/ambiente.ts`, `e2e/server.ts`, `apps/worker/src/worker.test.ts`, `.env.example`, `docs/06`, `docs/10`

### [x] F-083 Pagine informative e privacy (segnaposto) · S
- Dipende da: F-006
- Criteri di accettazione:
  - Pagine `/privacy` e `/termini` con testi segnaposto chiaramente marcati "DA VALIDARE CON UN LEGALE"; banner solo per i cookie tecnici
  - Link dal footer e dall'onboarding; elenco dei sub-responsabili configurabile
  - Test: nessun testo contiene "certificato HACCP" o "conformità garantita" (controllo automatico sulle stringhe i18n)
- Completata il: 2026-10-06 · File: `packages/shared/src/{legale,index}.ts`, `apps/api/src/{app,config,main}.ts` (+ test `app.test.ts`, `config.test.ts`), `apps/web/src/pagine/legale/{comune,PaginaPrivacy,PaginaTermini}.tsx` (+ test), `apps/web/src/componenti/{BannerCookie,Shell}.tsx`, `apps/web/src/pagine/{accesso/PaginaRegistrati,azienda/PaginaCreaAzienda}.tsx`, `apps/web/src/{accesso,router}.ts*`, `apps/web/src/i18n/{it,it.test}.ts`, `e2e/test/{legale.spec,fixture}.ts`, `.env.example`, `docs/06`

### [!] F-084 Gestione utente cessato e pseudonimizzazione · M
- **Percorso 6:** assegnata alla corsia A, si sblocca con ricerca documentata (stato in `docs/backlog/corsia-a.md`, §8 ter del piano).
- Dipende da: F-020, F-019
- Bloccata da: Q-024 (e Q-005)
- Criteri di accettazione:
  - Disattivazione dell'utente/addetto con revoca immediata degli accessi
  - Pseudonimizzazione dell'anagrafica senza alterare registri, firme e audit log
  - Test di integrità della catena audit dopo la pseudonimizzazione
- Completata il: — · File: —

---

## MVP-7 — Qualità trasversale e rilascio

### [x] F-085 Suite di isolamento tenant e sede · M
- Dipende da: F-079, F-081
- Criteri di accettazione:
  - Test che enumera dallo schema **tutte** le tabelle con `tenant_id` e fallisce se mancano RLS/FORCE/policy o i GRANT sono troppo ampi
  - Test parametrico su tutti gli endpoint `/t/:t/...`: con due tenant e due sedi, nessuna risposta contiene dati fuori ambito (404 atteso)
  - Test del worker: i job di un tenant non leggono dati di altri
- Completata il: 2026-10-06 · File: `packages/db/src/isolamento.test.ts`, `apps/api/src/tenant/isolamento.test.ts`, `apps/worker/src/worker.test.ts`, `docs/05`, `CLAUDE.md`

### [x] F-086 Seed demo "Trattoria da Esempio" · M
- Dipende da: F-064, F-048, F-053, F-059
- Criteri di accettazione:
  - Comando `pnpm db:seed:demo` che crea l'azienda di `docs/03` (1 sede, 4 locali, 5 addetti, consulente, punti di controllo, piano approvato, 30 giorni di registrazioni con qualche fuori limite, NC aperte/chiuse, documenti in scadenza)
  - Tutti i valori HACCP marcati `// ESEMPIO – da definire dal consulente HACCP` e visibili come "ESEMPIO" in UI
  - Idempotente e mai eseguibile in produzione (guardia su `NODE_ENV`)
- Completata il: 2026-10-06 · File: `demo/{dati,seed-dev}.ts`, `demo/package.json`, `package.json`, `e2e/test/{demo,nc-automatica}.spec.ts`, `CLAUDE.md`, `README.md`, `.gitignore`

### [x] F-087 Test E2E dei flussi principali · M
- Dipende da: F-086, F-037, F-169
- Criteri di accettazione:
  - UF-03 compilazione da QR su mobile; UF-03 fuori limite → NC → UF-04 chiusura con firma
  - UF-05 controllo mancato + inserimento tardivo; UF-06 documento con scadenza; UF-09 consulente che cambia cliente
  - Tutti verdi in CI su desktop e mobile
- Completata il: 2026-10-06 · File: `e2e/test/flussi.spec.ts` (UF-03 → UF-04), `e2e/test/tardivo.spec.ts` (UF-05, con F-169), `e2e/test/documenti.spec.ts` (UF-06), `e2e/test/clienti.spec.ts` (UF-09), `e2e/test/fixture.ts`

### [x] F-088 Audit accessibilità e usabilità mobile · S
- Dipende da: F-087
- Criteri di accettazione:
  - axe-core sulle pagine principali senza violazioni serious/critical
  - Contrasto AA, target ≥ 48 px, navigazione da tastiera; stati mai comunicati solo dal colore
  - Correzioni applicate o registrate come nuove feature
- Completata il: 2026-10-06 · File: `e2e/test/accessibilita.spec.ts`, `e2e/package.json`, `apps/web/src/componenti/{Shell,PulsanteIspezione,Campanella}.tsx`, `apps/web/src/pagine/{Andamento,TutteLeSedi}.tsx`, `apps/web/src/pagine/{report/PaginaReport,audit/PaginaAudit,compila/ModuloCompilazione}.tsx` e i pulsanti a icona (`size-12`) delle pagine, `apps/web/src/accessibilita.test.tsx`, `docs/07`

### [!] F-089 Disclaimer definitivo in onboarding ed export · S
- **Percorso 6:** assegnata alla corsia A, si sblocca con ricerca documentata (stato in `docs/backlog/corsia-a.md`, §8 ter del piano).
- Dipende da: F-076, F-083
- Bloccata da: Q-022
- Criteri di accettazione:
  - Testo validato dal legale inserito nella configurazione del disclaimer
  - Mostrato in onboarding, footer degli export e termini
- Completata il: — · File: —

### [x] F-090 Docker Compose di produzione self-hosted · M
- Dipende da: F-015, F-076
- Criteri di accettazione:
  - Immagini Docker di api/worker/web, `infra/docker-compose.prod.yml` con Caddy, Postgres, MinIO, job `migrate`, rete interna (DB e MinIO non esposti)
  - Guida `infra/README.md` per Linux (e note per Windows + WSL2)
  - Avvio da zero su una macchina pulita con `docker compose up -d` e smoke test `/ready` verde
- Completata il: 2026-10-06 · File: `infra/docker/Dockerfile`, `infra/docker-compose.prod.yml`, `infra/caddy/Caddyfile`, `infra/.env.prod.example`, `infra/smoke-test.sh`, `infra/README.md`, `infra/docker-compose.dev.yml`, `.dockerignore`, `.github/workflows/ci.yml`, `apps/api/src/ops/prepara-storage.ts`, `packages/db/scripts/migra.ts`, `apps/{api,worker}/src/config.ts` (+ test), `apps/worker/src/immagine-docker.test.ts`, `apps/web/src/sicurezza-web.test.ts`, `apps/{api,worker}/package.json`, `packages/db/package.json`, `pnpm-lock.yaml`, `.env.example`, `README.md`, `CLAUDE.md`, `docs/04`, `docs/10`
- **Superata (2026-12-14):** Docker eliminato ovunque (Q-112, decisione di Gabriele in `docs/decisioni-aperte.md`, #172). Al posto della compose c'è l'installazione senza container sul VPS, F-333 della corsia B (`docs/backlog/corsia-b.md`, PR #176).

### [x] F-091 Backup e restore testati · M
- Dipende da: F-090 (rifatta su F-333)
- Criteri di accettazione:
  - Servizio `backup` (pg_dump cifrato + restic di DB e MinIO) con retention ESEMPIO configurabile e destinazione off-site da env
  - Script di restore documentato + job mensile di restore di prova su DB temporaneo con esito loggato
  - Alert `backup.fallito`
- Completata il: 2026-12-14 · PR #177 · Rifatta senza container: restic con timer systemd, file in `infra/vps/backup/`; dettagli e file in `docs/backlog/corsia-b.md` (F-091)

### [x] F-092 Monitoraggio di produzione · S
- Dipende da: F-090 (rifatta su F-333)
- Criteri di accettazione:
  - Uptime Kuma con check su `/health` e `/ready`; heartbeat del worker e dello scheduler
  - Rotazione dei log; spazio disco monitorato
  - Documentazione degli alert nella guida
- Completata il: 2026-12-14 · PR #178 · `/ready` con il battito del worker, controllo del disco, rotazione del journal; Uptime Kuma facoltativo su un'altra macchina; dettagli e file in `docs/backlog/corsia-b.md` (F-092)

### [x] F-093 Esposizione pubblica e TLS · S
- Dipende da: F-090 (rifatta su F-333)
- Sbloccata il 2026-12-14: Q-113 risolta (server domestico scartato, VPS UE; decisione di Gabriele in `docs/decisioni-aperte.md`, #172)
- Criteri di accettazione:
  - Configurazione Cloudflare Tunnel **oppure** port forwarding + DNS dinamico + Let's Encrypt, secondo la risposta
  - HTTPS valido, HSTS attivo, nessuna porta di DB/MinIO raggiungibile dall'esterno (verifica documentata)
- Completata il: 2026-12-14 · PR #181 · Sul VPS: TLS automatico di Caddy con HSTS, firewall `ufw` con solo SSH, 80 e 443, SSH solo con chiave; niente tunnel; dettagli e file in `docs/backlog/corsia-b.md` (F-093)

---

## Differenzianti — dall'analisi del concorrente Norma® Food Safety Pilot (2026-09-30)

Funzioni che il concorrente mette in evidenza e che il nostro piano non aveva. Regole invariate: nessun valore HACCP inventato (durate, soglie, contenuti obbligatori li definisce il consulente) e **mai** frasi come "piena conformità" o "a prova di NAS" (Q-022). Dettaglio in `PROGRESS.md`, voce del 2026-09-30 "Analisi concorrente".

### Magazzino, lotti ed etichette

### [x] F-139 Materie prime e lotti al ricevimento · M
- Dipende da: F-040, F-038
- Criteri di accettazione:
  - Anagrafica materie prime (nome, categoria, fornitori abituali, unità) per azienda
  - Nel ricevimento merci, per ogni riga: materia prima, lotto, scadenza/TMC, quantità, fornitore, collegamento alla registrazione del ricevimento
  - Giacenza dei lotti ricevuti per sede; test di isolamento tenant/sede e audit log
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0095_materie_prime_lotti,0096_materie_prime_lotti_rls}.sql`, `packages/db/src/{lotti,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/lotti.ts`, `apps/api/src/lotti/rotte.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/pagine/lotti/*` (+ test), `apps/web/src/api/lotti.ts`, `apps/web/src/pagine/compila/PaginaCompila.tsx` (+ test), `apps/web/src/{router,i18n/it}.ts*`, `apps/web/src/pagine/PaginaAltro.tsx`, `demo/dati.ts`, `docs/05`, `docs/06`

### [x] F-140 Archivio dei DDT con foto al ricevimento · S
- Dipende da: F-139, F-012
- Criteri di accettazione:
  - Foto o scansione del DDT dallo smartphone (più pagine), archiviata e collegata al ricevimento e ai lotti
  - Ricerca dei DDT per fornitore, data, numero documento; consultabile in ispezione
  - Test: DDT visibile solo alle sedi dell'ambito
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0097_ddt,0098_ddt_rls}.sql`, `packages/db/src/{lotti,schema,index}.ts`, `packages/shared/src/lotti.ts`, `apps/api/src/lotti/rotte.ts` (+ test), `apps/worker/src/export-pacchetto.ts` (+ test), `apps/web/src/pagine/lotti/{DdtRicevimento,PaginaDdt}.tsx` (+ test), `apps/web/src/pagine/compila/PaginaCompila.tsx` (+ test), `apps/web/src/api/lotti.ts`, `apps/web/src/{router,i18n/it}.ts*`, `apps/web/src/pagine/PaginaAltro.tsx`, `demo/dati.ts`, `docs/05`, `docs/06`

### [ ] F-141 Lettura automatica del DDT da foto · M
- Dipende da: F-140
- Sbloccata il 2026-12-14: Q-114 (risposta parziale di Gabriele, `docs/decisioni-aperte.md`, #172) sblocca solo F-141. Fornitore da scegliere nella pianificazione dell'assistente AI (Q-114, `docs/assistente-ai.md`); lettore dietro un'interfaccia neutra, in demo e nei test un lettore finto, nessuna chiamata esterna finché il fornitore non è scelto. Vincoli: dati in UE con DPA, funzione spenta di default, solo la foto del DDT inviata
- Criteri di accettazione:
  - Dalla foto del DDT si propongono fornitore, numero, righe (prodotto, lotto, scadenza, quantità); l'operatore conferma o corregge ogni riga prima del salvataggio
  - Nulla viene registrato senza conferma; si conserva l'originale
  - Test con DDT di esempio (dati inventati) e con foto illeggibile
- Completata il: — · File: —

### [x] F-142 Preparazioni e tracciabilità dei lotti · M
- Dipende da: F-139
- Criteri di accettazione:
  - Registrazione di una preparazione (ricetta facoltativa, data/ora, operatore) con i lotti delle materie prime usate; la preparazione ha un proprio lotto interno
  - Ricette con ingredienti predefiniti per velocizzare la scelta dei lotti
  - Test: lotti di un'altra sede non selezionabili; audit log
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0099_preparazioni,0100_preparazioni_rls}.sql`, `packages/db/src/{preparazioni,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/lotti.ts`, `apps/api/src/lotti/preparazioni.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/pagine/lotti/{PaginaRicette,PaginaPreparazioni}.tsx` (+ test in `lotti.test.tsx`), `apps/web/src/api/lotti.ts`, `apps/web/src/{router,i18n/it}.ts*`, `apps/web/src/pagine/PaginaAltro.tsx`, `demo/dati.ts`, `docs/05`, `docs/06`

### [x] F-143 Ricerca di un lotto e richiamo · S
- Dipende da: F-142
- Criteri di accettazione:
  - Da un lotto di materia prima: preparazioni ed etichette che lo contengono (a valle); da una preparazione: lotti e fornitori usati (a monte)
  - Esportazione dell'elenco per un eventuale ritiro/richiamo; apertura facoltativa di una NC
  - Test della catena a monte e a valle su più livelli
- Completata il: 2026-10-02 · File: `packages/db/src/{preparazioni,lotti,index}.ts`, `packages/shared/src/lotti.ts`, `apps/api/src/lotti/{preparazioni,rotte}.ts` (+ test), `apps/api/src/csv.ts`, `apps/api/src/audit/rotte.ts`, `apps/web/src/pagine/lotti/{PaginaTracciabilita,PaginaLotti,PaginaPreparazioni}.tsx` (+ test in `lotti.test.tsx`), `apps/web/src/pagine/nc/PaginaNuovaNc.tsx`, `apps/web/src/api/lotti.ts`, `apps/web/src/{router,i18n/it}.ts*`, `apps/web/src/pagine/PaginaAltro.tsx`, `demo/dati.ts`, `docs/06`

### [!] F-144 Etichette di produzione e di abbattimento · M
- **Percorso 6:** assegnata alla corsia B, si sblocca con ricerca documentata (stato in `docs/backlog/corsia-b.md`, §8 ter del piano).
- Dipende da: F-142
- Bloccata da: Q-014, Q-026
- Criteri di accettazione:
  - Etichetta generata dalla preparazione: nome, lotto interno, data di produzione/abbattimento, scadenza interna calcolata con la **durata configurata dal consulente** per tipo di preparazione e conservazione (nessun valore di default), operatore, lotti di origine
  - Campi dell'etichetta configurabili; registro delle etichette emesse. Estende F-103 (allergeni con F-102)
  - Test: senza durata configurata l'etichetta non riporta una scadenza inventata
- Completata il: — · File: —

### [ ] F-145 Stampa delle etichette · M
- Dipende da: F-144
- Criteri di accettazione:
  - PDF nei formati più comuni (A4 a più etichette, rotolo) e stampa dallo smartphone/tablet
  - Supporto facoltativo a stampanti termiche di etichette (es. Brother, Zebra) raggiungibili dal browser o tramite app di stampa
  - Test del layout PDF e ristampa con traccia nell'audit
- Completata il: — · File: —

### [ ] F-146 Giacenze etichettate e avviso scadenze · S
- Dipende da: F-144, F-070
- Criteri di accettazione:
  - Elenco degli alimenti etichettati in giacenza per sede con scadenza; "consumato/eliminato" con un tocco
  - Avviso prima della scadenza con anticipo configurato dall'azienda; scaduti in evidenza in "Oggi"
  - Test del calcolo "in scadenza" nel fuso Europe/Rome
- Completata il: — · File: —

### [x] F-147 Template: abbattimento e bonifica dei prodotti ittici · S
- Dipende da: F-028
- Criteri di accettazione:
  - Template strutturale a evento: prodotto, lotto, apparecchio, inizio/fine, temperatura (al cuore) iniziale/finale, durata calcolata, esito; nessun limite precaricato (Q-011, Q-026)
  - Collegabile alla preparazione e all'etichetta di abbattimento (F-142/F-144) quando presenti
  - Test del calcolo della durata e della valutazione sui soli limiti definiti
- Completata il: 2026-10-01 · File: `packages/shared/src/registri.ts` (+ test), `apps/api/src/registri/abbattimento.test.ts`, `apps/web/src/pagine/compila/{ModuloCompilazione.tsx,modulo-compila.ts}` (+ test), `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/demo.spec.ts`, `README.md`, `docs/05`, `docs/06`
- Nota: il collegamento a preparazione ed etichetta di abbattimento arriva con F-142/F-144 (non ancora presenti)

### Ispezione, sensori e automazione

### [x] F-148 Modalità ispezione · M
- Dipende da: F-049, F-051, F-055
- Criteri di accettazione:
  - Pulsante "Ispezione in corso" sempre raggiungibile da smartphone: in pochi secondi una vista unica della sede con piano in vigore, registri di un periodo scelto (default configurabile), NC, documenti e attestati validi, DDT e lotti se presenti
  - Da lì si genera il pacchetto PDF/ZIP (con F-079) e si può mostrare a schermo intero in sola lettura; attivazione registrata nell'audit log
  - Test: la vista rispetta l'ambito di sede; nessuna dicitura di "conformità garantita"
- Completata il: 2026-10-02 · File: `packages/db/migrations/0101_sede_giorni_ispezione.sql`, `packages/db/src/{ispezione,sedi,schema,index}.ts`, `packages/shared/src/{ispezione,sedi,index}.ts`, `apps/api/src/ispezione/rotte.ts` (+ test), `apps/api/src/{app,sedi/rotte,documenti/rotte,formazione/rotte}.ts`, `apps/web/src/pagine/ispezione/PaginaIspezione.tsx` (+ test), `apps/web/src/componenti/{PulsanteIspezione,Shell}.tsx`, `apps/web/src/api/ispezione.ts`, `apps/web/src/pagine/sedi/CampiSede.tsx`, `apps/web/src/{router,i18n/it}.ts*`, `demo/dati.ts`, `docs/05`, `docs/06`

### [ ] F-149 Sensori: registro continuo di temperatura e umidità · L
- Dipende da: F-113
- Criteri di accettazione:
  - Letture continue da sensori (frigoriferi, celle, abbattitori) con temperatura e umidità, grafico per apparecchio e registro giornaliero pronto da esibire
  - Riepilogo per finestra di controllo che vale come registrazione del punto (valutata sui limiti del consulente); fuori limite ⇒ NC automatica come F-052
  - Allarme per sensore offline o batteria scarica; test di ingestione idempotente
- Completata il: — · File: —

### [ ] F-150 Avvisi anticipati sulle temperature · M
- Dipende da: F-149, F-067
- Criteri di accettazione:
  - Avviso quando la temperatura si avvicina al limite o sale in modo anomalo (es. porta aperta, guasto), prima che diventi fuori limite; margini e durate configurati dall'azienda (nessun default)
  - Nessun avviso sui punti senza limiti definiti
  - Test su serie di letture simulate
- Completata il: — · File: —

### [!] F-151 Assistente AI sui dati dell'azienda · L
- Dipende da: F-049, F-051, F-072
- Bloccata da: pianificazione dell'assistente AI (Q-114, aggiornata 2026-12-14), Q-022
- Criteri di accettazione:
  - Domande in linguaggio naturale sui propri dati ("quali controlli mancano oggi?", "quali frigo sono andati fuori limite questa settimana?") con risposte che citano registrazioni e NC collegate
  - Riepilogo proattivo di mancanze e anomalie per ruolo; mai indicazioni normative né valori HACCP proposti
  - Rispetta permessi e ambito dell'utente; test di isolamento tenant sulle risposte
- Completata il: — · File: —

### [x] F-152 Proposte di aggiornamento del piano dalle modifiche operative · M
- Dipende da: F-064, F-063
- Criteri di accettazione:
  - Quando cambia la configurazione (nuovo punto di controllo, attrezzatura, modello di registro, fornitore) il sistema segnala le sezioni del piano da rivedere e prepara una bozza di revisione
  - Nessuna modifica al piano in vigore senza approvazione (flag `A`, F-064)
  - Test: una modifica ai punti genera la proposta; il piano in vigore resta invariato
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0082_proposte_piano,0083_proposte_piano_rls}.sql`, `packages/db/src/{piano-haccp,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/revisioni-piano.ts`, `apps/api/src/piano/proposte.ts` (+ test), `apps/api/src/{registri/punti,registri/modelli,attrezzature/rotte,fornitori/rotte,app}.ts`, `apps/web/src/api/piano.ts`, `apps/web/src/pagine/piano/{Proposte,PaginaPiano}.tsx` (+ test), `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `docs/05`, `docs/06`

### [!] F-153 Piano HACCP guidato da questionario · L
- **Percorso 6:** assegnata alla corsia A, si sblocca con ricerca documentata (stato in `docs/backlog/corsia-a.md`, §8 ter del piano).
- Dipende da: F-060, F-025
- Bloccata da: Q-205
- Criteri di accettazione:
  - Questionario sull'attività (tipo di locale, processi, attrezzature) che prepara una bozza del piano da template scritti e validati dal consulente partner
  - La bozza va rivista e approvata; nessun testo normativo generato dal software
  - Test: senza template validati il questionario non genera contenuti
- Completata il: — · File: —

### [!] F-154 Piano gratuito e prova PRO a tempo · M
- Dipende da: F-013
- Bloccata da: Q-202, Q-203
- Criteri di accettazione:
  - Piano base gratuito senza scadenza e prova delle funzioni PRO per un numero di giorni configurabile, poi ritorno al piano base senza perdita di dati
  - Avvisi prima della fine della prova; test del passaggio automatico di piano
- Completata il: — · File: —

---

## Pro

### [ ] F-094 Notifiche Web Push · M
- Dipende da: F-071
- Criteri di accettazione:
  - Iscrizione push (VAPID) dal profilo, con istruzioni per iOS (PWA installata, 16.4+)
  - Canale `push` nelle regole e preferenze; rimozione automatica delle subscription scadute
  - Test di invio con un endpoint mock
- Completata il: — · File: —

### [x] F-095 Offline completo · L
- Dipende da: F-037
- Criteri di accettazione:
  - Cache dei dati di riferimento (punti di controllo, modelli, limiti) con versione; compilazione offline anche di registri a evento
  - Pagina di stato della sincronizzazione con errori per elemento e nuovo tentativo
  - Gestione del cambio utente con coda non vuota (la coda resta attribuita all'autore); test E2E
- Completata il: 2026-10-06 · File: `packages/shared/src/registrazioni.ts`, `apps/api/src/registri/registrazioni.ts` (+ test `sync.test.ts`), `apps/web/src/offline/{coda,riferimenti}.ts` (+ test), `apps/web/src/api/{query,registrazioni}.ts`, `apps/web/src/componenti/{BannerCoda,Shell}.tsx`, `apps/web/src/pagine/PaginaSincronizzazione.tsx` (+ test `sincronizzazione.test.tsx`), `apps/web/src/pagine/{PaginaAltro,accesso/PaginaAccedi,compila/PaginaCompila,pulizie/PaginaPulizie}.tsx`, `apps/web/src/{router.tsx,i18n/it.ts}`, `e2e/test/offline.spec.ts`, `docs/06`

### [x] F-096 Editor grafico dei diagrammi di flusso · L
- Dipende da: F-061
- Criteri di accettazione:
  - Editor a nodi e frecce (drag & drop) sincronizzato con le fasi di processo
  - Evidenziazione delle fasi con CCP/CP; export come immagine nel PDF del piano
  - Usabile da tablet
- Completata il: 2026-10-06 · File: `packages/shared/src/{diagramma,piano-haccp,revisioni-piano,index}.ts` (+ test), `packages/db/migrations/0110_fasi_posizione.sql`, `packages/db/src/{schema,piano-haccp,piano-snapshot}.ts`, `apps/api/src/piano/fasi.ts`, `apps/api/src/piano/revisioni.test.ts`, `packages/pdf-templates/src/{piano,index}.ts` (+ test), `apps/worker/src/export-piano.ts` (+ test `diagramma-piano.test.ts`), `apps/web/src/pagine/piano/{EditorDiagramma,PaginaPiano}.tsx` (+ test), `apps/web/src/api/piano.ts`, `apps/web/src/i18n/it.ts`, `docs/05`, `docs/06`

### [x] F-097 Calendario attività · M
- Dipende da: F-029
- Criteri di accettazione:
  - Vista settimana/mese dei controlli attesi, delle manutenzioni e delle scadenze per sede
  - Filtri per tipo; link all'azione
  - Test dell'endpoint del calendario
- Completata il: 2026-10-02 · File: `packages/shared/src/{calendario,documenti,index}.ts`, `packages/db/src/{pianificazione,index}.ts`, `apps/api/src/calendario/rotte.ts` (+ test), `apps/api/src/{app,documenti/rotte,formazione/rotte,attrezzature/manutenzioni}.ts`, `apps/web/src/pagine/calendario/PaginaCalendario.tsx` (+ test), `apps/web/src/api/calendario.ts`, `apps/web/src/{router,i18n/it}.ts*`, `apps/web/src/pagine/PaginaAltro.tsx`, `demo/dati.ts`, `docs/06`

### [x] F-098 Audit interni con checklist (verifiche) · M
- Dipende da: F-027, F-053
- Criteri di accettazione:
  - Checklist di audit configurabili dal consulente, pianificazione, compilazione con esito per voce
  - Le voci non conformi generano NC con origine `audit`
  - Report PDF dell'audit
- Completata il: 2026-10-02 · File: `packages/db/migrations/{0102_verifiche_interne,0103_verifiche_interne_rls}.sql`, `packages/db/src/{verifiche,schema,index}.ts`, `packages/db/src/rls.test.ts`, `packages/shared/src/{verifiche,export,index}.ts`, `packages/pdf-templates/src/verifiche.ts` (+ test), `apps/worker/src/{export,export-verifica}.ts` (+ test), `apps/api/src/verifiche/rotte.ts` (+ test), `apps/api/src/{app,export/rotte}.ts`, `apps/web/src/pagine/verifiche/*` (+ test), `apps/web/src/api/verifiche.ts`, `apps/web/src/{router,i18n/it}.ts*`, `apps/web/src/pagine/PaginaAltro.tsx`, `demo/dati.ts`, `docs/05`, `docs/06`

### [x] F-163 Audit interni nel calendario e nella modalità ispezione · S
- Dipende da: F-098, F-097, F-148
- Criteri di accettazione:
  - Gli audit interni pianificati e completati compaiono nel calendario attività (tipo `audit`, link alla compilazione)
  - La modalità ispezione elenca gli audit interni del periodo con l'esito e le NC aperte
  - Test degli endpoint del calendario e dell'ispezione con gli audit
- Completata il: 2026-10-02 · File: `packages/shared/src/{calendario,ispezione}.ts`, `packages/db/src/{verifiche,index}.ts`, `apps/api/src/{calendario,ispezione}/rotte.ts`, `apps/api/src/verifiche/verifiche.test.ts`, `apps/web/src/pagine/{calendario/PaginaCalendario,ispezione/PaginaIspezione}.tsx` (+ test), `apps/web/src/i18n/it.ts`, `docs/06`

### [x] F-164 Libreria dei modelli di documento · M
- Dipende da: F-055
- Criteri di accettazione:
  - Modelli di documento (schede tecniche, procedure e moduli HACCP…) con titolo, categoria dell'archivio, testo a sezioni e campi da compilare (testo, testo lungo, data, numero, sì/no, elenco a scelta, tabella a righe)
  - Due origini: modelli della piattaforma in sola lettura (oggi solo strutturali e marcati "esempio", Q-115) e modelli dell'azienda; "Usa come base" copia un modello nell'azienda dove si modifica liberamente
  - Modifica riservata a chi ha `documenti` in scrittura; audit di creazione e modifica; test di isolamento tra aziende
- Completata il: 2026-10-06 · File: `packages/shared/src/{modelli-documento,index}.ts` (+ test), `packages/db/migrations/{0104_modelli_documento,0105_modelli_documento_rls}.sql`, `packages/db/src/{modelli-documento,schema,index}.ts`, `packages/db/src/rls.test.ts`, `apps/api/src/documenti/modelli.ts` (+ test), `apps/api/src/app.ts`, `apps/web/src/pagine/modelli-documento/*` (+ test), `apps/web/src/pagine/documenti/PaginaDocumenti.tsx`, `apps/web/src/api/modelli-documento.ts`, `apps/web/src/{router,i18n/it}.ts*`, `demo/dati.ts`, `docs/05`, `docs/06`

### [x] F-165 Moduli vuoti da scaricare in PDF · S
- Dipende da: F-164, F-076, F-027
- Criteri di accettazione:
  - "Scarica vuoto" di un modello di documento: PDF con i campi come spazi da compilare a mano
  - "Scarica vuoto" di un modello di registro della sede: PDF in tabella con una colonna per campo più data, ora e firma, con un numero di righe scelto
  - Nessun valore precompilato non configurato; test del PDF generato (campi e righe presenti)
- Completata il: 2026-10-06 · File: `packages/pdf-templates/src/{moduli,documento,index}.ts` (+ test), `packages/shared/src/export.ts`, `apps/worker/src/{export,export-moduli}.ts` (+ test), `apps/api/src/export/rotte.ts`, `apps/api/src/documenti/modelli.test.ts`, `apps/web/src/pagine/moduli/PaginaModuli.tsx` (+ test), `apps/web/src/componenti/ScaricaPdf.tsx`, `apps/web/src/pagine/{modelli-documento/PaginaModelloDocumento,documenti/PaginaDocumenti,PaginaAltro}.tsx`, `apps/web/src/api/export.ts`, `apps/web/src/{router,i18n/it}.ts*`, `docs/06`

### [x] F-166 Compila il modello e genera il PDF · M
- Dipende da: F-164, F-076
- Criteri di accettazione:
  - Da un modello si apre un modulo da smartphone con i suoi campi; alla conferma si genera il PDF con i valori (dati validati, campi obbligatori segnalati)
  - Il PDF riporta intestazione dell'azienda e sede, data di compilazione, chi l'ha compilato e l'avvertenza standard; nessuna dicitura di conformità
  - Test della validazione e del PDF generato
- Completata il: 2026-10-06 · File: `packages/shared/src/{modelli-documento,export}.ts` (+ test), `packages/db/migrations/{0106_compilazioni_documento,0107_compilazioni_documento_rls}.sql`, `packages/db/src/{compilazioni,schema,index}.ts`, `packages/db/src/rls.test.ts`, `apps/api/src/documenti/compilazioni.ts` (+ test), `apps/api/src/{app,export/rotte}.ts`, `apps/worker/src/{export,export-moduli}.ts` (+ test), `apps/web/src/pagine/modelli-documento/{PaginaCompilaModello,PaginaModelloDocumento}.tsx` (+ test), `apps/web/src/api/modelli-documento.ts`, `apps/web/src/{router,i18n/it}.ts*`, `demo/dati.ts`, `docs/05`, `docs/06`

### [x] F-167 Documenti compilati nell'archivio per categoria · S
- Dipende da: F-166, F-055
- Criteri di accettazione:
  - Il PDF compilato si salva nell'archivio documenti nella categoria del modello (scelta modificabile), per la sede o per l'azienda
  - Dal documento si riapre la compilazione con i valori precedenti: il nuovo PDF diventa una nuova versione (storico conservato)
  - Archivio consultabile per categoria con il modello di origine; test di permessi e ambito di sede
- Completata il: 2026-10-06 · File: `packages/db/migrations/0108_compilazioni_archivio.sql`, `packages/db/src/{compilazioni,schema,index}.ts`, `packages/shared/src/modelli-documento.ts`, `apps/api/src/documenti/compilazioni.ts` (+ test), `apps/worker/src/{export,export-archivio}.ts` (+ test), `apps/web/src/pagine/modelli-documento/PaginaCompilaModello.tsx` (+ test), `apps/web/src/pagine/documenti/PaginaDocumento.tsx`, `apps/web/src/api/modelli-documento.ts`, `apps/web/src/{router,i18n/it}.ts*`, `demo/dati.ts`, `docs/05`, `docs/06`

### [x] F-168 Pulizia e sanificazione distinte · S
- Dipende da: F-041, F-155
- Criteri di accettazione:
  - Ogni voce del piano indica se è pulizia o sanificazione; le due attività si pianificano, si registrano e si consultano separatamente (filtro e sezioni distinte in "Oggi", nel piano e nello storico)
  - Il modello di registro distingue "pulizia eseguita" e "sanificazione eseguita"; voci esistenti trattate come pulizia senza perdere dati
  - Frequenze e prodotti restano configurati dal consulente; test della separazione e della migrazione
- Completata il: 2026-10-06 · File: `packages/shared/src/{piano-pulizie,registri}.ts`, `packages/db/migrations/0109_pulizia_sanificazione.sql`, `packages/db/src/schema.ts`, `apps/api/src/registri/piano-pulizie.ts` (+ test), `apps/web/src/pagine/pulizie/{PaginaPulizie,PaginaPianoPulizie}.tsx` (+ test), `apps/web/src/i18n/it.ts`, `demo/dati.ts`, `e2e/test/demo.spec.ts`, `docs/05`, `docs/06`

### [x] F-099 Report avanzati e confronto tra sedi · M
- Dipende da: F-074, F-075
- Criteri di accettazione:
  - Confronto dell'indice di completamento, delle NC e dei fuori limite tra sedi e periodi
  - Export CSV/PDF del report
  - Test di isolamento sui dati aggregati
- Completata il: 2026-10-06 · File: `packages/shared/src/{report,export,index}.ts` (+ test), `packages/db/src/{dashboard,index}.ts`, `packages/pdf-templates/src/{report,index}.ts` (+ test), `apps/api/src/report/rotte.ts` (+ test), `apps/api/src/{app,export/rotte}.ts`, `apps/worker/src/{export,export-report}.ts` (+ test), `apps/web/src/pagine/report/PaginaReport.tsx` (+ test), `apps/web/src/api/report.ts`, `apps/web/src/{router,i18n/it}.ts*`, `apps/web/src/pagine/PaginaAltro.tsx`, `docs/06`

### [x] F-100 Antivirus sugli upload · S
- Dipende da: F-012
- Criteri di accettazione:
  - ClamAV nella compose; scansione asincrona con `stato_scansione`
  - File `infetto` non scaricabile, notifica all'Admin
  - Test con il file di test EICAR
- Completata il: 2026-10-06 · File: `packages/shared/src/{antivirus,api,notifiche,index}.ts`, `packages/db/src/{file,schema,index}.ts`, `packages/db/migrations/0111_file_stato_scansione.sql`, `apps/api/src/file/rotte.ts` (+ test `antivirus.test.ts`), `apps/api/src/{app,config,main}.ts`, `apps/api/src/registri/infestanti.ts`, `apps/worker/src/{antivirus,jobs,config}.ts` (+ test `antivirus.test.ts`), `apps/web/src/api/errori.ts` (+ test), `apps/web/src/i18n/it.ts`, `apps/web/src/pagine/notifiche/regole.test.tsx`, `infra/docker-compose.dev.yml`, `.env.example`, `docs/05`, `docs/06`

### [!] F-101 Qualifica e valutazione fornitori · M
- **Percorso 6:** assegnata alla corsia A, si sblocca con ricerca documentata (stato in `docs/backlog/corsia-a.md`, §8 ter del piano).
- Dipende da: F-038
- Bloccata da: Q-012
- Criteri di accettazione:
  - Criteri di qualifica e valutazione definiti dal consulente, stato del fornitore, documenti del fornitore con scadenza
  - Storico delle valutazioni
- Completata il: — · File: —

### [!] F-102 Matrice allergeni · L
- **Percorso 6:** assegnata alla corsia B, si sblocca con ricerca documentata (stato in `docs/backlog/corsia-b.md`, §8 ter del piano).
- Dipende da: F-060
- Bloccata da: Q-014
- Criteri di accettazione:
  - Elenco allergeni e matrice prodotti/preparazioni secondo quanto definito dal consulente
  - Export PDF della matrice
- Completata il: — · File: —

### [!] F-103 Etichette interne delle preparazioni · M
- **Percorso 6:** assegnata alla corsia B, si sblocca con ricerca documentata (stato in `docs/backlog/corsia-b.md`, §8 ter del piano).
- Dipende da: F-102
- Bloccata da: Q-014
- Criteri di accettazione:
  - Stampa di etichette interne (preparazione, data, scadenza interna configurata, allergeni)
  - Registrazione delle etichette emesse
- Completata il: — · File: —

### [!] F-104 Template per tipologia di attività · M
- **Percorso 6:** assegnata alla corsia A, si sblocca con ricerca documentata (stato in `docs/backlog/corsia-a.md`, §8 ter del piano).
- Dipende da: F-039, F-040, F-041, F-042, F-043, F-044, F-045, F-046
- Bloccata da: Q-205
- Criteri di accettazione:
  - Pacchetti di template (ristorante, bar, gastronomia, laboratorio, negozio, produzione) validati dal consulente partner
  - Applicabili in onboarding; i valori restano a carico del consulente del cliente
- Completata il: — · File: —

### [!] F-105 Catalogo riferimenti normativi precaricato · S
- **Percorso 6:** assegnata alla corsia A, si sblocca con ricerca documentata (stato in `docs/backlog/corsia-a.md`, §8 ter del piano).
- Dipende da: F-065
- Bloccata da: Q-001
- Criteri di accettazione:
  - Catalogo di piattaforma validato da un professionista, importabile nel catalogo del tenant
  - Data di ultima verifica mostrata per ogni riferimento
- Completata il: — · File: —

### [!] F-106 Retention configurabile e archiviazione · M
- **Percorso 6:** assegnata alla corsia A, si sblocca con ricerca documentata (stato in `docs/backlog/corsia-a.md`, §8 ter del piano).
- Dipende da: F-080
- Bloccata da: Q-005
- Criteri di accettazione:
  - Durate di conservazione per tipo di registro definite dal consulente/legale
  - Archiviazione a freddo e cancellazione alla scadenza con audit e report
- Completata il: — · File: —

### [!] F-107 Cultura della sicurezza alimentare · S
- **Percorso 6:** assegnata alla corsia A, si sblocca con ricerca documentata (stato in `docs/backlog/corsia-a.md`, §8 ter del piano).
- Dipende da: F-060
- Bloccata da: Q-023
- Criteri di accettazione:
  - Sezione/modulo secondo quanto deciso (evidenze, comunicazioni, verifiche)
  - Inclusa nell'export del piano
- Completata il: — · File: —

### [!] F-108 Billing e piani a pagamento · L
- Dipende da: F-013
- Bloccata da: Q-202, Q-203
- Criteri di accettazione:
  - Integrazione Stripe (checkout, portale cliente, webhook) con prezzi per sede
  - Prova gratuita, sospensione per mancato pagamento con sola lettura
- Completata il: — · File: —

### [ ] F-109 Lingue aggiuntive · M
- Dipende da: F-006
- Sbloccata il 2026-12-14: Q-109 risposta (decisione di Gabriele, `docs/decisioni-aperte.md`, #172): da prendere **dopo il lancio** (dopo il percorso 5)
- Criteri di accettazione:
  - Traduzione della UI operatore nelle lingue scelte, selettore della lingua per utente
  - Export PDF sempre in italiano
  - (2026-12-14) Inglese per l'interfaccia operatore; altre lingue a richiesta di un cliente; contenuti del consulente ed export PDF in italiano; test di completezza delle chiavi
- Completata il: — · File: —

---

## Enterprise

### [ ] F-110 Studio di consulenza come organizzazione e white-label · L
- Dipende da: F-075
- Criteri di accettazione:
  - Entità "studio" con più consulenti e aziende clienti, vista aggregata
  - Logo/colori dello studio negli export e nelle email
  - Test di isolamento tra studi
- Completata il: — · File: —

### [ ] F-111 SSO SAML/OIDC · M
- Dipende da: F-011
- Criteri di accettazione:
  - Configurazione di un IdP per tenant, provisioning just-in-time con ruolo di default
  - Test con IdP mock
- Completata il: — · File: —

### [ ] F-112 API pubblica con token · L
- Dipende da: F-085
- Criteri di accettazione:
  - Token di servizio per tenant con scope, rate limit e audit
  - Documentazione OpenAPI pubblica; endpoint di lettura e di ingestion delle registrazioni
- Completata il: — · File: —

### [!] F-113 Ingestion sensori di temperatura · L
- Dipende da: F-112
- Bloccata da: richiesta di un cliente (Q-107, decisione di Gabriele del 2026-12-13, `docs/decisioni-aperte.md`)
- Criteri di accettazione:
  - Registrazione dei dispositivi, letture automatiche come registrazioni con valutazione dei limiti
  - Alert in caso di sensore offline
- Completata il: — · File: —

### [!] F-114 Firma elettronica avanzata/qualificata · L
- Dipende da: F-035
- Bloccata da: Q-016
- Criteri di accettazione:
  - Integrazione con un provider FEA/FEQ per approvazione del piano e dei documenti
  - Verifica della firma dal dettaglio del documento
- Completata il: — · File: —

### [x] F-115 Notifiche SMS/WhatsApp · M
- `[x] ANNULLATA` – Q-108 (2026-12-13, decisione di Gabriele, `docs/decisioni-aperte.md`): bastano in-app, email e push; si riapre con una feature nuova se un cliente chiede gli SMS per gli allarmi critici
- Dipende da: F-071
- Criteri di accettazione:
  - Canale aggiuntivo con provider scelto, template approvati
  - Costi tracciati per tenant
- Completata il: — · File: —

### [ ] F-116 Accesso di supporto con consenso · M
- Dipende da: F-081
- Criteri di accettazione:
  - Il tenant concede l'accesso di supporto a tempo; l'operatore piattaforma accede in sola lettura
  - Ogni azione è marcata "supporto" nell'audit log e notificata all'Admin
- Completata il: — · File: —

### [ ] F-117 Database dedicato per tenant · L
- Dipende da: F-085
- Criteri di accettazione:
  - Routing della connessione per tenant, migrazioni applicate a tutti i DB
  - Test che la stessa suite di isolamento passi in modalità dedicata
- Completata il: — · File: —

### [!] F-118 Alta disponibilità e SLA · L
- Dipende da: F-091
- Bloccata da: Q-206
- Criteri di accettazione:
  - Replica del DB, failover documentato, RPO/RTO misurati secondo lo SLA definito
  - Test di failover documentato
- Completata il: — · File: —

### [x] F-169 Inserimento tardivo di un controllo mancato · S
- Dipende da: F-029, F-032, F-033
- Riferimento: Q-007 (APERTA, si usa l'ipotesi di default: doppio orario, etichetta "inserimento tardivo", motivo obbligatorio oltre la soglia configurabile della sede). Scoperta preparando gli E2E di UF-05 (F-087): l'api accetta già l'inserimento tardivo, l'interfaccia no.
- Criteri di accettazione:
  - Da "Mancati" di Oggi si apre la compilazione del controllo con l'ora in cui è stato fatto (dentro la finestra del controllo, non nel futuro)
  - Oltre la soglia di inserimento tardivo della sede il motivo è obbligatorio (anche lato api); la registrazione si collega al controllo mancato e resta marcata "inserimento tardivo"
  - Test web ed E2E (UF-05)
- Completata il: 2026-10-06 · File: `packages/shared/src/registrazioni.ts`, `apps/api/src/registri/registrazioni.ts` (+ test), `apps/web/src/pagine/compila/PaginaCompila.tsx` (+ test `compila.test.tsx`), `apps/web/src/pagine/PaginaOggi.tsx` (+ test `oggi.test.tsx`), `apps/web/src/{router.tsx,i18n/it.ts}`, `demo/dati.ts`, `e2e/test/{tardivo.spec,fixture}.ts`, `docs/06`

### [ ] F-170 QR sul frigorifero leggibile con la fotocamera del telefono · S
- Dipende da: F-036, F-169
- Richiesta del 2026-10-09. Oggi (F-036) il QR contiene un token letto solo dallo scanner dentro l'app.
- Criteri di accettazione:
  - Il QR delle etichette contiene l'indirizzo `URL_PUBBLICO/qr/<token>`: inquadrato con la fotocamera del telefono apre la web app (accesso se serve, poi ritorno) direttamente sulla compilazione di quel punto (es. temperatura del frigorifero); lo scanner in-app continua a funzionare con le etichette già stampate
  - Se c'è un controllo mancato di quel punto, la pagina propone anche l'inserimento tardivo (F-169) con l'ora in cui doveva essere fatto
  - Permessi invariati (404 se il punto non è accessibile); test web ed E2E da smartphone
- Completata il: — · File: —

### [ ] F-171 Dati del titolare, SCIA e visura camerale · M
- Dipende da: F-017, F-018, F-055
- Richiesta del 2026-10-09.
- Criteri di accettazione:
  - Azienda: titolare o legale rappresentante (nome, cognome, codice fiscale, qualifica, recapiti), sede legale, numero REA e Camera di commercio, PEC; tutti facoltativi, nessun obbligo inventato
  - Sede: dati della SCIA/notifica sanitaria (numero o protocollo, data, Comune/SUAP, attività dichiarate) ed eventuale riconoscimento; allegati nell'archivio documenti (ricevuta SCIA, visura camerale) con data del documento
  - Modifica solo Admin/Consulente, letture secondo i permessi, audit di ogni modifica; dati personali del titolare trattati come da `docs/10` (export e cancellazione)
  - I dati compaiono nella modalità ispezione (F-148) e nell'intestazione dei PDF dove utile; dati demo in `demo/dati.ts`; test di permessi e isolamento
- Completata il: — · File: —

### [ ] F-172 Accesso dell'organo di controllo con QR in sola lettura · M
- Dipende da: F-148, F-079, F-171
- Richiesta del 2026-10-09 (es. NAS, ASL in ispezione). Cosa mostrare senza credenziali: Q-208 (default in uso: decide l'azienda, minimo indispensabile).
- Criteri di accettazione:
  - Admin/Resp. HACCP genera per una sede un link con QR da mostrare all'ispettore: apre senza account la modalità ispezione in sola lettura (piano, registri del periodo, pulizie con chi e quando, NC, documenti, dati del titolare e SCIA) e permette di scaricare il pacchetto PDF
  - Token opaco casuale, durata scelta alla generazione (parametro tecnico configurabile), revocabile in ogni momento; un link per volta per sede; nessuna modifica possibile
  - L'azienda sceglie quali sezioni includere; ogni generazione, apertura e revoca nell'audit log; limiti di frequenza sulle richieste
  - Test: token scaduto, revocato o di un'altra azienda ⇒ 404; nessuna rotta di scrittura raggiungibile; nessuna dicitura di "conformità garantita"
- Completata il: — · File: —

### [ ] F-173 Storico di pulizie e sanificazioni per addetto · S
- Dipende da: F-168
- Richiesta del 2026-10-09: vedere quando sono state fatte le pulizie e da chi.
- Criteri di accettazione:
  - Vista storico del piano pulizie: per ogni voce data e ora di esecuzione, addetto che l'ha registrata, pulizia o sanificazione, eventuale inserimento tardivo; filtri per periodo, locale e addetto
  - Stessi dati nell'export PDF dei registri e nella modalità ispezione
  - Rispetta l'ambito di sede; test web e api
- Completata il: — · File: —

### [ ] F-174 Manuale HACCP dell'azienda · M
- Dipende da: F-055, F-056, F-058, F-164, F-166
- Richiesta del 2026-10-09 (ripresa delle richieste su caricamento documenti e modelli). Contenuti dei modelli della piattaforma: Q-115.
- Criteri di accettazione:
  - Sezione "Manuale HACCP" per sede: si carica il proprio manuale (PDF o Word) oppure lo si compila da un modello (della piattaforma, marcato "esempio", o dell'azienda) e se ne genera il PDF
  - Una sola versione in vigore, versioni precedenti consultabili (F-056), approvazione con firma (F-058); in evidenza nella modalità ispezione e nel pacchetto per l'organo di controllo
  - Permessi `documenti`, audit, test di isolamento; nessuna dicitura di conformità
- Completata il: — · File: —

