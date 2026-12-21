# CLAUDE.md — Regole permanenti del progetto HACCP SaaS

Questo file viene letto automaticamente all'inizio di ogni sessione. Le regole qui valgono sempre.

## Fonti di verità (leggile PRIMA di fare qualsiasi cosa)
1. `FEATURES.md` — backlog e stato delle feature fino al Percorso 5. Dal Percorso 6 lo stato sta in `docs/backlog/corsia-a.md` e `docs/backlog/corsia-b.md` (vedi "Lavoro in parallelo").
2. `docs/progress/` — diario delle iterazioni, un file per voce. `PROGRESS.md` è l'archivio fino al 2026-12-10: si legge, non si modifica.
3. `docs/ricerche/` — ricerche documentate (con fonti) per i valori e le scelte normative. `DOMANDE_CONSULENTE.md` è un **archivio**: non si aggiungono domande.
4. `docs/` — documenti di progetto (architettura, schema DB, API, wireframe, permessi). Piano delle due settimane: `docs/PIANO-2-SETTIMANE.md` (leggi solo la sezione che serve).

## Protocollo di ogni iterazione (fino a 5 feature, una alla volta)
Un'iterazione completa **fino a 5 feature**, in sequenza: ogni feature segue per intero i passi 1–9 (DoD, stato, `PROGRESS.md`, commit) prima di passare alla successiva. Mai più feature `[~]` contemporaneamente.
1. Leggi `FEATURES.md` e `PROGRESS.md` (ultime 3 voci).
2. Scegli la **prima** feature con stato `[ ]` le cui dipendenze sono tutte `[x]`.
   - **Precedenza al "Percorso prioritario"** in testa a `FEATURES.md` (oggi il **percorso 4 — Programma completo in locale**: prima tutte le funzioni dimostrabili con `pnpm demo`, ognuna con i suoi dati in `demo/dati/`; il **percorso 5 — Pubblicazione** — log, CI, hardening, Docker di produzione, backup, monitoraggio — solo a percorso 4 esaurito): prendi la prima feature di quell'elenco che è `[ ]` con dipendenze soddisfatte; solo se non ce n'è nessuna segui l'ordine normale del backlog.
   - Salta quelle `[!]` (bloccate). Le `[!]` normative si sbloccano con una ricerca documentata quando arriva il loro turno nel backlog di corsia (§8 ter del piano), non prima.
   - Se nessuna è disponibile, scrivi il motivo in `PROGRESS.md` e fermati (anche prima di arrivare a 5).
3. Segna la feature come `[~]` (in corso) in `FEATURES.md`.
4. Implementala rispettando i documenti in `docs/`. Se serve cambiare architettura o schema, aggiorna prima il documento in `docs/` e annotalo in `PROGRESS.md`.
5. Verifica la **Definition of Done** (sotto). Se un punto fallisce, correggi; non passare oltre.
6. Aggiorna `FEATURES.md`: `[x]`, data, file principali toccati.
7. Aggiungi una voce in `PROGRESS.md` (formato sotto).
8. Commit git con messaggio `feat(ID): descrizione`.
9. Se durante il lavoro scopri nuove feature o sotto-attività necessarie, **aggiungile** a `FEATURES.md` con un nuovo ID e le dipendenze, non implementarle ora.
10. Se hai completato meno di 5 feature in questa iterazione, torna al passo 1 per la successiva; altrimenti fermati. Fermati prima se un punto della DoD non si riesce a sistemare o se il contesto sta per esaurirsi: meglio 3 feature finite che 5 a metà.

## Lavoro in parallelo di due persone (dal 2026-12-10)

Questo repo è sviluppato da due persone contemporaneamente (corsia A = Gabriele, corsia B = Robert). Queste regole **prevalgono** sul protocollo generale dove sono in conflitto.

1. **Corsia.** Leggi `CLAUDE.local.md` (non versionato): contiene `CORSIA = A` oppure `CORSIA = B`. Se manca, chiedilo e non procedere.
2. **Backlog.** Le feature del **Percorso 6** sono in `docs/backlog/corsia-a.md` (ID `F-2xx` più le ex `[!]` assegnate ad A) e `docs/backlog/corsia-b.md` (ID `F-3xx` più le ex `[!]` assegnate a B). Prendi la **prima `[ ]` della tua corsia** con dipendenze `[x]` **su `main`**. Se una dipendenza è dell'altra corsia e non è su `main`, segna `[!]` con "attende F-XXX (corsia X)" e passa alla successiva. Il Percorso 6 ha precedenza sul Percorso 4 residuo e sul 5. F-174 si fa dentro il Percorso 6 (base di F-210).
3. **Stato e diario.** Aggiorna solo il backlog della tua corsia (non `FEATURES.md`). La voce di diario va in un **nuovo file** `docs/progress/AAAA-MM-GG-F-XXX.md` (stesso formato); **non modificare `PROGRESS.md`** (archivio).
4. **Git.** Un branch per feature (`feat/F-XXX-nome`), `git fetch && git rebase origin/main` prima di iniziare e prima della PR, **mai push su `main`**, PR piccola con il template. Un'iterazione = fino a 3 feature (non 5) in PR separate.
5. **File caldi.** In `apps/api/src/app.ts`, `packages/db/src/schema.ts`, `packages/db/src/index.ts`, `packages/shared/src/index.ts`, `apps/web/src/router.tsx`, `apps/web/src/navigazione.ts`, `apps/web/src/i18n/it.ts`, `packages/db/src/isolamento.test.ts` aggiungi solo **dentro il blocco della tua corsia** (`// ── corsia A ──` … `// ── fine corsia A ──`). Stringhe UI in un file `apps/web/src/i18n/it/<modulo>.ts` del tuo modulo (ricomposto in `it.ts`). Dati demo in `demo/dati/<modulo>.ts`, chiamati da `demo/dati/corsia-a.ts` o `corsia-b.ts` (ricevono il `ContestoDemo` di `demo/dati/base.ts`).
6. **Migrazioni.** Le modifiche di schema vanno in una **PR a parte**, piccola. Se dopo il rebase la tua migrazione collide, scartala e rigenerala con `pnpm db:generate`; non fondere il journal a mano.
7. **Cartelle altrui.** Non modificare file di proprietà dell'altra corsia (vedi `.github/CODEOWNERS`): apri una issue o chiedi a voce.
8. **Dipendenze npm.** Una nuova dipendenza = PR dedicata subito, poi avvisa nella chat del team.
9. **Dati normativi.** Arrotondamenti, valori di riferimento, elenchi legali e contenuti dei manuali/procedure vanno in file di dati con fonte (vedi "Regole normative" e `docs/ricerche/README.md`).
10. **Più worktree sullo stesso PC.** Ogni worktree usa un `HACCP_OFFSET_PORTE` diverso (multiplo di 10: 0, 10, 20…) per `pnpm demo` e `pnpm e2e`.

## Definition of Done
- [ ] Codice compila, lint e typecheck passano
- [ ] Test automatici scritti per la logica nuova e tutti i test passano
- [ ] Migrazioni DB create e applicabili da zero
- [ ] Isolamento multi-tenant rispettato (ogni query filtrata per tenant/sede, test incluso)
- [ ] Permessi verificati lato backend, non solo nascosti in UI
- [ ] Operazioni su registri HACCP scritte nell'audit log
- [ ] Testi UI in italiano, interfaccia usabile da smartphone
- [ ] Criteri di accettazione della feature in `FEATURES.md` tutti soddisfatti

## Regole normative (vincolanti)
- **Non inventare** obblighi normativi, limiti critici, temperature, frequenze di controllo o tempi di conservazione.
- Tutti i valori HACCP (limiti, frequenze, soglie) devono essere **configurabili per azienda/sede** dall'utente con i permessi (es. il ruolo consulente nell'app). Nel codice solo valori di esempio chiaramente marcati: `// ESEMPIO – fonte: docs/ricerche/F-XXX-<tema>.md` (o, per i valori puramente dimostrativi, `// ESEMPIO – valore dimostrativo`). I vecchi commenti `// ESEMPIO – da definire dal consulente HACCP` restano validi.
- Se una feature dipende da una scelta normativa o professionale: **non** si scrivono domande al consulente. Quando la feature arriva al suo turno, fai prima una **ricerca online approfondita** su fonti primarie (EUR-Lex, Gazzetta Ufficiale, Ministero della Salute, EFSA, Garante privacy, siti regionali, linee guida di settore) e salvala in `docs/ricerche/F-XXX-<tema>.md` con fonti, date e citazioni (formato in `docs/ricerche/README.md`); poi implementa con i valori trovati come esempi con fonte, sempre configurabili. Dove le fonti non fissano un valore, il campo resta vuoto e configurabile.
- Mai scrivere nell'interfaccia o nei testi che il software è "certificato HACCP" o che garantisce la conformità.

## Formato voce del diario (`docs/progress/AAAA-MM-GG-F-XXX.md`)
```
## YYYY-MM-DD — F-XXX Nome feature
- Fatto: ...
- Decisioni: ...
- Problemi / debito tecnico: ...
- Prossima feature suggerita: F-YYY
```

## Comandi del progetto
Stack: TypeScript, monorepo pnpm, React + Vite PWA, Fastify, PostgreSQL 16 + Drizzle (vedi `docs/04-architettura.md`).
Prerequisiti: Node 22 LTS, pnpm 9 (`corepack enable`, oppure `npm i -g pnpm@9` se corepack non è utilizzabile), nient'altro: Docker non serve (F-333; DB embedded per sviluppo e test).
Struttura: `apps/{web,api,worker}`, `packages/{shared,db,ui}`; i pacchetti interni esportano direttamente i sorgenti `.ts`. Configurazione: copia `.env.example` in `.env`.
Nota versioni: TypeScript resta su `~6.0` finché typescript-eslint non supporta TS 7.
- Install: `corepack enable && pnpm install` — verificato (F-001)
- Servizi di sviluppo: `pnpm db:locale` (PostgreSQL 16 embedded, dati in `.pgdata/`, stessa porta/credenziali di `.env.example`; Ctrl+C o `pnpm db:locale:ferma`) — verificato (F-002)
- **Demo locale:** `pnpm demo` (senza Docker né `.env`: PostgreSQL embedded con dati in `.demo/`, migrazioni, api :3000 + worker + web :5173, email stampate nel terminale, file su disco; dati demo con utenti di prova caricati al primo avvio da `demo/dati.ts` tramite l'api, `pnpm demo:dati` li ristampa; `pnpm demo:reset` cancella i dati; istruzioni in `README.md`) — verificato (F-135, F-136). I dati stanno in `demo/dati/` (`base.ts` tipi e client, `haccp.ts` dati esistenti, `corsia-a.ts`/`corsia-b.ts` moduli nuovi). Porte e cartella spostabili con `HACCP_OFFSET_PORTE=10|20|…` (demo :3000+offset/:5173+offset in `.demo-<offset>/`, E2E :3100+offset/:5174+offset; `demo/porte.ts`)
- Dev: `pnpm dev` (api :3000 + worker + web :5173 con proxy `/api`; usa `.env`) — verificato (F-001)
- Test: `pnpm test` (Vitest in ogni pacchetto; `packages/db` e `apps/api` ricreano e migrano da zero a ogni esecuzione rispettivamente `haccp_test` e `haccp_test_api`: usa `DATABASE_URL_TEST` + `DATABASE_ADMIN_URL` se definite, altrimenti avvia da solo un PostgreSQL 16 embedded temporaneo — nessun servizio richiesto) — verificato · E2E: `pnpm e2e` (Playwright, progetti `desktop` e `mobile` 360×740; `pnpm e2e:mezzanotte` ripete con faketime le prove «di oggi» alle 23:30 UTC, F-257; date dei dati demo solo con `giornoDemo`/`dataDemo`/`oreFaOggi` di `demo/dati/base.ts`; `e2e/server.ts` usa lo stesso avvio di `pnpm demo` (`demo/ambiente.ts`) con DB ricreato da zero, api su :3100 e web su :5174 — nessun servizio richiesto; fixture in `e2e/test/fixture.ts`; browser: `pnpm --filter @haccp/e2e exec playwright install chromium` alla prima esecuzione, nel container cloud è già presente) — verificato (F-014)
- Lint/typecheck: `pnpm lint && pnpm typecheck` (ESLint typescript-eslint strict + Prettier; `tsc --noEmit` strict) — verificati · formattazione: `pnpm format`
- Build web: `pnpm --filter @haccp/web build` (genera anche service worker e manifest PWA) — verificato (F-006) · icone PWA da `apps/web/public/icona.svg`: `pnpm --filter @haccp/web icone` · testi UI solo in `apps/web/src/i18n/it/<modulo>.ts`, ricomposti in `it.ts` (un test vieta testo hardcoded nei `.tsx`, un altro le sezioni ripetute tra file)
- Migrazioni: `pnpm db:migrate` · reset da zero: `pnpm db:reset && pnpm db:migrate` — verificati (F-002) · nuova migrazione dallo schema: `pnpm db:generate` (RLS/GRANT/funzioni in migrazioni `--custom`, vedi `packages/db/migrations/0002_rls.sql`) · seed demo nell'ambiente di `pnpm dev`: `pnpm db:seed:demo` (api avviata, stessi dati di `demo/dati/`) — verificato (F-086)
- Auth (F-003): l'api richiede `AUTH_SECRET` (≥ 32 caratteri) e `AUTH_BASE_URL` nel `.env`; le mutazioni vogliono l'header `X-Requested-With: haccp`. Better Auth si usa solo via `auth.api.*` dentro le rotte di `apps/api/src/auth/rotte.ts`; le query drizzle stanno in `packages/db` (l'api non dipende da `drizzle-orm`: due copie con peer diversi rompono i tipi).
- PDF (F-076): modelli HTML in `packages/pdf-templates` (avvertenza Q-022 solo in `src/disclaimer.ts`), stampati dal worker con Chromium via `playwright-core` 1.56.1 (stessa versione di `@playwright/test` in e2e, `CHROMIUM_PATH` opzionale); richieste in `export_job`, job `export-pdf` — verificato
- CI (F-016): `.github/workflows/ci.yml` (lint+typecheck+test con Postgres di servizio, build PWA, E2E, `pnpm audit --audit-level high`); vulnerabilità indirette alte ⇒ `pnpm.overrides` nel `package.json` radice
- Produzione su VPS (F-333, senza container): `sudo infra/vps/installa.sh [--antivirus] [--crm]` (`--crm`: servizio facoltativo `haccp-crm`) su Ubuntu 24.04 (PostgreSQL 16, Caddy, Node 22, Chromium, servizi systemd `haccp-api`/`haccp-worker`/`haccp-migra`, file su disco in `/var/lib/haccp/file`); configurazione `/etc/haccp/haccp.env` da `infra/vps/haccp.env.example`, guida in `infra/README.md`; prova completa da zero `sudo infra/vps/prova.sh` solo su una macchina usa e getta (job CI «Installazione sul VPS») — verificato
- Operatore piattaforma (fuori dalle rotte delle aziende): `pnpm --filter @haccp/api ops:sblocca-codice -- --email … --operatore …` (F-236, sblocco del codice di accesso via email; sostituisce `ops:reset-2fa` di F-130), `pnpm --filter @haccp/api ops:accessi -- --email … [--limite 100]` (F-124, eventi di accesso compresi i falliti)
- DB nel codice: solo tramite `withTenant(db, ctx, fn)` / `withUtente(db, userId, fn)` di `@haccp/db` con il ruolo `app_user`; ogni nuova tabella con `tenant_id` segue la checklist di `docs/05` (il test in `packages/db/src/rls.test.ts` verifica RLS+FORCE+policy su tutte; `packages/db/src/isolamento.test.ts` vuole la tabella nuova e i suoi GRANT in `GRANT_ATTESI` e, se ha `sede_id`, la policy `sede_scope` o un'eccezione motivata; `apps/api/src/tenant/isolamento.test.ts` prova da solo ogni nuova rotta `/t/:tenantId/...`).
