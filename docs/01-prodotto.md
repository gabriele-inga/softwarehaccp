# 01 — Prodotto, personas, casi d'uso

## Analisi del prodotto
**Cosa è:** un SaaS multi-tenant che digitalizza la documentazione e le registrazioni dell'autocontrollo HACCP di aziende alimentari italiane (ristoranti, bar, gastronomie, laboratori, negozi, produzione).

**Cosa NON è:** non è un sistema "certificato HACCP" e non garantisce la conformità legale. Offre gli strumenti; procedure, limiti e frequenze li definiscono l'operatore del settore alimentare (OSA) e il suo consulente. Questa formula compare in onboarding ed export (testo definitivo: Q-022).

**Problema che risolve:**
- Registri su carta: compilati in ritardo, persi o illeggibili, difficili da mostrare durante un controllo.
- Scadenze (documenti, formazione, manutenzioni) gestite a memoria.
- Il consulente segue molti clienti e non vede in tempo reale cosa succede.
- Non conformità senza seguito: le azioni correttive non vengono verificate.

**Principi di prodotto:**
1. **Compilare un controllo in meno di 10 secondi** (QR → valore → conferma).
2. **Configurabile, non prescrittivo:** nessun valore HACCP universale nel codice. Tutto è definito per azienda e sede dal consulente.
3. **Tracciabile:** ogni operazione è attribuita a una persona e a un orario, le registrazioni sono immutabili (le correzioni sono versionate) e ogni evento finisce nell'audit log.
4. **Separazione netta** tra aziende (tenant) e tra sedi.
5. **Italiano, mobile-first, accessibile:** colori neutri, stati verde/giallo/rosso sempre accompagnati da testo o icona (mai solo colore).

**Modello di tenancy (Q-201):** il tenant è l'**azienda cliente**, che ha una o più **sedi**, ognuna con i suoi **locali/aree**. Il **consulente** è un utente globale invitato in più aziende. Lo studio di consulenza come organizzazione arriva nell'Enterprise.

## Personas

| Persona | Contesto | Obiettivi | Frustrazioni | Dispositivo |
|---|---|---|---|---|
| **Marco, titolare di trattoria** (Amministratore) | 1–2 sedi, 8 dipendenti, poco tempo | Essere in regola ai controlli, spendere poco tempo | La carta, le scadenze dimenticate | Smartphone, a volte PC |
| **Giulia, chef / responsabile HACCP** (Responsabile HACCP) | Gestisce la cucina e la brigata | Controlli fatti da tutti, NC chiuse | Dover inseguire i colleghi | Tablet in cucina, smartphone |
| **Ahmed, commis di cucina** (Dipendente) | Turni, mani occupate, italiano non sempre madrelingua | Fare il controllo e tornare al lavoro | Moduli lunghi, password | Tablet condiviso (PIN) |
| **Dott.ssa Rossi, consulente HACCP** (Consulente esterno) | 40 clienti diversi | Configurare piani e limiti, monitorare a distanza, preparare le visite | Clienti che non compilano, documenti sparsi | PC, smartphone |
| **Auditor** (Auditor) | Audit interno o di parte seconda, accesso temporaneo | Consultare registri ed evidenze di un periodo | Chiedere file via email | PC |
| **Laboratorio di produzione multi-sede** (Amministratore + più Responsabili) | 3 sedi, 40 addetti | Vista aggregata, sedi separate | Confronto tra sedi impossibile | PC, tablet |

## Casi d'uso principali

| ID | Attore | Caso d'uso | Modulo |
|---|---|---|---|
| UC-01 | Admin | Registra l'azienda, crea sedi e locali, invita utenti | Anagrafica, Utenti |
| UC-02 | Consulente | Configura modelli di registro, punti di controllo, limiti, frequenze e azioni correttive | Registri |
| UC-03 | Consulente | Redige il piano HACCP (fasi, pericoli, CCP/CP), lo invia in approvazione | Piano |
| UC-04 | Resp. HACCP | Approva il piano / una revisione con firma elettronica semplice | Piano |
| UC-05 | Dipendente | Scansiona il QR del frigo, inserisce la temperatura, conferma | Registri |
| UC-06 | Sistema | Valore fuori limite → alert immediato + NC automatica (se configurato) | Registri, NC, Notifiche |
| UC-07 | Resp. HACCP | Registra l'azione correttiva, verifica l'efficacia, chiude la NC | NC |
| UC-08 | Sistema | Controllo non effettuato entro la finestra → segnato "mancato" + alert | Registri, Notifiche |
| UC-09 | Admin / Resp. | Carica un documento con scadenza (es. contratto disinfestazione), riceve il promemoria | Documenti |
| UC-10 | Admin | Registra l'attestato di formazione di un addetto con scadenza | Formazione |
| UC-11 | Resp. HACCP | Consulta la dashboard: controlli fatti/mancanti, NC aperte, scadenze | Dashboard |
| UC-12 | Admin / Consulente | Esporta in PDF i registri di un periodo o il pacchetto per l'ispezione | Export |
| UC-13 | Admin | Concede l'accesso a un Auditor in sola lettura fino a una data | Utenti |
| UC-14 | Consulente | Passa da un cliente all'altro e vede lo stato di tutti | Multi-azienda |
| UC-15 | Dipendente | Compila offline in cella frigo, i dati si sincronizzano dopo | Registri (offline) |
| UC-16 | Admin | Esporta tutti i dati dell'azienda (portabilità / disdetta) | GDPR |
