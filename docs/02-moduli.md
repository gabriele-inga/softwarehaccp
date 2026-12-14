# 02 — Funzionalità e struttura dei moduli

## Moduli applicativi

| Codice | Modulo | Contenuto | Piano |
|---|---|---|---|
| `core` | Piattaforma | Tenant, contesto richiesta, RLS, feature flag, job, email, storage file, PDF | tutti |
| `auth` | Autenticazione | Login email/password, magic link, verifica in due passaggi con codice via email (F-236), dispositivi condivisi + PIN, sessioni | tutti |
| `accessi` | Utenti e permessi | Membership, ruoli, permessi per sede × funzionalità, inviti, auditor a scadenza | tutti |
| `anagrafica` | Azienda | Dati azienda, sedi, locali/aree, addetti, fornitori, attrezzature | tutti |
| `piano` | Piano HACCP | Sezioni, descrizione attività, fasi di processo/diagrammi, analisi pericoli, CCP/CP, limiti, monitoraggio, azioni correttive, verifiche, revisioni, riferimenti normativi | tutti |
| `registri` | Checklist e registri | Modelli di registro, punti di controllo, pianificazione, controlli attesi, registrazioni, correzioni, QR, foto, offline | tutti |
| `nc` | Non conformità | Apertura manuale/automatica, gravità, azioni, verifica, chiusura, storico | tutti |
| `documenti` | Documenti | Archivio, categorie, versioni, scadenze, approvazione | tutti |
| `formazione` | Formazione | Attestati per addetto, scadenze | tutti |
| `manutenzioni` | Manutenzioni | Attrezzature, manutenzioni programmate, interventi | tutti |
| `notifiche` | Alert e notifiche | Regole, centro notifiche in-app, email, digest, (Pro) web push | tutti / Pro |
| `dashboard` | Dashboard | Riquadri operativi, indice di completamento, andamento storico, multi-sede | tutti |
| `export` | Esportazioni | PDF registri/piano/NC, pacchetto ispezione, export completo dati | tutti |
| `audit` | Audit trail | Log append-only con catena hash, consultazione, verifica | tutti |
| `privacy` | GDPR | Informative, export portabilità, gestione utente cessato | tutti |
| `consulenza` | Consulente | "I miei clienti", cambio azienda, (Enterprise) studio/white-label | tutti / Ent. |
| `integrazioni` | Integrazioni | API pubblica, SSO, sensori, firma avanzata | Enterprise |

## Funzionalità della specifica → moduli

| # Specifica | Funzionalità | Modulo | Note / domanda |
|---|---|---|---|
| 1 | Ragione sociale, P.IVA/CF, tipologia attività | anagrafica | Solo validazione formale di P.IVA/CF |
| 1 | Sedi e locali, numero sedi | anagrafica | Numero di sedi derivato dai record, limitato dal piano (Q-203) |
| 1 | Responsabile HACCP, addetti | anagrafica, accessi | Un addetto può non avere un account utente |
| 2 | Descrizione attività, diagrammi, pericoli, CCP/CP, limiti, monitoraggio, azioni, verifiche | piano | Metodo configurabile (Q-002, Q-003, Q-004) |
| 2 | Revisione del piano | piano | Workflow + snapshot (Q-018) |
| 3 | Temperature, ricevimento merci, pulizie, infestanti, scadenze, manutenzioni, acqua, oli, cottura/raffreddamento, controlli custom | registri (+ manutenzioni) | **Motore unico di registri configurabili**: i tipi sono template strutturali senza valori (Q-008…Q-014) |
| 4 | Alert: attività in scadenza, controlli non effettuati, fuori limite, documenti/formazione/manutenzioni in scadenza; app/email/dashboard | notifiche | Web push nel Pro (Q-106, Q-108) |
| 5 | NC: automatica/manuale, descrizione, data, responsabile, azione correttiva, verifica, foto, storico | nc | Q-019, Q-020 |
| 6 | Documenti: upload, scadenze, versioni, firma/approvazione, archivio, export PDF | documenti, export | Firma elettronica semplice (Q-016) |
| 7 | Dashboard: completate, mancanti, NC aperte, fuori limite, scadenze, indicatori, andamento | dashboard | "Indice di completamento", non "conformità" (Q-025) |
| 8 | Ruoli: Admin, Resp. HACCP, Dipendente, Consulente, Auditor; permessi per sede/funzionalità | accessi | Vedi `08-ruoli-permessi.md` |
| 9 | Multi-sede con dati separati | core, accessi | `sede_id` + RLS |
| 10 | PWA, QR, foto, firma, checklist, inserimento rapido | registri, frontend | Offline base nell'MVP (Q-105) |
| IT | Riferimenti normativi, storico modifiche, tracciabilità, conservazione, accessi, audit log, export, GDPR, backup | piano, audit, export, privacy, ops | Q-001, Q-005 |

## Struttura del codice (monorepo pnpm)
```
apps/
  web/            React + Vite PWA (UI, service worker, coda offline)
  api/            Fastify (moduli sotto src/modules/<modulo>/{routes,service,repo,schemas}.ts)
  worker/         job pg-boss: scheduler controlli attesi, notifiche, email, PDF
packages/
  shared/         schemi Zod, tipi, enum, permessi, calcolo limiti/frequenze (puro, testato)
  db/             schema Drizzle, migrazioni SQL, policy RLS, seed
  pdf-templates/  template HTML degli export
  ui/             componenti (shadcn/ui) e design token
infra/
  vps/            installa.sh, prova.sh, Caddyfile, unità systemd, esempio di configurazione
e2e/              test Playwright
docs/
```

**Regola di dipendenza:** `routes → service → repo`. Solo il `repo` parla col DB, e sempre dentro `withTenant(ctx, tx => …)`. I permessi si controllano nel `service` tramite `can(ctx, funzionalita, livello, sedeId)`. L'audit log si scrive nel `service`, nella stessa transazione della modifica.
