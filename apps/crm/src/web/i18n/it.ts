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

  inArrivo: {
    schedaTitolo: 'Scheda dell’azienda',
    tornaAiClienti: 'Torna ai clienti',
    promemoriaTitolo: 'Promemoria',
    testo: 'Questa pagina arriva con una delle prossime voci di lavoro.',
  },

  azienda: {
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

  nonTrovata: {
    titolo: 'Pagina non trovata',
    testo: 'Questo indirizzo non porta a nessuna pagina del CRM.',
    vaiAiClienti: 'Vai ai clienti',
  },

  impostazioni: {
    titoloDocumento: 'Impostazioni',
    titolo: 'Impostazioni',
    sottotitolo: 'Il tuo accesso al CRM e il registro di quello che succede qui dentro.',
    parti: {
      etichetta: 'Parti delle impostazioni',
      account: 'Il mio account',
      sicurezza: 'Password e secondo fattore',
      sessioni: 'Sessioni attive',
      registro: 'Registro',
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

    registro: {
      titolo: 'Registro del CRM',
      descrizione:
        'Ogni accesso, scheda aperta, modifica ed esportazione. Da qui si potrà solo leggere: non si modifica e non si cancella.',
      inArrivo: 'La consultazione del registro arriva con una delle prossime voci di lavoro.',
    },
  },
} as const;
