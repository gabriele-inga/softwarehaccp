# 04 — Architettura tecnica

Decisioni: Q-101 (stack), Q-102 (multi-tenant), Q-103 (auth), Q-104/Q-113 (hosting), Q-105 (offline).

## Vista d'insieme
```
 Smartphone / Tablet / PC (PWA)
        │  HTTPS
        ▼
 [IP pubblico del VPS UE]  ──► Caddy (TLS, header di sicurezza, compressione)
                                          ├── /        → file statici web (React PWA)
                                          └── /api/*   → api (Fastify, Node 22)
                                                        │
                        ┌───────────────────────────────┼─────────────────────┐
                        ▼                               ▼                     ▼
                 PostgreSQL 16 (RLS)       File su disco (F-333)    SMTP (email)
                        ▲
                        │ pg-boss (code su Postgres)
                  worker (Node 22): scheduler controlli attesi, notifiche, email, PDF (Chromium)
```

## Componenti e motivazioni

| Area | Scelta | Motivo |
|---|---|---|
| Linguaggio | TypeScript strict ovunque | Tipi condivisi client/server, un solo linguaggio |
| Monorepo | pnpm workspaces (+ `corepack enable`) | Pacchetti condivisi (`shared`, `db`, `ui`) |
| Frontend | React 19 + Vite + TanStack Router/Query, Tailwind + shadcn/ui (Radix, accessibile) | SPA leggera, PWA offline più semplice che con un framework SSR. Dettagli (F-006): Tailwind v4 con i token in `packages/ui/src/tema.css` (`@theme`: neutri, primario, stati ok/attenzione/critico con contrasto AA verificato da test); componenti in stile shadcn (cva + Radix Slot) in `packages/ui`; rotte definite in codice in `apps/web/src/router.tsx`; shell con sidebar (≥ md) e barra inferiore (max 5 voci) |
| PWA | vite-plugin-pwa (Workbox), manifest, installabile | Una sola base di codice per smartphone, tablet e PC (Q-106) |
| Offline | Coda IndexedDB (Dexie) per le registrazioni; ID UUID v7 generati dal client; endpoint idempotenti | Compilazione in cella frigo / cantina (Q-105) |
| QR | `qrcode` (generazione PDF etichette), BarcodeDetector con fallback `@zxing/browser` (scansione) | Nessuna app nativa necessaria |
| Backend | Fastify 5 + `fastify-type-provider-zod`, OpenAPI generato dagli schemi | Veloce, schemi Zod condivisi, documentazione automatica |
| DB | PostgreSQL 16, Drizzle ORM + migrazioni SQL versionate (drizzle-kit) | Standard, RLS nativa, JSONB per i campi configurabili |
| Multi-tenant | Schema condiviso + `tenant_id` + **RLS** (vedi sotto) | Economico, sicuro contro i bug applicativi |
| Auth | Better Auth (self-hosted, cookie httpOnly `SameSite=Lax`, sessioni in DB); verifica in due passaggi con codice via email per i ruoli scelti dall'azienda (F-236, al posto della TOTP di F-011); PIN operatore via plugin custom | Dati nel nostro DB, nessun costo per utente (Q-103) |
| Password/PIN | argon2id | Standard attuale |
| Autorizzazione | RBAC + override per sede in `packages/shared/src/permessi.ts`, verificato nel service | Una sola fonte di verità, testabile |
| Storage | File su disco del VPS (F-333: cartella `FILE_CARTELLA` assoluta, inclusa nei backup) oppure qualsiasi S3 compatibile UE. URL firmati a scadenza breve; SHA-256 salvato | Portabile. Implementazione (F-012): AWS SDK v3 path-style dietro l'interfaccia `ArchivioFile` (`apps/api/src/file/archivio.ts`); il browser carica e scarica direttamente con URL firmati di 5 minuti (endpoint pubblico `S3_ENDPOINT_PUBBLICO` se diverso da quello interno); chiavi `t/<tenant>/<file>`; l'api rilegge l'oggetto solo alla conferma. Tipi ammessi: PDF, JPEG, PNG, WebP, riconosciuti dai primi byte; dimensione massima `FILE_DIMENSIONE_MAX_MB`. Senza S3 (F-134, in produzione dal 2026-12-14 con F-333): `archivioLocale` su disco (`FILE_CARTELLA`) con URL firmati HMAC serviti dall'api su `/api/v1/file-locali/…` (esclusi dal controllo anti-CSRF: li protegge la firma); in produzione la config vuole un percorso assoluto. SeaweedFS e la compose di F-090 sono stati tolti con Docker (Q-112, decisione del 2026-12-13) |
| Anteprima dei file | Visualizzatore unico `AnteprimaFile` (F-237, `apps/web/src/componenti/anteprima/`): il browser legge il contenuto con `fetch` dall'URL firmato (il `Content-Disposition: attachment` non scarica nulla) e riconosce il tipo dai primi byte. PDF con **pdf.js** (`pdfjs-dist`, build legacy con polyfill per i browser meno recenti, pagina per pagina su canvas, worker della stessa origine), immagini con zoom, Word `.docx` convertito con **mammoth** e ricostruito con una lista di elementi ammessi (`sanifica.ts`), testo/CSV/JSON come testo semplice, ZIP come elenco dei file; `.doc` e tipi sconosciuti solo metadati + "Scarica". HTML/SVG mai interpretati. Motori caricati solo all'apertura (import dinamico, fuori dalla precache della PWA) | Niente iframe/`object`: Safari iOS e Chrome Android non mostrano i PDF incorporati e la CSP resta invariata (`frame-src`/`object-src` chiusi, `frame-ancestors 'none'`). Nessuno scaricamento automatico: "Scarica" chiede un nuovo URL (evento `scarica`) |
| Code/job | pg-boss | Nessun Redis (Q-111) |
| Email | Nodemailer via SMTP (provider UE in prod; in dev le email si stampano nel terminale, F-133); template in italiano. Invio **solo dal worker** con il job `email` (F-009): i dati in coda sono `{ modello, destinatario: { utenteId }, parametri }`, l'indirizzo si legge dal DB all'invio (utente attivo) | Semplice |
| PDF | Playwright/Chromium nel worker, template HTML in `packages/pdf-templates` | Layout ricchi, CSS di stampa (Q-110) |
| i18n | i18next con namespace; solo `it` (Q-109). Testi in `apps/web/src/i18n/it.ts` con chiavi tipizzate; un test (`testi-hardcoded.test.ts`) vieta testo JSX e `aria-label`/`title`/`alt`/`placeholder` letterali nei componenti | Predisposto per altre lingue |
| Test | Vitest (unit + integrazione su Postgres reale), Playwright (E2E desktop + viewport mobile), axe-core | DoD. E2E (F-014) nel pacchetto `e2e/`: `server.ts` come `webServer` di Playwright avvia PostgreSQL embedded, api e web su porte dedicate; utenti creati con l'api reale; il codice via email si legge dalla coda `email` di pg-boss (negli E2E non c'è il worker), aziende nel DB finché non esiste la rotta |
| Lint | ESLint (typescript-eslint strict) + Prettier; `tsc --noEmit` | DoD |
| Log | pino (JSON), request-id, nessun dato personale nei log oltre a user_id/tenant_id | GDPR |
| Monitoraggio | endpoint `/health` e `/ready` (DB, file e battito del worker, F-092) interrogato da un controllo di disponibilità esterno; allarmi email all'operatore (disco pieno, backup, integrità audit); log nel journal con rotazione (1 GB, 90 giorni ESEMPIO); Sentry (regione UE) o GlitchTip, opzionale | Senza dipendenze obbligatorie; guida in `infra/README.md` |
| CI | GitHub Actions: lint, typecheck, test con Postgres service, E2E, build immagini | |

## Strategia multi-tenant (dettaglio)
- Ogni tabella di dominio ha `tenant_id uuid not null`; le tabelle legate a una sede hanno anche `sede_id`.
- L'app si collega al DB con il ruolo `app_user` (**non** proprietario delle tabelle, **senza** `BYPASSRLS`). Le migrazioni girano con `app_owner`.
- Ogni richiesta autenticata apre una transazione e imposta il contesto con `set_config(..., true)` (equivalente a `SET LOCAL`):
  - `app.tenant_id` = uuid del tenant
  - `app.user_id` = uuid dell'utente
  - `app.sedi` = elenco uuid delle sedi consentite, oppure `*` per tutte
- Policy tipo (su ogni tabella tenant-scoped):
  ```sql
  ALTER TABLE x ENABLE ROW LEVEL SECURITY;
  ALTER TABLE x FORCE ROW LEVEL SECURITY;
  CREATE POLICY tenant_isolation ON x
    USING (tenant_id = app_tenant_id())
    WITH CHECK (tenant_id = app_tenant_id());
  -- solo per tabelle con sede_id:
  CREATE POLICY sede_scope ON x AS RESTRICTIVE
    USING (app_sede_consentita(sede_id))
    WITH CHECK (app_sede_consentita(sede_id));
  ```
- `app_tenant_id()` / `app_user_id()` = `nullif(current_setting('app.…', true), '')::uuid`: senza contesto valgono NULL e **nessuna riga** è visibile né scrivibile (fail-closed, senza errori anche su connessioni del pool già usate). `app_sede_consentita(sede_id)` legge `app.sedi` (`*` = tutte, vuoto = nessuna).
- Helper in `packages/db`: `withTenant(db, ctx, fn)` (tenant + utente + sedi) e `withUtente(db, userId, fn)` (solo utente: vede in lettura le proprie membership in tutti i tenant, le relative sedi e i tenant delle membership attive, policy `membership_propria`, `membership_sede_propria` e `tenant_membro`).
- Tabelle globali senza RLS: `utente`, `sessione`, `account_auth`, `verifica_auth` (accessibili solo dal modulo `auth`/`accessi`, con query filtrate per `user_id`). `membership` ha la RLS (decisione F-002): `tenant_isolation` + `membership_propria` in sola lettura.
- Ruoli: `app_owner` (NOLOGIN, proprietario di DB/tabelle; le migrazioni girano con `SET ROLE app_owner` da una connessione superutente `DATABASE_ADMIN_URL`), `app_user` (LOGIN, NOSUPERUSER, NOBYPASSRLS; GRANT minimi per tabella nelle migrazioni).
- Sviluppo/test senza Docker (Q-112): `pnpm db:locale` avvia un PostgreSQL 16 reale dal pacchetto `embedded-postgres`; i test di integrazione, se `DATABASE_URL_TEST`/`DATABASE_ADMIN_URL` non sono definite, ne avviano uno temporaneo.
- Un test automatico (F-085) enumera tutte le tabelle con colonna `tenant_id` e fallisce se mancano RLS/FORCE o la policy.
- **Il worker** esegue i job per tenant con lo stesso `withTenant`, un tenant alla volta.
- Enterprise: il DB dedicato per tenant è possibile perché nessuna query dipende dalla condivisione.

## Contesto richiesta
`ctx = { userId, tenantId, membershipId, ruolo, sediConsentite, permessi, deviceId?, ip, userAgent, requestId }`
- `tenantId` arriva dal path `/api/v1/t/:tenantId/...` ed è **sempre** validato contro una membership attiva e non scaduta.
- Implementazione (F-004): `ambitoTenant()` in `apps/api/src/tenant/ambito.ts` registra le rotte dei moduli sotto `/t/:tenantId` e imposta `req.ctx` (`{ userId, tenantId, membershipId, statoTenant, ruolo, sedi, override, ip, userAgent, requestId }`; F-122: tenant `disdetto` ⇒ 404, tenant `sospeso` ⇒ solo GET/HEAD/OPTIONS, altrimenti 403 `TENANT_SOSPESO`); i service chiamano `richiedi(ctx, funz, requisito, sedeId?)` (403 `PERMESSO_NEGATO`, 404 se la sede è fuori ambito) e `withTenant(db, contestoDb(ctx), …)`.
- Sessione dispositivo condiviso: il dispositivo è legato a **una sede**; l'utente con PIN ottiene una sessione breve (timeout di inattività configurabile per sede).

## Offline (MVP base → Pro completo)
- MVP: il service worker mette in cache la shell e la lista "Oggi" dell'ultima sincronizzazione; le registrazioni offline vanno in una coda IndexedDB e alla riconnessione `POST /registrazioni` (idempotente sull'`id` del client). Il server salva `eseguita_il` (dispositivo) e `ricevuta_il` (server) e marca `offline=true`.
- Conflitti: le registrazioni sono append-only, quindi non ci sono conflitti di aggiornamento. Se il punto di controllo è stato disattivato nel frattempo, la registrazione viene accettata e marcata con un avviso.
- Pro: cache completa dei dati di riferimento, pagina di stato della sincronizzazione, gestione del cambio utente con coda non vuota.

## Deploy su VPS UE senza container (Q-104, Q-112, F-333)
- **Ambiente:** un VPS in UE (Hetzner/Scaleway/OVH o simili) con **Ubuntu 24.04**; 2 vCPU, 4 GB di RAM senza antivirus, 8 GB con l'antivirus (valori indicativi, da verificare con l'uso reale). Niente server in casa, niente tunnel né UPS (decisione del 2026-12-13).
- **Installazione e aggiornamento:** `infra/vps/installa.sh` (guida in `infra/README.md`): pacchetti di sistema (PostgreSQL 16 di Ubuntu, Caddy dal repository ufficiale, Node 22 da NodeSource, ClamAV facoltativo con `--antivirus`), rilascio costruito in `/opt/haccp/rilasci/<data-ora>` con `pnpm deploy --prod` per api, worker e db più la build della PWA, collegamento `/opt/haccp/corrente`, Chromium dei PDF scaricato da Playwright alla versione di `playwright-core`. Servizi systemd `haccp-api`, `haccp-worker` (utente `haccp`, file system in sola lettura tranne `/var/lib/haccp`) e `haccp-migra` (migrazioni idempotenti prima di ogni avvio, unico a ricevere il superutente del DB). Configurazione in `/etc/haccp/*.env`, leggibile solo da root.
- **Rete (F-093, Q-113: IP pubblico, niente tunnel né UPS):** da Internet entrano solo SSH (solo con chiave), 80 e 443 (TCP, e UDP per HTTP/3), chiusi dal firewall `ufw` che configura `installa.sh`; Caddy fa TLS con Let's Encrypt e HSTS. Api (127.0.0.1:3000), PostgreSQL e clamd ascoltano solo in locale. Aggiornamenti di sicurezza automatici (`unattended-upgrades`).
- **Prova:** `infra/vps/prova.sh` su un runner Ubuntu pulito a ogni CI (installazione, controlli, secondo giro come aggiornamento).
- **Ripristino su un altro VPS:** stessa installazione + restore del backup (F-091) + cambio DNS.

## Backup e restore (F-091, sul VPS di F-333)
- **Cosa:** ogni notte (`haccp-backup.timer`, 02:15 ora di Roma) `pg_dump` del database in formato custom, cartella dei file caricati (`/var/lib/haccp/file`), ancore della catena di audit (`/var/lib/haccp/ancore-audit`, F-123) e `/etc/haccp/haccp.env`, in un repository **restic cifrato** (`infra/vps/backup/backup.sh`).
- **Dove:** off-site obbligatorio, in un altro datacenter UE (S3 compatibile o SFTP) indicato in `/etc/haccp/backup.env`; la chiave (`RESTIC_PASSWORD`) va tenuta anche fuori dal VPS. Così le ancore dell'audit non stanno solo sul volume del DB.
- **Conservazione:** ESEMPIO dal default di Q-206: 7 giornalieri e 13 settimanali (circa 90 giorni), nessun mensile; configurabile in `backup.env`. Differenza da Q-206: niente WAL archiving (PITR), il punto di ripristino più vicino è il dump della notte prima (RPO fino a 24 ore); la copia off-site è giornaliera invece che settimanale.
- **Prova di ripristino** mensile (`haccp-prova-ripristino.timer`, il primo del mese alle 03:45): l'ultimo snapshot in un DB e una cartella temporanei, con controlli su migrazioni, aziende, file e ancore.
- **Allarme:** gli esiti stanno in `/var/lib/haccp/stato-backup/*.json`; il job `controllo-backup` del worker manda `backup.fallito` all'operatore se un backup o una prova falliscono o se manca un backup riuscito da più di 30 ore.
- **Ripristino reale:** `CONFERMA=si /opt/haccp/corrente/backup/ripristina.sh [snapshot] [--con-configurazione]` (guida in `infra/README.md`); tutto il ciclo è provato da `infra/vps/prova.sh` nella CI.

## Ambiente di sviluppo
- Node 22 LTS, pnpm via `corepack enable`.
- Nessun servizio da installare: `pnpm demo` (tutto in locale), `pnpm db:locale` (PostgreSQL 16 embedded per `pnpm dev`), `pnpm test` ed E2E avviano da soli un PostgreSQL embedded. Docker non serve (Q-112, F-333).

## Sicurezza (sintesi — dettagli in `10-gdpr-sicurezza.md`)
TLS ovunque, header di sicurezza (CSP stretta, HSTS, frame-ancestors none; l'unica risposta HTML dell'api, l'anteprima del manuale F-210, ha una CSP propria ancora senza script e con `frame-ancestors 'none'`, mostrata nella PWA in un iframe `sandbox=""` via `srcdoc` che eredita la CSP della PWA: nessuna modifica agli header globali), rate limiting e blocco temporaneo dopo N tentativi (limitatore in memoria, F-082), protezione CSRF (cookie SameSite + header custom obbligatorio sulle mutazioni), validazione Zod su ogni input, upload con controllo di tipo/dimensione (antivirus nel Pro), segreti in `.env` non versionato, dipendenze controllate (`pnpm audit`, Renovate).
