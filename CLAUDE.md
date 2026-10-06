# CLAUDE.md — Regole permanenti del progetto HACCP SaaS

Questo file viene letto automaticamente all'inizio di ogni sessione. Le regole qui valgono sempre.

## Fonti di verità (leggile PRIMA di fare qualsiasi cosa)
1. `FEATURES.md` — backlog e stato di ogni feature. È l'unica fonte di verità su cosa è fatto e cosa manca.
2. `PROGRESS.md` — diario delle iterazioni (cosa è stato fatto, decisioni, problemi).
3. `DOMANDE_CONSULENTE.md` — requisiti normativi/di business aperti che non puoi decidere tu.
4. `docs/` — documenti di progetto (architettura, schema DB, API, wireframe, permessi).

## Protocollo di ogni iterazione (fino a 5 feature, una alla volta)
Un'iterazione completa **fino a 5 feature**, in sequenza: ogni feature segue per intero i passi 1–9 (DoD, stato, `PROGRESS.md`, commit) prima di passare alla successiva. Mai più feature `[~]` contemporaneamente.
1. Leggi `FEATURES.md` e `PROGRESS.md` (ultime 3 voci).
2. Scegli la **prima** feature con stato `[ ]` le cui dipendenze sono tutte `[x]`.
   - **Precedenza al "Percorso prioritario"** in testa a `FEATURES.md` (oggi il **percorso 4 — Programma completo in locale**: prima tutte le funzioni dimostrabili con `pnpm demo`, ognuna con i suoi dati in `demo/dati.ts`; il **percorso 5 — Pubblicazione** — log, CI, hardening, Docker di produzione, backup, monitoraggio — solo a percorso 4 esaurito): prendi la prima feature di quell'elenco che è `[ ]` con dipendenze soddisfatte; solo se non ce n'è nessuna segui l'ordine normale del backlog.
   - Salta quelle `[!]` (bloccate).
   - Se nessuna è disponibile, scrivi il motivo in `PROGRESS.md` e fermati (anche prima di arrivare a 5).
3. Segna la feature come `[~]` (in corso) in `FEATURES.md`.
4. Implementala rispettando i documenti in `docs/`. Se serve cambiare architettura o schema, aggiorna prima il documento in `docs/` e annotalo in `PROGRESS.md`.
5. Verifica la **Definition of Done** (sotto). Se un punto fallisce, correggi; non passare oltre.
6. Aggiorna `FEATURES.md`: `[x]`, data, file principali toccati.
7. Aggiungi una voce in `PROGRESS.md` (formato sotto).
8. Commit git con messaggio `feat(ID): descrizione`.
9. Se durante il lavoro scopri nuove feature o sotto-attività necessarie, **aggiungile** a `FEATURES.md` con un nuovo ID e le dipendenze, non implementarle ora.
10. Se hai completato meno di 5 feature in questa iterazione, torna al passo 1 per la successiva; altrimenti fermati. Fermati prima se un punto della DoD non si riesce a sistemare o se il contesto sta per esaurirsi: meglio 3 feature finite che 5 a metà.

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
- Tutti i valori HACCP (limiti, frequenze, soglie) devono essere **configurabili per azienda/sede** dal consulente. Nel codice usa solo valori di esempio chiaramente marcati come `// ESEMPIO – da definire dal consulente HACCP`.
- Se una feature dipende da una scelta normativa o professionale non definita: scrivi la domanda in `DOMANDE_CONSULENTE.md`, segna la feature `[!]` con il riferimento alla domanda e passa alla successiva.
- Mai scrivere nell'interfaccia o nei testi che il software è "certificato HACCP" o che garantisce la conformità.

## Formato voce PROGRESS.md
```
## YYYY-MM-DD — F-XXX Nome feature
- Fatto: ...
- Decisioni: ...
- Problemi / debito tecnico: ...
- Prossima feature suggerita: F-YYY
```

## Comandi del progetto
Stack: TypeScript, monorepo pnpm, React + Vite PWA, Fastify, PostgreSQL 16 + Drizzle (vedi `docs/04-architettura.md`).
Prerequisiti: Node 22 LTS, pnpm 9 (`corepack enable`, oppure `npm i -g pnpm@9` se corepack non è utilizzabile), Docker (Postgres/SeaweedFS/Mailpit/ClamAV di sviluppo e test).
Struttura: `apps/{web,api,worker}`, `packages/{shared,db,ui}`; i pacchetti interni esportano direttamente i sorgenti `.ts`. Configurazione: copia `.env.example` in `.env`.
Nota versioni: TypeScript resta su `~6.0` finché typescript-eslint non supporta TS 7.
- Install: `corepack enable && pnpm install` — verificato (F-001)
- Servizi di sviluppo: `docker compose -f infra/docker-compose.dev.yml up -d` (Postgres 16) — da verificare quando Docker è installato (Q-112) · **senza Docker:** `pnpm db:locale` (PostgreSQL 16 embedded, dati in `.pgdata/`, stessa porta/credenziali di `.env.example`; Ctrl+C o `pnpm db:locale:ferma`) — verificato (F-002)
- **Demo locale:** `pnpm demo` (senza Docker né `.env`: PostgreSQL embedded con dati in `.demo/`, migrazioni, api :3000 + worker + web :5173, email stampate nel terminale, file su disco; dati demo con utenti di prova caricati al primo avvio da `demo/dati.ts` tramite l'api, `pnpm demo:dati` li ristampa; `pnpm demo:reset` cancella i dati; istruzioni in `README.md`) — verificato (F-135, F-136). Le feature del percorso demo estendono `demo/dati.ts` con i propri dati
- Dev: `pnpm dev` (api :3000 + worker + web :5173 con proxy `/api`; usa `.env`) — verificato (F-001)
- Test: `pnpm test` (Vitest in ogni pacchetto; `packages/db` e `apps/api` ricreano e migrano da zero a ogni esecuzione rispettivamente `haccp_test` e `haccp_test_api`: usa `DATABASE_URL_TEST` + `DATABASE_ADMIN_URL` se definite, altrimenti avvia da solo un PostgreSQL 16 embedded temporaneo — nessun servizio richiesto) — verificato · E2E: `pnpm e2e` (Playwright, progetti `desktop` e `mobile` 360×740; `e2e/server.ts` usa lo stesso avvio di `pnpm demo` (`demo/ambiente.ts`) con DB ricreato da zero, api su :3100 e web su :5174 — nessun servizio richiesto; fixture in `e2e/test/fixture.ts`; browser: `pnpm --filter @haccp/e2e exec playwright install chromium` alla prima esecuzione, nel container cloud è già presente) — verificato (F-014)
- Lint/typecheck: `pnpm lint && pnpm typecheck` (ESLint typescript-eslint strict + Prettier; `tsc --noEmit` strict) — verificati · formattazione: `pnpm format`
- Build web: `pnpm --filter @haccp/web build` (genera anche service worker e manifest PWA) — verificato (F-006) · icone PWA da `apps/web/public/icona.svg`: `pnpm --filter @haccp/web icone` · testi UI solo in `apps/web/src/i18n/it.ts` (un test vieta testo hardcoded nei `.tsx`)
- Migrazioni: `pnpm db:migrate` · reset da zero: `pnpm db:reset && pnpm db:migrate` — verificati (F-002) · nuova migrazione dallo schema: `pnpm db:generate` (RLS/GRANT/funzioni in migrazioni `--custom`, vedi `packages/db/migrations/0002_rls.sql`) · seed demo nell'ambiente di `pnpm dev`: `pnpm db:seed:demo` (api avviata, stessi dati di `demo/dati.ts`) — verificato (F-086)
- Auth (F-003): l'api richiede `AUTH_SECRET` (≥ 32 caratteri) e `AUTH_BASE_URL` nel `.env`; le mutazioni vogliono l'header `X-Requested-With: haccp`. Better Auth si usa solo via `auth.api.*` dentro le rotte di `apps/api/src/auth/rotte.ts`; le query drizzle stanno in `packages/db` (l'api non dipende da `drizzle-orm`: due copie con peer diversi rompono i tipi).
- PDF (F-076): modelli HTML in `packages/pdf-templates` (avvertenza Q-022 solo in `src/disclaimer.ts`), stampati dal worker con Chromium via `playwright-core` 1.56.1 (stessa versione di `@playwright/test` in e2e, `CHROMIUM_PATH` opzionale); richieste in `export_job`, job `export-pdf` — verificato
- CI (F-016): `.github/workflows/ci.yml` (lint+typecheck+test con Postgres di servizio, build PWA, E2E, `pnpm audit --audit-level high`); vulnerabilità indirette alte ⇒ `pnpm.overrides` nel `package.json` radice
- Produzione self-hosted (F-090): `infra/docker-compose.prod.yml` + `infra/.env` (da `infra/.env.prod.example`), guida in `infra/README.md`; prova completa da zero `infra/smoke-test.sh` (Docker; qui il demone si avvia con `dockerd &` e serve `CA_AGGIUNTIVA=/root/.ccr/ca-bundle.crt`) — verificato
- Operatore piattaforma (fuori dalle rotte delle aziende): `pnpm --filter @haccp/api ops:reset-2fa -- --email … --operatore …` (F-130), `pnpm --filter @haccp/api ops:accessi -- --email … [--limite 100]` (F-124, eventi di accesso compresi i falliti)
- DB nel codice: solo tramite `withTenant(db, ctx, fn)` / `withUtente(db, userId, fn)` di `@haccp/db` con il ruolo `app_user`; ogni nuova tabella con `tenant_id` segue la checklist di `docs/05` (il test in `packages/db/src/rls.test.ts` verifica RLS+FORCE+policy su tutte; `packages/db/src/isolamento.test.ts` vuole la tabella nuova e i suoi GRANT in `GRANT_ATTESI` e, se ha `sede_id`, la policy `sede_scope` o un'eccezione motivata; `apps/api/src/tenant/isolamento.test.ts` prova da solo ogni nuova rotta `/t/:tenantId/...`).
