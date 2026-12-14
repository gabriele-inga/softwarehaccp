# 10 — GDPR, sicurezza, conservazione dei registri

> Questo documento descrive le **misure tecniche** del software. Informative, DPA, registro dei trattamenti e valutazioni (DPIA, controllo a distanza dei lavoratori) vanno redatti o validati da un **legale / DPO** (Q-021, Q-022, Q-024).

## Ruoli privacy (ipotesi Q-204)
| Soggetto | Ruolo GDPR |
|---|---|
| Azienda cliente (tenant) | **Titolare** dei dati di dipendenti, registri, documenti |
| Noi (fornitore SaaS, anche in self-hosting) | **Responsabile** ex art. 28 → serve un DPA con ogni cliente |
| Consulente esterno | Autonomo titolare o responsabile del cliente, secondo il suo contratto (da definire con il legale) |
| Sub-responsabili | Solo quelli effettivamente usati: provider SMTP, storage di backup off-site, Sentry (se attivato). Elenco pubblicato e aggiornato |

## Dati trattati e minimizzazione
| Categoria | Esempi | Note |
|---|---|---|
| Identificativi dei dipendenti | nome, cognome, email (facoltativa), mansione | Email non obbligatoria per chi usa il PIN |
| Dati di attività | chi ha registrato cosa e quando | Solo ai fini della tracciabilità HACCP. **Niente** geolocalizzazione, **niente** report di produttività individuale (Q-021) |
| Attestati di formazione | tipo, date, file | Nessun dato sanitario richiesto; l'UI invita a non caricare certificati medici |
| Foto | foto di prodotti/ambienti | Avviso in UI: "Non fotografare persone" |
| Dati tecnici | IP, user agent, log di accesso | Retention log applicativi ESEMPIO 90 giorni; audit log vedi Q-005 |
| Dati di aziende e fornitori | ragione sociale, P.IVA | Non personali (tranne le ditte individuali) |
| Titolare o legale rappresentante (F-171) | nome, cognome, codice fiscale, qualifica, telefono, email | Tutti facoltativi; letti con `anagrafica` in lettura, modificati da Admin/Consulente. Mai nell'intestazione dei PDF; nell'audit solo i nomi dei campi cambiati, non i valori |
| Accesso dell'organo di controllo (F-172) | IP e user agent di chi apre il link; i dati delle sezioni scelte | Nessun account per l'ispettore. L'azienda sceglie le sezioni a ogni generazione: la proposta iniziale esclude quelle con dati personali (`anagrafica` con il titolare, `attestati` con i nomi degli addetti), segnalate nell'interfaccia. Default Q-208 da validare con un legale/DPO |

Nessuna categoria particolare (art. 9) prevista. Se un cliente ne carica, resta sotto la sua responsabilità: da scrivere nei termini di servizio.

## Diritti degli interessati
- **Accesso / portabilità:** export dei dati personali di un utente (JSON) + export completo del tenant (F-080).
- **Rettifica:** i dati anagrafici si modificano liberamente; le **registrazioni HACCP non si riscrivono**, si correggono con una nuova versione (Q-006).
- **Cancellazione:** conflitto potenziale con l'obbligo di conservare i registri (Q-005). Default proposto (Q-024): disattivazione dell'utente + **pseudonimizzazione** dell'anagrafica (`Utente cessato #1234`) mantenendo l'integrità dei registri; la mappatura inversa resta al titolare per il periodo di conservazione. **Da validare con un legale.**
- **Titolare o legale rappresentante dell'azienda (F-171):** non è necessariamente un utente. Accesso/portabilità: `GET /t/:t/azienda/dati-legali/titolare/export` (JSON) e l'export completo del tenant; rettifica dalla pagina "Titolare, SCIA e visura"; cancellazione: `DELETE /t/:t/azienda/dati-legali/titolare` svuota i campi (nessun obbligo di conservazione noto su questi dati, la riga dell'azienda resta per i dati dell'impresa). L'audit registra chi ha esportato, modificato o cancellato e quali campi, mai i valori, così la cancellazione non lascia copie nell'audit (i backup seguono la loro rotazione).
- **Opposizione / limitazione:** gestite su richiesta dal titolare tramite il supporto.

## Conservazione (retention)
| Dato | Default | Stato |
|---|---|---|
| Registrazioni, NC, piano, documenti HACCP | **Nessuna cancellazione automatica** | Q-005 aperta: la durata la definisce il consulente/legale, poi diventa configurabile per tipo (F-106) |
| Audit log | Nessuna cancellazione automatica | Q-005 |
| Sessioni scadute, token | Eliminati dopo 30 giorni (ESEMPIO) dal job notturno `pulizia-auth` del worker (F-120), soglia `PULIZIA_AUTH_GIORNI` | tecnico |
| Log applicativi | 90 giorni (ESEMPIO) | tecnico |
| Export generati | Scaricabile per 7 giorni (`GIORNI_VALIDITA_EXPORT`), poi il PDF è eliminato dal job orario `pulizia-export` (F-162); la richiesta resta senza file. Durata confermata da Robert il 2026-12-13 | tecnico |
| Tenant disdetto | Sola lettura per N giorni → export → cancellazione (Q-204). Tecnicamente (F-122): il periodo di sola lettura usa lo stato `sospeso`; `disdetto` = servizio cessato, tenant inaccessibile in attesa della cancellazione | da confermare |
| Backup | Ciclo di rotazione (vedi `04-architettura.md`) | Q-206 |

## Misure di sicurezza
**Accesso**
- Password: minimo 12 caratteri, controllo contro una lista locale di password compromesse, argon2id.
- **Dal 2026-12-11 (F-236) la verifica in due passaggi è un codice monouso via email** chiesto dopo la password ai ruoli scelti dall'Amministratore dell'azienda (default nessuno; con più aziende vale la più severa). Codice di 6 cifre da CSPRNG, valido 10 min, sfida di 15 min legata a un cookie HttpOnly, al massimo 5 codici errati per sfida e 3 invii (uno ogni 60 s), 10 codici errati per account in 15 min ⇒ blocco (sblocco assistito `ops:sblocca-codice`); limiti per IP su verifica e reinvio (tutti valori ESEMPIO in `CODICE_EMAIL`). Nel DB solo l'HMAC del codice (chiave derivata da `AUTH_SECRET`, legato alla sfida) e l'hash del token; il codice in chiaro esiste solo nell'email e nel job della coda `email` finché pg-boss lo conserva (come i token dei link di recupero password). Nessuna sessione prima del codice: le altre rotte rispondono 401. La TOTP (tabella `due_fattori`, rotte `/auth/2fa/*`, chiave `DUE_FATTORI_CHIAVE`, `ops:reset-2fa`) è stata tolta: chi l'aveva attiva entra con email e password più, se il suo ruolo lo richiede, il codice via email. Storico (F-235, 2026-12-10: TOTP non più obbligatoria né attivabile): 2FA TOTP obbligatoria per Admin e Consulente; codici di backup. Implementazione (F-011): TOTP RFC 6238 (SHA-1, 30 s, 6 cifre, ±1 intervallo, un codice per intervallo), 10 codici di backup salvati come hash, sfida di 5 minuti con al massimo 5 codici errati. Finché un Admin/Consulente non la attiva, le rotte `/t/:t/…` rispondono 403 `DUE_FATTORI_DA_ATTIVARE` e la web app porta alla pagina di attivazione.
- PIN operatore 4–6 cifre **solo** su dispositivo abbinato; lockout dopo 5 tentativi (ESEMPIO) per utente e dispositivo; sessione breve.
- Sessioni: cookie `HttpOnly; Secure; SameSite=Lax`, rotazione al login, scadenza per inattività, revoca da profilo ("esci da tutti i dispositivi").
- Link in sola lettura per l'organo di controllo (F-172): token casuale di 32 byte, nel DB solo lo SHA-256; durata scelta alla generazione (massimo 7 giorni, parametro tecnico), revocabile, uno per sede; il token sta nel frammento dell'URL e nell'header `x-accesso-ispettore` (mai nei log né nel Referer); ricerca senza contesto con una funzione SECURITY DEFINER che restituisce solo azienda e sede, poi letture RLS nella sola sede del link in una transazione di sola lettura; solo GET; aperture, scaricamenti, generazioni e revoche nell'audit; limiti di frequenza per IP e sui token non validi.
- Rate limiting su login, reset e PIN; messaggi di errore generici. Implementazione (F-082): limiti per IP, blocco temporaneo dell'account dopo 10 login falliti in 15 minuti, limite per email sul recupero; dettagli in `docs/06`.

**Applicazione**
- RLS PostgreSQL + controlli nel service (defense in depth); 404 per risorse di altri tenant.
- Validazione Zod di ogni input; query parametrizzate (Drizzle); nessun HTML utente renderizzato senza sanitizzazione (il markdown del piano passa per DOMPurify).
- Header: CSP stretta (`default-src 'self'`), HSTS, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, `frame-ancestors 'none'`, `Permissions-Policy` (camera solo `self`).
- CSRF: SameSite + header custom obbligatorio sulle mutazioni.
- Upload: whitelist dei tipi MIME (PDF, JPEG, PNG, WebP; HEIC convertito), controllo magic bytes, dimensione massima configurabile, nome file rigenerato, download con `Content-Disposition: attachment`; antivirus ClamAV nel Pro.
- File accessibili solo tramite URL firmati a scadenza breve (≤ 5 min), dopo il controllo dei permessi.
- Segreti in `.env` (mai nel repo). Dal 2026-12-11 (F-236) non ci sono più segreti TOTP da cifrare (la chiave `DUE_FATTORI_CHIAVE` non serve più ed è ignorata se presente).
- Dipendenze: lockfile, `pnpm audit` in CI, aggiornamenti Renovate.

**Infrastruttura (self-hosted)**
- Disco cifrato (LUKS/BitLocker), aggiornamenti automatici di sicurezza del sistema operativo, firewall (solo tunnel in uscita o 443), SSH solo a chiave.
- Postgres e l'api **non esposti** su Internet: ascoltano solo su 127.0.0.1 del VPS, davanti c'è Caddy (F-333); il firewall lascia entrare solo SSH con chiave, 80 e 443 (F-093); entrambe le cose sono verificate da `infra/vps/prova.sh`; i file stanno su disco in `/var/lib/haccp/file` e passano dall'api con URL firmati a scadenza breve.
- Backup cifrati (restic) ogni notte in un altro datacenter UE, conservati circa 90 giorni (ESEMPIO, Q-206), prova di ripristino mensile automatica con allarme (F-091, `infra/README.md`). I dati cancellati dall'app restano nei backup fino alla loro rotazione.
- UPS consigliato; monitoraggio di uptime ed errori.

**Organizzative (da predisporre, non codice)**
- Registro dei trattamenti (art. 30) come responsabile.
- Procedura data breach: rilevazione → valutazione → comunicazione al titolare **senza ingiustificato ritardo** (il titolare ha 72 h verso il Garante, art. 33): da formalizzare con il legale.
- DPIA: valutare con il DPO se necessaria (Q-021).

## Integrità e valore probatorio dei registri
- Registrazioni append-only con doppio timestamp (dispositivo/server), autore, dispositivo, versione.
- Hash per registrazione + catena hash dell'audit log per tenant.
- Export PDF con hash SHA-256 in calce e data/ora di generazione.
- Firma elettronica semplice su approvazioni e chiusure (Q-016). Il valore legale di questi strumenti va valutato da un legale: **l'interfaccia non ne dichiara l'efficacia probatoria**.
