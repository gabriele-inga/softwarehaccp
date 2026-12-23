# 05 — Schema database (PostgreSQL 16)

Convenzioni:
- PK `id uuid` (UUID v7, generabile dal client per le registrazioni offline).
- `tenant_id uuid not null` su ogni tabella di dominio → RLS `tenant_isolation`. Con `sede_id` → anche RLS `sede_scope`.
- Timestamp `timestamptz` in UTC; la UI mostra `Europe/Rome`. Colonne standard: `creato_il`, `creato_da`, `aggiornato_il`, `aggiornato_da`.
- **Nessuna cancellazione fisica** delle tabelle HACCP: `archiviato_il` (soft delete) o stati. Le tabelle HACCP immutabili hanno un trigger che blocca UPDATE/DELETE sulle colonne di contenuto.
- I valori configurabili (limiti, frequenze, campi) stanno in `jsonb` validato da schemi Zod versionati in `packages/shared`.
- Legenda: 🌐 globale (niente RLS), 🏢 tenant, 📍 tenant + sede, 🔒 append-only.

## 1. Identità e accessi
| Tabella | Tipo | Colonne principali | Note |
|---|---|---|---|
| `utente` | 🌐 | id, email (unique, citext), nome, cognome, immagine (richiesta da Better Auth, non usata), email_verificata, stato (`attivo`/`disattivato`/`pseudonimizzato`), giro_iniziale_il (F-277: giro guidato iniziale finito o saltato; `null` = parte al prossimo ingresso), creato_il | Gestita da Better Auth (nomi mappati in `apps/api/src/auth/auth.ts`). Solo gli utenti `attivo` ottengono una sessione |
| `sessione` | 🌐 | id, utente_id, token (unique), scade_il, ip, user_agent, creato_il, aggiornato_il; in seguito dispositivo_id (F-022), tenant_attivo_id (F-023) | `token` in chiaro perché Better Auth lo cerca per uguaglianza; il cookie contiene `token.firma` (HMAC con `AUTH_SECRET`), quindi il solo dump del DB non basta a impersonare (decisione F-003). Revoca = DELETE della riga |
| `account_auth` | 🌐 | id, utente_id, account_id, provider (`credential` = email/password), password_hash (argon2id), access_token, refresh_token, id_token, access/refresh_token_scade_il, scope | Campi OAuth vuoti finché non c'è l'SSO (F-111). unique(provider, account_id) |
| `verifica_auth` | 🌐 | id, identificatore, valore, scade_il | Email/magic link/reset (F-010). F-236, verifica in due passaggi con codice via email: sfide del login in due fasi `codice-email:<hash SHA-256 del token del cookie>` (valore JSON: utente, HMAC del codice legato alla sfida, scadenza del codice, invii, tentativi; durata della sfida 15 min ESEMPIO) e codici errati per account `codice-email-falliti:<utente>` (finestra di blocco). Mai il codice né il token in chiaro. Senza tenant né RLS come le altre tabelle di Better Auth; le righe scadute le toglie `eliminaAuthScadute`. La tabella `due_fattori` della TOTP (F-011) è stata eliminata dalla migrazione `0169_rimozione_due_fattori` |
| `tenant` | 🌐* | id, ragione_sociale, piva, codice_fiscale, tipologia_attivita, piano (`base`/`pro`/`enterprise`, default `base`, F-013), feature_flags jsonb (`{funzione: true/false}`: eccezioni al piano), stato (`prova`/`attivo`/`sospeso`/`disdetto`), logo_file_id, ruoli_verifica_email text[] (F-236: ruoli che all'accesso ricevono anche il codice via email; default vuoto = nessuno, scelta dell'Amministratore; CHECK `tenant_ruoli_verifica_email` sui 5 ruoli) | *RLS: visibile solo il tenant corrente; fuori da `withTenant`, in sola lettura, anche i tenant in cui l'utente del contesto ha una membership attiva ora (`tenant_membro`, F-122: stato del tenant letto con la membership). `disdetto` ⇒ inaccessibile (404), `sospeso` ⇒ sola lettura (403 `TENANT_SOSPESO` sulle mutazioni). Job di sistema (F-126): `tenant_da_elaborare()` SECURITY DEFINER restituisce solo gli id dei tenant non disdetti; si appoggia alla policy `tenant_elenco_sistema` (SELECT, solo ruolo `app_owner`) |
| `membership` | 🏢* | id, utente_id, tenant_id, ruolo (`admin`/`responsabile_haccp`/`dipendente`/`consulente`/`auditor`), stato (`invitato`/`attivo`/`sospeso`/`revocato`), tutte_le_sedi bool, valido_dal, valido_al (opz.), pin_hash (opz.), invitato_da | unique(utente_id, tenant_id). `valido_al` obbligatorio per auditor (CHECK). *RLS: righe del tenant corrente + in sola lettura le proprie membership in tutti i tenant (`membership_propria`) |
| `membership_sede` | 🏢 | tenant_id, membership_id, sede_id | Sedi consentite se `tutte_le_sedi=false`. RLS: anche in sola lettura le righe delle proprie membership (`membership_sede_propria`, F-004: serve a risolvere `/t/:tenantId` con `withUtente`) |
| `permesso_override` | 🏢 | tenant_id, membership_id, sede_id (opz.), funzionalita, livello (`nessuno`/`lettura`/`scrittura`/`gestione`), approvazione bool | unique(membership_id, sede_id, funzionalita). L'approvazione è un flag separato dal livello, come in `packages/shared/src/permessi.ts` (F-004) |
| `invito` | 🏢 | tenant_id, email, ruolo, tutte_le_sedi, sedi uuid[], token_hash (SHA-256, unique), scade_il, invitato_da, accettato_il, accettato_da, revocato_il | F-020: il token in chiaro esiste solo nell'email; chi accetta non ha contesto aziendale: legge l'invito con la funzione SECURITY DEFINER `invito_per_token(hash)` (policy di sola lettura per `app_owner`) |
| `dispositivo` | 📍 | tenant_id, sede_id, nome, token_hash, ultimo_accesso_il, revocato_il, timeout_inattivita_sec | Tablet condiviso |

## 2. Anagrafica
| Tabella | Tipo | Colonne principali |
|---|---|---|
| `sede` | 🏢 | tenant_id, nome, indirizzo, comune, provincia, cap, numero_registrazione (testo libero), telefono, archiviata_il, soglia_tardiva_minuti (F-030, opz.: oltre questa soglia una registrazione è "inserimento tardivo" e serve il motivo, Q-007), finestra_correzione_minuti (F-031, opz.: entro questi minuti dalla ricezione chi ha registrato può correggere, Q-006), planimetria_infestanti_file_id (F-042, opz.: immagine con le postazioni, riferimento a `file`), giorni_ispezione (F-148, opz. 1–730: periodo proposto dalla modalità ispezione; 0101) |
| `locale` | 📍 | tenant_id, sede_id, nome, ordine, archiviato_il | F-018: RLS `tenant_isolation` + `sede_scope`; FK composta con la sede; si archivia, non si cancella (niente `descrizione` per ora) |
| `addetto` | 🏢 | tenant_id, utente_id (opz.), nome, cognome, mansione, attivo, data_cessazione (opz.) — sedi via `addetto_sede` |
| `addetto_sede` | 🏢 | tenant_id, addetto_id, sede_id |
| `responsabile_haccp` | 🏢 | tenant_id, sede_id (null = aziendale), addetto_id, dal, al (opz.) — storico dei responsabili |
| `fornitore` | 🏢 | tenant_id, ragione_sociale, piva (opz.), categorie text[], contatti jsonb, note, attivo |
| `attrezzatura` | 📍 | tenant_id, sede_id, locale_id (opz.), nome, tipo, marca_modello, matricola, qr_token (unique, generato dal DB), attiva | F-047 (migrazioni 0063–0064): RLS tenant + sede; nessun DELETE (si disattiva); `punto_controllo.attrezzatura_id` con FK composita |

## 3. Piano HACCP
| Tabella | Tipo | Colonne principali | Note |
|---|---|---|---|
| `piano` | 🏢 | tenant_id, sede_id (null = piano aziendale), titolo, versione_corrente_id | |
| `piano_versione` | 🏢🔒 | tenant_id, piano_id, numero, stato (`bozza`/`in_approvazione`/`approvata`/`superata`/`rifiutata`), note_revisione, snapshot jsonb (congelato all'approvazione), hash_snapshot, inviata_il, approvata_il, approvata_da, firma_id | Il contenuto è modificabile solo in `bozza`. F-064 (0080–0081): `nota_rifiuto`; trigger `piano_versione_immutabile`: snapshot, hash, firma e approvazione non cambiano più e da `approvata` si passa solo a `superata` |
| `piano_sezione` | 🏢 | tenant_id, versione_id, chiave, titolo, contenuto (markdown), ordine | Sezioni configurabili (Q-002). F-060 (0070–0071): RLS tenant (ambito di sede verificato dall'api); DELETE consentito (solo in bozza, controllato dall'api) |
| `fase_processo` | 🏢 | tenant_id, versione_id, codice, nome, descrizione, ordine, fasi_precedenti uuid[], posizione jsonb `{x, y}` (F-096, 0110: vuota = disposizione automatica) | Diagramma testuale. F-061 (0074–0075): niente cicli (verificato dall'api, `erroreFasi`); `piano_versione.diagramma_file_id` per il diagramma caricato |
| `pericolo` | 🏢 | tenant_id, versione_id, fase_id, categoria (`biologico`/`chimico`/`fisico`/`allergene`/`altro`), descrizione, valutazione jsonb (scale di `matrice_rischio`), significativo bool, misure_controllo | Nessun calcolo automatico di CCP (Q-003); F-062: FK alla fase con ON DELETE CASCADE |
| `matrice_rischio` | 🏢 | tenant_id, nome, assi jsonb, operazione (`prodotto`/`somma`), soglie jsonb | Configurata dal consulente; F-062 (0076–0077): una per tenant (UNIQUE tenant_id), nessun valore predefinito |
| `punto_critico` | 🏢 | tenant_id, versione_id, pericolo_id (opz.), fase_id, tipo (`CCP`/`CP`/`altro`), codice, limiti_critici (testo), monitoraggio, azioni_correttive, verifiche, responsabile | F-063 (0078–0079): UNIQUE (versione, codice); cancellato con la fase; il pericolo eliminato lascia `pericolo_id` vuoto (`ON DELETE SET NULL (pericolo_id)`) |
| `proposta_piano` | 🏢 | tenant_id, piano_id, evento, entita_tipo, entita_id, descrizione, sezioni text[], stato (`aperta`/`accolta`/`ignorata`), versione_id, gestita_il, gestita_da | F-152 (0082–0083): nessun DELETE; accolta = collegata alla revisione in bozza |
| `riferimento_normativo` | 🏢 | tenant_id, titolo, estremi, articolo, url, note, verificato_il, codice_catalogo | Catalogo del tenant, vuoto di default (Q-001). F-105: `verificato_il` (data di ultima verifica), `codice_catalogo` (voce del catalogo di piattaforma da cui è importato; unico per tenant) |
| `riferimento_collegamento` | 🏢 | tenant_id, riferimento_id, entita_tipo, entita_id | Associazione polimorfica. F-065 (0072–0073): UNIQUE (riferimento, tipo, entità), CHECK sui tipi, FK composita con ON DELETE CASCADE dal riferimento; `app_user` solo INSERT/SELECT/DELETE |

`punto_controllo.punto_critico_codice` collega l'operatività al piano tramite `codice` (stabile tra le versioni).

## 4. Registri
| Tabella | Tipo | Colonne principali | Note |
|---|---|---|---|
| `modello_registro` | 🏢 | tenant_id, tipo (`temperatura`/`ricevimento`/`pulizia`/`infestanti`/`scadenze`/`olio`/`cottura_raffreddamento`/`acqua`/`abbattimento`/`scongelamento`/`mantenimento`/`trasporto`/`manutenzione`/`personalizzato`), nome, template (codice del template di origine, opz.), versione_corrente, attivo | I template di sistema vengono **copiati** nel tenant: niente righe condivise. F-026: i campi stanno nelle versioni |
| `modello_registro_versione` | 🏢🔒 | tenant_id, modello_id, versione, campi jsonb (array di `{chiave, etichetta, tipo, obbligatorio, unita?, decimali?, opzioni?, da?, a?}`, tipi `numero`/`si_no`/`scelta_singola`/`scelta_multipla`/`testo`/`data`/`foto`/`firma`/`fornitore`/`ora`/`data_ora`/`durata`/`allegato` (F-046: id di file PDF o immagine della sede); F-045: `durata` = minuti tra i campi `ora` `da` e `a`, calcolata dal server, oltre la mezzanotte se la fine è prima dell'inizio; F-147: tra due `data_ora` la fine deve seguire l'inizio, al massimo 31 giorni), creata_da, creata_il | F-026: immutabile (solo INSERT/SELECT); ogni modifica dei campi crea la versione successiva, le registrazioni puntano alla versione compilata |
| `punto_controllo` | 📍 | tenant_id, sede_id, locale_id, modello_id, attrezzatura_id, nome, qr_token (unique), limiti jsonb (per campo: min/max/valori ammessi — **nessun default**), frequenza jsonb (regola ricorrente + finestra in minuti, oppure `a_evento`), apre_nc_auto bool, gravita_nc_id, azioni_correttive text[], punto_critico_codice, attivo, configurato bool | `configurato=false` finché mancano limiti/frequenza → nessun alert. F-039: `valori_esempio` = limiti/frequenza di esempio da mostrare come tali. F-028: `attrezzatura_id` senza FK finché non esiste la tabella (F-047); `gravita_nc_id` con FK composta da F-050; RLS tenant + `sede_scope` |
| `controllo_atteso` | 📍 | tenant_id, sede_id, punto_controllo_id, finestra_inizio, finestra_fine, stato (`atteso`/`eseguito`/`mancato`/`annullato`), registrazione_id, avvisato_in_scadenza (F-161, 0086) | Generati dal job; unique(punto_controllo_id, finestra_inizio). F-029: `finestre()` in `@haccp/shared` (Europe/Rome, ora legale), orizzonte 7 giorni; l'api riallinea alla modifica del punto, il job `pianificazione` (ogni ora, tutti i tenant) estende l'orizzonte e segna i `mancato` (audit `segna_mancati` di sistema); si rigenerano solo le finestre future, le cambiate diventano `annullato`; F-068: anche il job `controlli-mancati` (ogni 5 min) segna i mancati e avvisa; RLS tenant + sede, nessun DELETE |
| `registrazione` | 📍🔒 | tenant_id, sede_id, punto_controllo_id, modello_versione, controllo_atteso_id, eseguita_il (dispositivo), ricevuta_il (server), eseguita_da, dispositivo_id, valori jsonb, esito (`conforme`/`non_conforme`/`non_applicabile`/`senza_limite`, quest'ultimo da F-274: nessun valore confrontato con un limite), campi_fuori_limite text[], azione_correttiva, note, tardiva bool, motivo_ritardo, offline bool, versione int, sostituisce_id, motivo_correzione, firma_id, hash | Correzione = nuova riga con `sostituisce_id` (Q-006). F-030: `id` generato dal client (idempotenza), `modello_id` + `modello_versione` compilata; immutabile (solo INSERT/SELECT per `app_user` + trigger che rifiuta UPDATE/DELETE); `hash` SHA-256 calcolato dal trigger sui campi del contenuto; `tardiva` se `ricevuta_il − eseguita_il` supera `sede.soglia_tardiva_minuti` (nessun default: senza soglia non si marca). F-031: correzione = nuova riga con `versione` + 1, `sostituisce_id` (UNIQUE: catena lineare) e `motivo_correzione` (CHECK: obbligatorio); finestra in `sede.finestra_correzione_minuti` (nessun default: vuota ⇒ ogni correzione richiede il flag `A`) |
| `postazione_infestanti` | 📍 | tenant_id, sede_id, locale_id, codice, tipo, descrizione, attiva | Usata dal modello `infestanti` |
| `voce_piano_pulizie` | 📍 | tenant_id, sede_id, locale_id, attivita (`pulizia`/`sanificazione`, F-168, 0109: registri distinti), superficie_attrezzatura, prodotto (testo libero), prodotto_id → `prodotto_pulizia` (F-225), verifica (F-225: come si controlla l'efficacia), metodo, punto_controllo_id | |
| `prodotto_pulizia` | 🏢 | tenant_id, nome (unico), tipo (`detergente`/`sanificante`/`detergente_sanificante`), dosaggio (testo), tempo_contatto_minuti (0–1440), risciacquo (bool, nullo = non indicato), scheda_file_id → `file`, note, attivo | F-225 (corsia B, 0157–0158): valori dalla scheda tecnica del prodotto, nessun default; si disattiva, non si cancella |
| `contenitore_rifiuti` | 📍 | tenant_id, sede_id, locale_id, nome, tipo_rifiuto (testo), deposito (testo), chiudibile (bool, nullo = non indicato), note, punto_controllo_id (unico, template `rifiuti`) | F-224 (corsia B, 0145–0146): frequenza di svuotamento sul punto, nessun default (Reg. CE 852/2004 all. II cap. VI, `docs/ricerche/F-224-rifiuti.md`); RLS tenant + sede; si disattiva il punto, non si cancella |
| `profilo_regionale` | 🏢 | tenant_id (PK), regione (codice di `packages/shared/src/regioni.ts`, es. `emilia_romagna`, `pa_trento`), aggiornato_il | F-230 (corsia B, 0147–0148): Regione dell'azienda; RLS tenant; GRANT SIU |
| `adempimento_regionale` | 🏢 | tenant_id, tipo (`formazione`\|`adempimento`), titolo, descrizione, link, fonte (atto), file_id, scade_il, preavviso_giorni (1–365), attivo | F-230 (corsia B, 0147–0148): requisiti formativi e adempimenti regionali inseriti dall'azienda o dal consulente, nessun contenuto precaricato (esempi da `docs/ricerche/F-230-profilo-regionale.md`); RLS tenant; si disattiva, non si cancella |
| `idoneita_manipolazione` | 🏢 | tenant_id, addetto_id, motivo (`sintomi_segnalati`/`ferita_non_protetta`/`abbigliamento`/`altro`), segnalata_da_addetto, dal, al (nullo = in corso), registrato_da, chiuso_da | F-220 (corsia B, 0149–0150): non disponibilità alla manipolazione (Reg. CE 852/2004 All. II cap. VIII p. 2). **Dato relativo alla salute**: motivo da elenco chiuso non clinico, niente diagnosi né testo libero (`docs/ricerche/F-220-igiene-personale.md`); un solo periodo aperto per addetto (indice unico parziale); accesso solo Amministratore, Responsabile HACCP e l'addetto per sé (verificato dall'api); DELETE a fine conservazione |
| `impostazioni_igiene_personale` | 🏢 | tenant_id (PK), conservazione_giorni (1–3650, nullo = non impostata) | F-220 (corsia B): conservazione dei periodi chiusi decisa dall'azienda, nessun valore predefinito |

## 5. Non conformità
| Tabella | Tipo | Colonne principali |
|---|---|---|
| `gravita_nc` | 🏢 | tenant_id, nome, ordine, colore (`giallo`/`rosso`), attiva — configurabile (Q-019). F-050: nessun elenco di default; non si cancella (una voce tolta diventa `attiva=false`); FK composta da `punto_controllo.gravita_nc_id` |
| `non_conformita` | 📍 | tenant_id, sede_id, codice (`NC-AAAA-NNNN` progressivo per tenant), origine (`automatica`/`manuale`/`audit`), registrazione_id, punto_controllo_id, titolo, descrizione, rilevata_il, rilevata_da, gravita_id, responsabile_id, stato (`aperta`/`in_trattamento`/`in_verifica`/`chiusa`/`annullata`), azione_immediata, causa, azione_correttiva, scadenza_azione, esito_verifica (`efficace`/`non_efficace`), verificata_da, verificata_il, chiusa_il, firma_chiusura_id | F-051: FK composte (sede, registrazione, punto, gravità), `registrazione_id` UNIQUE (una NC per registrazione, F-052), CHECK su stato/origine/esito; transizioni valide solo secondo `transizioneValida` di `@haccp/shared` |
| `nc_evento` | 📍🔒 | tenant_id, sede_id, nc_id, tipo (`creata`/`stato`/`assegnata`/`modificata`/`commento`/`allegato`), dati jsonb, utente_id, il | F-051: `sede_id` copiato dalla NC per la policy `sede_scope`; `app_user` solo INSERT/SELECT |
| `nc_contatore` | 🏢 | tenant_id, anno, ultimo | F-051: numero progressivo del codice NC (upsert atomico nella transazione di apertura) |
| `contatore` | 🏢 | tenant_id, chiave, anno, valore — per i progressivi (lock di riga) |

## 6. Documenti, formazione, manutenzioni
| Tabella | Tipo | Colonne principali |
|---|---|---|
| `file` | 🏢 | tenant_id, sede_id (null = file aziendale), funzionalita (decide i permessi, docs/08), chiave_storage, nome_originale, mime, dimensione, sha256, stato (`in_attesa`/`caricato`), caricato_da, caricato_il, stato_scansione (`n/d`/`in_attesa`/`pulito`/`infetto`/`errore`, F-100: 0111) | F-012. RLS `tenant_isolation` + `sede_scope` (RESTRICTIVE, solo se `sede_id` non è null); FK composta `(tenant_id, sede_id)` |
| `allegato` | 🏢 | tenant_id, file_id, entita_tipo, entita_id, didascalia, creato_da | F-012. FK composta `(tenant_id, file_id)`; policy RESTRICTIVE `file_visibile`: visibile solo se lo è il file |
| `categoria_documento` | 🏢 | tenant_id, nome, richiede_approvazione bool, preavviso_scadenza_giorni |
| `documento` | 🏢 | tenant_id, sede_id (null = aziendale), categoria_id, titolo, descrizione, scadenza, versione_corrente_id, stato (`attivo`/`archiviato`) |
| `documento_versione` | 🏢🔒 | tenant_id, documento_id, numero, file_id, note, caricata_da, caricata_il, stato (`bozza`/`approvata`/`rifiutata`), approvata_da, approvata_il, firma_id |
| `attestato_formazione` | 🏢 | tenant_id, addetto_id, tipo, ente, rilasciato_il, scade_il (inserita a mano, Q-015), preavviso_giorni (opz.), file_id, attivo | F-059 (0068–0069): RLS tenant; nessun DELETE, si archivia; CHECK scadenza ≥ rilascio |
| `manutenzione_piano` | 📍 | tenant_id, sede_id, attrezzatura_id, descrizione, frequenza jsonb (`{ogni, unita}`), prossima_il, preavviso_giorni (F-157, opz. 1–365), notificata_scadenza (F-157), fornitore_id, attivo | F-048 (0065–0066): nessun DELETE, si disattiva. F-157 (0067): avviso di scadenza; F-070: lo gestisce il job `scadenze` con `scadenza_avvisata` (`notificata_scadenza` non più usata) |
| `manutenzione_intervento` | 📍 | tenant_id, sede_id, attrezzatura_id, piano_id, tipo (`programmata`/`straordinaria`), eseguito_il, eseguito_da_testo, esito (`positivo`/`negativo`), note, allegati uuid[], nc_id, registrato_da | F-048: solo INSERT/SELECT per `app_user`; CHECK programmata ⇔ piano |

## 7. Firma, notifiche, audit, export
| Tabella | Tipo | Colonne principali | Note |
|---|---|---|---|
| `firma` | 🏢🔒 | tenant_id, utente_id, entita_tipo, entita_id, azione (`approva`/`chiude`/`conferma`), hash_contenuto (SHA-256 del JSON canonico), firmata_il, metodo (`conferma_autenticata`/`grafometrica`), immagine_file_id, ip, user_agent | Firma elettronica semplice (Q-016) |
| `scadenza_avvisata` | 🏢 | tenant_id, entita_tipo (`documento`/`attestato_formazione`/`manutenzione_piano`), entita_id, scadenza, soglia (`in_scadenza`/`scaduto`), creata_il | F-070 (0087–0088): unique su tutte le colonne chiave ⇒ un avviso per soglia e per data di scadenza; solo SELECT/INSERT per `app_user` |
| `materia_prima` | 🏢 | tenant_id, nome (unico), categoria, unita, fornitori uuid[], attiva, durata_giorni (F-241, check > 0, nessun default) | F-139 (0095–0096): nessun elenco precaricato |
| `lotto` | 📍 | tenant_id, sede_id, materia_prima_id, codice, scadenza, tipo_scadenza (`scadenza`/`tmc`), quantita numeric, unita, fornitore_id, registrazione_id (ricevimento), ricevuto_il, esaurito_il, creato_da | F-139: RLS tenant + sede; giacenza = `esaurito_il` nullo |
| `ddt` | 📍 | tenant_id, sede_id, fornitore_id, numero, data, registrazione_id (ricevimento), pagine uuid[] (1–20 file), note, creato_da | F-140 (0097–0098): RLS tenant + sede; solo SELECT/INSERT |
| `ricetta` | 🏢 | tenant_id, nome (unico), note (F-315: per le ricette senza composizione contiene i nomi delle materie prime della vecchia colonna `ingredienti uuid[]`, tolta con 0135–0136), attiva, tipo (`prodotto`\|`semilavorato`), resa_percentuale numeric(6,2) (>0, ≤1000, nessun default), peso_porzione_g numeric, porzioni_per_ricetta int, aggiornato_da | F-142 (0099–0100), F-300 (0112–0113), F-315 (0135–0136): RLS tenant; SELECT/INSERT/UPDATE |
| `ricetta_ingrediente` | 🏢 | tenant_id, ricetta_id, posizione (unica per ricetta), materia_prima_id **oppure** sotto_ricetta_id (check: uno solo, mai sé stessa), quantita numeric(12,3) > 0, unita (`g`\|`kg`\|`ml`\|`l`\|`pz`) | F-300 (corsia B, 0112–0113): RLS tenant; SELECT/INSERT/DELETE (la composizione si riscrive in blocco, storia nell'audit). Niente cicli tra semilavorati: controllo nell'api (`trovaCiclo`) dopo un advisory lock per tenant; al massimo 10 ricette in una catena (limite tecnico) |
| `materia_prima_scheda` | 🏢 | tenant_id, materia_prima_id (unica), nutrienti jsonb (codice → valore per 100 g/ml, codici dell'art. 30 Reg. 1169/2011), riferimento_nutrienti (`100g`\|`100ml`), base_nutrienti (`analisi`\|`calcolo_ingredienti`\|`dati_generali`, art. 31 par. 4), fonte_nutrienti, allergeni text[] e tracce text[] (codici dell'All. II; `null` = non indicato, check `<@` sull'elenco), fonte_allergeni, costo_acquisto numeric(12,4) ≥ 0 + costo_unita (`kg`\|`l`\|`pz`) + costo_aggiornato_il, peso_unitario_g, densita_g_ml, aggiornato_da | F-301 (corsia B, 0114–0115): RLS tenant; SELECT/INSERT/UPDATE (upsert, mai cancellata; storia nell'audit). Tabella a parte per non toccare `materia_prima` di F-139 (corsia A); nessun valore precaricato |
| `etichetta_prodotto` | 🏢 | tenant_id, ricetta_id (unica, FK composta), gtin (F-306, 0118: 8, 12, 13 o 14 cifre; cifra di controllo verificata nell'api), denominazione, quantita_netta + unita_quantita (`g`\|`ml`), tipo_data (`scadenza`\|`tmc`\|`tmc_mese`, All. X Reg. 1169/2011), giorni_durata (0–3650), conservazione, istruzioni_uso, operatore, origine, quid uuid[] (righe con indicazione quantitativa, art. 22), mostra_nutrizione, mostra_tracce, stabilimento + stabilimento_omesso (F-335, 0202: D.Lgs. 145/2017), marchio_paese + marchio_numero (F-335: marchio di identificazione, insieme o nessuno), nutrizione_per (`100g`\|`100ml`) + densita_g_ml (F-335, > 0), importatore_uk, paese_produzione (due lettere), origine_ingredienti, contaminazioni text[] (F-337; `null` = non ancora valutate), token_pubblico (F-309, 0119–0120: unico, `null` = pagina pubblica disattivata) + pubblicata_il, aggiornato_da | F-304 (corsia B, 0116–0117): RLS tenant; SELECT/INSERT/UPDATE (upsert, mai cancellata; storia nell'audit). Tutti i campi vuoti finché l'operatore non li compila: nessuna durata predefinita. F-309: la funzione SECURITY DEFINER `etichetta_per_token(token)` (policy `etichetta_per_token_sistema` per `app_owner`) restituisce solo tenant e ricetta del token attivo, per la pagina pubblica senza sessione |
| `menu_allergeni` | 🏢 | tenant_id, nome (unico), note, attivo, versione int ≥ 0 (ultima stampata, 0 = mai), impronta_stampata (SHA-256 del contenuto allergenico stampato), stampato_il, aggiornato_da | F-320 (corsia B, 0121–0122): RLS tenant; SELECT/INSERT/UPDATE (mai cancellato, si disattiva; storia nell'audit). «Da ristampare» quando l'impronta attuale differisce da quella stampata |
| `menu_allergeni_voce` | 🏢 | tenant_id, menu_id e ricetta_id (FK composte, ricetta unica per menu), posizione (unica per menu), sostituzioni (testo dell'operatore) | F-320: RLS tenant; SELECT/INSERT/DELETE (le voci si riscrivono in blocco) |
| `contaminazione_crociata` | 📍 | tenant_id, sede_id, sorgente, destinazione, tipo (`crudo_cotto`\|`allergene`\|`utensile`\|`altro`), allergeni text[] (codici All. II), categoria_pericolo (categorie di F-062), misure text[] (`separazione_spaziale`, `separazione_temporale`, `utensili_dedicati`, `contenitori_dedicati`, `pulizia`, `altro`), descrizione_misure, responsabile, voce_pulizia_id (FK composta a `voce_piano_pulizie`, stessa sede verificata nell'api), prodotto_pulizia_id (F-323, 0159: FK composta a `prodotto_pulizia`, prodotto attivo verificato nell'api), attiva, aggiornato_da | F-321 (corsia B, 0123–0124): RLS tenant + sede; SELECT/INSERT/UPDATE (mai cancellata, si disattiva; storia nell'audit). Nessuna riga o frequenza precaricata |
| `scheda_prodotto` | 🏢 | tenant_id, ricetta_id (unica, FK composta), origine_materie, caratteristiche, trasformazione, confezionamento, distribuzione, criteri, uso_previsto, consumatori (testi liberi, Comunicazione 2022/C 355/01 All. II p. 4.2–4.3), aggiornato_da | F-322 (corsia B, 0125–0126): RLS tenant; SELECT/INSERT/UPDATE (upsert, mai cancellata; storia nell'audit). Composizione e allergeni dalle ricette, durata e conservazione da `etichetta_prodotto` |
| `durata_interna` | 🏢 | tenant_id, ricetta_id (unica, FK composta), giorni (0–3650, nullo = non configurata), conservazione (testo libero), aggiornato_da | F-103 (corsia B, 0127–0128): RLS tenant; SELECT/INSERT/UPDATE (upsert, mai cancellata). Nessun valore precaricato: li stabilisce l'operatore (`docs/ricerche/F-103-etichette-interne.md`) |
| `etichetta_interna` | 📍 | tenant_id, sede_id, preparazione_id (FK composta), copie (1–100), scadenza date (nulla = da scrivere a mano), conservazione (copiate alla stampa), registrazione_id (F-144: abbattimento/bonifica F-147 della sede, FK composta), formato_id (F-145, FK composta, nullo = A4 a due colonne predefinito), ristampa_di (F-145: stampa originale, FK composta su sé stessa; unico (tenant_id, id)), stampata_da, stampata_il | F-103 (corsia B, 0127–0128), F-145 (0137): RLS tenant + sede; solo SELECT/INSERT (registro delle stampe; ogni ristampa è una riga) |
| `formato_stampa_etichetta` | 🏢 | tenant_id, nome (unico), tipo (`foglio`\|`rotolo`), pagina_larghezza_mm/pagina_altezza_mm, etichetta_larghezza_mm/etichetta_altezza_mm, colonne (1–20), righe (1–40), margine_alto_mm, margine_sinistro_mm, spazio_colonne_mm, spazio_righe_mm (numeric(6,1), misure decise dall'azienda), attivo, aggiornato_da | F-145 (corsia B, 0137–0138): RLS tenant; SELECT/INSERT/UPDATE (mai cancellati, si disattivano) |
| `stampa_etichetta_prodotto` | 🏢 | tenant_id, ricetta_id, formato_id (formato F-145), export_id (PDF del worker), copie (1–500), salta (posti già usati, 0–799), lotto, parametri (jsonb: formato F-305, lingua, codice, peso, prezzo, data di produzione e misure del formato al momento della stampa), ristampa_di (prima stampa), stampata_da, stampata_il | F-307 (corsia B, 0139–0140): registro delle stampe delle etichette di prodotto; RLS tenant; SELECT/INSERT (righe mai modificate né cancellate) |
| `impostazioni_etichetta_interna` | 🏢 | tenant_id (unico), campi text[] (facoltativi stampati: conservazione, allergeni, operatore, lotti_origine, abbattimento), aggiornato_da | F-144 (corsia B, 0129–0130): RLS tenant; SELECT/INSERT/UPDATE (upsert). Senza riga si stampano tutti i campi |
| `giacenza_etichettata` | 📍 | tenant_id, sede_id, preparazione_id (FK composta, unica: una giacenza per preparazione), scadenza date e conservazione (dell'ultima etichetta interna stampata; nulla = scritta a mano), stato (`in_giacenza`/`consumata`/`eliminata`), nota, chiusa_da, chiusa_il (presente solo se chiusa), avvisata_in_scadenza / avvisata_scaduta (scadenza già avvisata dal worker) | F-146 (corsia B, 0141–0142): RLS tenant + sede; SELECT/INSERT/UPDATE (mai cancellata). Nasce o si riapre alla stampa dell'etichetta interna; la migrazione carica le preparazioni già etichettate (le scadute risultano già avvisate) |
| `impostazioni_giacenze` | 🏢 | tenant_id (unico), preavviso_giorni (0–365, nullo = nessun anticipo: avviso solo a scadenza superata), aggiornato_da | F-146 (corsia B, 0141–0142): RLS tenant; SELECT/INSERT/UPDATE (upsert). Nessun valore predefinito |
| `layout_etichetta` | 🏢 | tenant_id (unico), ordine text[] (blocchi dell'etichetta UE di prodotto), scala (100–200, % del corpo del formato), aggiornato_da | F-308 (corsia B, 0131–0132): RLS tenant; SELECT/INSERT/UPDATE (upsert). Nessun blocco si nasconde: l'ordine viene completato con quelli mancanti |
| `traduzione_etichetta` | 🏢 | tenant_id, lingua (`en`, `de`, `fr`, `es`), ricetta_id **oppure** materia_prima_id (FK composte, esattamente uno), nome (denominazione della ricetta o nome della materia prima), conservazione, istruzioni_uso, aggiornato_da; uniche (tenant, lingua, ricetta) e (tenant, lingua, materia) | F-311 (corsia B, 0133–0134): RLS tenant; SELECT/INSERT/UPDATE (upsert, mai cancellata). L'italiano resta il testo delle schede; traduzioni a cura dell'operatore (`docs/ricerche/F-311-etichette-multilingua.md`) |
| `preparazione` | 📍 | tenant_id, sede_id, ricetta_id, nome, lotto_interno (unico per sede, `AAAAMMGG-n` sul giorno locale), preparata_il, quantita numeric, unita, note, creato_da | F-142: RLS tenant + sede; solo SELECT/INSERT |
| `preparazione_ingrediente` | 📍 | tenant_id, sede_id, preparazione_id, lotto_id **oppure** da_preparazione_id (check: uno solo, mai sé stessa) | F-142: RLS tenant + sede; solo SELECT/INSERT; base della tracciabilità a monte/valle |
| `checklist_verifica` | 🏢 | tenant_id, nome (unico), descrizione, voci jsonb `[{id, testo, sezione}]`, attiva | F-098 (0102–0103): RLS tenant; SELECT/INSERT/UPDATE; nessuna checklist precaricata |
| `verifica_interna` | 📍 | tenant_id, sede_id, checklist_id, titolo e voci (copiati alla pianificazione), pianificata_il, stato (`pianificata`/`completata`/`annullata`), auditore, esiti jsonb `{voceId: {esito, note, ncId}}`, note, eseguita_il, completata_da, creato_da | F-098: RLS tenant + sede; si aggiorna solo da `pianificata` |
| `modello_documento` | 🏢 | tenant_id, titolo, descrizione, categoria_id (categoria proposta dell'archivio), sezioni jsonb `[{titolo, testo, campi[{id, etichetta, tipo, obbligatorio, opzioni?, colonne?}]}]`, da_modello (codice del modello della piattaforma copiato), attivo, creato_da | F-164 (0104–0105): RLS tenant; SELECT/INSERT/UPDATE. I modelli della piattaforma sono nel codice (`@haccp/shared`), solo strutturali e "esempio" (Q-115) |
| `compilazione_documento` | 📍/🏢 | tenant_id, sede_id (nullo = aziendale), modello_id (uuid o codice della piattaforma), titolo, sezioni (copia del modello), valori jsonb per id del campo, compilato_da, compilato_il, export_id (PDF), archivia, categoria_id e documento_id (F-167: destinazione nell'archivio; il worker crea il documento o la nuova versione, 0108) | F-166 (0106–0107): RLS tenant + sede (`sede_id IS NULL OR app_sede_consentita`); SELECT/INSERT/UPDATE |
| `regola_notifica` | 🏢 | tenant_id, sede_id (null = aziendale), evento, ruoli text[], utenti uuid[], canali text[] (`in_app`/`email`), anticipo_minuti, attiva | F-067 (0084–0085): unique NULLS NOT DISTINCT (tenant, sede, evento); la regola della sede prevale su quella aziendale; senza regola valgono i predefiniti d'esempio di `EVENTI_NOTIFICA` |
| `notifica` | 🏢 | tenant_id, utente_id, evento, titolo, corpo, link, gravita, chiave_dedup, letta_il, creata_il | unique(utente_id, chiave_dedup) |
| `notifica_invio` | 🏢 | tenant_id, notifica_id, canale (`email`, `push` da F-094), stato (`in_coda`/`inviata`/`fallita`/`annullata`), tentativi, prossimo_tentativo, errore, inviata_il | F-071 (0089–0090): creato dallo smistamento se la regola ha il canale email e l'utente non l'ha spento; backoff 1-2-4-8 min, massimo 5 tentativi |
| `preferenza_notifica` | 🌐 | utente_id, evento, canale (`email`/`digest`/`push`), attiva | F-071: solo le eccezioni (assente = attiva); RLS: le proprie, il sistema in lettura |
| `impostazione_digest` | 🌐 | utente_id (PK), attivo, ora (0–23, Europe/Rome), token_disiscrizione (64 hex, generato dal DB), ultimo_invio | F-071: un digest per utente per tutte le aziende; funzioni SECURITY DEFINER `notifiche_digest_candidate()` e `segna_notifiche_in_digest()` solo per il contesto di sistema, `disiscrivi_digest(token)` per il link dell'email; `notifica.in_digest_il` |
| `sottoscrizione_push` | 🌐 | utente_id, endpoint (unico per utente), p256dh, auth (chiavi del browser, RFC 8291), dispositivo, errori, ultimo_invio_il | F-094 (0143–0144): iscrizioni Web Push (funzione `notifiche_push`, Pro). RLS: le proprie, il sistema in lettura e scrittura; SELECT/INSERT/UPDATE/DELETE (disiscrizione e rimozione delle scadute con 404/410) |
| `audit_log` | 🏢🔒 | id bigserial, tenant_id, progressivo, sede_id, il, utente_id, attore (`utente`/`sistema`, F-127: `sistema` ⇔ `utente_id` nullo, solo nel contesto `UTENTE_SISTEMA` del worker; nell'hash solo se ≠ `utente`), dispositivo_id, azione (`crea`/`modifica`/`archivia`/`approva`/`accesso`/`export`/`login`…), entita_tipo, entita_id, prima jsonb, dopo jsonb, motivo, ip, user_agent, request_id, hash_prec, hash | Catena hash per tenant (F-005): `il`, `progressivo` (1, 2, 3… per tenant, unique), `hash_prec` e `hash` li imposta il trigger `audit_log_catena` sotto lock advisory; l'ordine della catena è `progressivo`, non `id`. `app_user` solo INSERT/SELECT + trigger che blocca UPDATE/DELETE/TRUNCATE. RLS: `tenant_isolation`; in lettura `sede_scope` (righe senza sede solo con tutte le sedi); in scrittura sede nulla o consentita. `dispositivo_id` senza FK finché non c'è `dispositivo` (F-022) |
| `audit_catena` | 🏢🔒 | tenant_id (PK), progressivo, hash | Testa della catena di ogni tenant, aggiornata solo dal trigger `SECURITY DEFINER`; nessun GRANT ad `app_user`. Serve a concatenare anche chi non vede tutte le righe per ambito sede e a rilevare la coda cancellata (`audit_catena_testa()`) |
| `audit_accessi` | 🌐🔒 | id bigserial, progressivo (unique), il, utente_id, azione (`registrazione`/`login`/`login_fallito`/`logout`), email citext, ip, user_agent, request_id, hash_prec, hash | Eventi di accesso senza tenant (F-121): **catena di piattaforma unica**, stesso algoritmo di `audit_log` (trigger `audit_accessi_catena`, lock advisory, `il` del server). CHECK: `email` solo per `login_fallito` (e allora `utente_id` nullo); mai password né token. `app_user` solo INSERT (nessuna lettura) + trigger append-only; `audit_accessi_verifica()` (SECURITY DEFINER, eseguibile da `app_user`) restituisce solo righe, primo anello rotto e motivo |
| `audit_accessi_testa` | 🌐🔒 | unica bool (PK, sempre true), progressivo, hash | Testa della catena degli accessi, aggiornata solo dal trigger; nessun GRANT ad `app_user` |
| `export_job` | 🏢 | tenant_id, sede_id (opz.), richiesto_da, tipo, parametri jsonb, stato (`in_coda`/`in_corso`/`completato`/`errore`), file_id, impronta (SHA-256 dei dati, nel piè di pagina), errore, creato_il, completato_il, scade_il | F-076 (0091–0092): RLS tenant + sede + `solo_proprie` (richiedente o sistema); il PDF è un `file` con funzionalità `export` creato dal worker già `caricato`. F-162: job `pulizia-export` (ogni ora) elimina file e oggetto delle esportazioni scadute (`file_id` torna nullo) e porta in `errore` le richieste non concluse dopo 1 ora |

## Schema `pgboss` (coda dei job, F-008)
Tabelle di pg-boss (`job`, `queue`, `schedule`, `version`, …) in uno schema separato da `public`, **senza RLS**: contengono solo nomi di coda e dati dei job, che per regola sono **identificativi** (`tenantId`, id di entità), mai dati personali o contenuti dei registri. Installate e migrate da `db:migrate` (`installaCodaJob`, come `app_owner`, alla versione della libreria installata); `app_user` ha solo USAGE sullo schema, DML sulle tabelle ed EXECUTE sulle funzioni: a runtime non può creare né modificare tabelle, perciò le code non usano mai `partition: true`. L'isolamento dei dati resta nel gestore del job, che per i job per tenant gira dentro `withTenant`. I job ricorrenti per tutti i tenant (`jobSuTuttiITenant`, F-126) accodano un figlio per tenant con id deterministico (coda + tenant + finestra): nessun duplicato nella stessa finestra.

## Relazioni chiave
```
tenant 1─N sede 1─N locale
tenant 1─N membership N─1 utente ; membership 1─N membership_sede N─1 sede
sede 1─N punto_controllo N─1 modello_registro
punto_controllo 1─N controllo_atteso 1─0..1 registrazione
punto_controllo 1─N registrazione (catena versioni via sostituisce_id)
registrazione 1─0..1 non_conformita 1─N nc_evento
piano 1─N piano_versione 1─N {piano_sezione, fase_processo, pericolo, punto_critico}
documento 1─N documento_versione N─1 file
qualsiasi entità 1─N allegato N─1 file ; 1─N firma ; 1─N audit_log
```

## Indici principali
- Tutte le FK indicizzate; indici composti che **iniziano con `tenant_id`**.
- `registrazione (tenant_id, sede_id, punto_controllo_id, eseguita_il desc)`
- `controllo_atteso (tenant_id, sede_id, stato, finestra_fine)` — per il job "mancati" e per la schermata "Oggi"
- `non_conformita (tenant_id, sede_id, stato)`; unique `(tenant_id, codice)`
- `documento (tenant_id, scadenza) where stato='attivo'`; `attestato_formazione (tenant_id, scade_il)`; `manutenzione_piano (tenant_id, prossima_il)`
- `audit_log (tenant_id, il desc)`, `(tenant_id, entita_tipo, entita_id)`
- `notifica (utente_id, letta_il nulls first, creata_il desc)`
- `punto_controllo (qr_token)` unique, `attrezzatura (qr_token)` unique
- Partizionamento mensile di `audit_log` e `registrazione` quando si superano ~50 M righe (non nell'MVP).

## Isolamento tenant (checklist per ogni nuova tabella)
1. Colonna `tenant_id not null` + FK a `tenant`.
2. `ENABLE` + `FORCE ROW LEVEL SECURITY` + policy `tenant_isolation` (e `sede_scope` se ha `sede_id`).
3. Le FK verso altre tabelle tenant-scoped sono **composte** `(tenant_id, x_id)` → non si può collegare una riga di un altro tenant.
4. `GRANT` minimi ad `app_user` (niente UPDATE/DELETE sulle 🔒).
5. Test: il test generico F-085 la rileva in automatico, più un test specifico cross-tenant nel modulo. `packages/db/src/isolamento.test.ts` enumera le tabelle con `tenant_id` dallo schema Drizzle e le confronta con il catalogo (RLS + FORCE + `tenant_isolation`; `sede_scope` restrittiva dove c'è `sede_id`, salvo le eccezioni motivate in `SENZA_SEDE_SCOPE`) e confronta i GRANT di `app_user` con la mappa `GRANT_ATTESI` (niente PUBLIC, niente TRUNCATE/REFERENCES/TRIGGER, tabelle in sola aggiunta senza UPDATE/DELETE): una nuova tabella o un GRANT nuovo si aggiunge lì, con il motivo nella migrazione. `apps/api/src/tenant/isolamento.test.ts` prova ogni rotta `/t/:tenantId/...` registrata (altra azienda ⇒ 404, sede fuori ambito ⇒ mai 2xx, nessun dato marcato di altre sedi o aziende nelle letture).

## Corsia A (Percorso 6)

### `manuale_haccp` (F-174)
Manuale HACCP della sede: collega la sede al `documento` dell'archivio che fa da manuale, **uno solo per sede** (unique `(tenant_id, sede_id)`). Versioni, approvazione con firma e storico restano quelli del documento (F-056/F-058); la categoria "Manuale HACCP" (con approvazione) si crea alla prima necessità. Se il documento collegato viene archiviato, la sede ne crea uno nuovo e il collegamento si aggiorna (il precedente resta nell'archivio).

| Colonna | Tipo | Note |
|---|---|---|
| `id` | uuid PK | |
| `tenant_id` | uuid not null | FK `tenant` |
| `sede_id` | uuid not null | FK composta `(tenant_id, sede_id)` → `sede` |
| `documento_id` | uuid not null | FK composta `(tenant_id, documento_id)` → `documento` |
| `creato_da` | uuid not null | FK `utente` |
| `creato_il`, `aggiornato_il` | timestamptz | |

RLS + FORCE, `tenant_isolation` e `sede_scope`; GRANT `SELECT, INSERT, UPDATE` ad `app_user` (mai cancellata). Migrazioni `0151_manuale_haccp.sql`, `0152_manuale_haccp_rls.sql` (erano 0112–0113, rigenerate dopo il merge di master).

### `dati_legali_azienda` e `scia_sede` (F-171)
Dati legali dell'azienda e SCIA della sede. **Tutte le colonne di contenuto sono facoltative**: il software non decide quali siano dovute. Due tabelle piccole nel blocco della corsia A invece di colonne su `tenant`/`sede` (file e tabelle condivisi, e i dati personali del titolare restano separati dall'anagrafica). Una riga per azienda e una per sede, create al primo salvataggio (upsert) e poi aggiornate; mai cancellate da `app_user`: la cancellazione dei dati personali del titolare svuota le colonne `titolare_*` (docs/10).

`dati_legali_azienda` (unique `tenant_id`):

| Colonna | Tipo | Note |
|---|---|---|
| `id` | uuid PK | |
| `tenant_id` | uuid not null | FK `tenant` |
| `titolare_nome`, `titolare_cognome`, `titolare_codice_fiscale`, `titolare_qualifica`, `titolare_telefono`, `titolare_email` | text | titolare o legale rappresentante: **dati personali** (export e cancellazione, docs/10); qualifica testo libero |
| `sede_legale_indirizzo`, `sede_legale_comune`, `sede_legale_provincia`, `sede_legale_cap` | text | |
| `numero_rea`, `camera_commercio`, `pec` | text | |
| `visura_documento_id` | uuid | FK composta `(tenant_id, visura_documento_id)` → `documento` (aziendale, categoria "Visura camerale") |
| `visura_data` | date | data del documento |
| `aggiornato_da` | uuid not null | FK `utente` |
| `creato_il`, `aggiornato_il` | timestamptz | |

`scia_sede` (unique `(tenant_id, sede_id)`):

| Colonna | Tipo | Note |
|---|---|---|
| `id` | uuid PK | |
| `tenant_id` | uuid not null | FK `tenant` |
| `sede_id` | uuid not null | FK composta → `sede` |
| `numero_protocollo`, `data_presentazione`, `comune_suap`, `attivita_dichiarate` | text / date | SCIA o notifica sanitaria |
| `riconoscimento_numero`, `riconoscimento_data` | text / date | eventuale riconoscimento (resta anche `sede.numero_registrazione` di F-018, campo generico dell'anagrafica sede) |
| `ricevuta_documento_id` | uuid | FK composta → `documento` (della sede, categoria "SCIA e notifica sanitaria") |
| `ricevuta_data` | date | data del documento |
| `aggiornato_da` | uuid not null | FK `utente` |
| `creato_il`, `aggiornato_il` | timestamptz | |

RLS + FORCE, `tenant_isolation` su entrambe e `sede_scope` su `scia_sede`; GRANT `SELECT, INSERT, UPDATE` ad `app_user`. Migrazioni `0153_titolare_scia.sql`, `0154_titolare_scia_rls.sql` (erano 0114–0115, rigenerate dopo il merge di master). Le categorie dell'archivio "Visura camerale" e "SCIA e notifica sanitaria" si creano alla prima necessità, senza approvazione e non visibili ai dipendenti (modificabili dalle categorie).

### `accesso_ispettore` (F-172)
Link in sola lettura per l'organo di controllo (QR). **Nel DB solo l'hash SHA-256 del token** (32 byte casuali, base64url), mai il token. Al più **un link non revocato per sede** (indice unico parziale `accesso_ispettore_attivo_key (tenant_id, sede_id) WHERE revocato_il IS NULL`): generarne uno nuovo revoca i precedenti nella stessa transazione. Si revoca, mai cancellata.

| Colonna | Tipo | Note |
|---|---|---|
| `id` | uuid PK | |
| `tenant_id` | uuid not null | FK `tenant` |
| `sede_id` | uuid not null | FK composta `(tenant_id, sede_id)` → `sede` |
| `token_hash` | text not null | unique; SHA-256 esadecimale del token |
| `sezioni` | text[] not null | sezioni incluse scelte dall'azienda (`anagrafica`, `manuale`, `piano`, `registri`, `nc`, `documenti`, `attestati`, `ddt`, `pacchetto`) |
| `dal`, `al` | date not null | periodo dei registri, fisso (check `dal <= al`) |
| `export_id` | uuid | FK composta → `export_job`: pacchetto PDF generato con il link (sezione `pacchetto`) |
| `creato_da` | uuid not null | FK `utente` |
| `creato_il` | timestamptz | |
| `scade_il` | timestamptz not null | durata scelta alla generazione (parametro tecnico) |
| `revocato_il`, `revocato_da` | timestamptz, uuid | revoca esplicita o sostituzione con un nuovo link |

RLS + FORCE, `tenant_isolation` e `sede_scope` (restrittiva per `app_user`); GRANT `SELECT, INSERT, UPDATE` ad `app_user`. Chi apre il link non ha sessione né contesto aziendale: la funzione **`accesso_ispettore_per_token(p_hash text)`** (SECURITY DEFINER, `search_path` fissato, EXECUTE solo ad `app_user`; policy `accesso_ispettore_per_token_sistema` FOR SELECT TO `app_owner`) restituisce solo `id, tenant_id, sede_id` di un link non revocato, non scaduto e di un'azienda non disdetta. Tutto il resto si legge con `withTenant` (utente di sistema, sedi = la sola sede del link) in una transazione `READ ONLY`. Migrazioni `0155_accesso_ispettore.sql`, `0156_accesso_ispettore_rls.sql` (erano 0116–0117, rigenerate dopo il merge di master).

### `strumento_misura` e `verifica_strumento` (F-221)
Strumenti di misura della sede (termometri, sonde, registratori, bilance…) con tarature e verifiche. **Tolleranza, intervallo tra le verifiche e preavviso non hanno valori predefiniti**: li configura l'azienda per ogni strumento (dipendono da strumento, uso e indicazioni del fabbricante o del laboratorio); vuoti ⇒ nessun calcolo dell'esito e nessuna scadenza.

`strumento_misura` (mai cancellato: si disattiva):

| Colonna | Tipo | Note |
|---|---|---|
| `id` | uuid PK | |
| `tenant_id`, `sede_id` | uuid not null | FK composta → `sede` |
| `attrezzatura_id` | uuid | FK composta `(tenant_id, attrezzatura_id)` → `attrezzatura` (F-047), facoltativa |
| `nome` | text not null | |
| `tipo` | text not null | check `termometro`, `sonda`, `registratore`, `bilancia`, `altro` |
| `codice`, `marca_modello`, `unita_misura` | text | matricola o codice interno; unità mostrata accanto ai valori |
| `tolleranza` | numeric(14,6) | ± ammesso, ≥ 0, facoltativa |
| `intervallo` | jsonb | `{ogni, unita}` come le frequenze di manutenzione (F-048), facoltativo |
| `prossima_verifica_il` | date | ricalcolata da `intervallo` a ogni nuova verifica (la più recente) |
| `preavviso_giorni` | int | 1–365, facoltativo (altrimenti l'anticipo della regola di notifica) |
| `ultima_verifica_il`, `ultimo_esito` | date, text | dall'ultima verifica (check `entro_tolleranza`/`fuori_tolleranza`) |
| `attivo` | boolean | |
| `creato_il`, `aggiornato_il` | timestamptz | |

`verifica_strumento` (solo inserimenti: una verifica registrata non si modifica né si cancella):

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id`, `sede_id`, `strumento_id` | uuid | FK composta → `strumento_misura` |
| `tipo` | text | `taratura` (laboratorio, con certificato) o `verifica` (confronto interno) |
| `eseguita_il`, `eseguita_da_testo` | date, text | |
| `valore_riferimento`, `valore_letto`, `scostamento` | numeric | facoltativi, entrambi o nessuno (check); `scostamento = letto − riferimento` |
| `tolleranza` | numeric | copia della tolleranza dello strumento al momento della verifica |
| `esito` | text not null | `entro_tolleranza` / `fuori_tolleranza`: calcolato dal server con valori e tolleranza, altrimenti indicato da chi registra |
| `note` | text | |
| `certificati` | uuid[] | file (funzionalità `manutenzioni`) |
| `nc_id` | uuid | NC aperta con la verifica fuori tolleranza |
| `registrato_da`, `creato_il` | | |

Colonne nuove: `punto_controllo.strumento_obbligatorio boolean default false` (la compilazione chiede lo strumento usato); `registrazione.strumento_id uuid` (FK composta `registrazione_strumento_fk` → `strumento_misura`), incluso nell'hash della versione solo se valorizzato (`registrazione_contenuto` aggiornata: gli hash esistenti non cambiano). `scadenza_avvisata.entita_tipo` ammette `strumento_misura`.

RLS + FORCE, `tenant_isolation` e `sede_scope` su entrambe; GRANT `SELECT, INSERT, UPDATE` su `strumento_misura`, `SELECT, INSERT` su `verifica_strumento`. Migrazioni `0160_strumenti_misura.sql`, `0161_strumenti_misura_rls.sql` (erano 0118–0119, poi 0157–0158; rigenerate dopo i merge di master).

### `riesame_piano` e scadenza del riesame sul `piano` (F-228)
Riesame periodico documentato del piano HACCP (e del manuale della sede, F-174): §20 delle Linee guida ("verifica periodica"), vedi `docs/PIANO-2-SETTIMANE.md` §8 bis. **La scadenza si configura sul piano** (aziendale o di sede) e **non ha valori predefiniti**: senza configurazione nulla scade.

Colonne nuove di `piano`: `riesame_intervallo jsonb` (`{ogni, unita}` come le frequenze di manutenzione), `riesame_prossimo_il date` (impostabile a mano; dopo un riesame firmato = data del riesame + intervallo, oppure svuotata se senza intervallo era già passata), `riesame_preavviso_giorni int` (check 1–365; vuoto ⇒ anticipo della regola di notifica). `scadenza_avvisata.entita_tipo` ammette `riesame_piano` (con `entita_id` = piano).

`riesame_piano` (mai cancellato; in `bozza` si aggiorna, `firmato` è definitivo: l'api rifiuta le modifiche):

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id` | uuid | |
| `piano_id` | uuid not null | FK composta → `piano`; nessun `sede_id`: la sede è quella del piano (come `proposta_piano`), verificata dall'api |
| `stato` | text | check `bozza`, `firmato`; `firmato` ⇒ `firma_id` e `firmato_il` valorizzati (check `riesame_piano_firmato`) |
| `eseguito_il` | date not null | non nel futuro (api) |
| `esito` | text not null | check `nessuna_modifica`, `modifiche_necessarie` (diciture neutre, mai "conforme") |
| `eseguito_da_testo` | text not null | partecipanti |
| `modifiche`, `note` | text | `modifiche` obbligatorie con esito `modifiche_necessarie` (api) |
| `piano_versione_id` | uuid | FK composta → `piano_versione` (dello stesso piano, api) |
| `manuale_versione_id` | uuid | FK composta → `documento_versione` (versione del manuale della sede del piano, api) |
| `proposte` | uuid[] | proposte di aggiornamento (F-152) valutate |
| `proposta_id` | uuid | FK composta → `proposta_piano`: proposta creata alla firma con esito `modifiche_necessarie` |
| `allegati` | uuid[] | file della funzionalità `piano` (verbale…) |
| `registrato_da` | uuid → utente | |
| `firma_id`, `firmato_il`, `firmato_da` | | FK composta → `firma` (F-035/F-058, entità `riesame_piano`, azione `conferma`) |
| `creato_il`, `aggiornato_il` | timestamptz | |

RLS + FORCE e `tenant_isolation` (nessuna `sede_scope`: niente `sede_id`); GRANT `SELECT, INSERT, UPDATE`. Indice `(tenant_id, piano_id, eseguito_il)`. Migrazioni `0162_riesame_piano.sql`, `0163_riesame_piano_rls.sql` (erano 0120–0121, poi 0159–0160; rigenerate dopo i merge di master). `proposta_piano.evento` ammette anche `riesame` (nessun vincolo in DB, enum nell'api).

### `procedura` e `procedura_versione` (F-231)
Procedure operative dell'azienda. Il **catalogo dei modelli** (26 voci del §22 delle Linee guida, solo struttura, marcati "esempio") **non è nel DB**: è un dato versionato in `packages/shared/src/procedure.ts` (`CATALOGO_PROCEDURE`, `VERSIONE_CATALOGO_PROCEDURE`). Adottare un modello ne copia il testo in una `procedura` dell'azienda.

`procedura` (testo di lavoro; mai cancellata da app_user, si archivia):

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id` | uuid | |
| `sede_id` | uuid | FK composta → `sede`; **nullo = procedura aziendale** |
| `modello_codice`, `modello_versione` | text | modello del catalogo adottato e versione del catalogo (nulli se scritta da zero) |
| `titolo` | text not null | |
| `tipologie` | text[] | etichette di tipologia di attività (`TIPOLOGIE_ATTIVITA`, filtro: non normative) |
| `sezioni` | jsonb not null | `{scopo, campo_applicazione, responsabilita, modalita_operative, monitoraggio, azioni_correttive, verifica, documenti_collegati}` (testo) |
| `sezioni_piano` | text[] | chiavi delle sezioni del piano HACCP collegate (`piano_sezione.chiave`) |
| `modelli_registro` | uuid[] | modelli di registro dell'azienda (verificati dall'api) |
| `punti_controllo` | uuid[] | punti di controllo della sede della procedura (aziendale ⇒ di qualsiasi sede; api) |
| `stato` | text | check `bozza`, `approvata` (= il testo coincide con l'ultima versione approvata; una modifica lo riporta in `bozza`) |
| `archiviata` | boolean | esce da manuale e ispezione; non si modifica finché non si ripristina |
| `creata_da` | uuid → utente | |
| `creato_il`, `aggiornato_il` | timestamptz | |

`procedura_versione` (in sola aggiunta; la più recente è **quella in vigore**): `procedura_id` (FK composta), `sede_id` (copiato per la `sede_scope`), `numero` (unico per procedura, > 0), `contenuto jsonb` (testo firmato: titolo, tipologie, sezioni, collegamenti in ordine stabile), `firma_id` not null (FK composta → `firma`, entità `procedura`, azione `approva`), `approvata_da`, `approvata_il`.

RLS + FORCE, `tenant_isolation` e `sede_scope` restrittiva `sede_id IS NULL OR app_sede_consentita(sede_id)` (come `documento`) su entrambe; GRANT `SELECT, INSERT, UPDATE` su `procedura`, `SELECT, INSERT` su `procedura_versione`. Indice `(tenant_id, sede_id)`. Migrazioni `0164_procedure_operative.sql`, `0165_procedure_operative_rls.sql` (erano 0122–0123, poi 0161–0162; rigenerate dopo i merge di master) (RLS e GRANT in un file a parte, da rigenerare insieme se i numeri cambiano).

### `voce_campionamento` ed `esito_analisi` (F-222)
Piano di campionamento della sede e registro degli esiti di laboratorio. Ricerca:
`docs/ricerche/F-222-analisi-laboratorio.md`. **Nessun valore predefinito**: criteri, frequenza e
preavviso li configura l'azienda (gli esempi del Reg. 2073/2005 stanno in
`packages/shared/src/analisi-esempi.ts` e si copiano solo su richiesta).

`voce_campionamento` (mai cancellata: si disattiva):

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id`, `sede_id` | uuid | FK composta → `sede` |
| `nome` | text | |
| `matrice` | text | check `alimento`, `superficie`, `acqua`, `ambiente` |
| `oggetto` | text | prodotto, punto o area |
| `pericolo_id` | uuid null | FK composta → `pericolo` `ON DELETE SET NULL (pericolo_id)`: il pericolo che motiva il campionamento (obbligatorio alla creazione, nella versione in uso di un piano della sede o aziendale) |
| `pericolo_testo` | text | "descrizione · fase" com'era quando è stato scelto (resta se il pericolo sparisce dalla bozza) |
| `motivazione`, `laboratorio` | text null | |
| `parametri` | jsonb | `[{id, nome, metodo, criterio, fonte}]`, criterio `{tipo:'limite', limite, limiteMassimo?, unita}` o `{tipo:'assenza', quantita?}` o null |
| `intervallo` | jsonb null | `{ogni, unita}` come le frequenze di manutenzione |
| `prossimo_il` | date null | ricalcolata dall'intervallo dopo l'esito più recente |
| `preavviso_giorni` | int null | check 1–365; vuoto ⇒ anticipo della regola di notifica |
| `ultimo_campionamento_il`, `ultimo_esito` | date, text null | riepilogo dell'esito più recente |
| `attiva` | boolean | |
| `creato_il`, `aggiornato_il` | timestamptz | |

`esito_analisi` (un campionamento; si aggiorna solo per completare la valutazione o collegare la NC):

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id`, `sede_id`, `voce_id` | uuid | FK composta → `voce_campionamento` |
| `campionato_il` | date | non futura |
| `laboratorio`, `numero_referto` | text | |
| `referto_il` | date null | ≥ `campionato_il` |
| `referti` | uuid[] | file `registri` della stessa sede, caricati |
| `risultati` | jsonb | per parametro: nome e criterio in vigore, valore, `minoreDi`, rilevato, testo, esito, `manuale` |
| `esito` | text | check `soddisfacente`, `accettabile`, `non_soddisfacente`, `da_valutare` (il peggiore dei parametri) |
| `note` | text null | |
| `nc_id` | uuid null | FK composta → `non_conformita` |
| `registrato_da`, `valutato_da` | uuid | |
| `valutato_il`, `creato_il` | timestamptz | |

`scadenza_avvisata.entita_tipo` ammette `voce_campionamento`. RLS + FORCE, `tenant_isolation` e
`sede_scope` su entrambe; GRANT `SELECT, INSERT, UPDATE`. Migrazioni
`0166_analisi_laboratorio.sql`, `0167_analisi_laboratorio_rls.sql` (erano 0124–0125, poi 0163–0164; rigenerate dopo i merge di master).

### Lotti di produzione e formato del codice lotto (F-204)
Lotto di produzione di un prodotto (ricetta, F-142/F-300) nella sede, con codice **unico
nell'azienda** inserito a mano o generato dal formato scelto dall'azienda (nessun formato
predefinito: nessuna norma ne fissa uno). Il residuo non si memorizza: quantità − consumi, così
l'eliminazione di un lotto ripristina le giacenze dei lotti consumati.

`formato_codice_lotto` (aziendale, uno per `tipo`; `materia_prima` è per F-240):

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id` | uuid | unique (`tenant_id`, `tipo`) |
| `tipo` | text | check `produzione`, `materia_prima` |
| `formato` | text | 1–60 caratteri, segnaposto `{AAAA}` `{AA}` `{MM}` `{GG}` `{GGG}` `{PROD}` `{N}`…`{NNNNNN}` (validazione in `packages/shared/src/lotti-produzione.ts`) |
| `azzeramento` | text | check `giorno`, `anno`, `mai` (quando il progressivo riparte da 1) |
| `per_prodotto` | boolean | progressivo separato per prodotto (il formato deve contenere `{PROD}`) |
| `aggiornato_da`, `creato_il`, `aggiornato_il` | | |

`contatore_codice_lotto` (aziendale): (`tenant_id`, `tipo`, `chiave`) unique, `valore` int > 0.
`chiave` = periodo (`AAAA-MM-GG`, `AAAA` o vuoto) più `|<ricettaId>` se per prodotto. Incremento
atomico `INSERT … ON CONFLICT DO UPDATE SET valore = valore + 1 RETURNING`: la riga resta bloccata
fino alla fine della transazione, quindi due lotti in parallelo non prendono lo stesso numero. Se
il codice generato è già stato inserito a mano, si prende il numero successivo (fino a 20
tentativi).

`codice_prodotto` (aziendale): `ricetta_id` (FK composta → `ricetta`, unique per tenant) e
`codice` (`^[A-Za-z0-9._-]{1,20}$`, unique per tenant) per il segnaposto `{PROD}`. Tabella propria
per non toccare `ricetta` (corsia B).

`lotto_produzione`:

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id`, `sede_id` | uuid | FK composta → `sede` |
| `ricetta_id` | uuid | FK composta → `ricetta` |
| `codice` | text | 1–60 caratteri, **unique (`tenant_id`, `codice`)** |
| `prodotto_il` | date | |
| `scadenza`, `tipo_scadenza` | date, text null | `scadenza` o `tmc`; vuota ⇒ dalla durata dei dati di etichetta (`etichetta_prodotto.giorni_durata`, F-304), se indicata |
| `quantita`, `unita` | numeric(12,3) > 0, text | unità `kg`, `g`, `l`, `ml`, `pz`, `cartoni` |
| `confezioni` | int null | > 0 |
| `linea`, `note` | text null | |
| `stato` | text | check `aperto`, `rilasciato`, `bloccato`, `richiamato`, `esaurito`; «esaurito» si mostra anche quando il residuo è 0 |
| `creato_da`, `creato_il`, `aggiornato_il` | | |

`lotto_produzione_consumo`: `lotto_produzione_id` (FK composta `ON DELETE CASCADE`), `lotto_id`
(lotto ricevuto, F-139) **oppure** `da_lotto_produzione_id` (semilavorato; FK senza cascade: un
lotto consumato altrove non si cancella), `quantita` > 0 nell'unità del lotto consumato. I lotti da
consumare si bloccano `FOR UPDATE` (in ordine di id) prima di leggere il residuo.

RLS + FORCE e `tenant_isolation` su tutte; `sede_scope` su `lotto_produzione` e
`lotto_produzione_consumo`. GRANT: formato e contatore `SELECT, INSERT, UPDATE`; `codice_prodotto`
e `lotto_produzione` anche `DELETE`; consumi `SELECT, INSERT`. Migrazioni
`0170_lotti_produzione.sql`, `0171_lotti_produzione_rls.sql`.

### `planimetria_locale` (F-226)
Planimetria di un **locale** (F-018) con attrezzature (F-047), punti di controllo (F-028), note e frecce di flusso (materie prime, prodotti, rifiuti, sporco/pulito, personale, altro). Una per locale (unique `(tenant_id, locale_id)`). L'immagine è facoltativa (senza: foglio bianco) e può essere la stessa planimetria della sede usata per gli infestanti (F-042/F-156). Il disegno è un documento JSON validato dall'api con `schemaDisegnoPlanimetria` di `@haccp/shared`: coordinate normalizzate 0–1, riferimenti ad attrezzature e punti **della stessa sede** controllati a ogni salvataggio (i nomi si leggono dalle anagrafiche, non si copiano). Nessun valore HACCP.

| Colonna | Tipo | Note |
|---|---|---|
| `id` | uuid PK | |
| `tenant_id` | uuid not null | FK `tenant` |
| `sede_id` | uuid not null | FK composta → `sede` (la sede del locale, verificata dall'api) |
| `locale_id` | uuid not null | FK composta → `locale` |
| `file_id` | uuid | FK composta → `file` (PNG/JPEG/WebP caricato per la sede) |
| `proporzione` | numeric(6,4) not null | altezza/larghezza dell'immagine (check 0,1–10): il disegno resta allineato su schermo e nel PDF |
| `marcatori` | jsonb not null | `[{id, tipo: attrezzatura/punto/nota, riferimentoId, etichetta, x, y}]` |
| `flussi` | jsonb not null | `[{id, tipo, etichetta, punti: [{x, y}] (2–20)}]`, disegnati come frecce |
| `note` | text | |
| `aggiornato_da` | uuid not null | FK `utente` |
| `creato_il`, `aggiornato_il` | timestamptz | |

RLS + FORCE, `tenant_isolation` e `sede_scope`; GRANT `SELECT, INSERT, UPDATE` ad `app_user` (si svuota, mai cancellata). Lettura con `registri` in lettura (come la planimetria degli infestanti), modifica con `config_registri` gestione (come attrezzature e punti); ogni modifica nell'audit (`planimetria_locale`, prima/dopo). Compare nella modalità ispezione, nella vista dell'organo di controllo con la sezione `manuale` (F-172), nel PDF del manuale compilato dal modello "Manuale HACCP" (F-174) e nel pacchetto ispezione (`planimetrie.pdf`). Migrazioni `0191_planimetria_locale.sql`, `0192_planimetria_locale_rls.sql`.

### Clienti delle spedizioni e spedizioni (F-205)
`cliente` (aziendale): destinatari dei lotti spediti, **non** le aziende seguite dal consulente
(F-023). Email e telefono servono ai richiami (F-206, F-244). Mai cancellato (si disattiva).

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id` | uuid | unique (`tenant_id`, `id`) |
| `ragione_sociale` | text | 1–200 caratteri |
| `partita_iva` | text null | P. IVA o codice fiscale, anche esteri (nessun controllo di formato) |
| `indirizzo`, `cap`, `citta`, `provincia`, `nazione` | text null | |
| `email`, `telefono`, `referente`, `note` | text null | |
| `attivo` | boolean | default true |
| `creato_da`, `creato_il`, `aggiornato_il` | | |

`spedizione` (per sede): `cliente_id` (FK composta → `cliente`), `spedita_il` date, `documento`
(DDT o fattura accompagnatoria) e `note` facoltativi, `creato_da`. `spedizione_riga`:
`spedizione_id` (FK composta, `ON DELETE CASCADE`), `lotto_produzione_id` (FK composta, blocca
l'eliminazione del lotto spedito), `quantita` numeric(12,3) > 0 nell'unità del lotto, unique
(`spedizione_id`, `lotto_produzione_id`). Il residuo del lotto di produzione diventa quantità −
consumi − spedito (sempre calcolato).

RLS + FORCE e `tenant_isolation` su tutte; `sede_scope` su `spedizione` e `spedizione_riga`. GRANT:
`cliente` `SELECT, INSERT, UPDATE`; `spedizione` anche `DELETE` (errore di registrazione, con
l'approvazione); righe `SELECT, INSERT`. Migrazioni provvisorie `0174_clienti_spedizioni.sql`,
`0175_clienti_spedizioni_rls.sql`.

### `lotto_blocco` (F-206)
Blocco di un lotto ricevuto (richiamo o sospetto), per sede: `lotto_id` (FK composta → `lotto`,
unique per azienda), `motivo` text (1–500), `bloccato_da` (→ `utente`), `bloccato_il`. Finché la
riga esiste il lotto non si usa in produzione (F-204) né nelle preparazioni (F-142) e non compare
tra i lotti consumabili. Lo sblocco cancella la riga (resta nell'audit: `blocca` / `sblocca` sul
lotto). Tabella a parte (come `codice_prodotto` di F-204) per non toccare `lotto` fuori dal blocco
della corsia. I lotti di produzione si bloccano con lo stato già esistente (`bloccato`).
L'albero di tracciabilità non ha tabelle: CTE ricorsive su `lotto_produzione_consumo` (a monte e a
valle, al più 20 livelli), `spedizione_riga` (clienti) e `preparazione_ingrediente` (F-143).

RLS + FORCE, `tenant_isolation` e `sede_scope`. GRANT `SELECT, INSERT, DELETE`. Migrazioni
provvisorie `0176_blocco_lotti.sql`, `0177_blocco_lotti_rls.sql`.

### `codice_materia_prima`, `lotto_interno` (F-240)
Codice lotto **interno** dei lotti ricevuti. Il formato sta in `formato_codice_lotto` con tipo
`materia_prima` (stessi segnaposto, azzeramento e contatore atomico di F-204; `{PROD}` = codice
della materia prima, progressivo per materia se `perProdotto`). `codice_materia_prima`
(aziendale): `materia_prima_id` (FK composta → `materia_prima`, unique per tenant) e `codice`
(`^[A-Za-z0-9._-]{1,20}$`, unique per tenant), tabella propria per non toccare `materia_prima`.
`lotto_interno` (per sede): `lotto_id` (FK composta → `lotto`, unique per tenant) e `codice`
(1–60, **unique per tenant**); il lotto del fornitore (`lotto.codice`) resta libero e ripetibile.
Il codice si scrive a mano all'arrivo o si genera dal formato (data di Roma della registrazione);
se il formato usa `{PROD}` e la materia non ha codice, il lotto resta senza codice interno.

RLS + FORCE e `tenant_isolation` su entrambe, `sede_scope` su `lotto_interno`. GRANT:
`codice_materia_prima` `SELECT, INSERT, UPDATE, DELETE`; `lotto_interno` `SELECT, INSERT`.
Migrazioni provvisorie `0178_codici_lotto_materie.sql`, `0179_codici_lotto_materie_rls.sql`.

### `richiamo` (F-244)
Registro di **simulazioni**, **ritiri** (dalla filiera, verso i clienti) e **richiami** (al
consumatore) della sede: `tipo` (`simulazione` | `ritiro` | `richiamo`), lotto di origine
(`lotto_id` **oppure** `lotto_produzione_id`, FK composte), `origine_codice`, `motivo` (1–500),
`albero` jsonb (l'`AlberoTracciabilita` di F-206 al momento dell'apertura: il report resta quello),
`lotti_bloccati`, `aperto_da`/`aperto_il`, `chiuso_da`/`chiuso_il` (insieme o nessuno), `esito`
(≤ 2000). Ritiro e richiamo bloccano i lotti coinvolti con `lotto_blocco` e lo stato dei lotti di
produzione (`bloccato`; con il richiamo `richiamato`, anche da `bloccato`): è lo stato che F-309
(corsia B) può leggere. La simulazione non blocca nulla: la durata è `chiuso_il − aperto_il`. Non
si cancella.

RLS + FORCE, `tenant_isolation` e `sede_scope`. GRANT `SELECT, INSERT, UPDATE`. Migrazioni
provvisorie `0180_registro_richiami.sql`, `0181_registro_richiami_rls.sql`.

### `avviso_richiamo` (F-249)
Avviso al consumatore di un richiamo (`tipo` `richiamo`) e avviso di **revoca** (`revoca`), uno
per tipo e richiamo (`unique (tenant_id, richiamo_id, tipo)`). Segue il «Modello standard per i
richiami» del Ministero della Salute (ricerca `docs/ricerche/F-244-richiami.md`):
- `campi` jsonb con i campi testuali del modello;
- `foto_1_file_id` e `foto_2_file_id`: FK composte → `file`, funzionalità `richiami`, stessa sede;
- `canali` jsonb: canali di diffusione spuntati;
- `promemoria` jsonb: passi spuntati (autorità, ASL, clienti);
- `aggiornato_da`/`aggiornato_il`;
- `stampe` e `ultima_stampa_il`, che vanno insieme.

Si crea e si aggiorna, non si cancella. La stampa conta e va nell'audit: il software non pubblica
né invia nulla all'autorità.

RLS + FORCE, `tenant_isolation` e `sede_scope`. GRANT `SELECT, INSERT, UPDATE`. Migrazioni
provvisorie `0188_avviso_richiamo.sql`, `0189_avviso_richiamo_rls.sql`.

### `food_cost_prodotto` e `lotto_costo` (F-207)
`food_cost_prodotto`: parametri del **food cost** di un prodotto (una riga per ricetta, FK
composta su `ricetta`): `manodopera_kg`, `energia_kg` (€/kg), `spese_generali_perc`,
`imballo_pezzo`, `etichetta_pezzo` (€ per unità di vendita), `margine_obiettivo_perc`, `iva_perc`,
`prezzo_attuale` (IVA inclusa), tutti facoltativi e senza valori predefiniti (li inserisce
l'azienda; vuoti valgono zero nel calcolo e sono elencati), `aggiornato_da`. Tabella separata
perché `ricetta` è della corsia B.

`lotto_costo`: costo d'acquisto di un lotto ricevuto (uno per lotto, FK composte su `lotto` e
`sede`): `costo_unitario` (≥ 0) e `unita` (`kg` | `l` | `pz`). Il costo di una materia prima nel
food cost è quello del suo ultimo arrivo (`lotto.ricevuto_il` più recente con un costo),
altrimenti quello della scheda (F-301). Tabella separata perché `lotto` non è della corsia A.

RLS + FORCE e `tenant_isolation` su entrambe, `sede_scope` su `lotto_costo`. GRANT `SELECT,
INSERT, UPDATE` su entrambe. Migrazioni provvisorie `0182_food_cost.sql`,
`0183_food_cost_rls.sql`.

### `emergenza_tipo`, `emergenza`, `emergenza_evento` (F-209)
`emergenza_tipo`: tipi di emergenza **dell'azienda** (nessuna sede): `nome` (1–100),
`descrizione`, `passi` jsonb (`[{testo, responsabile}]`, checklist scritta dall'azienda),
`contatti`, `gravita_id` (FK composta su `gravita_nc`: gravità della NC aperta), `ruoli_avviso`
(text[], ruoli da avvisare), `tracciabilita` (collega la ricerca dei lotti di F-206), `attivo`.
Nessuna procedura precaricata (`docs/ricerche/F-209-emergenze.md`): le proposte del software
hanno solo il nome.

`emergenza`: emergenza attivata in una sede, con la **copia** di nome, passi, contatti e
collegamento del tipo al momento dell'attivazione (il report resta quello anche se il tipo
cambia); `motivo` (1–500), `nc_id` (FK composta su `non_conformita`: la NC aperta
all'attivazione), `attivata_da`/`attivata_il`, `chiusa_da`/`chiusa_il` (insieme o nessuno),
`esito` (≤ 2000). Non si cancella.

`emergenza_evento`: timeline, **solo aggiunte**: `tipo` (`attivazione` | `passo` | `nota` | `foto`
| `chiusura`), `passo` (indice), `testo` (≤ 2000), `file_id` (FK composta su `file`), `utente_id`,
`il`.

RLS + FORCE e `tenant_isolation` su tutte; `sede_scope` su `emergenza` ed `emergenza_evento`.
GRANT: `emergenza_tipo` e `emergenza` `SELECT, INSERT, UPDATE`; `emergenza_evento` `SELECT,
INSERT`. Migrazioni provvisorie `0184_emergenze.sql`, `0185_emergenze_rls.sql`.


### `documento_testo` (F-238)
Testo scritto nel software di un documento dell'archivio (F-055): chiave (`tenant_id`, `documento_id`); `sede_id` come il documento (nullo = aziendale); `contenuto` jsonb a blocchi (`packages/shared/src/testi-documento.ts`: titolo, paragrafo con `**grassetto**`, elenco, tabella, immagine con `file_id`), validato dall'api, **mai HTML**; `versione_id` = versione (F-056) con il file Word generato da quel contenuto; `bozza` jsonb + `bozza_il` (salvataggio automatico non versionato; vincolo: entrambi nulli o entrambi valorizzati); `aggiornato_da`, `aggiornato_il`. FK composite a `sede`, `documento`, `documento_versione`. RLS + FORCE, `tenant_isolation` e `sede_scope` (`sede_id IS NULL OR app_sede_consentita`), GRANT `SELECT, INSERT, UPDATE` (nessun DELETE). Migrazioni provvisorie 0186–0187.
### `manuale_autocontrollo` (F-210)
Bozza del **manuale di autocontrollo** della sede (una per sede). La struttura dei capitoli non è
nel DB: è un dato versionato in `packages/shared/src/manuale-autocontrollo.ts`
(`CAPITOLI_MANUALE`, `VERSIONE_MODELLO_MANUALE`; §21 A–G e §5–§20 delle Linee guida, solo
struttura con il segnaposto `[da definire dal consulente HACCP]`). Il resto del manuale si
compone a ogni lettura/generazione dai dati del sistema (anagrafica, dati legali e SCIA, sede,
locali, attrezzature, addetti e Responsabile HACCP, piano approvato, procedure, registri, piano di
pulizia, strumenti, campionamento, formazione, fornitori, riesame). **Nessuna tabella di
versioni:** il PDF generato è una nuova versione del documento del manuale HACCP della sede
(`manuale_haccp` → `documento`/`documento_versione`, F-174/F-056/F-058).

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id`, `sede_id` | uuid | FK composta → `sede`; unique `(tenant_id, sede_id)` |
| `tipologia` | text | check `ristorante`, `bar`, `gastronomia`, `laboratorio`, `negozio`, `produzione` (etichetta di partenza, come le procedure) |
| `capitoli` | jsonb | `{chiave del capitolo: testo}` (testo libero, markdown essenziale) |
| `modello_versione` | text | versione dello scheletro alla creazione |
| `ultimo_export_id` | uuid null | FK composta → `export_job` (ultima richiesta del PDF) |
| `generato_il`, `generato_da` | timestamptz, uuid null | ultima richiesta del PDF |
| `creato_da`, `aggiornato_da` | uuid → utente | |
| `creato_il`, `aggiornato_il` | timestamptz | |

RLS + FORCE, `tenant_isolation` e `sede_scope`; GRANT `SELECT, INSERT, UPDATE` (mai cancellata).
`export_job.tipo` ammette `manuale_autocontrollo` (parametri `{manualeId, documentoId, tipologia,
capitoli}`: i testi sono copiati alla richiesta). Migrazioni `0172_manuale_autocontrollo.sql`,
`0173_manuale_autocontrollo_rls.sql` (erano 0128–0129, poi 0167–0168; rigenerate dopo la catena della corsia A).
### Qualifica fornitori: `qualifica_fornitori_config`, `criterio_qualifica`, `valutazione_fornitore` (F-232, sblocca F-101)
Qualifica **facoltativa e configurata dall'azienda** (fonte: `docs/ricerche/F-232-qualifica-fornitori.md`): nessuna frequenza, soglia, punteggio o scadenza predefiniti. A livello di azienda (i fornitori sono aziendali): niente `sede_id`, quindi solo `tenant_isolation`.

Colonne nuove di `fornitore` (tutte facoltative): `tipo` (testo dal catalogo dei tipi in configurazione), `indirizzo`, `stabilimento`, `numero_registrazione`, `numero_riconoscimento`, `numero_verificato_il date`, `numero_verificato_dove`, `origine_animale boolean default false`, `trasporto` (check `proprio`, `vettore`), `temperatura_controllata boolean`, `acquisto_occasionale boolean default false`; stato corrente denormalizzato `stato_qualifica` (check `da_valutare`, `qualificato`, `qualificato_con_riserva`, `sospeso`, `non_qualificato`; nullo = mai valutato), `stato_qualifica_il`, `prossima_rivalutazione_il date`. Lo stato cambia solo con una valutazione (l'api rifiuta il PATCH diretto).

`documento.fornitore_id uuid` (FK composta `documento_fornitore_fk` → `fornitore`, indice `documento_fornitore_idx`): i documenti del fornitore sono documenti dell'archivio (F-055) con tipo = `categoria_documento` (catalogo configurabile) e scadenza/preavviso della categoria. `scadenza_avvisata.entita_tipo` ammette `fornitore_rivalutazione` (con `entita_id` = fornitore).

`qualifica_fornitori_config` (PK `tenant_id`, upsert): `attiva boolean default false`, `tipi_fornitore text[]`, `con_riserva boolean default true`, `azione_ricevimento` (check `avviso`, `blocco`; default `avviso`), `soglia_nc_riesame int` (1–1000, nullo = nessuna proposta), `rivalutazione_intervallo jsonb` (`{ogni, unita}`, nullo = nessuna rivalutazione periodica), `preavviso_rivalutazione_giorni int` (1–365).

`criterio_qualifica` (mai cancellato: si disattiva): `nome`, `descrizione`, `tipo_risposta` (check `si_no`, `punteggio`, `documento`), `punteggio_max` (1–100, obbligatorio solo per `punteggio`), `categoria_documento_id` (FK composta, obbligatoria solo per `documento`), `obbligatorio`, `tipi_fornitore text[]` (vuoto = tutti), `fonte`, `esempio boolean` (dal modello di esempio "prassi, non obbligo"), `attivo`, `ordine`.

`valutazione_fornitore` (solo aggiunte): `fornitore_id` (FK composta), `stato_precedente`, `stato` (check come sopra), `motivazione` (check non vuota dopo trim), `esiti jsonb` (`[{criterioId, nome, tipoRisposta, punteggioMax, obbligatorio, valore, nota}]`, fotografia dei criteri), `nc_periodo int`, `prossima_rivalutazione_il date`, `valutato_da` (FK `utente`), `valutato_il`.

RLS + FORCE e `tenant_isolation` su tutte e tre; GRANT `SELECT, INSERT, UPDATE` su config e criteri, `SELECT, INSERT` su `valutazione_fornitore`. Migrazioni `0193_qualifica_fornitori.sql`, `0194_qualifica_fornitori_rls.sql`. Lo storico NC del fornitore si calcola dalle registrazioni collegate alle NC (valore di un campo `fornitore` con quell'id): nessuna colonna nuova su `non_conformita`.
### Cultura della sicurezza alimentare (F-233)
Reg. (CE) 852/2004, all. II, cap. XI bis (Reg. (UE) 2021/382); scelte in `docs/ricerche/F-233-cultura-sicurezza-alimentare.md`. Nessun modulo, frequenza, indicatore o soglia fissati: le tabelle raccolgono solo evidenze facoltative. La **sezione del piano** è una normale `piano_sezione` con chiave `cultura_sicurezza` (`CHIAVE_SEZIONE_CULTURA` di `@haccp/shared`), quindi versionata, approvata ed esportata con il piano.

| Tabella | Colonne principali | Note |
|---|---|---|
| `cultura_impostazioni` | `sede_id`, `questionario_attivo boolean default false` | una riga per sede (unique `tenant_id, sede_id`), creata alla prima modifica; senza riga il questionario è spento |
| `evidenza_cultura` | `sede_id`, `data date`, `componente` (check: `impegno`, `ruolo_guida`, `consapevolezza`, `comunicazione`, `risorse`, `ruoli`, `modifiche`, `verifica_controlli`, `formazione_supervisione`, `requisiti_normativi`, `miglioramento`), `tipo` (testo libero), `descrizione`, `partecipanti`, `medie jsonb` (solo questionario: media 1–5 per componente del p. 1, nessuna soglia), `allegati uuid[]` (file `piano` della sede), `registrato_da`, `eliminata_il` | si modifica; l'eliminazione è logica |
| `comunicazione_personale` | `sede_id`, `titolo`, `testo`, `componente` (default `comunicazione`), `destinatari_ruoli text[]` (vuoto = tutti), `presa_visione bool default false`, `notifica bool default false`, `allegati uuid[]`, `pubblicata_da`, `pubblicata_il` | solo aggiunta |
| `presa_visione_comunicazione` | `sede_id`, `comunicazione_id` (FK composta), `utente_id`, `letta_il` | unique (`comunicazione_id`, `utente_id`); solo aggiunta |
| `segnalazione_personale` | `sede_id`, `testo`, `autore_id`, `stato` (check `aperta`, `gestita`, `nc`), `nc_id` (FK composta → `non_conformita`; check: valorizzato solo con stato `nc`), `nota_gestione`, `gestita_da`, `gestita_il` | cambia solo lo stato |

Tutte con FK composta sulla sede, RLS + FORCE, `tenant_isolation` e `sede_scope`; GRANT `SELECT, INSERT, UPDATE` su `cultura_impostazioni`, `evidenza_cultura`, `segnalazione_personale`, `SELECT, INSERT` su `comunicazione_personale` e `presa_visione_comunicazione` (nessun DELETE). Migrazioni `0195_cultura_sicurezza.sql`, `0196_cultura_sicurezza_rls.sql`.

### `materia_prima.durata_giorni` e `scorta_minima_materia` (F-241)
`materia_prima.durata_giorni integer` (nullable, check `> 0`, **nessun default**): durata decisa dall'azienda, vale per tutte le sedi; al ricevimento la UI propone scadenza = data di ricevimento + durata (l'api non la calcola). Scorta minima **per sede** in una tabella a parte (unique `(tenant_id, sede_id, materia_prima_id)`):

| Colonna | Tipo | Note |
|---|---|---|
| `id` | uuid PK | |
| `tenant_id` | uuid not null | FK `tenant` |
| `sede_id` | uuid not null | FK composta `(tenant_id, sede_id)` → `sede` |
| `materia_prima_id` | uuid not null | FK composta `(tenant_id, materia_prima_id)` → `materia_prima` |
| `minimo` | numeric(12,3) not null | check `> 0`, deciso dall'azienda |
| `unita` | text not null | unità del minimo (non vuota): la giacenza somma solo i lotti non esauriti in questa unità |
| `aggiornato_da` | uuid not null | FK `utente` |
| `creato_il`, `aggiornato_il` | timestamptz | |

RLS + FORCE, `tenant_isolation` e `sede_scope`; GRANT `SELECT, INSERT, UPDATE, DELETE` ad `app_user`: togliere il minimo cancella la riga (configurazione, non registro; prima/dopo nell'audit log). Migrazioni `0197_durata_scorta_materie.sql`, `0198_durata_scorta_materie_rls.sql`.

### `conservazione_dati` (F-106)
Durata di conservazione per **categoria di dati**, decisa dall'azienda (fonte: `docs/ricerche/F-106-conservazione-dati.md`). Nessuna norma generale fissa le durate dei registri HACCP (Reg. CE 852/2004 art. 5: «periodo adeguato»): **nessun default**, `mesi` vuoto = conservazione illimitata. La durata **non cancella nulla**: serve solo al report «oltre il periodo di conservazione» (calcolato a richiesta dall'api). Una riga per categoria, creata al primo salvataggio:

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id` | uuid | FK `tenant` |
| `categoria` | text not null | check `registrazioni`, `non_conformita`, `piano`, `tracciabilita`, `documenti`, `formazione`, `audit`; unique `(tenant_id, categoria)` |
| `mesi` | int | 1–1200, facoltativo (vuoto = illimitato) |
| `aggiornato_da` | uuid → utente | |
| `creato_il`, `aggiornato_il` | timestamptz | |

RLS + FORCE e `tenant_isolation` (nessun `sede_id`: vale per tutta l'azienda); GRANT `SELECT, INSERT, UPDATE` ad `app_user` (svuotare la durata salva `null`, la riga non si cancella; prima/dopo nell'audit log). Migrazioni `0199_conservazione_dati.sql`, `0200_conservazione_dati_rls.sql`.

### `intervallo_plausibilita` (F-407)
Intervalli «valore poco plausibile» (F-400) decisi dall'azienda. **Non sono limiti HACCP**: servono solo a far ricontrollare un probabile errore di battitura prima del salvataggio. Senza riga, o con `min`/`max` vuoti, valgono gli intervalli di esempio di `@haccp/shared` (`plausibilita.ts`, `// ESEMPIO – valore dimostrativo`). I limiti fisici (sotto lo zero assoluto, percentuali fuori 0–100) restano fissi e non stanno qui. Solo per azienda: l'intervallo dipende dal tipo di misura, non dalla sede.

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id` | uuid | FK `tenant` |
| `chiave` | text not null | template di registro per le temperature in °C (`temperatura`, `ricevimento`, `cottura_raffreddamento`, `abbattimento`, `scongelamento`, `mantenimento`, `trasporto`), `altri` (registri personalizzati), `date` (giorni rispetto a oggi: `min` negativo = giorni prima, `max` = giorni dopo); unique `(tenant_id, chiave)` |
| `min`, `max` | numeric(8,1) | entrambi vuoti (valore di esempio) o entrambi pieni con `min < max` |
| `aggiornato_da` | uuid → utente | |
| `creato_il`, `aggiornato_il` | timestamptz | |

RLS + FORCE e `tenant_isolation`; GRANT `SELECT, INSERT, UPDATE` ad `app_user` («torna al valore di esempio» salva `min`/`max` vuoti, la riga non si cancella; prima/dopo nell'audit log). Migrazioni `0204_plausibilita_azienda.sql`, `0205_plausibilita_azienda_rls.sql`.

### `verbale_visita` (F-436)
Verbale di una visita in una sede (di solito del consulente, docs/ricerche/F-433-vista-consulente.md): presenti, punti verificati, rilievi e azioni concordate con chi le fa e una scadenza. In bozza si modifica; chiuso non si cambia più, tranne il segno «fatta» delle azioni. Non è un certificato e non attesta la conformità. Mai cancellato: resta all'azienda anche quando il consulente non ne fa più parte.

| Colonna | Tipo | Note |
|---|---|---|
| `id`, `tenant_id` | uuid | FK `tenant`; unique `(tenant_id, id)` |
| `sede_id` | uuid not null | FK composta `(tenant_id, sede_id)` → `sede` |
| `data_visita` | date not null | |
| `presenti`, `punti_verificati`, `note` | text | testo libero |
| `rilievi` | jsonb array | `[{id, testo, apriNc, ncId}]`; `apriNc` = apri una NC alla chiusura, `ncId` = la NC aperta |
| `azioni` | jsonb array | `[{id, descrizione, responsabile, scadenza (YYYY-MM-DD), rilievoId?, fattaIl?}]` |
| `stato` | text | `bozza` / `chiuso` |
| `redatto_da`, `chiuso_da` | uuid → utente | |
| `chiuso_il` | timestamptz | presente se e solo se `chiuso` (con `chiuso_da`) |
| `creato_il`, `aggiornato_il` | timestamptz | |

RLS + FORCE, `tenant_isolation` e `sede_scope`; GRANT `SELECT, INSERT, UPDATE` ad `app_user`. Il trigger `verbale_visita_chiuso` rifiuta ogni modifica di un verbale chiuso salvo `fattaIl` delle azioni (e `aggiornato_il`). Migrazioni `0206_verbale_visita.sql`, `0207_verbale_visita_rls.sql`.
