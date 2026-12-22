/**
 * Tutti i testi a schermo del CRM. Nessun testo si scrive nei `.tsx`: lo vieta
 * `testi-hardcoded.test.ts`. Italiano semplice, con il «tu», come nel programma.
 */
const plurale = (n: number, uno: string, molti: string) => (n === 1 ? uno : molti);

export const it = {
  nomeApp: 'veloCCP',
  nomeCrm: 'CRM veloCCP',
  crmInterno: 'CRM interno',

  comune: {
    vaiAlContenuto: 'Vai al contenuto',
    caricamento: 'Caricamento…',
    riprova: 'Riprova',
    annulla: 'Annulla',
    chiudi: 'Chiudi',
    continua: 'Continua',
    attendere: 'Un momento…',
    mostraPassword: 'Mostra password',
    nascondiPassword: 'Nascondi password',
    nonIndicato: 'Non indicato',
  },

  errori: {
    rete: 'Non riusciamo a raggiungere il CRM. Controlla la connessione e riprova.',
    servizio: 'Qualcosa non ha funzionato. Riprova tra poco.',
    generico: 'Non è stato possibile completare l’operazione. Riprova.',
    /** Password o codice di conferma sbagliati in un’azione delicata (mai detto quale dei due). */
    confermaErrata:
      'Password o codice non corretti. Se hai appena usato un codice, aspetta che l’app ne mostri uno nuovo.',
    bloccatoFinoAlle: (ora: string) => `Troppi tentativi. Puoi riprovare alle ${ora}.`,
    bloccato: 'Troppi tentativi. Riprova più tardi.',
    passwordNonAccettata:
      'Questa password non va bene: è troppo comune oppure contiene il tuo nome o la tua email. Scegline un’altra.',
    /** Troppe verifiche di password nello stesso momento (503 `OCCUPATO`). */
    occupato: 'Il CRM è molto occupato in questo momento. Riprova tra qualche secondo.',
    /** La pagina non è aperta dall’indirizzo del CRM, o la richiesta non porta i suoi segni. */
    richiestaNonAmmessa:
      'Il CRM non ha accettato la richiesta. Apri il CRM dal suo indirizzo e ricarica la pagina.',
    /** Dati che il servizio rifiuta per la forma (troppo lunghi, campo mancante). */
    datiNonValidi: 'Alcuni dati non vanno bene. Controlla i campi e riprova.',
    nonTrovato: 'Non l’abbiamo trovato: forse non c’è più. Ricarica la pagina.',
  },

  campi: {
    obbligatorio: 'Questo campo serve.',
    emailNonValida: 'Scrivi un indirizzo email valido.',
    codiceSeiCifre: 'Il codice ha 6 cifre.',
    passwordCorta: (mancano: number) =>
      `Almeno 15 caratteri: ne ${plurale(mancano, 'manca', 'mancano')} ${String(mancano)}.`,
    passwordLunga: 'Al massimo 128 caratteri.',
    passwordDiverse: 'Le due password non sono uguali.',
    passwordUgualeAllaVecchia: 'La nuova password deve essere diversa da quella di adesso.',
  },

  misuraPassword: {
    etichetta: 'Lunghezza della password',
    mancano: (scritti: number, mancano: number) =>
      `${String(scritti)} ${plurale(scritti, 'carattere', 'caratteri')} su 15: ne ${plurale(mancano, 'manca', 'mancano')} ${String(mancano)}.`,
    vaBene: (scritti: number) => `${String(scritti)} caratteri: la lunghezza va bene.`,
  },

  codice: {
    etichetta: 'Codice a 6 cifre',
    aiuto: 'Il codice cambia ogni 30 secondi.',
    /** S-08: un codice vale una volta sola, quindi tra due azioni si aspetta il successivo. */
    aspettaIlProssimo:
      'Ogni codice vale una volta sola: se ne hai appena usato uno, aspetta che l’app mostri quello dopo.',
  },

  accesso: {
    titoloDocumento: 'Accesso',
    titolo: 'Entra nel CRM',
    introduzione: 'Prima email e password, poi il codice dell’app di autenticazione.',
    email: 'Email',
    password: 'Password',
    nessunaIscrizione:
      'Qui non ci si può iscrivere: gli account li crea solo chi ha accesso al server.',
    titoloCodice: 'Codice di verifica',
    introduzioneCodice:
      'Apri l’app di autenticazione sul telefono e scrivi qui il codice a 6 cifre di «veloCCP CRM».',
    entra: 'Entra',
    usaRecupero: 'Non hai il telefono? Usa un codice di recupero',
    tornaAlCodice: 'Torna al codice a 6 cifre',
    ricomincia: 'Ricomincia da email e password',
    titoloRecupero: 'Codice di recupero',
    introduzioneRecupero: 'Scrivi uno dei codici che hai salvato quando hai attivato l’account.',
    codiceRecupero: 'Codice di recupero',
    aiutoRecupero: 'Scrivilo così com’è, con o senza spazi.',
    avvisoRecupero:
      'Ogni codice di recupero vale una volta sola. Appena entri, vai in Impostazioni e collega di nuovo l’app di autenticazione.',
    entraConRecupero: 'Entra con il codice di recupero',
    finitiICodici:
      'Hai finito i codici? L’altro titolare può azzerare il tuo secondo fattore dal server.',
    /** Uno solo, sempre uguale: non dice se l’email esiste né quale dei tre dati è sbagliato. */
    nonRiuscito:
      'Accesso non riuscito: email, password o codice non corretti. Riprova con il prossimo codice, oppure ricomincia da email e password.',
    titoloBlocco: 'Accesso bloccato',
    bloccoFinoAlle: (ora: string) =>
      `Troppi tentativi sbagliati. Per sicurezza l’accesso resta bloccato: puoi riprovare alle ${ora}.`,
    blocco: 'Troppi tentativi sbagliati. Per sicurezza l’accesso resta bloccato per un po’.',
    bloccoAvviso:
      'A ogni blocco parte un’email di avviso ai titolari. Se non eri tu a provare, avvisa subito l’altro.',
    passwordDimenticata: 'Non ricordi la password? L’altro titolare può azzerarla dal server.',
    sessioneScaduta: 'La sessione si è chiusa. Entra di nuovo per continuare.',
    uscito: 'Sei uscito dal CRM.',
    uscitoOvunque: 'Sei uscito da tutti i dispositivi.',
    attivazioneFatta: 'Account pronto. Ora entra con email, password e codice.',
    credenzialiCambiate: 'Fatto. Per sicurezza entra di nuovo.',
  },

  attivazione: {
    titoloDocumento: 'Attivazione',
    verifica: 'Controlliamo il collegamento…',
    passi: {
      etichetta: 'Passi dell’attivazione',
      passo: 'Passo',
      password: 'Password',
      app: 'App',
      codici: 'Codici',
    },
    titoloNonValido: 'Collegamento non più valido',
    nonValido:
      'Questo collegamento è scaduto oppure è già stato usato: vale per poco tempo e una volta sola.',
    nonValidoCosaFare: 'Chiedi all’altro titolare di crearne uno nuovo dal server.',
    vaiAllAccesso: 'Vai alla pagina di accesso',

    titoloPassword: 'Attiva il tuo account',
    introduzionePassword: (nome: string) =>
      `Ciao ${nome}. Per prima cosa scegli la password del CRM.`,
    titoloNuovaPassword: 'Scegli una nuova password',
    introduzioneNuovaPassword: (nome: string) =>
      `Ciao ${nome}. La tua password è stata azzerata: scegline una nuova e conferma con il codice dell’app.`,
    nuovaPassword: 'Nuova password',
    aiutoPassword: 'Da 15 a 128 caratteri. Va bene una frase lunga che ricordi solo tu.',
    ripetiPassword: 'Ripeti la password',
    consiglioPassword:
      'Salvala in un gestore di password e non usarla da nessun’altra parte. Non scriverla in chat, email o note.',
    codiceAttuale: 'Codice a 6 cifre dell’app',

    titoloConfermaPassword: 'Collega una nuova app',
    introduzioneConfermaPassword: (nome: string) =>
      `Ciao ${nome}. Il tuo secondo fattore è stato azzerato: scrivi la password per collegare di nuovo l’app di autenticazione.`,
    passwordAttuale: 'Password',

    titoloApp: 'Collega l’app di autenticazione',
    introduzioneApp:
      'Apri sul telefono un’app di autenticazione (Google Authenticator, Microsoft Authenticator o il tuo gestore di password) e inquadra il codice.',
    codiceNuovaApp: 'Codice a 6 cifre che vedi nell’app',
    aiutoCodiceNuovaApp: 'Serve a controllare che l’app sia collegata bene.',
    codiceNonValido: 'Codice non valido o scaduto. Aspetta il prossimo codice dell’app e riprova.',

    titoloCodici: 'Salva i codici di recupero',
    introduzioneCodici:
      'Servono per entrare se perdi o cambi il telefono. Ognuno vale una volta sola.',
    vaiAdAccedere: 'Vai ad accedere',

    titoloFatto: 'Password cambiata',
    fatto: 'Da adesso vale la nuova password. Entra con email, password e codice.',
  },

  qr: {
    etichetta: 'Codice QR da inquadrare con l’app di autenticazione',
    mostraChiave: 'Non riesci a inquadrarlo? Mostra la chiave da scrivere a mano',
    nascondiChiave: 'Nascondi la chiave',
    istruzioniChiave: 'Nell’app scegli «Inserisci una chiave» e copia questa:',
    chiave: 'Chiave da scrivere a mano',
  },

  codiciRecupero: {
    elenco: 'Codici di recupero',
    soloAdesso:
      'Li vedi solo adesso. Tienili fuori dal PC, per esempio stampati in un posto sicuro.',
    stampa: 'Stampa',
    copia: 'Copia',
    copiati: 'Codici copiati. Incollali subito in un posto sicuro, poi svuota gli appunti.',
    copiaNonRiuscita: 'Non siamo riusciti a copiarli: selezionali a mano oppure stampali.',
    salvati: 'Ho salvato i codici in un posto sicuro',
    titoloStampa: 'Codici di recupero del CRM veloCCP',
    notaStampa: 'Ognuno vale una volta sola. Tieni questo foglio in un posto sicuro.',
  },

  guscio: {
    navigazionePrincipale: 'Navigazione principale',
    navigazioneRapida: 'Navigazione rapida',
    pannelloInterno: 'Pannello interno',
    crmDeiClienti: 'CRM dei clienti',
    clienti: 'Clienti',
    promemoria: 'Promemoria',
    ilMioAccesso: 'Il mio accesso',
    impostazioni: 'Impostazioni',
    registro: 'Registro',
    esci: 'Esci',
    ilMioAccount: 'Il mio account',
    entratoConRecupero: (n: number) =>
      n === 0
        ? 'Sei entrato con un codice di recupero, ed era l’ultimo. Se non hai più l’app, avvisa l’altro titolare; se l’hai ancora, crea subito nuovi codici.'
        : `Sei entrato con un codice di recupero: ${plurale(n, 'te ne resta 1', `te ne restano ${String(n)}`)}. Se hai cambiato o perso il telefono, collega di nuovo l’app.`,
    vaiAlSecondoFattore: 'Vai al secondo fattore e ai codici',
    avvisoAccessoFallito:
      'L’email di avviso di questo accesso non è partita. L’accesso è valido lo stesso: dillo all’altro titolare e controllate la posta del server.',
  },

  sessione: {
    titoloAvviso: 'Sei ancora qui?',
    descrizioneAvviso: 'Per sicurezza la sessione si chiude dopo 30 minuti senza attività.',
    siChiudeTra: (tempo: string) =>
      `La sessione si chiude tra ${tempo}. Quello che stai scrivendo e non hai salvato andrà perso.`,
    descrizioneAssoluta: 'Per sicurezza, dopo 12 ore dall’accesso si esce comunque.',
    siChiudeComunqueTra: (tempo: string) =>
      `Sono passate quasi 12 ore dall’accesso: tra ${tempo} dovrai rientrare con password e codice. Salva quello che stai scrivendo.`,
    restaDentro: 'Resta dentro',
    esciAdesso: 'Esci adesso',
    hoCapito: 'Ho capito',
    minuti: (n: number) => `${String(n)} ${plurale(n, 'minuto', 'minuti')}`,
    secondi: (n: number) => `${String(n)} ${plurale(n, 'secondo', 'secondi')}`,
  },

  azienda: {
    /** I moduli del programma (docs/12-crm.md §2.3). */
    moduli: {
      registri: 'Registri',
      non_conformita: 'Non conformità',
      documenti: 'Documenti e manuali',
      piano_haccp: 'Piano HACCP e procedure',
      tracciabilita: 'Tracciabilità e produzione',
      etichette: 'Etichette e giacenze',
      fornitori: 'Fornitori e materie prime',
      formazione: 'Formazione e personale',
      manutenzioni: 'Manutenzioni e strumenti',
      pulizie: 'Pulizie',
      configurazione: 'Configurazione',
      utenti: 'Utenti e permessi',
      esportazioni: 'Esportazioni',
      altro: 'Altro',
    },
    /** Funzioni del programma che si possono dare o togliere a una sola azienda. */
    funzioni: {
      notifiche_push: 'Notifiche sul telefono',
      offline_completo: 'Uso completo senza rete',
      editor_diagrammi: 'Editor dei diagrammi',
      calendario_attivita: 'Calendario delle attività',
      audit_interni: 'Verifiche interne',
      report_avanzati: 'Report avanzati',
      antivirus_upload: 'Antivirus sui file caricati',
      white_label: 'Marchio del cliente',
      sso: 'Accesso unico aziendale (SSO)',
      api_pubblica: 'Collegamento con altri programmi (API)',
      accesso_supporto: 'Accesso di supporto',
      vista_aggregata_studio: 'Vista d’insieme per gli studi',
    },
    altraFunzione: 'Altra funzione',
    stati: { prova: 'In prova', attivo: 'Attivo', sospeso: 'Sospeso', disdetto: 'Disdetto' },
    piani: { base: 'Base', pro: 'Pro', enterprise: 'Enterprise' },
    indicatori: {
      buono: 'Buono',
      da_seguire: 'Da seguire',
      a_rischio: 'A rischio',
      non_valutato: 'Non valutato',
    },
    /** A che punto siamo noi con il cliente: un dato nostro, non del programma. */
    statiCommerciali: {
      nuovo: 'Nuovo',
      contattato: 'Contattato',
      in_trattativa: 'In trattativa',
      cliente: 'Cliente',
      da_richiamare: 'Da richiamare',
      perso: 'Perso',
    },
  },

  pagine: {
    etichetta: 'Pagine dell’elenco',
    precedente: 'Precedente',
    successiva: 'Successiva',
    vaiPrecedente: 'Pagina precedente',
    vaiSuccessiva: 'Pagina successiva',
    diQuante: (n: number, tutte: number) => `Pagina ${String(n)} di ${String(tutte)}`,
  },

  clienti: {
    titoloDocumento: 'Clienti',
    titolo: 'Clienti',
    calcolatoOggi: (ora: string) =>
      `Numeri calcolati oggi alle ${ora}. Si aggiornano da soli ogni ora.`,
    calcolatoIl: (quando: string) => `Numeri calcolati il ${quando}.`,
    vecchio:
      'I numeri sono fermi da più di due ore: il calcolo automatico potrebbe non funzionare. L’elenco si può usare lo stesso.',
    piuNuovi: 'Ci sono numeri più nuovi di quelli che vedi.',
    aggiorna: 'Aggiorna',

    viste: 'Viste',
    vistaTutte: 'Tutte',
    vista: { in_scadenza: 'In prova in scadenza', da_richiamare: 'Da richiamare' },

    strumenti: 'Ricerca e filtri',
    cerca: 'Cerca per nome, partita IVA o città',
    cercaBreve: 'Nome, P. IVA, città',
    avviaRicerca: 'Cerca',
    filtri: 'Filtri',
    filtriAttivi: (n: number) => `Filtri: ${plurale(n, '1 attivo', `${String(n)} attivi`)}`,
    togliFiltri: 'Togli i filtri',
    filtro: {
      stato: 'Stato',
      piano: 'Piano',
      indicatore: 'Utilizzo',
      statoCommerciale: 'Rapporto con noi',
      etichetta: 'Etichetta',
    },
    tutti: (filtro: string) => `${filtro}: tutti`,
    /** Il filtro è nell'indirizzo ma l'elenco dei nomi non è arrivato. */
    etichettaSenzaNome: 'Etichetta scelta',
    ordina: 'Ordina per',
    ordine: {
      nome: { asc: 'Nome, dalla A alla Z', desc: 'Nome, dalla Z alla A' },
      iscrizione: {
        desc: 'Iscrizione, dalla più recente',
        asc: 'Iscrizione, dalla più vecchia',
      },
      ultimo_accesso: {
        desc: 'Ultimo accesso, dal più recente',
        asc: 'Ultimo accesso, dal più vecchio',
      },
      indicatore: {
        asc: 'Utilizzo, prima chi è a rischio',
        desc: 'Utilizzo, prima chi va bene',
      },
      fine_prova: { asc: 'Fine prova, dalla più vicina', desc: 'Fine prova, dalla più lontana' },
    },
    ordineDaRichiamare: 'Chi manca da più tempo',

    elenco: 'Aziende clienti',
    quante: (n: number) => `${String(n)} ${plurale(n, 'azienda', 'aziende')}`,
    quantePagina: (n: number, pagina: number, pagine: number) =>
      `${String(n)} aziende, pagina ${String(pagina)} di ${String(pagine)}`,
    colonne: {
      azienda: 'Azienda',
      stato: 'Stato',
      piano: 'Piano',
      iscrizione: 'Iscrizione',
      ultimoAccesso: 'Ultimo accesso',
      utenti: 'Utenti attivi',
      utilizzo: 'Utilizzo',
    },
    conPiano: (piano: string) => `Piano ${piano}`,
    conAccesso: (quando: string) => `Ultimo accesso: ${quando}`,
    comuneEAltri: (comune: string, altri: number) =>
      `${comune} e ${plurale(altri, 'un altro comune', `altri ${String(altri)} comuni`)}`,
    sedi: (n: number) => (n === 0 ? 'nessuna sede' : `${String(n)} sedi`),
    /** Spazi unificatori: la sigla e il numero restano sulla stessa riga. */
    partitaIva: (piva: string) => `P.\u00a0IVA\u00a0${piva}`,
    rapporto: (stato: string) => `Rapporto: ${stato.toLowerCase()}`,
    utenti7: (n: number) => `${String(n)} in 7 giorni`,
    utenti30: (n: number) => `${String(n)} in 30 giorni`,
    etichette: 'Etichette',
    altreEtichette: (n: number) => `+${String(n)}`,
    mai: 'mai',
    oggi: 'oggi',
    ieri: 'ieri',
    giornoFa: (data: string, n: number) => `${data} (${String(n)}\u00a0giorni\u00a0fa)`,
    fineProva: {
      assente: 'Fine prova non impostata',
      scaduta: (n: number, data: string) =>
        `Scaduta da ${plurale(n, '1 giorno', `${String(n)} giorni`)} (${data})`,
      oggi: 'Scade oggi',
      domani: 'Scade domani',
      tra: (n: number, data: string) => `Scade tra ${String(n)} giorni (${data})`,
    },
    promemoria: {
      scaduto: (n: number, data: string) =>
        `Promemoria scaduto da ${plurale(n, '1 giorno', `${String(n)} giorni`)} (${data})`,
      oggi: 'Promemoria per oggi',
      domani: 'Promemoria per domani',
      per: (data: string) => `Promemoria per il ${data}`,
    },
    motivo: {
      sospesa: 'Azienda sospesa',
      disdetta: 'Azienda disdetta',
      maiEntrata: (n: number) => `Nessun accesso dall’iscrizione, ${String(n)} giorni fa`,
      nessunAccesso: (n: number) => `Nessun accesso da ${String(n)} giorni`,
      nessunaOperazione30: 'Nessuna operazione negli ultimi 30 giorni',
      nessunaOperazione7: 'Nessuna operazione negli ultimi 7 giorni',
      avvioIncompleto: (passi: number) => `Avvio incompleto: ${String(passi)} di 4 passi`,
      regolare: (giorni: number, operazioni: number) =>
        `Ultimo accesso ${giorni <= 0 ? 'oggi' : giorni === 1 ? 'ieri' : `${String(giorni)} giorni fa`}, ${String(operazioni)} ${plurale(operazioni, 'operazione', 'operazioni')} in 7 giorni`,
    },

    vuoto: {
      titolo: 'Ancora nessuna azienda',
      testo: 'Quando un’azienda si iscrive a veloCCP compare qui al calcolo successivo.',
    },
    maiCalcolato: {
      titolo: 'Il primo calcolo non è ancora finito',
      testo: 'Al primo avvio servono alcuni minuti per contare accessi e operazioni.',
    },
    nessunRisultato: {
      titolo: 'Nessuna azienda con questi filtri',
      testo: 'Controlla il testo cercato oppure togli i filtri.',
    },
    vistaVuota: {
      in_scadenza: {
        titolo: 'Nessuna prova in scadenza',
        testo:
          'Nessuna prova finisce nei prossimi 7 giorni. Qui non compaiono le aziende senza una data di fine prova.',
      },
      da_richiamare: {
        titolo: 'Nessuno da richiamare',
        testo:
          'Tutte le aziende in prova o attive sono entrate negli ultimi 14 giorni o si sono appena iscritte.',
      },
    },
    vediTutte: 'Vedi tutte le aziende',

    legenda: {
      titolo: 'Come leggere l’utilizzo',
      buono: 'Entrano e registrano con regolarità.',
      da_seguire:
        'Nessun accesso o nessuna operazione da almeno 7 giorni, oppure avvio incompleto nel primo mese.',
      a_rischio:
        'Nessun accesso da almeno 14 giorni, mai entrati dopo una settimana, oppure nessuna operazione da 30 giorni.',
      non_valutato: 'Aziende sospese o disdette.',
      nota: 'Serve a decidere chi chiamare, non a giudicare il cliente. Chi apre il programma solo per leggere può non lasciare traccia.',
    },

    csv: {
      apri: 'Esporta CSV',
      titolo: 'Esporta l’elenco in CSV',
      descrizione: (quante: string) => `Scarichi ${quante}, con la vista e i filtri di adesso.`,
      avviso:
        'Il file contiene i dati dei clienti. Non mandarlo per email e cancellalo quando non serve più.',
      registro: 'L’esportazione resta nel registro del CRM con il tuo nome.',
      codice: 'Codice a 6 cifre dell’app',
      scarica: 'Scarica il file',
      fatto: 'File scaricato. Lo trovi nella cartella dei download.',
      nomeFile: 'aziende-crm.csv',
    },
  },

  mostraAltre: {
    fine: 'Non c’è altro da mostrare.',
  },

  scheda: {
    titoloDocumento: 'Scheda cliente',
    tornaAiClienti: 'Torna ai clienti',
    nonTrovata: {
      titolo: 'Azienda non trovata',
      testo: 'L’indirizzo è sbagliato oppure questa azienda non c’è più.',
    },
    disdetta: 'Questa azienda ha disdetto. Lo storico resta leggibile.',
    piuNuovi: 'Ci sono numeri più nuovi di quelli che vedi.',
    vecchio:
      'I numeri sono fermi da più di due ore: il calcolo automatico potrebbe non funzionare. Stato, piano e contatti sono aggiornati.',
    aggiorna: 'Aggiorna',

    prima: {
      titolo: 'Prima di chiamare',
      comeSta: 'Come sta',
      chiChiamare: 'Chi chiamare',
      ultimoAccesso: 'Ultimo accesso',
      ultimaOperazione: 'Ultima operazione',
      utentiAttivi: 'Utenti attivi',
      utenti: (n7: number, n30: number, tutti: number) =>
        `${String(n7)} in 7 giorni, ${String(n30)} in 30 giorni, su ${String(tutti)}`,
      senzaNumeri:
        'I numeri di questa azienda non ci sono ancora: si è iscritta dopo l’ultimo calcolo.',
      senzaReferente: 'Nessun referente inserito.',
      chiama: 'Chiama',
      scrivi: 'Scrivi',
      telefono: 'Telefono',
      email: 'Email',
      senzaTelefono: 'Numero di telefono non inserito.',
      rapporto: 'Rapporto con noi',
      assegnatario: 'Chi lo segue',
      nessuno: 'Nessuno',
      nonAttivo: (nome: string) => `${nome} (non attivo)`,
      ricalcola: 'Ricalcola i numeri',
      ricalcoloChiesto:
        'Calcolo avviato per tutte le aziende. Quando è finito, qui compare un avviso.',
      ricalcoloGiaChiesto: (ora: string | null) =>
        `Un calcolo è già stato chiesto da poco. Puoi richiederlo ${ora === null ? 'tra qualche minuto' : `alle ${ora}`}.`,
    },

    utilizzo: {
      titolo: 'Utilizzo',
      descrizione: 'Quante operazioni registrano. Non si vede che cosa scrivono né chi.',
      settimane: 'Operazioni nelle ultime 12 settimane',
      settimana: (dal: string, al: string) => `settimana dal ${dal} al ${al}`,
      inCorso: 'in corso',
      massimo: (n: string) => `massimo ${n}`,
      nessunaSettimana: 'Nessuna operazione nelle ultime 12 settimane.',
      tabella: 'Vedi i numeri in tabella',
      colonne: { settimana: 'Settimana', operazioni: 'Operazioni', utenti: 'Utenti attivi' },
      moduli: 'Operazioni per modulo',
      periodo: 'Periodo',
      periodi: { '7': '7 giorni', '30': '30 giorni', '90': '90 giorni', '365': '1 anno' },
      totale: (n: number, testo: string) =>
        `${testo} ${plurale(n, 'operazione', 'operazioni')} in tutto`,
      nessunModulo: 'Nessuna operazione in questo periodo.',
      operazioni: (n: number, testo: string) =>
        `${testo} ${plurale(n, 'operazione', 'operazioni')}`,
    },

    avvio: {
      titolo: 'Passi di avvio',
      fatti: (n: number) => (n === 4 ? 'Tutti e 4 fatti' : `${String(n)} di 4 fatti`),
      passi: {
        sede: 'Prima sede creata',
        invito: 'Primo collega entrato con un invito',
        giro: 'Giro guidato finito o saltato',
        registrazione: 'Prima registrazione compilata',
      },
      fatto: (quando: string) => `Fatto il ${quando}`,
      daFare: 'Da fare',
    },

    attivita: {
      titolo: 'Attività',
      descrizione:
        'Vedi quante operazioni fanno in ogni modulo, giorno per giorno. Non vedi che cosa c’è scritto né chi le ha fatte.',
      mostra: 'Mostra l’attività',
      modulo: 'Modulo',
      tuttiIModuli: 'Tutti i moduli',
      letta: 'Letta adesso: può contare operazioni fatte dopo l’ultimo calcolo dei numeri.',
      elenco: 'Attività per giorno',
      precedenti: 'Mostra i giorni precedenti',
      vuotaFinestra: (dal: string, al: string) => `Nessuna operazione dal ${dal} al ${al}.`,
      vuota: 'Nessuna operazione.',
    },

    dati: {
      titolo: 'Dati dell’azienda',
      piva: 'Partita IVA',
      iscrizione: 'Iscritta il',
      attivita: 'Attività',
      spazio: 'Spazio occupato dai file',
      inPiu: (funzione: string) => `${funzione}: attivata`,
      tolta: (funzione: string) => `${funzione}: tolta`,
      etichette: 'Etichette',
      sedi: (n: number) => `Sedi (${String(n)})`,
      nessunaSede: 'Nessuna sede.',
      senzaComune: 'Comune non indicato',
      archiviata: 'Archiviata',
    },
    chiHaGuardato: 'Chi ha guardato questa azienda',
  },

  aggiornamento: {
    novita: 'Ci sono novità.',
    elenco: 'L’elenco è cambiato.',
    registro: 'Ci sono righe nuove.',
    aggiorna: 'Aggiorna',
    /** Letta dai lettori di schermo dopo che qualcosa è cambiato da solo. */
    fatto: (parti: readonly string[]) =>
      `Aggiornato: ${[parti.slice(0, -1).join(', '), ...parti.slice(-1)].filter(Boolean).join(' e ')}.`,
    parti: {
      elenco: 'elenco dei clienti',
      scheda: 'scheda dell’azienda',
      note: 'note',
      promemoria: 'promemoria',
      etichette: 'etichette',
    },
  },

  registro: {
    titoloDocumento: 'Registro',
    titolo: 'Registro',
    sottotitolo:
      'Ogni accesso, scheda aperta, modifica ed esportazione. Si può solo leggere: non si modifica e non si cancella.',
    aggiorna: 'Aggiorna',
    filtri: 'Filtri del registro',
    tipo: 'Tipo',
    tuttiITipi: 'Tutti i tipi',
    gruppi: {
      accessi: 'Accessi',
      sicurezza: 'Sicurezza',
      consultazioni: 'Consultazioni',
      modifiche: 'Modifiche',
      esportazioni: 'Esportazioni',
      comandi: 'Comandi sul server',
      sistema: 'Operazioni automatiche',
    },
    chi: 'Chi',
    tutti: 'Tutti',
    nonAttivo: (nome: string) => `${nome} (non attivo)`,
    operatoreScelto: 'Operatore scelto',
    dal: 'Dal',
    al: 'Al',
    applica: 'Applica le date',
    erroriPeriodo: {
      incompleto: 'Scegli tutte e due le date, oppure lasciale vuote.',
      rovesciato: 'La prima data deve venire prima della seconda.',
      lungo: 'Al massimo 366 giorni alla volta.',
    },
    soloAzienda: (nome: string) => `Solo ${nome}`,
    aziendaScelta: 'l’azienda scelta',
    aziendaTolta: 'Azienda non più presente',
    togliAzienda: 'Vedi tutte le aziende',
    togliFiltri: 'Togli i filtri',
    elenco: 'Righe del registro',
    quante: (n: number, altre: boolean) =>
      altre ? `Le ${String(n)} righe più recenti` : `${String(n)} ${plurale(n, 'riga', 'righe')}`,
    piuVecchie: 'Mostra le righe più vecchie',
    vuoto: {
      titolo: 'Nessuna riga',
      conFiltri: 'Con questi filtri non c’è niente. Allarga il periodo o togli i filtri.',
      senzaFiltri: 'Il registro è vuoto.',
    },
    colonne: {
      quando: 'Quando',
      chi: 'Chi',
      cosa: 'Che cosa',
      esito: 'Esito',
      azienda: 'Azienda',
      dove: 'Da dove',
    },
    attori: { comando: 'Comando sul server', sistema: 'Il CRM, da solo' },
    senzaOperatore: 'Nessun operatore riconosciuto',
    esiti: { ok: 'Riuscito', negato: 'Negato', errore: 'Errore', altro: 'Altro esito' },
    altraAzione: 'Altra azione',
    /** F-358: letture rifatte dalla pagina, senza che nessuno abbia premuto niente. */
    daSola: (che: string | undefined) =>
      che === undefined
        ? 'La pagina si è aggiornata da sola'
        : `La pagina si è aggiornata da sola: ${che}`,
    riletture: {
      'azienda.aperta': 'scheda',
      'note.consultate': 'note',
      'promemoria.consultati': 'promemoria',
      'elenco.consultato': 'elenco dei clienti',
      'etichette.consultate': 'etichette',
    },
    automatiche: {
      nome: 'Aggiornamenti automatici',
      mostra: 'Mostra',
      nascondi: 'Nascondi',
      nascosti: 'Gli aggiornamenti automatici sono nascosti.',
      mostrali: 'Mostrali',
    },
    azioni: {
      'accesso.riuscito': 'È entrato nel CRM',
      'accesso.fallito': 'Tentativo di accesso non riuscito',
      'accesso.bloccato': 'Accesso bloccato per troppi tentativi',
      'accesso.codice_recupero_usato': 'Ha usato un codice di recupero',
      'accesso.uscita': 'È uscito',
      'attivazione.aperta': 'Ha aperto un collegamento di attivazione',
      'attivazione.preparata': 'Ha iniziato l’attivazione',
      'attivazione.completata': 'Ha completato l’attivazione',
      'attivazione.conferma_errata': 'Codice di attivazione sbagliato',
      'attivazione.rifiutata': 'Collegamento di attivazione non valido',
      'avviso.inviato': 'Email di avviso inviata',
      'avviso.fallito': 'Email di avviso non partita',
      'azienda.aperta': 'Ha aperto la scheda',
      'azienda.commerciale_modificata': 'Ha cambiato il rapporto con l’azienda',
      'azienda.etichette_modificate': 'Ha cambiato le etichette dell’azienda',
      'azienda.stato_cambiato': 'Ha cambiato lo stato dell’azienda',
      'azienda.piano_cambiato': 'Ha cambiato il piano dell’azienda',
      'azienda.eccezioni_cambiate': 'Ha cambiato le funzioni incluse',
      'referente.creato': 'Ha aggiunto un referente',
      'referente.modificato': 'Ha modificato un referente',
      'referente.eliminato': 'Ha eliminato un referente',
      'nota.creata': 'Ha scritto una nota',
      'nota.modificata': 'Ha modificato una nota',
      'nota.eliminata': 'Ha eliminato una nota',
      'note.consultate': 'Ha letto le note',
      'promemoria.creato': 'Ha creato un promemoria',
      'promemoria.modificato': 'Ha modificato un promemoria',
      'promemoria.completato': 'Ha segnato un promemoria come fatto',
      'promemoria.riaperto': 'Ha riaperto un promemoria',
      'promemoria.consultati': 'Ha guardato i promemoria',
      'etichetta.creata': 'Ha creato un’etichetta',
      'etichetta.modificata': 'Ha modificato un’etichetta',
      'etichetta.eliminata': 'Ha eliminato un’etichetta',
      'azienda.utilizzo_consultato': 'Ha guardato l’utilizzo',
      'azienda.attivita_consultata': 'Ha guardato l’attività',
      'comando.accessi_consultati': 'Accessi consultati',
      'comando.blocchi_tolti': 'Blocchi dell’accesso tolti',
      'comando.fallito': 'Comando non riuscito',
      'comando.operatore_creato': 'Operatore creato',
      'comando.operatore_disattivato': 'Operatore disattivato',
      'comando.password_azzerata': 'Password azzerata',
      'comando.registro_verificato': 'Registro verificato',
      'comando.secondo_fattore_azzerato': 'Secondo fattore azzerato',
      'comando.sessioni_chiuse': 'Sessioni chiuse',
      'elenco.consultato': 'Ha guardato l’elenco dei clienti',
      'elenco.esportato': 'Ha esportato l’elenco dei clienti',
      'etichette.consultate': 'Ha guardato le etichette',
      'operatori.consultati': 'Ha guardato gli operatori',
      'profilo.codici_rigenerati': 'Ha rifatto i codici di recupero',
      'profilo.conferma_errata': 'Password o codice di conferma sbagliati',
      'profilo.password_cambiata': 'Ha cambiato la password',
      'profilo.secondo_fattore_cambiato': 'Ha cambiato il secondo fattore',
      'profilo.secondo_fattore_preparato': 'Ha iniziato a cambiare il secondo fattore',
      'pulizia.eseguita': 'Dati vecchi cancellati',
      'registro.allarme': 'Allarme: il registro non torna',
      'registro.ancorato': 'Copia di controllo del registro salvata',
      'registro.consultato': 'Ha guardato il registro',
      'registro.verificato': 'Ha verificato il registro',
      'riepiloghi.calcolati': 'Numeri delle aziende calcolati',
      'riepiloghi.ricalcolo_chiesto': 'Ha chiesto di ricalcolare i numeri',
      'sessione.chiusa': 'Ha chiuso una sua sessione',
      'sessione.chiusa_altro_browser': 'Sessione chiusa: usata da un altro browser',
      'sessione.rinnovata': 'È rimasto dentro',
      'sessioni.chiuse_tutte': 'È uscito da tutti i dispositivi',
      'sessioni.consultate': 'Ha guardato le sue sessioni',
    },
    dettagli: {
      righe: (n: number) => `${String(n)} ${plurale(n, 'riga', 'righe')}`,
      aziende: (n: number) => `${String(n)} ${plurale(n, 'azienda', 'aziende')}`,
      sessioniChiuse: (n: number) =>
        plurale(n, '1 sessione chiusa', `${String(n)} sessioni chiuse`),
      periodo: (giorni: string) => `ultimi ${giorni} giorni`,
      conRecupero: 'con un codice di recupero',
      sessioneChiusa: 'sessione chiusa',
      conFiltri: 'con filtri',
      conRicerca: 'con un testo cercato',
      emailSconosciuta: 'email sconosciuta',
      diTutti: 'di tutti gli operatori',
      senzaAutomatiche: 'senza gli aggiornamenti automatici',
      blocchiTolti: (n: number) => plurale(n, '1 blocco tolto', `${String(n)} blocchi tolti`),
      nonIntegro: 'il registro non è integro',
      senzaConferma: 'il confronto con la copia di controllo non è riuscito',
      dallaRiga: (n: number) => `primo problema alla riga ${String(n)}`,
      lanciatoDa: (nome: string) => `lanciato da ${nome}`,
      comando: (nome: string) => `comando ${nome}`,
      daComando: 'chiesto da un comando sul server',
      codice: (codice: string) => `codice ${codice}`,
      tentativi: (n: number) => `${String(n)} ${plurale(n, 'tentativo', 'tentativi')}`,
      dalAl: (dal: string, al: string) => `dal ${dal} al ${al}`,
      tipo: {
        accesso: 'nuovo accesso',
        blocco: 'accesso bloccato',
        recupero: 'codice di recupero usato',
        password: 'password cambiata',
        secondo_fattore: 'secondo fattore cambiato',
        codici: 'codici di recupero rifatti',
        attivazione: 'account attivato',
        registro: 'il registro non torna',
        comando: 'comando sul server',
      },
      /** Che cosa è cambiato nel lavoro commerciale (F-350). */
      campi: {
        statoCommerciale: 'Rapporto',
        fineProva: 'Fine della prova',
        scadenza: 'Scadenza',
        stato: 'Stato',
        assegnatarioId: 'Chi lo segue',
        titolo: 'titolo',
        testo: 'testo',
        tipo: 'tipo',
        nome: 'nome',
        ruolo: 'ruolo',
        telefono: 'telefono',
        email: 'email',
        principale: 'chi chiamare per primo',
        colore: 'colore',
      },
      /** Cambi di stato, piano e funzioni (F-353). */
      cambi: { stato: 'Stato', piano: 'Piano' },
      funzione: { inclusa: 'inclusa', tolta: 'tolta', daPiano: 'come da piano' },
      causali: {
        attivazione_dopo_prova: 'attivazione dopo la prova',
        sospensione: 'sospensione',
        riattivazione: 'riattivazione',
        disdetta: 'disdetta',
        ripristino: 'ripristino',
        cambio_piano: 'cambio di piano',
        cambio_funzioni: 'cambio di funzioni',
        correzione: 'correzione di un errore',
      },
      /** Davanti al testo scritto da un operatore. */
      motivoScritto: 'Motivo:',
      /** Per quale cambio il codice era sbagliato. */
      confermaPer: {
        cambia_stato: 'per il cambio di stato',
        cambia_piano: 'per il cambio di piano',
        cambia_eccezioni: 'per il cambio delle funzioni',
      },
      primaDopo: (campo: string, prima: string, dopo: string) => `${campo}: ${prima} → ${dopo}`,
      cambiato: (campi: string) => `cambiato: ${campi}`,
      altriDati: 'altri dati',
      nessunaData: 'nessuna',
      nessuno: 'nessuno',
      assegnatarioCambiato: 'chi lo segue è cambiato',
      statiPromemoria: { aperto: 'da fare', completato: 'fatto', annullato: 'tolto' },
      scadenza: (data: string) => `per il ${data}`,
      affidatoA: (nome: string) => `affidato a ${nome}`,
      scrittaDa: (nome: string) => `scritta da ${nome}`,
      unOperatore: 'un operatore',
      conEsito: 'con una nota su com’è andata',
      etichetteAggiunte: (n: number) =>
        plurale(n, '1 etichetta aggiunta', `${String(n)} etichette aggiunte`),
      etichetteTolte: (n: number) =>
        plurale(n, '1 etichetta tolta', `${String(n)} etichette tolte`),
      noteCancellate: (n: number) =>
        plurale(n, '1 nota cancellata', `${String(n)} note cancellate`),
      referentiCancellati: (n: number) =>
        plurale(n, '1 referente cancellato', `${String(n)} referenti cancellati`),
      tipoNota: {
        telefonata: 'telefonata',
        email: 'email',
        demo: 'demo',
        accordo: 'accordo',
        altro: 'altro',
      },
      vista: {
        tutti: 'da fare',
        scaduti: 'scaduti',
        oggi: 'di oggi',
        prossimi: 'dei prossimi 7 giorni',
        fatti: 'fatti',
      },
      colore: {
        neutro: 'colore grigio',
        info: 'colore azzurro',
        successo: 'colore verde',
        attenzione: 'colore giallo',
        critico: 'colore rosso',
      },
      impronta: (sha256: string) => `impronta del file ${sha256}`,
      passo: {
        password: 'passo della password',
        codice: 'passo del codice',
        verifica: 'apertura del collegamento',
        prepara: 'scelta della password',
        completa: 'conferma del codice',
      },
      scopo: {
        attivazione: 'primo accesso',
        nuova_password: 'nuova password',
        nuovo_secondo_fattore: 'nuovo secondo fattore',
      },
      motivo: {
        bloccato: 'accesso già bloccato',
        catena_rotta: 'righe alterate o mancanti',
        non_torna: 'diverso dalla copia di controllo',
        illeggibile: 'copia di controllo illeggibile',
        scomparsa: 'copia di controllo scomparsa',
      },
    },
    verifica: {
      titolo: 'Verifica del registro',
      descrizione:
        'Controlla che nessuna riga sia stata cambiata o cancellata e confronta il registro con la sua copia di controllo.',
      avvia: 'Verifica adesso',
      inCorso: 'Verifica in corso…',
      integro: (n: string) => `Il registro è integro. Controllate ${n} righe: la copia torna.`,
      senzaConfronto: (n: string) =>
        `Le ${n} righe sono in ordine, ma manca una prova: il confronto con la copia di controllo non si è potuto fare.`,
      confronto: {
        assente: 'La copia di controllo non c’è ancora.',
        illeggibile: 'La copia di controllo non si legge.',
        non_configurata: 'La copia di controllo non è impostata sul server.',
      },
      rotto: 'Il registro non è integro.',
      rigaRotta: (n: number) => `Il primo problema è alla riga ${String(n)}.`,
      motivi: {
        riga_alterata: 'Una riga è stata cambiata.',
        catena_interrotta: 'Manca almeno una riga.',
        coda_mancante: 'Mancano le ultime righe.',
      },
      nonTorna: 'Il registro non corrisponde alla sua copia di controllo.',
      scomparsa: 'La copia di controllo c’era e non c’è più.',
      cheFare: 'Non cancellare niente e avvisa subito l’altro titolare.',
      troppoPresto: 'Il registro è stato verificato da poco. Riprova tra un minuto.',
    },
  },

  nonTrovata: {
    titolo: 'Pagina non trovata',
    testo: 'Questo indirizzo non porta a nessuna pagina del CRM.',
    vaiAiClienti: 'Vai ai clienti',
  },

  impostazioni: {
    titoloDocumento: 'Impostazioni',
    titolo: 'Impostazioni',
    sottotitolo:
      'Il tuo accesso al CRM (password, secondo fattore, sessioni aperte) e le etichette dei clienti.',
    parti: {
      etichetta: 'Parti delle impostazioni',
      account: 'Il mio account',
      sicurezza: 'Password e secondo fattore',
      sessioni: 'Sessioni attive',
      etichette: 'Etichette',
    },

    account: {
      titolo: 'Il mio account',
      nome: 'Nome',
      nota: 'Nome ed email si cambiano solo dal server. A ogni tuo accesso arriva un’email a tutti e due i titolari.',
      aspetto: 'Aspetto',
      tema: 'Tema',
      chiaro: 'Chiaro',
      scuro: 'Scuro',
      sistema: 'Come il sistema',
      notaTema:
        'La scelta vale finché tieni aperta questa pagina: il CRM non salva niente nel browser.',
      regole:
        'La password è solo tua. Non entrare da PC condivisi e quando hai finito premi Esci. Guarda un cliente solo quando serve per seguirlo: ogni scheda aperta resta nel registro.',
      regoleTitolo: 'Regole per noi.',
    },

    password: {
      titolo: 'Cambia password',
      descrizione:
        'Dopo il cambio vengono chiuse tutte le altre sessioni e arriva un’email a tutti e due.',
      attuale: 'Password di adesso',
      nuova: 'Nuova password',
      aiutoNuova: 'Da 15 a 128 caratteri. Va bene una frase lunga.',
      ripeti: 'Ripeti la nuova password',
      codice: 'Codice a 6 cifre dell’app',
      aiutoCodice: 'Lo chiediamo per essere sicuri che sei tu.',
      invia: 'Cambia password',
      fatto: 'Password cambiata. Le altre sessioni sono state chiuse.',
    },

    secondoFattore: {
      titolo: 'Secondo fattore',
      descrizione: 'Il codice a 6 cifre dell’app di autenticazione. Non si può spegnere.',
      attivo: 'Attivo',
      spiegazione:
        'Hai cambiato telefono o app? Collega di nuovo l’app: il vecchio collegamento smette di valere e i codici di recupero vengono rifatti.',
      apri: 'Collega di nuovo l’app',
      titoloConferma: 'Prima confermiamo che sei tu',
      passwordAttuale: 'Password',
      codiceOppureRecupero: 'Codice a 6 cifre di adesso',
      usaRecupero: 'Non hai più la vecchia app? Usa un codice di recupero',
      usaCodice: 'Usa il codice a 6 cifre',
      codiceRecupero: 'Codice di recupero',
      avvisoCambio:
        'Nel passo dopo vedi il nuovo QR. Finché non lo confermi con un codice della nuova app, resta valida quella vecchia.',
      titoloQr: 'Inquadra il nuovo codice',
      introduzioneQr:
        'Apri l’app di autenticazione sul nuovo telefono e inquadra il codice. Poi scrivi qui il codice a 6 cifre che ti mostra.',
      codiceNuovo: 'Codice a 6 cifre della nuova app',
      conferma: 'Conferma la nuova app',
      codiceNonValido:
        'Codice non valido o scaduto. Aspetta il prossimo codice della nuova app e riprova.',
      /** Il nuovo QR vale 10 minuti (409 `NIENTE_DA_CONFERMARE`). */
      qrScaduto:
        'È passato troppo tempo e il nuovo codice QR non vale più. Ricomincia: la vecchia app è ancora valida.',
      fatto:
        'Nuova app collegata. Le altre sessioni sono state chiuse. Questi sono i tuoi nuovi codici di recupero:',
      hoFinito: 'Ho finito',
    },

    codici: {
      titolo: 'Codici di recupero',
      descrizione: 'Servono per entrare se perdi il telefono. Ognuno vale una volta sola.',
      spiegazione:
        'Per sicurezza i codici già creati non si possono rivedere: si possono solo rifare. Quelli vecchi smettono di valere.',
      rimasti: (n: number) => `Ti restano ${String(n)} codici da usare.`,
      pochi: (n: number) =>
        n === 0
          ? 'Non ti restano codici da usare: creane di nuovi.'
          : `${plurale(n, 'Ti resta 1 solo codice', `Ti restano solo ${String(n)} codici`)} da usare: creane di nuovi.`,
      apri: 'Crea nuovi codici',
      titoloConferma: 'Prima confermiamo che sei tu',
      passwordAttuale: 'Password',
      codice: 'Codice a 6 cifre dell’app',
      invia: 'Crea i nuovi codici',
      fatto: 'Ecco i nuovi codici. Quelli vecchi non valgono più.',
      hoFinito: 'Ho finito',
    },

    sessioni: {
      titolo: 'Sessioni attive',
      descrizione:
        'Dove sei dentro in questo momento. Ogni sessione si chiude dopo 30 minuti senza attività e comunque dopo 12 ore.',
      elenco: 'Sessioni attive',
      dispositivo: 'Dispositivo',
      daDove: 'Da dove',
      iniziata: 'Iniziata',
      ultimaAttivita: 'Ultima attività',
      azioni: 'Azioni',
      questa: 'Questa sessione',
      questaNota: 'Per chiuderla premi Esci',
      chiudi: 'Chiudi questa sessione',
      browserSconosciuto: 'Browser non riconosciuto',
      browserSu: (browser: string, sistema: string) => `${browser} su ${sistema}`,
      esciDaTutti: 'Esci da tutti i dispositivi',
      titoloEsciDaTutti: 'Uscire da tutti i dispositivi?',
      descrizioneEsciDaTutti: 'Chiude tutte le tue sessioni, compresa questa.',
      testoEsciDaTutti:
        'Dovrai rientrare con email, password e codice. Le sessioni dell’altro titolare non vengono toccate.',
      confermaEsciDaTutti: 'Esci da tutti',
      nonRiconosci:
        'Vedi una sessione che non riconosci? Premi «Esci da tutti i dispositivi», cambia la password e avvisa subito l’altro titolare.',
      errore: 'Non riusciamo a caricare le sessioni.',
    },
  },
} as const;
