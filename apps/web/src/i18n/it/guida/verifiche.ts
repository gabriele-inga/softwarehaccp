/**
 * F-276: guida, area «Verifiche e manutenzioni». I nomi di pagine, pulsanti e campi sono
 * riferimenti ai testi dell'interfaccia (`[[namespace:chiave]]`), mai scritti a mano.
 */
import type { AreaGuida } from './tipi.js';

export const guidaVerifiche: AreaGuida = {
  id: 'verifiche',
  titolo: 'Verifiche e manutenzioni',
  intro:
    'Audit interni, analisi, attrezzature, strumenti, preparazione a un controllo, statistiche ed esportazioni.',
  articoli: [
    {
      id: 'verifiche-audit-interni',
      titolo: '[[altro:verifiche]]',
      pagine: ['/t/$tenantId/verifiche'],
      intro:
        'Un audit interno è un giro di controllo fatto da te o da un collega, voce per voce, su una checklist. Qui li pianifichi e li compili.',
      procedure: [
        {
          titolo: 'Pianificare un audit',
          passi: [
            'Apri [[altro:verifiche]] e premi [[verifiche:pianifica]].',
            'In [[verifiche:checklist]] scegli la checklist da usare.',
            'In [[verifiche:pianificataIl]] metti la data in cui farai l’audit.',
            'Se vuoi, scrivi chi lo farà in [[verifiche:auditore]].',
            'Premi [[verifiche:aggiungi]]. L’audit compare nell’elenco con lo stato [[verifiche:stati.pianificata]].',
          ],
        },
        {
          titolo: 'Compilare un audit',
          passi: [
            'Nell’elenco apri l’audit che vuoi fare.',
            'Per ogni voce scegli un esito tra i tre proposti: il primo se la voce va bene, [[verifiche:esiti.non_conforme]] se non va bene, [[verifiche:esiti.non_applicabile]] se non riguarda la tua sede.',
            'Se serve, scrivi due righe nel campo [[verifiche:note]] sotto la voce.',
            'Premi [[verifiche:salvaBozza]] se vuoi continuare dopo: gli esiti restano salvati.',
            'Quando hai finito tutte le voci premi [[verifiche:completa]].',
          ],
        },
        {
          titolo: 'Annullare un audit',
          passi: [
            'Apri l’audit ancora da compilare.',
            'Premi [[verifiche:annulla]].',
            'Nel pannello che si apre conferma con lo stesso pulsante.',
          ],
        },
      ],
      daSapere: [
        'Il pulsante [[verifiche:completa]] resta spento finché manca l’esito di qualche voce: la pagina ti dice quante ne mancano.',
        'Dopo [[verifiche:completa]] l’audit non si può più modificare. Per ogni voce con esito [[verifiche:esiti.non_conforme]] si apre una non conformità: dall’audit la raggiungi con [[verifiche:apriNc]].',
        'Dopo il completamento puoi preparare il report con [[verifiche:report]]: lo trovi tra le esportazioni.',
        'Le checklist le prepara il consulente in Impostazioni. Se non ce ne sono, nel pannello vedi [[verifiche:nessunaChecklist]]',
        'Gli audit interni fanno parte di un piano a pagamento: se la tua azienda non lo ha, la pagina mostra [[verifiche:nonIncluso]] Pianificare e compilare richiede il permesso di scrittura sul piano HACCP.',
      ],
      parole: 'audit verifica interna checklist controllo ispezione interna auditore pianificare',
    },
    {
      id: 'verifiche-analisi',
      titolo: '[[altro:analisi]]',
      pagine: ['/t/$tenantId/analisi'],
      intro:
        'Il piano di campionamento della sede: che cosa si fa analizzare, in quale laboratorio, ogni quanto, e gli esiti dei referti.',
      procedure: [
        {
          titolo: 'Aggiungere una voce al piano',
          passi: [
            'Apri [[altro:analisi]] e premi [[analisi:nuova]].',
            'Scrivi il [[analisi:nome]], scegli [[analisi:matrice]] e scrivi [[analisi:oggetto]].',
            'In [[analisi:pericolo]] scegli il pericolo del piano HACCP che motiva l’analisi.',
            'Nei [[analisi:parametri]] indica che cosa cercare e con quale [[analisi:criterio]]. Con [[analisi:aggiungiParametro]] ne aggiungi altri.',
            'Se l’azienda lo decide, compila [[analisi:configurazione]]: ogni quanto campionare e con quanto preavviso avvisare.',
            'Premi [[analisi:aggiungi]].',
          ],
        },
        {
          titolo: 'Registrare l’esito di un campionamento',
          passi: [
            'Nell’elenco apri la voce del piano.',
            'Premi [[analisi:nuovoEsito]].',
            'Compila [[analisi:campionatoIl]], [[analisi:laboratorioEsito]] e, per ogni parametro, il valore del referto.',
            'Puoi allegare il referto in [[analisi:referti]].',
            'Premi [[analisi:registra]].',
          ],
        },
        {
          titolo: 'Completare la valutazione di un esito',
          passi: [
            'Apri la voce e trova l’esito con parametri ancora da valutare.',
            'Premi [[analisi:valuta]].',
            'Per ogni parametro scegli l’esito.',
            'Premi [[analisi:salvaValutazione]].',
          ],
        },
      ],
      daSapere: [
        'Che cosa campionare, quanto spesso e con quali criteri lo decide l’azienda con il consulente: il programma non propone valori. Gli esempi che vedi in [[analisi:esempi]] sono solo spunti da verificare.',
        'Nell’elenco filtri per [[analisi:filtroStato]] e cerchi nel piano con [[analisi:cerca]].',
        'Se un esito risulta [[analisi:esiti.non_soddisfacente]] puoi aprire una non conformità, spuntando [[analisi:apriNc]] oppure dalla voce con [[analisi:apriNcEsito]]. Serve il permesso di scrittura sulle non conformità.',
        'Per aggiungere o modificare le voci e per completare la valutazione di un esito serve il permesso di scrittura sul piano HACCP; per registrare gli esiti quello sui registri.',
        'Una voce si può spegnere con [[analisi:disattiva]] e riaccendere con [[analisi:riattiva]]: lo storico resta.',
      ],
      parole:
        'analisi laboratorio campionamento tampone referto microbiologiche esito piano campionamento',
    },
    {
      id: 'verifiche-verbali',
      titolo: '[[altro:verbali]]',
      pagine: ['/t/$tenantId/verbali'],
      intro:
        'Il resoconto di una visita nella sede, di solito del consulente: chi c’era, che cosa è stato guardato, che cosa è stato trovato e che cosa si è deciso di fare, con chi lo fa e entro quando.',
      procedure: [
        {
          titolo: 'Scrivere il verbale di una visita',
          passi: [
            'Apri [[altro:verbali]] e premi [[verbali:nuovo]]: si apre una bozza con la data di oggi.',
            'Compila [[verbali:campi.dataVisita]], [[verbali:campi.presenti]] e [[verbali:campi.puntiVerificati]].',
            'Per ogni cosa trovata premi [[verbali:rilievi.aggiungi]]. Spunta [[verbali:rilievi.apriNc]] se il rilievo va trattato come non conformità.',
            'Per ogni cosa da fare premi [[verbali:azioni.aggiungi]] e scrivi [[verbali:azioni.descrizione]], [[verbali:azioni.responsabile]] e [[verbali:azioni.scadenza]].',
            'Premi [[verbali:salva]]. Puoi tornare sulla bozza quante volte vuoi.',
          ],
        },
        {
          titolo: 'Chiudere il verbale',
          passi: [
            'Quando il verbale è completo premi [[verbali:chiudi]] e conferma.',
            'Per ogni rilievo spuntato si apre una non conformità, che raggiungi con [[verbali:rilievi.ncAperta]].',
            'Con [[verbali:pdf]] prepari il PDF da dare all’azienda.',
          ],
        },
      ],
      daSapere: [
        'Dopo la chiusura il verbale non si modifica più: si possono solo segnare le azioni come [[verbali:azioni.fatta]].',
        'Le azioni da fare compaiono nello scadenziario del consulente fino a quando non sono segnate come fatte.',
        'Il verbale resta all’azienda anche quando il consulente non ne fa più parte.',
        'Per scrivere e chiudere i verbali serve il permesso di scrittura sul piano HACCP; per aprire le non conformità alla chiusura anche quello sulle non conformità.',
        'Non scrivere nel verbale dati sulla salute delle persone.',
      ],
      parole: 'verbale visita consulente sopralluogo rilievi azioni concordate scadenza resoconto',
    },
    {
      id: 'verifiche-attrezzature',
      titolo: '[[altro:attrezzature]]',
      pagine: ['/t/$tenantId/impostazioni/attrezzature'],
      intro:
        'L’elenco di frigoriferi, forni e macchinari della sede. Ognuno ha una scheda con i piani di manutenzione, lo storico degli interventi e il suo QR.',
      procedure: [
        {
          titolo: 'Aggiungere un’attrezzatura',
          passi: [
            'Apri [[altro:attrezzature]] e premi [[attrezzature:nuova]].',
            'Scrivi il [[attrezzature:nome]] e, se vuoi, [[attrezzature:tipo]], [[attrezzature:marcaModello]] e [[attrezzature:matricola]].',
            'In [[attrezzature:locale]] scegli dove si trova.',
            'Premi [[attrezzature:aggiungi]].',
          ],
        },
        {
          titolo: 'Programmare una manutenzione',
          passi: [
            'Apri la scheda dell’attrezzatura.',
            'Nella parte [[manutenzioni:piani]] premi [[manutenzioni:nuovoPianoBreve]].',
            'Scrivi la [[manutenzioni:descrizione]] e ogni quanto va fatta con [[manutenzioni:ogni]] e [[manutenzioni:unita]].',
            'Indica la [[manutenzioni:prossima]].',
            'Premi [[manutenzioni:aggiungiPiano]].',
          ],
        },
        {
          titolo: 'Registrare un intervento fatto',
          passi: [
            'Apri la scheda dell’attrezzatura e premi [[manutenzioni:nuovoIntervento]].',
            'In [[manutenzioni:tipo]] scegli il piano a cui si riferisce, oppure [[manutenzioni:straordinario]].',
            'Scrivi la data in [[manutenzioni:eseguitoIl]] e chi lo ha fatto in [[manutenzioni:esecutore]].',
            'Scegli l’[[manutenzioni:esito]]. Se vuoi, allega il rapportino.',
            'Premi [[manutenzioni:registra]].',
          ],
        },
      ],
      daSapere: [
        'Dalla scheda scarichi il QR con [[attrezzature:etichetta]]: lo stampi e lo attacchi sulla macchina.',
        'Se l’esito dell’intervento è [[manutenzioni:esiti.negativo]] puoi spuntare [[manutenzioni:apriNc]] per aprire una non conformità, se hai il permesso di scrittura sulle non conformità.',
        'Aggiungere o modificare un’attrezzatura e i piani richiede il permesso di gestione della configurazione dei registri; registrare un intervento richiede il permesso di scrittura sulle manutenzioni.',
        'Dalla scheda puoi collegare un punto di controllo con [[attrezzature:collegaPuntoBreve]].',
        'Con [[attrezzature:disattiva]] l’attrezzatura esce dall’uso ma i dati restano.',
      ],
      parole:
        'attrezzature manutenzione macchinari frigorifero forno intervento qr matricola piano manutenzione',
    },
    {
      id: 'verifiche-strumenti',
      titolo: '[[altro:strumenti]]',
      pagine: ['/t/$tenantId/impostazioni/strumenti'],
      intro:
        'Termometri, sonde e bilance della sede, con le tarature e le verifiche fatte e la prossima da fare.',
      procedure: [
        {
          titolo: 'Aggiungere uno strumento',
          passi: [
            'Apri [[altro:strumenti]] e premi [[strumenti:nuovo]].',
            'Scrivi il [[strumenti:nome]] e scegli il [[strumenti:tipo]].',
            'Se serve, collega l’[[strumenti:attrezzatura]] e scrivi [[strumenti:codice]] e [[strumenti:marcaModello]].',
            'In [[strumenti:configurazione]] indica tolleranza, ogni quanto verificare e il preavviso, se l’azienda li ha decisi.',
            'Premi [[strumenti:aggiungi]].',
          ],
        },
        {
          titolo: 'Registrare una taratura o una verifica',
          passi: [
            'Apri la scheda dello strumento e premi [[strumenti:nuovaVerificaBreve]].',
            'In [[strumenti:tipoVerifica]] scegli taratura o verifica interna.',
            'Scrivi la data in [[strumenti:eseguitaIl]] e chi l’ha fatta in [[strumenti:esecutore]].',
            'Se hai i numeri, scrivi [[strumenti:valoreRiferimento]] e [[strumenti:valoreLetto]]: l’esito lo calcola il programma sulla tolleranza. Altrimenti scegli tu l’[[strumenti:esito]].',
            'Se vuoi, allega il rapporto, poi premi [[strumenti:registra]].',
          ],
        },
      ],
      daSapere: [
        'Tolleranza, intervallo tra le verifiche e preavviso li decide l’azienda con il consulente o dal manuale dello strumento: il programma non propone valori.',
        'Se una verifica è scaduta o fuori tolleranza, la scheda lo dice e puoi aprire una non conformità con [[strumenti:apriNcScheda]].',
        'Quando compili un controllo puoi indicare lo strumento usato: se il suo stato non è a posto vedi un avviso.',
        'Aggiungere e modificare gli strumenti richiede il permesso di gestione; registrare una verifica richiede il permesso di scrittura sulle manutenzioni.',
        'Dalla scheda di un’attrezzatura vedi gli strumenti collegati e arrivi qui con [[strumenti:gestisciBreve]].',
      ],
      parole:
        'strumenti misura termometro sonda bilancia taratura verifica tolleranza calibrazione',
    },
    {
      id: 'verifiche-preparazione-controllo',
      titolo: '[[menu:pagine.preparazioneControllo]]',
      pagine: ['/t/$tenantId/preparazione-controllo'],
      intro:
        'Una lista di cose da guardare prima di un controllo. Per ogni voce il programma dice se ha i dati e che cosa conviene controllare. È un aiuto, non un giudizio.',
      procedure: [
        {
          titolo: 'Preparare il controllo',
          passi: [
            'Apri [[menu:pagine.preparazioneControllo]] dalla sede che ti interessa.',
            'In alto guarda il riepilogo: comincia dalle voci [[autovalutazione:stati.da_guardare]].',
            'Premi uno dei riquadri del riepilogo per vedere solo le voci di quello stato. Premilo di nuovo per tornare a tutte.',
            'Leggi il motivo sotto ogni voce.',
            'Premi [[autovalutazione:vai]] per aprire la pagina dove sistemare la cosa.',
          ],
        },
      ],
      daSapere: [
        'Le voci [[autovalutazione:stati.a_mano]] sono quelle per cui il programma non ha dati: le verifichi tu.',
        'Le voci [[autovalutazione:stati.non_visibile]] riguardano pagine che il tuo ruolo non può vedere.',
        'I dati considerati sono quelli del periodo scritto in fondo alla pagina, lo stesso della vista [[menu:pagine.ispezione]].',
        'La pagina non sostituisce le verifiche del responsabile HACCP o del consulente.',
      ],
      parole: 'preparazione controllo autovalutazione ispezione nas asl checklist da guardare',
    },
    {
      id: 'verifiche-ispezione',
      titolo: '[[menu:pagine.ispezione]]',
      pagine: ['/t/$tenantId/ispezione'],
      intro:
        'Una vista in sola lettura di tutto ciò che hai registrato per la sede: da mostrare a chi fa il controllo, senza rischio di cambiare qualcosa.',
      procedure: [
        {
          titolo: 'Mostrare i dati durante un controllo',
          passi: [
            'Apri [[menu:pagine.ispezione]].',
            'Se serve, cambia il periodo dei registri con [[ispezione:dal]] e [[ispezione:al]].',
            'Scorri le sezioni: impresa, manuale, piano, registri, non conformità, documenti e le altre.',
            'Per vederla grande premi [[ispezione:schermoIntero]].',
          ],
        },
        {
          titolo: 'Preparare il pacchetto per l’ispezione',
          passi: [
            'Scegli il periodo.',
            'Premi [[ispezione:pacchetto]].',
            'Quando compare l’avviso premi [[ispezione:vaiEsportazioni]].',
            'Aspetta che lo stato diventi [[esportazioni:stati.completato]] e scaricalo.',
          ],
        },
      ],
      daSapere: [
        'La pagina non permette di modificare niente.',
        'Il pulsante [[ispezione:pacchetto]] compare solo se puoi scrivere tra le esportazioni.',
        'Per far vedere i dati a chi non ha un account usa il link con il QR: lo spieghiamo nell’articolo seguente.',
      ],
      parole: 'ispezione nas asl controllo pacchetto zip schermo intero sola lettura ufficiale',
    },
    {
      id: 'verifiche-accesso-ispettore',
      titolo: '[[accessoIspettore:titolo]]',
      pagine: ['/t/$tenantId/ispezione'],
      intro:
        'Un link con QR che si apre senza account, in sola lettura, solo con le sezioni che scegli tu. Serve per far consultare i dati a chi fa il controllo.',
      procedure: [
        {
          titolo: 'Generare il link per chi fa il controllo',
          passi: [
            'Apri [[menu:pagine.ispezione]] e apri il riquadro [[accessoIspettore:titolo]].',
            'In [[accessoIspettore:sceltaSezioni]] spunta solo le sezioni da mostrare. Quelle con [[accessoIspettore:datiPersonali]] contengono nomi di persone.',
            'In [[accessoIspettore:durata]] scegli per quanto tempo il link resta valido.',
            'Premi [[accessoIspettore:genera]]. Se c’è già un link attivo, il pulsante si chiama [[accessoIspettore:rigenera]].',
            'Mostra il QR oppure premi [[accessoIspettore:copia]].',
          ],
        },
        {
          titolo: 'Revocare il link',
          passi: [
            'Apri [[menu:pagine.ispezione]] e il riquadro [[accessoIspettore:titolo]].',
            'Premi [[accessoIspettore:revoca]].',
          ],
        },
      ],
      daSapere: [
        'Il link si vede solo subito dopo averlo generato: poi non si può rivedere. Se lo perdi, generane uno nuovo.',
        'C’è un solo link alla volta per sede: generarne uno nuovo annulla il precedente.',
        'Chi apre il link vede solo le sezioni scelte e non può modificare nulla.',
        'Il periodo dei registri è quello scelto nella pagina [[menu:pagine.ispezione]].',
        'Il riquadro lo vedono l’Amministratore e il Responsabile HACCP.',
      ],
      parole:
        'link qr ispettore accesso temporaneo senza account organo di controllo revoca condividere',
    },
    {
      id: 'verifiche-statistiche',
      titolo: '[[altro:statistiche]]',
      pagine: ['/t/$tenantId/statistiche'],
      intro:
        'Riepiloghi della sede su un periodo: produzione, consumi, fornitori, clienti, scadenze, richiami e costi. Si scaricano o si stampano.',
      procedure: [
        {
          titolo: 'Vedere una statistica',
          passi: [
            'Apri [[altro:statistiche]].',
            'In [[statistiche:tipo]] scegli quale vuoi vedere.',
            'Scegli il periodo con i pulsanti rapidi, per esempio [[statistiche:periodi.mese]], oppure con [[statistiche:dal]] e [[statistiche:al]].',
          ],
        },
        {
          titolo: 'Scaricare o stampare',
          passi: [
            'Scegli la statistica e il periodo.',
            'Premi [[statistiche:scaricaCsv]] per avere il foglio di calcolo.',
            'Oppure premi [[statistiche:stampa]] per stampare la sola tabella.',
          ],
        },
      ],
      daSapere: [
        'Il periodo può essere lungo al massimo un anno e la data finale non può venire prima di quella iniziale.',
        'I valori in euro vengono dai costi d’acquisto dei lotti e si vedono solo con l’accesso ai costi: senza, la statistica [[statistiche:tipi.costi]] non compare.',
        'Se alcuni lotti non hanno costo o quantità, i valori in euro sono parziali e la pagina lo scrive.',
        'Statistica e periodo restano nell’indirizzo della pagina: puoi salvarla tra i preferiti o mandarla a un collega.',
      ],
      parole: 'statistiche riepilogo produzione consumi csv stampa periodo costi fornitori',
    },
    {
      id: 'verifiche-cruscotto-produzione',
      titolo: '[[altro:cruscottoProduzione]]',
      pagine: ['/t/$tenantId/cruscotto-produzione'],
      intro: 'Lotti, spedizioni, richiami e scadenze della sede a colpo d’occhio.',
      procedure: [
        {
          titolo: 'Controllare le scadenze dei lotti',
          passi: [
            'Apri [[altro:cruscottoProduzione]] e trova [[cruscottoProduzione:scadenze]].',
            'In [[cruscottoProduzione:giorniScadenze]] scrivi quanti giorni guardare avanti, da 0 a 365.',
            'Leggi l’elenco: i lotti già scaduti sono indicati come scaduti.',
            'Se l’elenco è accorciato, usa il pulsante in fondo per mostrare tutti i lotti.',
          ],
        },
        {
          titolo: 'Vedere che cosa è sotto scorta',
          passi: [
            'Apri [[altro:cruscottoProduzione]].',
            'Guarda il riquadro [[cruscottoProduzione:sottoScorta]]: ogni riga dice giacenza e minimo.',
            'Premi [[cruscottoProduzione:elencoSottoScorta]] per aprire i lotti in giacenza.',
          ],
        },
      ],
      daSapere: [
        'Ogni indicatore in alto è anche un collegamento alla pagina che lo riguarda, se il tuo ruolo può aprirla.',
        'I conteggi degli ultimi 30 giorni includono oggi.',
        'Il grafico dei lotti prodotti si può leggere anche come tabella con [[cruscottoProduzione:mostraTabella]].',
        'Chi può scrivere sulla produzione vede anche il pulsante [[cruscottoProduzione:nuovoLotto]].',
      ],
      parole: 'cruscotto produzione lotti scadenze sotto scorta indicatori richiami spedizioni',
    },
    {
      id: 'verifiche-report',
      titolo: '[[altro:report]]',
      pagine: ['/t/$tenantId/report'],
      intro:
        'Mette a confronto le sedi su un periodo: controlli eseguiti, fuori limite e non conformità. Sono conteggi dei dati registrati, non un giudizio.',
      procedure: [
        {
          titolo: 'Confrontare le sedi',
          passi: [
            'Apri [[altro:report]].',
            'Scegli [[report:dal]] e [[report:al]].',
            'Leggi la tabella: ogni sede ha una riga e il totale è in fondo.',
            'Per scegliere tu il periodo con cui confrontare, usa [[report:confrontoPersonalizzato]]. Altrimenti il programma usa il periodo precedente.',
          ],
        },
        {
          titolo: 'Scaricare il confronto',
          passi: [
            'Premi [[report:scaricaCsv]] per il foglio di calcolo.',
            'Oppure premi [[report:scaricaPdf]]: il file si prepara e lo trovi anche tra le esportazioni.',
          ],
        },
      ],
      daSapere: [
        'I report avanzati fanno parte di un piano a pagamento: se la tua azienda non lo ha, la pagina mostra [[report:nonIncluso]]',
        'Il PDF si prepara solo se hai il permesso di scrittura sulle esportazioni.',
        'La fine del periodo non può venire prima dell’inizio: se succede la pagina te lo dice.',
      ],
      parole: 'report confronto sedi periodo csv pdf indice completamento',
    },
    {
      id: 'verifiche-esportazioni',
      titolo: '[[altro:esportazioni]]',
      pagine: ['/t/$tenantId/esportazioni'],
      intro:
        'L’elenco dei file che hai chiesto al programma: PDF dei registri, pacchetto per l’ispezione, report e altri. Qui controlli se sono pronti e li apri.',
      procedure: [
        {
          titolo: 'Chiedere una nuova esportazione',
          passi: [
            'Apri [[altro:esportazioni]] e premi [[esportazioni:nuovaBreve]].',
            'In [[esportazioni:cosa]] scegli il tipo di file.',
            'Scegli [[esportazioni:dal]] e [[esportazioni:al]].',
            'Premi [[esportazioni:prepara]].',
          ],
        },
        {
          titolo: 'Scaricare un file pronto',
          passi: [
            'Nell’elenco guarda la colonna [[esportazioni:colonne.stato]]: aspetta [[esportazioni:stati.completato]].',
            'Premi il pulsante per aprire il file.',
            'Da lì lo scarichi o lo stampi.',
          ],
        },
      ],
      daSapere: [
        'I file si preparano in pochi istanti e restano scaricabili per qualche giorno: la data di scadenza è scritta accanto allo stato.',
        'Se lo stato è [[esportazioni:stati.scaduto]] devi chiedere di nuovo il file.',
        'Chi ha il permesso può chiedere anche [[esportazioni:completo.titolo]]: un file ZIP con i dati dell’azienda, senza password né codici di accesso.',
        'Per chiedere una nuova esportazione serve il permesso di scrittura sulle esportazioni; senza, vedi solo l’elenco.',
      ],
      parole: 'esportazioni export pdf zip scarica file registri pacchetto completo backup',
    },
    {
      id: 'verifiche-registro-attivita',
      titolo: '[[altro:audit]]',
      pagine: ['/t/$tenantId/audit'],
      intro:
        'Ogni operazione sui registri e sulle impostazioni, con chi l’ha fatta, quando e che cosa è cambiato. Le voci non si possono modificare né cancellare.',
      procedure: [
        {
          titolo: 'Cercare che cosa è successo',
          passi: [
            'Apri [[altro:audit]].',
            'Scegli [[audit:dal]] e [[audit:al]].',
            'Se serve, scrivi [[audit:azione]] o [[audit:entita]] tra gli altri filtri e premi Invio.',
            'Premi una riga per aprire il dettaglio: vedi chi, quando, [[audit:prima]] e [[audit:dopo]].',
            'Se l’elenco è lungo premi [[audit:altre]].',
          ],
        },
        {
          titolo: 'Scaricare o verificare il registro',
          passi: [
            'Premi [[audit:csv]] per avere le voci filtrate in un foglio di calcolo.',
            'Premi [[audit:verifica]] per controllare che nessuna voce sia stata cambiata o tolta.',
            'Leggi il messaggio che compare sotto la barra.',
          ],
        },
      ],
      daSapere: [
        'Le voci create dal programma stesso, senza una persona, mostrano [[audit:sistema]] al posto del nome.',
        'Se la verifica trova un’alterazione, il messaggio indica da quale voce: avvisa il supporto della piattaforma.',
        'La pagina si vede solo con il permesso di lettura sul registro delle attività.',
      ],
      parole:
        'registro attività audit log modifiche chi ha fatto storico tracciamento integrità cronologia',
    },
  ],
};
