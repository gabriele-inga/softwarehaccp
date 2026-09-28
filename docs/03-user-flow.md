# 03 — User flow principali

Notazione: `[Schermata]` → azione → esito. Tutti i flussi verificano i permessi lato server e scrivono l'audit log quando toccano dati HACCP.

## UF-01 Onboarding nuova azienda (Admin o Consulente)
1. `[Registrati]` email, password, nome → email di verifica → login.
2. `[Wizard 1/4 Azienda]` ragione sociale, P.IVA/CF (validazione formale), tipologia di attività.
3. `[Wizard 2/4 Sedi]` almeno una sede: nome, indirizzo, eventuale n. di registrazione/riconoscimento (testo libero); locali/aree (Cucina, Magazzino, Sala…).
4. `[Wizard 3/4 Persone]` addetti e inviti (ruolo + sedi). L'invito al consulente si fa per email.
5. `[Wizard 4/4 Avvio]` scelta dei registri da attivare, a partire dai template strutturali **senza valori**. Avviso: "Limiti e frequenze devono essere definiti dal tuo consulente HACCP".
6. Esito: dashboard con i riquadri "Configurazione incompleta" finché i punti di controllo non hanno limiti e frequenze.

## UF-02 Configurazione dei controlli (Consulente)
1. `[I miei clienti]` → sceglie l'azienda → `[Impostazioni > Registri]`.
2. Crea o modifica un **modello di registro** (campi: numero con unità, sì/no, scelta, testo, foto, firma).
3. Crea i **punti di controllo** per sede (es. "Frigo latticini – Cucina"). Per ciascuno: limiti min/max o regole, frequenza (es. "ogni giorno alle 08:00 e alle 16:00, finestra 2 h"), azioni correttive predefinite, flag "apri NC automatica se fuori limite", eventuale collegamento a un CCP del piano.
4. Stampa le etichette QR.
5. Esito: il sistema genera i **controlli attesi** e l'audit log registra la configurazione (valori prima/dopo).

## UF-03 Compilazione rapida (Dipendente) — obiettivo < 10 s
1. `[Tablet cucina]` sceglie il proprio nome → PIN (4–6 cifre).
2. **Via A:** scansiona il QR sul frigo → si apre il form di quel punto di controllo.
   **Via B:** `[Oggi]` → tocca la riga "Frigo latticini 08:00 · da fare".
3. Tastierino numerico grande → inserisce `3,5` → il valore si colora (verde entro i limiti, rosso fuori limite).
4. Se il valore è fuori limite: scelta obbligatoria dell'azione correttiva (elenco del consulente oppure "Altro" con testo) e foto facoltativa.
5. `Conferma` → registrazione salvata con doppio timestamp e utente. Se offline, va in coda con badge "Da sincronizzare".
6. Esito: la riga diventa ✓ verde. Se fuori limite: NC automatica (se configurata) e alert al Responsabile.

## UF-04 Gestione non conformità (Responsabile HACCP)
1. Notifica "Temperatura fuori limite: Frigo latticini 9,1 °C" → `[NC-2026-0042]`.
2. Vede: origine (registrazione), azione immediata fatta dall'operatore, foto.
3. Assegna un responsabile, descrive l'azione correttiva, pianifica la verifica.
4. `[Verifica]` esito "efficace" + nota → `Chiudi` con firma elettronica semplice.
5. Esito: NC chiusa, storico completo degli stati; se "non efficace", la NC torna "in trattamento".

## UF-05 Controllo mancato
1. Il job scheduler vede che la finestra del controllo atteso è chiusa senza registrazione → stato `mancato`.
2. Alert in-app ed email (secondo le regole) al Responsabile della sede.
3. Il dipendente può fare un inserimento tardivo con motivazione (Q-007); resta marcato "tardivo" negli export.

## UF-06 Documento con scadenza
1. `[Documenti]` → `Carica` → file + categoria + sede (o "tutta l'azienda") + data di scadenza (facoltativa).
2. Nuova versione: `Carica nuova versione` sullo stesso documento; le versioni precedenti restano consultabili.
3. Approvazione (se richiesta dalla categoria): il Responsabile firma.
4. Alert N giorni prima della scadenza (N configurabile).

## UF-07 Revisione del piano HACCP
1. Il consulente apre `[Piano > Nuova revisione]` → si crea una bozza copiando la versione approvata.
2. Modifica fasi, pericoli, CCP/CP, limiti → `Invia in approvazione`.
3. Il Responsabile vede il confronto con la versione precedente → `Approva` (firma) oppure `Rifiuta` con nota.
4. Esito: la nuova versione diventa "in vigore" e la precedente "superata"; lo snapshot è immutabile ed esportabile in PDF.

## UF-08 Preparazione di un controllo / audit
1. `[Export]` → "Pacchetto ispezione" → sede + intervallo di date.
2. Il worker genera uno ZIP con: piano in vigore (PDF), registri del periodo (PDF), NC del periodo, elenco documenti validi, hash di ogni file.
3. In alternativa: `[Utenti > Invita auditor]` con sedi e data di scadenza dell'accesso.

## UF-09 Consulente multi-azienda
1. Login → `[I miei clienti]`: elenco aziende con semaforo (controlli mancati, NC aperte, scadenze).
2. Tocca un'azienda → il contesto tenant cambia (header del client) → vede solo ciò che i suoi permessi consentono in quella azienda.

---

## Esempio completo: "Trattoria da Esempio" (ristorante italiano, 1 sede)
> Tutti i valori sono **ESEMPIO – da definire dal consulente HACCP**.

**Setup (giorno 0)**
- Il titolare Marco crea l'azienda "Trattoria da Esempio S.r.l." (P.IVA fittizia valida formalmente) con tipologia "Ristorazione" e la sede "Via Roma 1" con i locali Cucina, Magazzino, Sala, Bar.
- Invita la chef Giulia (Responsabile HACCP), la consulente Rossi, e registra 5 addetti (3 con PIN sul tablet di cucina).
- La consulente Rossi configura:
  - Punti di controllo temperatura: Frigo carni, Frigo latticini, Congelatore 1, Cella verdure. Limiti ESEMPIO, frequenza ESEMPIO 2 volte al giorno, NC automatica = sì.
  - Ricevimento merci: checklist (T° all'arrivo, imballo integro, etichetta, DDT) su ogni consegna, a evento.
  - Piano pulizie: 12 voci (superfici, attrezzature, pavimenti) con frequenze ESEMPIO.
  - Oli di frittura: friggitrice 1, controllo a ogni servizio (valore misurato facoltativo, soglia vuota finché non viene definita).
  - Abbattimento: processo "Ragù" con coppia tempo/temperatura ESEMPIO.
  - Infestanti: 6 postazioni, verifica mensile interna + rapportino della ditta caricato come documento.
  - Il piano HACCP con 8 fasi (Ricevimento → Stoccaggio → Preparazione → Cottura → Abbattimento → Conservazione → Rigenerazione → Somministrazione), pericoli e CCP definiti dalla consulente.
- Giulia approva il piano (revisione 1) con la firma elettronica semplice.
- Stampa dei QR e applicazione sui frigoriferi.

**Giornata tipo (giorno 15)**
- 08:02 Ahmed apre il tablet → PIN → `[Oggi]` mostra 4 temperature, 5 voci di pulizia da fare, 1 controllo olio.
- 08:03 QR sul Frigo latticini → `3,5` → Conferma (✓ verde). Poi gli altri 3 frigoriferi in circa 40 s in totale.
- 10:30 Arriva il fornitore → `[+ Ricevimento]` → sceglie il fornitore → T° prodotto, checklist → foto del DDT → Conferma.
- 11:45 Frigo carni `8,9` → rosso → azione "Spostato prodotto in cella / chiamato tecnico" + foto → la NC-2026-0042 si apre automaticamente → notifica a Giulia.
- 12:10 Giulia valuta i prodotti (descrive nella NC la decisione presa), assegna la manutenzione. 17:00 il tecnico sistema → intervento registrato su Attrezzature → verifica il giorno dopo: T° nei limiti → NC chiusa con firma.
- 16:00 Il controllo pomeridiano del Congelatore 1 non viene fatto → alle 18:00 (fine finestra) diventa "mancato" → alert a Giulia → inserimento tardivo con motivazione alle 18:20.
- 23:00 Digest email a Marco: 38/40 controlli eseguiti, 1 NC aperta, 1 documento in scadenza tra 30 giorni (contratto disinfestazione).

**Fine mese**
- La consulente Rossi, da `[I miei clienti]`, vede un semaforo giallo: esporta il PDF dei registri del mese e commenta le NC.
- In caso di ispezione: Marco genera il "Pacchetto ispezione" dell'ultimo trimestre dal telefono.
