# 06 — API principali (REST, JSON)

- Base: `/api/v1`. Tutte le risorse di un'azienda stanno sotto `/api/v1/t/:tenantId/…`. Il server verifica la membership attiva e imposta il contesto RLS.
- Auth: cookie di sessione `__Secure-haccp.session_token` (`HttpOnly; Secure; SameSite=Lax`), gestito da Better Auth tramite `auth.api.*` dietro le nostre rotte (il suo handler HTTP non è esposto). Le mutazioni (POST/PUT/PATCH/DELETE) senza l'header `X-Requested-With: haccp` ricevono 403 `CSRF` (hook globale, F-003).
- Validazione: schemi Zod in `packages/shared` (input in `auth.ts`…, risposte in `api.ts`), dichiarati nelle rotte con `fastify-type-provider-zod` (F-007): l'input non valido ⇒ 400 `VALIDAZIONE` con `dettagli` = errori per campo; la risposta è serializzata dallo schema (campi non dichiarati rimossi, risposta non conforme ⇒ 500). L'OpenAPI è generato dagli stessi schemi su `/api/docs` (JSON: `/api/docs/json`), attivo solo se `API_DOCS=true` o, in sua assenza, con `NODE_ENV` diverso da `production` (dev/staging). Nelle rotte sotto `/t/:tenantId` il parametro è validato dall'ambito (uuid non valido ⇒ 404, non 400).
- Client web (F-007, `apps/web/src/api/`): `richiesta()` invia sempre `X-Requested-With: haccp` e i cookie della stessa origine, valida la risposta con lo schema condiviso e trasforma ogni fallimento in `ErroreApi` (stato 0 = rete assente); `mappaErrore()` ⇒ 401 (salvo `CREDENZIALI_NON_VALIDE`) porta a `/accesso?ritorno=…`, gli altri codici diventano un messaggio in italiano (`errori` in `i18n/it.ts`, componente `AvvisoErrore`). TanStack Query ritenta solo su rete assente/5xx, mai le mutazioni.
- Errori: `{ "errore": { "codice": "PERMESSO_NEGATO", "messaggio": "…", "dettagli": {…} } }`. Codici HTTP: 400 validazione, 401 non autenticato, 403 permesso (`PERMESSO_NEGATO`; `TENANT_SOSPESO` per le mutazioni su un tenant sospeso, in sola lettura), 404 (anche per risorse di altri tenant: **mai 403**, per non rivelarne l'esistenza), 409 conflitto/stato, 422 regola di dominio, 429 rate limit.
- Paginazione: `?cursore=…&limite=50` → `{ dati: [], prossimoCursore }`. Filtri data: `dal`, `al` (ISO 8601).
- Idempotenza: `POST` di registrazioni con `id` generato dal client; header `Idempotency-Key` per le altre creazioni offline-safe.
- Colonna **Perm.** = funzionalità:livello minimo (vedi `08-ruoli-permessi.md`). **Audit** = scrive `audit_log`.

## Auth e sessione
| Metodo | Path | Descrizione | Perm. |
|---|---|---|---|
| POST | `/auth/registrazione` | Nuovo utente (email, password, nome) | pubblico, rate limit |
| POST | `/auth/login` · `/auth/logout` | Login/logout email+password | pubblico |
| POST | `/auth/magic-link` · GET `/auth/magic-link/verifica` | Link di accesso via email | pubblico |
| POST | `/auth/password/recupero` · `/auth/password/reimposta` | Reset password (F-010): `{email}` → sempre 204 (nessun indizio sull'esistenza dell'account), link monouso via email valido 1 h; `{token, password}` → 204, chiude tutte le sessioni, evento `reset_password` in `audit_accessi`; token scaduto/usato/manomesso → 400 `COLLEGAMENTO_NON_VALIDO` | pubblico |
| POST | `/auth/email/verifica` | Conferma l'email con il token del link inviato alla registrazione (F-010, valido 24 h) → 204; non valido/scaduto → 400 `COLLEGAMENTO_NON_VALIDO` | pubblico |
| POST | `/auth/email/reinvia` | Invia di nuovo il link di verifica all'utente della sessione (F-129) → 204; email già confermata → 409 `EMAIL_GIA_VERIFICATA` (nessun invio); più di una richiesta al minuto per utente → 429 `TROPPE_RICHIESTE` con `Retry-After` (limite per istanza fino a F-082). Durate dei link in `VALIDITA_LINK_ORE` (`@haccp/shared`) | sessione |
| POST | `/auth/login` (con 2FA) | F-011: con la 2FA attiva la password non apre la sessione ⇒ 200 `{esito: "codice_richiesto"}` e cookie di sfida `__Secure-haccp.due_fattori` (HttpOnly, 5 min, path `/api/v1/auth/2fa`); senza 2FA ⇒ `{esito: "accesso", utente, attivaDueFattori}` (`true` per Admin/Consulente che non l'hanno ancora attivata) | pubblico |
| POST | `/auth/2fa/codici-backup` | F-130: con un codice valido (app o backup) genera nuovi codici di backup `{codiciBackup}`; i precedenti non valgono più; 2FA non attiva ⇒ 409 `DUE_FATTORI_NON_ATTIVA`; evento `due_fattori_codici_rigenerati` in `audit_accessi`. Reset assistito (utente senza telefono né codici): solo l'operatore della piattaforma con `pnpm --filter @haccp/api ops:reset-2fa -- --email … --operatore …` dopo la verifica dell'identità fuori banda ⇒ 2FA da riattivare, sessioni chiuse, evento `due_fattori_reset` con l'operatore | sessione |
| POST | `/auth/2fa/attiva` | Avvia l'attivazione: `{segreto (base32), uri otpauth, qrSvg}`; già attiva ⇒ 409 `DUE_FATTORI_GIA_ATTIVA` | sessione |
| POST | `/auth/2fa/conferma` | `{codice}` (primo codice dell'app) ⇒ `{codiciBackup: string[10]}` mostrati una sola volta; evento `due_fattori_attivata`; codice errato ⇒ 400 `CODICE_NON_VALIDO` | sessione |
| POST | `/auth/2fa/verifica` | Seconda fase del login: `{codice}` (6 cifre o codice di backup) con il cookie di sfida ⇒ sessione + `{esito: "accesso", …}`; errato ⇒ 400 `CODICE_NON_VALIDO` + evento `due_fattori_fallito`; sfida assente/scaduta/usata o 5 codici errati ⇒ 401 `SFIDA_NON_VALIDA` | cookie di sfida |
| POST | `/auth/2fa/disattiva` | `{codice}` ⇒ 204 + evento `due_fattori_disattivata`; ruolo che la richiede ⇒ 422 `DUE_FATTORI_OBBLIGATORIA`; non attiva ⇒ 409 | sessione |
| GET | `/t/:t/contesto` | Ruolo, ambito sedi, permessi effettivi aziendali e capacità della propria membership, più piano, funzioni incluse e limiti dell'azienda (F-013) (per la UI, che nasconde soltanto). Una rotta di una funzione non inclusa risponde 403 `FUNZIONE_NON_INCLUSA` (`richiediFunzione`). Non membro / membership non attiva o scaduta → 404 | membro attivo |
| GET | `/me` | Utente e membership attive (`{id, tenantId, ragioneSociale, statoTenant, ruolo, tutteLeSedi, validoAl}`: stato `attivo`, dentro il periodo di validità, aziende non disdette, ordinate per ragione sociale — F-119); `dueFattori: {richiesta, attiva}` (F-011); preferenze in seguito | autenticato |
| POST | `/dispositivi/abbina` | Abbina un tablet a una sede con codice monouso → token dispositivo | — (codice generato da admin) |
| GET | `/dispositivi/utenti` | Elenco utenti selezionabili sul dispositivo (solo nome) | token dispositivo |
| POST | `/dispositivi/login-pin` | `{utenteId, pin}` → sessione breve | token dispositivo, lockout |

## Azienda, sedi, persone
| Metodo | Path | Descrizione | Perm. | Audit |
|---|---|---|---|---|
| POST | `/tenant` | Crea azienda (chi la crea diventa admin, F-017): `{ragioneSociale, piva?, codiceFiscale?, tipologiaAttivita?}` con controllo formale di P.IVA e CF → 201 azienda; evento `crea` | autenticato | ✓ |
| GET/PATCH | `/t/:t/azienda` | Anagrafica; PATCH parziale, `logoFileId` = immagine PNG/JPEG/WebP già caricata dello stesso tenant (altrimenti 422 `LOGO_NON_VALIDO`), `null` la toglie; evento `modifica` con i soli campi cambiati | anagrafica:lettura/gestione | ✓ |
| GET/POST | `/t/:t/sedi` · GET/PATCH `/t/:t/sedi/:s` · POST `…/archivia` · `…/ripristina` | Sedi (F-018). GET: sedi dell'ambito per ogni membro (solo `id`/`nome` senza `anagrafica: lettura`, per il selettore). POST: `anagrafica: scrittura` e accesso a tutte le sedi; oltre `limiti.sedi` del piano (anche ripristinando) → 422 `LIMITE_PIANO` | anagrafica | ✓ |
| GET/POST/PATCH | `/t/:t/sedi/:s/locali[/:id]` · PUT `…/locali/ordine` | Locali/aree (F-018): creati in coda, PATCH `{nome?, archiviato?}`, ordine con l'elenco completo dei locali attivi (altrimenti 422 `ORDINE_NON_VALIDO`). GET per ogni membro con la sede nell'ambito | anagrafica:scrittura per modificare | ✓ |
| POST | `/t/:t/inviti` (Auditor) | F-024: `ruolo: 'auditor'` richiede `validoAl` (fine dell'accesso, dopo la scadenza del link: altrimenti `422 SCADENZA_NON_VALIDA`), riportato su `membership.valido_al` all'accettazione; tetto del ruolo = sola lettura anche con override; dopo `valido_al` ogni richiesta è 404 e il job orario `scadenza-accessi` porta la membership a `sospeso` (audit di sistema `sospendi_scaduta`). `GET /persone` espone `validoAl` | utenti:gestione | ✓ |
| GET/PUT | `/t/:t/membri/:id/permessi` | F-021: `{ruolo, predefiniti, tetti, override[{sedeId|null, funzionalita, livello, approvazione}]}`; PUT sostituisce tutti gli override; ogni voce entro il tetto del ruolo (`422 OLTRE_TETTO`) e non oltre il permesso di chi concede su quella funzionalità/sede (`422 OLTRE_PROPRI_PERMESSI`); mai la propria membership (`403 AUTO_MODIFICA`); sede di altra azienda `422 SEDE_NON_VALIDA`; audit `permessi` prima/dopo. Gli override entrano nel contesto di ogni richiesta | utenti (lettura; gestione per modificare) | ✓ |
| GET/POST/PATCH | `/t/:t/addetti[/:id]` | Addetti | anagrafica | ✓ |
| GET/POST/PATCH | `/t/:t/addetti[/:id]` · POST `/t/:t/responsabili-haccp` | F-019: addetti `{nome, cognome, mansione?, sedi[], utenteId?, attivo?, dataCessazione?}` (solo attivi salvo `?tutti=true`, ricerca `?q=`), utente collegato = membro attivo, uno per addetto (`409 UTENTE_GIA_COLLEGATO`, `422 UTENTE_NON_VALIDO`); chi vede solo alcune sedi vede e assegna solo le proprie. Il GET include lo storico `responsabili[{sedeId|null, addetto, dal, al}]`; la nomina `{addettoId, sedeId|null, dal}` chiude quello in carica al giorno prima (`422 DATA_NON_VALIDA` se non successiva); l'aziendale solo con tutte le sedi | anagrafica (lettura; scrittura per modificare) | ✓ |
| GET/POST/PATCH | `/t/:t/fornitori[/:id]` | F-038: `?q=&tutti=`; `{ragioneSociale, partitaIva? (solo controllo formale, salvata normalizzata), categorie[], contatti{referente, telefono, email}, note, attivo}`; niente DELETE (si disattiva). I campi di registro di tipo `fornitore` salvano `{id, nome}` (nome dall'anagrafica, fotografia); la compilazione del punto restituisce `fornitori` attivi; fornitore inesistente o disattivato ⇒ `422 FORNITORE_NON_VALIDO` | anagrafica (lettura; scrittura per creare/modificare) | ✓ |
| GET/POST | `/t/:t/sedi/:s/piano-pulizie` | F-041: voci `{superficie, localeId?, prodotto?, metodo?, frequenza?, valoriEsempio?}`; ogni voce crea il proprio punto di controllo dal template `pulizia` (controlli attesi separati; frequenza modificabile sul punto, senza frequenza resta da configurare). La compilazione multipla usa `POST …/registrazioni` una volta per voce | GET registri:lettura · POST config_registri:gestione | ✓ |
| GET/POST/PATCH | `/t/:t/sedi/:s/attrezzature[/:id]` | Attrezzature | manutenzioni | ✓ |
| GET/POST | `/t/:t/membri` · PATCH/DELETE `/t/:t/membri/:m` | Membership, ruolo, sedi, scadenza, revoca | utenti:gestione | ✓ |
| PUT | `/t/:t/membri/:m/permessi` | Override permessi per sede × funzionalità | utenti:gestione | ✓ |
| GET | `/t/:t/persone` | Membri (con sedi, `io`) e inviti in attesa | utenti:lettura | — |
| POST | `/t/:t/inviti` · `/t/:t/inviti/:id/revoca` | F-020: invito `{email, ruolo (admin/responsabile_haccp/dipendente/consulente), tutteLeSedi, sedi}` → email con link monouso (168 h); già membro → 409 `GIA_MEMBRO`; Amministratore solo da un Amministratore (403 `SOLO_ADMIN`) | utenti:gestione | ✓ |
| PATCH · POST | `/t/:t/membri/:id` · `/t/:t/membri/:id/revoca` | Ruolo e sedi, revoca (accesso chiuso dalla richiesta successiva); mai sé stessi (403 `AUTO_MODIFICA`), mai senza un Amministratore attivo (422 `ULTIMO_ADMIN`) | utenti:gestione | ✓ |
| GET · POST | `/inviti/:token` · `/inviti/:token/accetta` | Dati dell'invito (azienda, ruolo, email, stato) · accettazione con sessione e stessa email (403 `EMAIL_DIVERSA`, 422 `INVITO_SCADUTO`/`INVITO_USATO`) → `{tenantId}` | pubblico · sessione | ✓ |
| PUT | `/t/:t/membri/:m/pin` | Imposta/reimposta il PIN operatore | utenti:gestione o sé stesso | ✓ |
| GET/POST/DELETE | `/t/:t/sedi/:s/dispositivi[/:id]` | Codice di abbinamento, revoca | utenti:gestione | ✓ |
| GET | `/consulente/clienti` | F-023: aziende in cui l'utente è Consulente `{clienti:[{tenantId, ragioneSociale, sedi, punti, puntiDaConfigurare, ncAperte, stato: da_configurare|attenzione|in_ordine}]}`, ogni sintesi calcolata nel contesto (RLS) di quell'azienda e delle sedi della membership; gli altri indicatori con F-075 | sessione (ruolo consulente) | ✓ |

## Piano HACCP
| Metodo | Path | Descrizione | Perm. | Audit |
|---|---|---|---|---|
| GET/POST | `/t/:t/piani` | Elenco/crea piano (aziendale o per sede) | piano | ✓ |
| GET | `/t/:t/piani/:p/versioni[/:v]` | Versioni e snapshot | piano:lettura | — |
| POST | `/t/:t/piani/:p/versioni` | Nuova bozza (copia dell'approvata) | piano:scrittura | ✓ |
| GET/PUT | `/t/:t/versioni/:v/{sezioni,fasi,pericoli,punti-critici}[/:id]` | Contenuto (solo in `bozza`) | piano:scrittura | ✓ |
| POST | `/t/:t/versioni/:v/invia` · `/approva` · `/rifiuta` | Workflow; `approva` richiede la firma | piano:approvazione | ✓ |
| GET | `/t/:t/versioni/:v/confronto?con=:v2` | Differenze tra versioni | piano:lettura | — |
| GET/PUT | `/t/:t/matrici-rischio[/:id]` | Matrice configurabile | piano:gestione | ✓ |
| GET/POST/PATCH | `/t/:t/riferimenti-normativi[/:id]` · POST `…/collegamenti` | Catalogo e associazioni | piano:gestione | ✓ |

## Registri
| Metodo | Path | Descrizione | Perm. | Audit |
|---|---|---|---|---|
| GET | `/modelli-sistema` | Template strutturali (senza valori) | autenticato | — |
| GET/POST/PATCH | `/t/:t/modelli-registro[/:id]` · POST `…/da-template` · GET `/t/:t/template-registro` | Modelli del tenant (F-026): campi tipizzati (`numero`, `si_no`, `scelta_singola`, `scelta_multipla`, `testo`, `data`, `foto`, `firma`) validati con `schemaCampi`; cambiare i campi crea una nuova versione immutabile; i template di sistema sono solo struttura (nessun limite né frequenza) e vengono copiati | config_registri: lettura per leggere, gestione per modificare | ✓ |
| GET/POST/PATCH | `/t/:t/sedi/:s/punti-controllo[/:id]` | Limiti, frequenza, azioni correttive, NC automatica (F-028). Nessun default: limiti per campo (`{min?,max?}` numeri, `{atteso}` sì/no, `{ammessi}` scelte) validati sul modello (422 `LIMITI_NON_VALIDI`), frequenza `a_evento` o ricorrente (orari, giorni, finestra in minuti); `configurato` = frequenza + limiti dei campi numerici obbligatori; `qrToken` generato dal DB. Locale di un'altra sede → 422 `LOCALE_NON_VALIDO`. POST `…/punti-controllo/guidata` `{template, apparecchi:[{nome, localeId?}]}` (F-039): un punto per apparecchio dal modello copiato dal template (copiato al primo uso), senza limiti né frequenza. `valoriEsempio`: limiti/frequenza di esempio (dati demo), si azzera quando si cambiano | config_registri: lettura per leggere, gestione per modificare | ✓ |
| GET | `/t/:t/sedi/:s/punti-controllo/etichette.pdf?ids=` | Etichette QR | config_registri:lettura | ✓ (export) |
| GET | `/t/:t/file/spazio` | F-132: `{usatoByte, limiteByte}` (somma dei file caricati e in attesa su tutto il tenant; `limiteByte` nullo = piano senza limite). `POST …/file/upload-url` oltre `limiti.storageGb` ⇒ 422 `LIMITE_PIANO` `{limite:'storage', massimoByte, usatoByte}` | membro dell'azienda | ✓ |
| GET | `/t/:t/qr/:token` | F-036: risolve il QR → `{sedeId, puntoId, nome}` solo per un punto attivo del tenant e della sede di chi può compilarlo (`registri:scrittura`), altrimenti 404; l'app (`/q/:token`) prova le aziende dell'utente a partire dall'ultima usata. `GET /t/:t/sedi/:s/punti-controllo/etichette.pdf?punti=id,…` (config_registri:lettura): PDF A4, 10 etichette per foglio con QR verso `AUTH_BASE_URL/q/<token>`, nome e locale | autenticato | ✓ |
| GET/POST | `/t/:t/notifiche?nonLette=` · POST `…/notifiche/:id/letta` · POST `…/notifiche/lette` | F-066: notifiche in-app dell'utente (RLS: solo le proprie; solo aziendali o di sedi nell'ambito) `{notifiche:[{id, evento, titolo, corpo, link, sedeId, letta, creataIl}], nonLette}`; segna letta una (404 se non propria) o tutte ⇒ `{nonLette}`. Gli eventi (`valore.fuori_limite`, `nc.aperta`, `nc.assegnata`) scrivono nell'outbox; il job `notifiche-smista` (ogni minuto) crea le notifiche | membro dell'azienda | ✓ |
| GET | `/t/:t/sedi/:s/oggi?data=` | Controlli del giorno nel fuso Europe/Rome (F-032): `daFare` (finestre non chiuse del giorno, `inCorso` se già aperte), `mancati` (anche del giorno prima, per l'inserimento tardivo; una finestra chiusa conta come mancata anche prima del job), `fatti` (registrazioni del giorno), `aEvento` (punti attivi a evento) | registri:scrittura | — |
| GET | `/t/:t/sedi/:s/punti-controllo/:id/compilazione` | Dati del form di compilazione (F-033, W-02): nome, locale, `attivo`, `configurato`, `valoriEsempio`, `apreNcAuto`, campi della versione corrente del modello, limiti, azioni correttive | registri:scrittura | — |
| POST | `/t/:t/sedi/:s/registrazioni` | Nuova registrazione (id client, idempotente: invio ripetuto → 200 con lo stesso esito, id usato per altro → 409 `ID_GIA_USATO`) `{id, puntoId, eseguitaIl, valori, azioneCorrettiva?, note?, motivoRitardo?, offline?}` → 201 `{id, esito, fuoriLimite, tardiva, controlloAttesoId, ncId}` (F-030). Valori validati sulla versione corrente del modello (400 con i campi), punto non attivo/non configurato → 422 `PUNTO_NON_CONFIGURATO`, fuori limite senza azione → 422 `AZIONE_CORRETTIVA_OBBLIGATORIA`, oltre la soglia della sede senza motivo → 422 `MOTIVO_RITARDO_OBBLIGATORIO`, orario oltre 5 min nel futuro → 422 `ORARIO_NEL_FUTURO`, foto non caricate della sede → 422 `FOTO_NON_VALIDA`; collega il controllo atteso della finestra (anche se già mancato). F-052: se fuori limite e il punto ha `apreNcAuto`, apre nella stessa transazione una NC `automatica` collegata (gravità del punto, azione correttiva come azione immediata) e ne restituisce `ncId`; un invio ripetuto restituisce la stessa NC | registri:scrittura | ✓ |
| POST | `/t/:t/sedi/:s/registrazioni/sync` | Batch dalla coda offline (max 200) → esito per elemento | registri:scrittura | ✓ |
| POST | `/t/:t/registrazioni/:id/correzioni` | Nuova versione (F-031) `{id, valori, azioneCorrettiva?, note?, motivo}` → 201 con l'esito (idempotente sull'id). Valori sulla stessa versione del modello dell'originale, esito con i limiti attuali del punto; orario del controllo invariato, autore = chi corregge. Versione già corretta → 409 `GIA_CORRETTA`; oltre `sede.finestra_correzione_minuti` dalla ricezione della prima versione (o senza finestra) → 403 `FUORI_FINESTRA_CORREZIONE`; registrazione di un altro senza `gestione` → 403 `NON_PROPRIA` | registri:scrittura (entro la finestra, proprie) / gestione (anche altrui) / approvazione (sempre) | ✓ |
| GET | `/t/:t/sedi/:s/registrazioni?punto=&dal=&al=&esito=&tardive=&offline=&cursore=&limite=` | Storico (F-049): solo versioni correnti, dalla più recente; periodo in giorni locali Europe/Rome; `{voci[], campi{modello:versione → campi}, cursore}` (cursore opaco, `null` all'ultima pagina; limite 30, max 100) | registri:lettura | — |
| GET | `/t/:t/registrazioni/:id/versioni` | Catena delle correzioni dalla prima alla più recente (F-031) `{campi, puntoNome, versioni[], correggibile}` | registri:lettura | — |

## Non conformità
| Metodo | Path | Descrizione | Perm. | Audit |
|---|---|---|---|---|
| GET/POST | `/t/:t/sedi/:s/nc` | Elenco (F-051: `?stato=` uno stato o `attive`; filtri completi con F-054), apertura manuale `{titolo, descrizione?, gravitaId?, azioneImmediata?, puntoId?, rilevataIl?}` → 201 con codice `NC-AAAA-NNNN` (progressivo per tenant e anno Europe/Rome) | nc:lettura/scrittura | ✓ |
| GET/PATCH | `/t/:t/nc/:id` | Dettaglio `{nc, eventi}`; modifica di titolo, descrizione, azione immediata (anche chi l'ha rilevata), gravità, causa, azione correttiva, scadenza (gestione o responsabile), `responsabileId` (solo gestione, membro attivo altrimenti 422 `RESPONSABILE_NON_VALIDO`). Ogni NC riporta `permessi {modifica, transizioni}` per chi chiede | nc:lettura / nc:scrittura (proprie o assegnate) / nc:gestione | ✓ |
| POST | `/t/:t/nc/:id/transizioni` | `{a: in_trattamento / in_verifica / chiusa / annullata, nota?}` secondo la macchina a stati (422 `TRANSIZIONE_NON_VALIDA`); `chiusa` (F-053) solo con `esitoVerifica = efficace` (422 `VERIFICA_NON_EFFICACE`) e `firmaId` di una firma `chiude` di chi chiude sulla stessa NC con hash corrispondente (422 `FIRMA_OBBLIGATORIA`). `POST /t/:t/nc/:id/verifica` `{esito: efficace|non_efficace, nota?}` in `in_verifica` (nc:gestione o flag `A`): non efficace ⇒ torna `in_trattamento` | in_trattamento/in_verifica: nc:gestione o responsabile assegnato · chiusa/annullata: nc:approvazione | ✓ |
| POST | `/t/:t/nc/:id/commenti` · `/t/:t/nc/:id/allegati` | F-054: commento `{testo}` o allegato `{fileId}` (file caricato con funzionalità `nc` sulla sede della NC, altrimenti 422 `FILE_NON_VALIDO`) → dettaglio aggiornato; eventi `commento`/`allegato` in `nc_evento`; NC chiusa o annullata → 422 `NC_CHIUSA`. Elenco: filtri `?stato=&gravita=&dal=&al=` | nc:scrittura | ✓ |
| GET/PUT | `/t/:t/gravita-nc` | Elenco gravità configurabile (F-050): GET attive in ordine; PUT `{gravita:[{id?, nome, colore}]}` sostituisce l'elenco (ordine dell'array; voci assenti disattivate; id di un altro tenant → 404). Nessun default. Il punto di controllo accetta `gravitaNcId` (gravità attiva, altrimenti 422 `GRAVITA_NON_VALIDA`) | GET nc:lettura · PUT nc:gestione | ✓ |

## Documenti, formazione, manutenzioni
| Metodo | Path | Descrizione | Perm. | Audit |
|---|---|---|---|---|
| POST | `/t/:t/file/upload-url` → PUT diretto su S3 → POST `/t/:t/file/:id/conferma` | Upload in due fasi (F-012): `{nome, mime, dimensione, sha256, funzionalita, sedeId}` → 201 `{fileId, url, headers, scadeIl}` (PUT entro 5 min con quegli header); tipo non ammesso → 400 `TIPO_NON_AMMESSO`, oltre il limite → 400 `FILE_TROPPO_GRANDE`. La conferma rilegge l'oggetto e controlla dimensione, SHA-256 e tipo dai primi byte: diverso → 422 `FILE_NON_VALIDO` (oggetto e riga eliminati), non ancora caricato → 422 `FILE_NON_CARICATO`; solo chi l'ha avviato (altrimenti 404); evento `carica` nell'audit | scrittura sulla `funzionalita` (nella sede, o in tutte se `sedeId` è null) | ✓ |
| GET | `/t/:t/file/:id` · `/t/:t/file/:id/download` | Metadati; URL firmato di 5 minuti per scaricare (`Content-Disposition: attachment`), evento `scarica` nell'audit. File di altri tenant, di sedi fuori ambito o non confermati → 404 | lettura sulla `funzionalita` | |
| GET | `/t/:t/file/:id/download` | URL firmato a scadenza breve | lettura dell'entità | ✓ (accesso) |
| GET/POST/PATCH | `/t/:t/documenti[/:id]` · POST `…/versioni` · POST `…/versioni/:v/esito` | Archivio (F-055): `?q=&categoria=&sede=(id|aziendali)&scadenza=(valido|in_scadenza|scaduto)&archiviati=`; creazione con `fileId` (funzionalità `documenti`, stessa sede o aziendale) = versione 1, in bozza se la categoria richiede approvazione; `statoScadenza` calcolato con il preavviso della categoria; il Dipendente vede solo le categorie visibili ai dipendenti; download dalla rotta dei file. **F-056** `POST …/versioni {fileId, note?, scadenza?}`: numero progressivo, le precedenti mai eliminate; senza approvazione la nuova è subito in vigore, con approvazione nasce in bozza (una sola alla volta, `409 VERSIONE_IN_APPROVAZIONE`) e la corrente non cambia; chi non scrive vede solo le versioni approvate; `422 DOCUMENTO_ARCHIVIATO`. **F-058** `POST …/versioni/:v/esito {esito: approvata|rifiutata, firmaId, nota?}`: solo con `documenti` flag A, bozza ⇒ approvata (diventa in vigore) o rifiutata (nota obbligatoria), serve la propria firma (`POST /firme` con `entitaTipo: documento_versione`, azione `approva`/`rifiuta`; contenuto firmato = titolo, numero, file con SHA-256, note), altrimenti `422 FIRMA_OBBLIGATORIA`; `422 VERSIONE_NON_IN_BOZZA`; il dettaglio espone `approvabile` | documenti | ✓ |
| GET | `/t/:t/scadenze?sede=` | F-057: scadenze in arrivo (entro il preavviso della categoria) o passate, dalla più vicina `{scadenze:[{tipo, id, titolo, sedeId, scadenza, stato}]}`; oggi solo documenti (formazione e manutenzioni con F-059/F-048) | documenti:lettura | — |
| GET/POST/PATCH | `/t/:t/categorie-documento[/:id]` | Categorie, preavviso | documenti:gestione | ✓ |
| GET/POST/PATCH | `/t/:t/addetti/:a/attestati[/:id]` | Formazione | formazione | ✓ |
| GET/POST/PATCH | `/t/:t/sedi/:s/manutenzioni/piani[/:id]` · POST `…/interventi` | Manutenzioni | manutenzioni | ✓ |
| GET | `/t/:t/scadenze?entro=giorni&sede=` | Vista unificata delle scadenze | dashboard:lettura | — |

## Firma
| Metodo | Path | Descrizione | Perm. | Audit |
|---|---|---|---|---|
| POST | `/t/:t/firme` | `{entitaTipo, entitaId, azione, immagine}` → il server calcola l'hash del contenuto corrente e richiede la ri-autenticazione (password o PIN) se la sessione ha più di N minuti | secondo l'azione | ✓ |

## Notifiche, dashboard, export, audit
| Metodo | Path | Descrizione | Perm. |
|---|---|---|---|
| GET | `/t/:t/notifiche?nonLette=` · POST `/t/:t/notifiche/:id/letta` · POST `/t/:t/notifiche/lette` | Centro notifiche | autenticato |
| GET/PUT | `/me/preferenze-notifiche` | Canali, digest | autenticato |
| GET/PUT | `/t/:t/regole-notifica[/:id]` | Regole di notifica | notifiche:gestione |
| GET | `/t/:t/sedi/:s/dashboard?periodo=oggi|7g|30g` | F-072: `{periodo, dal, attesi, eseguiti, mancati, fuoriLimite, ncAperte[{gravita, n}], inScadenza (null senza documenti:lettura), puntiIncompleti (null senza config_registri:lettura)}`; indice di completamento con F-073 | dashboard:lettura |
| GET | `/t/:t/dashboard/andamento?metrica=&granularita=` | Serie storiche (giorno/settimana/mese) | dashboard:lettura |
| POST | `/t/:t/export` | `{tipo: registri / piano / nc / pacchetto_ispezione / completo, sede, dal, al}` → job | export:scrittura |
| GET | `/t/:t/export/:id` | Stato + link di download | export:lettura |
| GET | `/t/:t/audit?entita=&utente=&dal=&al=` · GET `/t/:t/audit/verifica` | Consultazione e verifica della catena hash | audit:lettura |

## Enterprise (anticipazione)
- API pubblica con token di servizio per tenant: `/api/public/v1/…` (sottoinsieme in sola lettura + ingestion delle registrazioni).
- `POST /api/public/v1/sensori/:deviceId/letture` (Q-107).
- SSO: `/auth/sso/:provider`.

### Firme (F-035)
| Metodo | Percorso | Descrizione | Permesso | Audit |
|---|---|---|---|---|
| POST | `/t/:t/firme` | Firma elettronica semplice `{entitaTipo, entitaId, azione, password, immagineFileId?}` → 201; password errata → 403 `RIAUTENTICAZIONE_FALLITA`; hash SHA-256 del JSON canonico dei dati di sostanza dell'entità (non stato né orari di processo); entità: `non_conformita` (azione `chiude`), `documento_versione` (`approva`/`rifiuta`, F-058); riga append-only | lettura dell'entità firmata | ✓ |
| GET | `/t/:t/firme/:id/verifica` | `{valida, hashFirmato, hashAttuale}` | lettura dell'entità | — |
