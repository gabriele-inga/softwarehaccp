# F-433 — Vista multi-cliente per i consulenti HACCP (ricerca del 2026-12-23, corsia A)

## Domanda
Un consulente HACCP segue molte aziende (ristoranti, bar, laboratori, piccola industria). Che cosa deve vedere in veloCCP per capire in pochi secondi «da chi vado / chi chiamo oggi», che cosa manca rispetto a F-430 (vista riassuntiva) e F-431 (scadenziario unico), e quali limiti di privacy valgono quando vede i dati dei dipendenti di più aziende?

Metodo: ricerca online (fonti primarie dove esistono, siti dei concorrenti come fonti secondarie), poi ragionamento di prodotto con un secondo modello (Fable), poi confronto con il codice su `master` (commit `b1cd81c4`).

## Fonti consultate (URL, data, articolo/punto)
Consultate il 2026-12-23.

**Fonti primarie**
- Reg. (CE) 852/2004, art. 5 (procedure basate sui principi HACCP, da modificare quando cambia il prodotto, il processo o le fasi) e Allegato II, cap. XII (formazione degli addetti) — https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:02004R0852-20210324
- Reg. (UE) 2017/625, art. 9 (controlli ufficiali con frequenza commisurata al rischio) — https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:32017R0625 ; sintesi del Senato https://www.senato.it/service/PDF/PDFServer/DF/448665.pdf ; tabelle regionali di frequenza per categoria di rischio, es. Regione Piemonte https://www.regione.piemonte.it/web/media/48170/download
- Verbale di sopralluogo di un servizio sanitario regionale (Emilia-Romagna, modello 2018): chiede se il piano HACCP è datato, firmato dal responsabile e rivisto — https://alimenti-salute.it/media/2025/12/All_2_Verbale-di-sopralluogo-inserimento-in-lista-PT-_ANNO_2018.doc
- Ministero della Salute, materiale sul sistema HACCP (azioni correttive e verifica della loro efficacia) — https://www.salute.gov.it/new/sites/default/files/imported/C_17_pubblicazioni_2580_allegato.pdf
- Reg. (UE) 2016/679 (GDPR), art. 4 n. 8 e art. 28 (responsabile del trattamento, contratto scritto prima di iniziare) — https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:32016R0679
- EDPB, Linee guida 07/2020 sui concetti di titolare e responsabile — https://www.edpb.europa.eu/system/files/2023-10/edpb_guidelines_202007_controllerprocessor_final_it.pdf
- Garante privacy, parere sul ruolo del consulente del lavoro (doc. web 9080970) — https://garanteprivacy.it/garante/doc.jsp?ID=9080970

**Fonti secondarie (a supporto)**
- AiFOS, indicazioni per i corsi HACCP (validità dell'attestato e aggiornamento, secondo le regole regionali) — https://aifos.org/inst/aifos/public/data/general/files/area%20riservata/Corsi-HACCP/00000_INDICAZIONI-PER-EROGAZIONE-CORSI-HACCP.pdf
- Università Parthenope, materiale didattico (disinfestazione «di norma annuale», da registrare nel manuale) — https://elearning.uniparthenope.it/mod/resource/view.php?id=26362
- Guida per ristoratori sui controlli ASL (registri di temperatura, schede di autocontrollo, attestati, tracciabilità) — https://qamarero.com/it/blog/ispettore-asl-ristoranti-guida-per-controlli-e-sanzioni/
- Concorrenti (pagine dei fornitori, non verificate con una prova):
  - LEVA HACCP Manager — https://www.haccp-manager.it/
  - LuxTrace — https://luxtrace.it/
  - FlowHACCP — https://flowhaccp.it/
  - HACCP Smart (JPVision) — https://www.jpvision.tech/haccp-smart/
  - Facile HACCP (prototipo) — https://haccp.facilescontrino.it/
  - ComplianceHub — https://compliancehub.it.com/ (citato dai risultati di ricerca; la pagina non si è aperta per un errore di certificato)
  - Panoramiche su software esteri multi-sede (FoodDocs, Safefood 360°, FoodReady) — https://www.guideflow.com/blog/haccp-software , https://safefood360.com/general/plans , https://foodready.ai/enterprise/

## Cosa dicono (citazioni brevi)
- **Controllo ufficiale.** L'art. 9 del Reg. 2017/625 vuole controlli con una frequenza adeguata al rischio; le ASL classificano gli stabilimenti per categoria di rischio e le Regioni fissano frequenze minime per tipo di attività. Per il consulente conta che l'ispezione può arrivare senza preavviso: quello che l'ispettore guarda (registri, schede di autocontrollo, attestati, tracciabilità, piano datato, firmato e rivisto) deve essere in ordine **sempre**, non solo alla visita.
- **Revisione del piano.** L'art. 5 del Reg. 852/2004 chiede di rivedere le procedure quando cambia qualcosa nel prodotto, nel processo o nelle fasi; non fissa un intervallo. Il verbale regionale citato chiede una revisione «almeno annuale»: è un modello di un territorio, non una regola generale.
- **Formazione.** L'Allegato II, cap. XII, chiede che gli addetti siano formati; durata dell'attestato e aggiornamento li decidono le Regioni (AiFOS: «validità triennale» nelle regioni che seguono quel modello).
- **Disinfestazione, analisi, tamponi, taratura.** Nessuna fonte primaria trovata fissa una frequenza generale: dipende dal piano dell'azienda (prassi spesso annuale per la disinfestazione).
- **Visite del consulente.** Nessuna fonte fissa quante visite fare: è un accordo contrattuale tra consulente e azienda.
- **Privacy.** Chi tratta dati per conto del titolare e su sue istruzioni è responsabile del trattamento (art. 28), con un contratto scritto prima di iniziare; se va oltre le istruzioni e decide finalità proprie diventa titolare (EDPB 07/2020). Il Garante ha applicato questo schema al consulente del lavoro per i dati dei dipendenti del cliente; per il consulente HACCP vale lo stesso ragionamento, ma va valutato caso per caso (nessuna fonte specifica trovata).
- **Concorrenti.**
  - LEVA: pannello multi-cliente, «AI Risk Score» 0–100 per attività, avvisi su temperature fuori limite, NC gravi, documenti scaduti e disinfestazione in ritardo, calendario delle ispezioni con promemoria WhatsApp; prezzo per sede (1,80–3 €/mese).
  - LuxTrace: il consulente entra solo su invito, gratis; selettore delle aziende; il titolare lo revoca o lo sostituisce; un solo consulente per azienda; scadenze (autorizzazioni, corsi, analisi delle acque) solo dentro la singola azienda.
  - FlowHACCP: piano «Consulente» su richiesta; vista multisede con stato Regolare/Attenzione/Critico; email 30, 15 e 7 giorni prima di una scadenza; «Audit Mode» con registri del periodo, NC e PDF.
  - HACCP Smart: pacchetti Studio/Consulente, archivio di manuali, attestati e verbali.
  - Facile HACCP (prototipo): «stato clienti» che dice quale attività richiede attenzione e perché, agenda degli interventi.
  - **Nessuno** offre un verbale di visita strutturato (rilievi, azioni concordate con scadenza, collegamento alle NC).

## Cosa NON fissano (resta configurabile)
- Frequenza delle visite del consulente: vuota, la decide l'accordo con l'azienda.
- Frequenze di disinfestazione, analisi di laboratorio, tamponi, taratura degli strumenti, riesame del piano: le date le mette l'azienda (o il consulente con i permessi) nei moduli che già esistono; nessun valore predefinito.
- Validità degli attestati: regionale, già configurabile (F-031).
- Quanti giorni senza registrazioni rendono un cliente «fermo»: nessuna fonte; soglia scelta dal consulente, con un esempio marcato `// ESEMPIO – valore dimostrativo`.
- Durata dell'accesso del consulente: nessun obbligo; facoltativa, la sceglie l'azienda.

## Scelte per il software (valori di esempio, campi, testi)

### Cosa c'è già (su `master`)
| Che cosa | Dove | Nota |
|---|---|---|
| Elenco delle aziende in cui si è consulente, calcolato nel contesto RLS di ciascuna, al massimo 4 alla volta | `apps/api/src/consulente/aziende.ts` | buono, da riusare |
| «I miei clienti»: NC aperte e gravi, controlli mancati (7 giorni), scadenze in preavviso e scadute, punti con valori di esempio, riesami, versioni da approvare; semaforo; filtro «solo con problemi» | `packages/db/src/clienti.ts` (`sintesiCliente`), `apps/api/src/consulente/rotte.ts`, `apps/web/src/pagine/clienti/` | solo numeri: non dice **perché** né **da quando** |
| Scadenziario unico: documenti, attestati, manutenzioni, strumenti, riesami; rispetta sedi e permessi | `apps/api/src/consulente/scadenze.ts` | mancano campionamenti delle analisi e rivalutazioni dei fornitori, che il worker già conosce (`apps/worker/src/scadenze.ts`: `vociCampionamentoInScadenza`, `rivalutazioniInScadenza`) |
| Riepilogo email giornaliero unico per tutte le aziende, solo titoli | `apps/worker/src/email/modelli.ts` (`componiDigest`, F-071) | da verificare che basti al consulente (oggi riporta le notifiche, non lo stato dei clienti) |
| Revoca della membership che chiude subito le sessioni | `docs/08-ruoli-permessi.md` punto 5 | c'è; la scadenza dell'accesso (`valido_al`) esiste solo per l'Auditor |
| Preparazione all'ispezione e accesso dell'ispettore | `apps/web/src/pagine/{preparazione,ispezione}/` | c'è per azienda; il consulente non ne vede lo stato da «I miei clienti» |
| Registro attività | `apps/web/src/pagine/audit/` | registra le modifiche; non le letture del consulente |

### Che cosa manca (ragionamento con Fable, verificato sul codice)
1. **Il motivo in parole e da quando.** «2 NC gravi aperte da 9 giorni» serve più di «NC: 2». Oggi la tabella ha solo conteggi.
2. **Ultima attività / cliente fermo.** Il segnale più utile per «chi chiamo»: un'azienda che non registra da giorni ha abbandonato l'autocontrollo. Oggi non c'è.
3. **Separare «tocca a me» da «tocca al cliente».** Versioni da approvare e valori di esempio da confermare sono lavoro del consulente; NC e controlli mancati sono del cliente.
4. **Scadenziario completo**: analisi e fornitori già calcolati dal worker ma assenti dallo scadenziario del consulente.
5. **Verbale di visita** con azioni concordate e scadenza: nessun concorrente lo ha, e chiude il giro visita → azioni → verifica.
6. **Visite pianificate** (ultima e prossima) nello scadenziario.
7. **Tendenza** (meglio/peggio rispetto al mese prima), sempre dentro la stessa azienda.
8. **Privacy**: scadenza facoltativa dell'accesso del consulente, trasparenza verso l'azienda, promemoria dell'accordo scritto.

### Che cosa cambiare nell'esistente
- I controlli mancati vanno mostrati **sul totale atteso** («12 su 140»), non da soli.
- I punti con valori di ESEMPIO escono dagli «allarmi» e vanno in un gruppo «Da configurare».
- «In ordine» va spiegato: «nessun problema nei dati inseriti», mai «conforme».
- Le colonne a zero e i clienti senza problemi si possono comprimere in un conteggio.

### Prima pagina proposta (ordine fisso, senza punteggi)
1. **Chiama ora**: NC gravi aperte, registrazioni ferme, voci già scadute.
2. **Questa settimana**: scadenze entro pochi giorni, riesame del piano, versioni da approvare, visita pianificata.
3. **In ordine**: chiuso, solo il conteggio.
Per ogni cliente al massimo due motivi in parole, ultima attività, tendenza, prossima visita; un tocco apre la voce nell'azienda giusta.

### Valori di esempio
- Giorni senza registrazioni per «cliente fermo»: esempio `// ESEMPIO – valore dimostrativo` (es. 3), modificabile dal consulente; nessun valore se l'azienda non ha controlli attesi.
- Orizzonte di «Questa settimana»: esempio 7 giorni, `// ESEMPIO – valore dimostrativo`.
- Nessuna frequenza predefinita per visite, analisi, disinfestazione o riesame.

### Privacy e responsabilità
- **Minimizzazione:** nella vista multi-cliente solo conteggi per azienda. Niente nomi dei dipendenti, firme, attestati nominativi o autori delle registrazioni («3 attestati in scadenza», non di chi). I nomi si vedono solo entrando nell'azienda, con i suoi permessi.
- **Email:** solo conteggi e motivi per azienda, senza nomi né dettagli delle NC; i link chiedono l'accesso.
- **Revoca:** già immediata; deve togliere l'azienda anche da prima pagina, scadenziario, riepiloghi email e verbali in bozza. I verbali chiusi restano all'azienda.
- **Scadenza facoltativa** dell'accesso del consulente, scelta dall'azienda, con preavviso a entrambi.
- **Trasparenza:** l'azienda vede nel registro attività che cosa ha fatto il consulente (modifiche ed esportazioni; letture almeno a livello di «accesso all'azienda»). Va scritto nel testo dell'invito.
- **Accordo scritto (art. 28):** l'invito al consulente ricorda all'azienda che serve un accordo scritto; il software non lo sostituisce.
- **Separazione:** nessun confronto tra aziende nei documenti inviati ai clienti, nessuna classifica.

### Cosa NON fare
- Punteggi di rischio 0–100 o «AI»: sembrano la categorizzazione della ASL e un giudizio normativo.
- Classifiche di clienti o dipendenti, percentuali di «conformità».
- Frequenze predefinite senza fonte.
- Avvisi con dati personali o dettagli delle NC nel testo (email, WhatsApp).
- Azioni in blocco su più aziende (approvare o configurare N clienti in una volta).
- Un «verde» che il cliente possa esibire come attestazione; verbali che sembrano certificati.
- Una notifica per ogni evento: un solo riepilogo.

## Limiti e punti da far verificare a un professionista prima della pubblicazione
- La qualifica privacy del consulente HACCP (responsabile o titolare autonomo per le note proprie) va confermata dal legale dell'azienda: la fonte trovata riguarda il consulente del lavoro.
- Il testo dell'invito sull'accordo scritto e sul registro degli accessi va fatto rivedere al legale (vedi le domande già preparate per l'avvocato).
- I dati sui concorrenti vengono dai loro siti: possono essere cambiati o incompleti.
- Nessuna fonte fissa la frequenza delle visite o le soglie di «cliente fermo»: restano scelte del consulente.
