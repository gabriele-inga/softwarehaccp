# 09 — Notifiche e audit trail

## Parte A — Notifiche

### Eventi
| Evento | Sorgente | Quando | Destinatari default | Canali default | Dedup |
|---|---|---|---|---|---|
| `controllo.mancato` | job `controlli-mancati` (ogni 5 min, F-068) e pianificazione oraria | fine finestra senza registrazione (solo punti attivi e configurati) | Resp. HACCP della sede (esempio, regole F-067) | in-app (email con F-071) | una notifica per sede ed esecuzione: `mancati:{sede}:{istante}` |
| `controllo.in_scadenza` | job `controlli-mancati` (F-161) | anticipo della regola prima della fine della finestra aperta; spento senza una regola attiva con anticipo; una volta per finestra (`avvisato_in_scadenza`) | Dipendenti della sede (esempio) | in-app (push nel Pro) | `inscadenza:{sede}:{istante}` |
| `valore.fuori_limite` | registrazione o correzione che porta fuori limite (outbox nella transazione; F-069: l'api accoda lo smistamento del tenant subito dopo il commit) | subito | Resp. HACCP sede + Admin | in-app + email immediata | `reg:{id}` |
| `nc.aperta` / `nc.assegnata` / `nc.scaduta_azione` | modulo NC / job | subito / scadenza superata | responsabile NC, Resp. HACCP | in-app + email | `nc:{id}:{evento}` |
| `documento.in_scadenza` / `documento.scaduto` | job giornaliero 06:00 | N giorni prima (per categoria) / alla data | Admin, Resp. HACCP | in-app + digest | `doc:{id}:{soglia}` |
| `formazione.in_scadenza` / `…scaduta` | job giornaliero | N giorni prima | Admin, Resp. HACCP | in-app + digest | `att:{id}:{soglia}` |
| `manutenzione.in_scadenza` / `…scaduta` | job giornaliero | N giorni prima | Resp. HACCP | in-app + digest | `man:{id}:{soglia}` |
| `strumento.verifica_scaduta` (F-221) | job `scadenze` | preavviso dello strumento (o anticipo della regola) e alla data della prossima verifica | Resp. HACCP, Admin | in-app | `strum:{id}:{scadenza}:{soglia}` |
| `analisi.campionamento_scaduto` (F-222) | job `scadenze` | solo con la data del prossimo campionamento: preavviso della voce (o anticipo della regola) e alla data | Resp. HACCP, Admin | in-app | `camp:{id}:{scadenza}:{soglia}` |
| `piano.in_approvazione` / `piano.approvato` / `piano.rifiutato` | modulo piano | subito | approvatori / consulente | in-app + email | `pv:{id}:{stato}` |
| `piano.riesame_scaduto` (F-228, era `piano.revisione_periodica`) | job `scadenze` | solo se il piano ha la data del prossimo riesame: preavviso del piano (o anticipo della regola) e alla data | Resp. HACCP, Admin | in-app | `riesame:{piano}:{scadenza}:{soglia}` |
| `fornitore.rivalutazione_scaduta` (F-232) | job `scadenze` | solo con qualifica attiva e data di prossima rivalutazione: preavviso della configurazione (o anticipo della regola) e alla data | Resp. HACCP, Admin | in-app | `fornitore:{id}:{scadenza}:{soglia}` |
| `cultura.segnalazione` (F-233) | segnalazione del personale | subito | Resp. HACCP | in-app | `segnalazione:{id}` |
| `cultura.comunicazione` (F-233) | comunicazione al personale, solo se chi la pubblica chiede la notifica (spenta di default) | subito | ruoli destinatari della comunicazione (tutti se nessuno) | in-app | `comunicazione:{id}` |
| `configurazione.incompleta` | job giornaliero | punti di controllo senza limiti o frequenza | Consulente, Admin | in-app | `cfg:{sede}:{giorno}` |
| `accesso.auditor_in_scadenza` | job | 3 giorni prima di `valido_al` (ESEMPIO) | Admin | in-app | |
| `backup.fallito` | ops | subito | operatore piattaforma | email | |
| `audit.integrita` | job `verifica-audit` (settimanale, F-123/F-128) | catena rotta o ancora esterna discordante | operatore piattaforma | log `errore` + email | `allarme-audit:{catena}:{tipo}:{progressivo}:{settimana}` |

Tutti gli anticipi (N giorni, X minuti) sono **configurabili** in `regola_notifica`: nel codice ci sono solo default marcati `// ESEMPIO`.

### Pipeline
```
evento dominio ─► outbox (stessa transazione) ─► job "notifiche.smista"
     ─► risolve i destinatari (regola + permessi + ambito sede + preferenze)
     ─► INSERT notifica (unique utente+chiave_dedup → niente duplicati)
     ─► per canale: email immediata | accoda nel digest | web push (Pro)
     ─► notifica_invio (stato, retry con backoff, max 5)
```
- **Digest giornaliero** email (ora configurabile per utente, default 18:00 ESEMPIO): riepilogo per azienda/sede. Un consulente riceve un solo digest per tutti i clienti.
- Email: testo in italiano, **nessun dato sensibile nel corpo** oltre al necessario (titolo + link all'app), link di disiscrizione dal digest.
- **Implementato (F-066):** tabelle `notifica_outbox` (scritta nella transazione dell'evento con `accodaNotifica`) e `notifica` (unique `utente_id, chiave_dedup`; RLS: ognuno vede solo le proprie, il contesto di sistema del worker le crea); job `notifiche-smista` ogni minuto per tenant: destinatari = membership attive e valide con i ruoli o gli utenti dell'evento, con la sede nell'ambito, escluso l'autore. Eventi collegati: `valore.fuori_limite` (Resp. HACCP + Admin, solo punti configurati), `nc.aperta` (Resp. HACCP), `nc.assegnata` (il nuovo responsabile). Regole configurabili, email e digest: F-067 e successive. **F-068:** `controllo.mancato` raggruppato per sede (titolo con il numero, corpo con i punti), link alla schermata Oggi; **F-161:** `controllo.in_scadenza` dallo stesso job.
- **Implementato (F-094, corsia B):** canale `push` (Web Push, RFC 8030/8291/8292) senza dipendenze esterne: cifratura `aes128gcm` e JWT VAPID ES256 con `node:crypto` (`apps/worker/src/push/web-push.ts`, provati con i vettori dell'RFC 8291). L'utente iscrive ogni browser dal profilo (`sottoscrizione_push`, RLS: solo le proprie); `smistaNotifiche` crea un `notifica_invio` con `canale = 'push'` se la regola lo prevede e l'utente non l'ha spento nelle preferenze; il job `notifiche-push` (ogni minuto per tenant) invia a tutti i dispositivi dell'utente il messaggio `{titolo, corpo, link}`, toglie le iscrizioni scadute (404/410) e ritenta gli errori con il backoff degli invii. Senza chiavi VAPID, senza la funzione `notifiche_push` del piano, con utente disattivato o senza dispositivi l'invio si annulla. Solo endpoint dei servizi push noti (`SERVIZI_PUSH`). Chiavi: `pnpm --filter @haccp/worker vapid` (`VAPID_PUBLIC_KEY` ad api e worker, `VAPID_PRIVATE_KEY` solo al worker); la demo le genera in `.demo/vapid.json`. Il service worker della PWA (`public/push-sw.js`, importato da Workbox) mostra la notifica e al tocco apre il link interno; in sviluppo e nella demo il service worker non c'è, quindi le push si provano sulla build. Su iPhone/iPad servono iOS/iPadOS 16.4+ e l'app aggiunta alla schermata Home.
- Il centro notifiche in-app mostra badge del contatore, filtri (non lette/tutte), link profondo alla risorsa; "segna tutte come lette".
- Sulla dashboard gli alert attivi sono **derivati dallo stato** (NC aperte, mancati, scadenze), non dalle notifiche: se una notifica viene letta, il problema resta visibile finché non è risolto.
- Nessuna notifica per punti di controllo con `configurato = false` (tranne `configurazione.incompleta`).

## Parte B — Audit trail

### Cosa viene registrato
| Categoria | Azioni |
|---|---|
| Accessi | login riuscito/fallito, logout, login con PIN, codice via email inviato/verificato/errato/bloccato/sbloccato (F-236; storico: 2FA TOTP attivata/disattivata), reset password, cambio azienda attiva |
| Utenti e permessi | invito, accettazione, cambio ruolo/sedi/override, revoca, reset PIN, abbinamento/revoca dispositivo |
| Configurazione HACCP | modelli di registro, punti di controllo (limiti/frequenze **prima → dopo**), gravità, regole di notifica, matrici |
| Registri | creazione registrazione, correzione (con motivo), inserimento tardivo, sync offline |
| NC | creazione, ogni cambio di stato, assegnazione, chiusura, annullamento |
| Piano | creazione bozza, modifiche, invio, approvazione, rifiuto |
| Documenti | upload, nuova versione, approvazione, archiviazione, **download** |
| Firme | ogni firma (con hash del contenuto) |
| Export | richiesta e download di ogni export |
| Dati azienda | anagrafica, sedi, addetti, fornitori, attrezzature |

### Formato
`audit_log`: `il, tenant_id, sede_id, utente_id, attore, dispositivo_id, azione, entita_tipo, entita_id, prima, dopo, motivo, ip, user_agent, request_id, hash_prec, hash`.
- `prima`/`dopo`: solo i campi modificati (diff), **esclusi** segreti (hash di password/PIN, token).
- `hash = SHA-256(hash_prec || JSON canonico della riga)`: catena **per tenant**, calcolata nella stessa transazione con un lock advisory per tenant.
- Implementazione (F-005): l'applicazione scrive solo con `audit(tx, ctx, voce)` di `@haccp/db` dentro `withTenant`; hash, `progressivo` e `il` (ora del server) li calcola il trigger `audit_log_catena` con la funzione SQL `audit_hash` (JSON canonico = testo del `jsonb` della riga, `il` in UTC a microsecondi). I segreti (chiavi con password, token, secret/segreto, pin/pin_hash) diventano `[omesso]`: si vede che sono cambiati, mai il valore. `verificaCatenaAudit(db, ctx)` (contesto su tutte le sedi) restituisce il primo anello rotto con motivo `riga_alterata` / `catena_interrotta` / `coda_mancante`.
- Azioni dei job di sistema (F-127): il worker scrive con `audit(tx, contestoSistema(tenantId), voce)` ⇒ `attore = 'sistema'` e `utente_id` nullo, nella catena del tenant; il trigger rifiuta `sistema` fuori dal contesto di sistema.
- Azioni della piattaforma (F-352): il CRM interno scrive con le funzioni di `crm_azioni` ⇒ `attore = 'piattaforma'` e `utente_id` nullo, nella catena dell'azienda. Il trigger accetta `piattaforma` solo dalla connessione `crm_app`, che non può scrivere altri attori. Il motivo scritto dall'operatore e il suo nome restano nel registro del CRM.
- Eventi di accesso (F-121): registrazione, login riuscito/fallito e logout non appartengono a un tenant e vanno in `audit_accessi`, con una **catena di piattaforma unica** separata da quelle dei tenant (stesso algoritmo), scritta con `auditAccesso(db, evento)`; verifica con `verificaCatenaAccessi(db)`. L'email si registra **solo** per i login falliti (anche input malformato, email inesistente, utente disattivato), senza `utente_id`; gli altri eventi hanno l'utente e mai l'email. Better Auth salva la sessione nella propria transazione: se l'audit del login/registrazione fallisce, la sessione appena creata viene eliminata e la richiesta risponde 500 (nessun accesso riuscito senza traccia); il logout scrive l'audit **prima** di revocare la sessione. Il logout senza sessione valida non scrive nulla. Password reimpostata con il link di recupero ⇒ evento `reset_password` con l'utente (F-010, senza ip: arriva dall'hook di Better Auth). 2FA (F-011): `due_fattori_attivata`, `due_fattori_disattivata` e `due_fattori_fallito` (codice errato nella seconda fase del login), tutti con l'utente; F-130: `due_fattori_codici_rigenerati` e `due_fattori_reset` (reset assistito) con la colonna `operatore`, che entra nell'hash della riga solo quando è presente (le righe precedenti restano verificabili). F-236 (codice via email al posto della TOTP, i cui eventi restano solo come storico): `codice_email_inviato` (anche al reinvio), `codice_email_verificato`, `codice_email_fallito`, `codice_email_bloccato` (troppi codici errati sull'account), tutti con l'utente; `codice_email_sbloccato` (sblocco assistito, `ops:sblocca-codice`) con l'`operatore`. Il codice non è mai nell'audit né nei log. In "I miei accessi" non compaiono gli eventi `…_fallito`. Gli altri eventi della categoria "Accessi" (PIN, cambio azienda) arrivano con le rispettive feature.
- Limite noto: chi ha accesso da superutente al DB può riscrivere l'intera catena in modo coerente; per rilevarlo serve ancorare periodicamente la testa fuori dal DB (F-123).

### Garanzie
1. Scrittura nella **stessa transazione** della modifica (niente modifica senza audit, niente audit senza modifica).
2. `app_user` ha solo `INSERT, SELECT` su `audit_log`; un trigger blocca `UPDATE`/`DELETE` anche per errore.
3. `GET /audit/verifica` ricalcola la catena e segnala il primo anello rotto; un job settimanale la verifica e avvisa l'operatore piattaforma.
   - Implementazione (F-123): job `verifica-audit` (lunedì 04:15 Europe/Rome, fan-out su ogni tenant non disdetto → `verifica-audit-tenant`) e `verifica-audit-accessi` per la catena di piattaforma. Ogni esecuzione verifica la catena, controlla che l'hash dell'ultima **ancora esterna** sia ancora quello della catena nel DB e poi ancora la nuova testa (`tenant-<id>.jsonl` / `accessi.jsonl` in `ANCORAGGIO_AUDIT_DIR`, solo in aggiunta, inclusi nel backup off-site; la stessa informazione finisce anche nel log). Con un problema (`catena_rotta` o `ancora_discordante`) la testa **non** viene riancorata e si scrive una riga di log `errore` "ALLARME integrità audit": l'allarme si ripete ogni settimana finché l'operatore non interviene. Oltre al log, l'avviso accoda un'email all'operatore piattaforma (F-128, modello `allarme_audit`, destinatario `OPERATORE_EMAIL`): solo catena, tipo e progressivo, **una per allarme e per settimana** (id del job deterministico), gli errori SMTP li ripete la coda `email`.
4. Consultazione con filtri (utente, entità, periodo, azione) ed export CSV/PDF.
5. Retention: **non cancellato** finché Q-005 non è risolta; eventuale archiviazione a freddo dopo N anni (configurabile).
6. Pseudonimizzazione di un utente cessato (Q-024): il `utente_id` resta, i dati anagrafici in `utente` vengono sostituiti; l'audit non viene riscritto.

### Storico modifiche visibile all'utente
Oltre all'audit log tecnico, le entità HACCP mostrano uno **storico leggibile**: versioni delle registrazioni, `nc_evento`, versioni di piano e documenti. Questo storico è costruito sulle tabelle di dominio, non sull'audit log.

- **F-070:** job `scadenze` (ogni ora al minuto 35, per tenant) per documenti (`documento.in_scadenza` / `documento.scaduto`), attestati (`formazione.in_scadenza` / `formazione.scaduta`) e piani di manutenzione (`manutenzione.scaduta` per entrambe le soglie). Preavviso dell'elemento (categoria, attestato, piano), altrimenti anticipo della regola; un avviso per soglia e data di scadenza registrato in `scadenza_avvisata` (un rinnovo riapre gli avvisi). Chiavi `doc|att|manut:{id}:{scadenza}:{soglia}`.
- **F-221:** lo stesso job avvisa per la prossima verifica degli strumenti di misura attivi (`strumento.verifica_scaduta` per entrambe le soglie, `scadenza_avvisata.entita_tipo = 'strumento_misura'`, link alla scheda dello strumento). Audit: `strumento_misura` (crea, modifica con prima → dopo) e `verifica_strumento` (crea, con esito, scostamento e NC); lo strumento usato in una registrazione è nella versione (hash) e nell'audit della registrazione.
- **F-228:** lo stesso job avvisa per il prossimo riesame dei piani con la data configurata (`piano.riesame_scaduto` per entrambe le soglie, `scadenza_avvisata.entita_tipo = 'riesame_piano'`, link `/t/:t/piano/:id/riesame`). Audit: `piano` `configura_riesame` (prima → dopo), `riesame_piano` crea, modifica (prima → dopo), `firma` e `conferma` (proposte chiuse o creata, prossima data).
- **F-222:** lo stesso job avvisa per il prossimo campionamento delle voci attive del piano delle analisi (`analisi.campionamento_scaduto` per entrambe le soglie, `scadenza_avvisata.entita_tipo = 'voce_campionamento'`, link `/t/:t/analisi/:sede/:id`). Audit: `voce_campionamento` (crea, modifica con prima → dopo) e `esito_analisi` (crea con esito, referti e NC; modifica per valutazione e NC collegata).
- **F-106:** nessun avviso nuovo (il report dei dati oltre il periodo si consulta nella pagina «Conservazione dei dati»). Audit: `conservazione_dati` `modifica` con le sole categorie cambiate (mesi prima → dopo, `null` = senza limite). L'audit log non può avere una durata più corta di nessun'altra categoria (422 `CONSERVAZIONE_AUDIT_CORTA`); nessuna voce viene cancellata.
- **F-231:** nessun avviso nuovo. Audit: `procedura` crea (modello e versione del catalogo), modifica (prima → dopo, solo se il testo o i collegamenti cambiano), `firma` e `approva` (numero della versione in vigore, firma), `archivia` / `ripristina`.
- **F-232:** lo stesso job avvisa per la prossima rivalutazione dei fornitori (`fornitore.rivalutazione_scaduta`, `scadenza_avvisata.entita_tipo = 'fornitore_rivalutazione'`, link `/t/:t/fornitori/:id`); i documenti del fornitore usano gli avvisi di scadenza dei documenti. Audit: `qualifica_fornitori_config` configura (prima → dopo), `criterio_qualifica` crea/modifica, `fornitore` `valuta` (stato prima → dopo, motivo = motivazione obbligatoria), documento con `fornitoreId`; al ricevimento lo stato e l'eventuale motivazione sono fotografati nel valore della registrazione (hash e audit della registrazione).
- **F-146 (corsia B):** job `giacenze` (ogni ora al minuto 40, per tenant) per gli alimenti etichettati ancora in giacenza: `giacenza.in_scadenza` quando entrano nell'anticipo scelto dall'azienda (`impostazioni_giacenze`, nessun default: senza anticipo nessun avviso prima) e `giacenza.scaduta` a data superata (giorni di Europe/Rome). Un avviso per soglia e scadenza, registrato nella giacenza stessa (`avvisata_in_scadenza`, `avvisata_scaduta`); una nuova stampa con un'altra data riapre gli avvisi. Chiavi `giacenza:{id}:{scadenza}:{soglia}`, link `/t/:t/giacenze`.
- **F-071:** email immediata quando la regola dell'evento ha il canale `email` (smistamento ⇒ `notifica_invio`; job `notifiche-email` ogni minuto per tenant, solo titolo e link nell'email, backoff 1-2-4-8 minuti e massimo 5 tentativi). Una regola solo email registra la notifica già letta. Digest: job `notifiche-digest` ogni ora (minuto 2) accoda un job per utente all'ora scelta (predefinita 18, ESEMPIO), con le notifiche non lette e non ancora riepilogate degli ultimi 7 giorni di tutte le aziende con membership valida; pg-boss ritenta se l'invio fallisce. Preferenze in `/profilo` (email subito / nel riepilogo per evento, ora del digest); link di disiscrizione `/disiscrizione-digest?token=`.
- **F-233:** audit `evidenza_cultura` (crea, modifica prima → dopo, elimina logica), `comunicazione_personale` crea, `presa_visione_comunicazione` crea (una volta per utente), `segnalazione_personale` crea e modifica (gestita o NC, con la NC creata), `cultura_impostazioni` modifica, `piano_sezione` crea (sezione `cultura_sicurezza`).
