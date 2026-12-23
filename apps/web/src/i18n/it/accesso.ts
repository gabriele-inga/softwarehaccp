// Testi UI in italiano: accesso, registrazione, recupero, nuovaPassword, verificaEmail, emailNonConfermata, invito, profilo, preferenzeNotifiche, dispositivo. Ricomposti in ../it.ts.
export const testiAccesso = {
  // F-010: accesso, registrazione, verifica email e recupero password.
  accesso: {
    titolo: 'Accedi',
    introduzione: 'Inserisci email e password del tuo account.',
    email: 'Email',
    password: 'Password',
    entra: 'Accedi',
    inCorso: 'Accesso in corso…',
    passwordDimenticata: 'Password dimenticata?',
    nessunAccount: 'Non hai un account?',
    vaiRegistrazione: 'Registrati',
    // F-236: seconda fase del login con il codice inviato per email.
    titoloCodice: 'Verifica in due passaggi',
    introduzioneCodice:
      'Inserisci il codice che ti abbiamo inviato via email. Vale {{minuti}} minuti; se non lo trovi controlla anche la posta indesiderata.',
    codice: 'Codice di {{cifre}} cifre',
    verifica: 'Verifica',
    nonArrivato: 'Non hai ricevuto il codice?',
    reinvia: 'Invia un nuovo codice',
    reinvioInCorso: 'Invio in corso…',
    reinviato: 'Ti abbiamo inviato un nuovo codice: vale solo l’ultimo ricevuto.',
    altroAccount: 'Accedi con un altro account',
    // F-401 (collaudo B-07): sessione scaduta mentre si usava il software.
    sessioneScaduta: 'La sessione è scaduta: accedi di nuovo per continuare.',
    datiTenuti:
      'Quello che stavi compilando è stato tenuto da parte su questo dispositivo: dopo l’accesso lo ritrovi (le registrazioni partono da sole, i moduli si riaprono con il testo scritto).',
    // F-402 (B-17): blocco dei tentativi con il tempo vero e avviso prima del blocco.
    bloccato_one: 'Troppi tentativi di accesso: per sicurezza puoi riprovare tra {{count}} minuto.',
    bloccato_other:
      'Troppi tentativi di accesso: per sicurezza puoi riprovare tra {{count}} minuti.',
    bloccatoRecupero: 'Se non ricordi la password, reimpostala subito: ',
    recuperaPassword: 'recupera la password',
    tentativiRimasti_one:
      'Ti resta {{count}} tentativo: poi l’accesso a questo account si blocca per {{minuti}} minuti.',
    tentativiRimasti_other:
      'Ti restano {{count}} tentativi: poi l’accesso a questo account si blocca per {{minuti}} minuti.',
    // F-406: si entra solo dopo aver confermato l'indirizzo email.
    nonConfermata:
      'Prima di entrare conferma il tuo indirizzo email: apri il collegamento che ti abbiamo mandato. Se non lo trovi, controlla anche la posta indesiderata.',
    rimandaEmail: 'Rimanda l’email',
    linkRimandato:
      'Se l’indirizzo deve ancora essere confermato ti abbiamo mandato un nuovo collegamento: vale {{durata}}. Controlla anche la posta indesiderata.',
  },
  registrazione: {
    titolo: 'Crea un account',
    introduzione:
      'Dopo la registrazione riceverai un’email: apri il collegamento per confermare l’indirizzo ed entrare.',
    nome: 'Nome',
    cognome: 'Cognome (facoltativo)',
    email: 'Email',
    password: 'Password',
    aiutoPassword: 'Almeno {{min}} caratteri.',
    crea: 'Crea account',
    inCorso: 'Creazione in corso…',
    haiGiaAccount: 'Hai già un account?',
    vaiAccesso: 'Accedi',
    // F-402 (B-13), F-406: stessa risposta con o senza account; si entra dal link dell'email.
    emailInviata:
      'Ti abbiamo mandato un’email all’indirizzo indicato: apri il collegamento del messaggio per confermare l’indirizzo ed entrare. Se non la trovi, controlla anche la posta indesiderata.',
  },
  recupero: {
    titolo: 'Recupera la password',
    introduzione:
      'Indica l’email del tuo account: ti invieremo un collegamento per sceglierne una nuova.',
    email: 'Email',
    invia: 'Invia il collegamento',
    inCorso: 'Invio in corso…',
    inviato:
      'Se l’indirizzo corrisponde a un account, riceverai a breve un’email con il collegamento. Il collegamento vale {{durata}} e si può usare una sola volta.',
    tornaAccesso: 'Torna all’accesso',
  },
  nuovaPassword: {
    titolo: 'Scegli una nuova password',
    password: 'Nuova password',
    conferma: 'Ripeti la nuova password',
    aiutoPassword: 'Almeno {{min}} caratteri.',
    diverse: 'Le due password non coincidono.',
    salva: 'Salva la nuova password',
    inCorso: 'Salvataggio in corso…',
    completato:
      'Password aggiornata. Per sicurezza abbiamo chiuso tutte le sessioni aperte: accedi con la nuova password.',
    mancaCollegamento:
      'Collegamento incompleto: apri di nuovo il link ricevuto via email o richiedine uno nuovo.',
    nuovaRichiesta: 'Richiedi un nuovo collegamento',
    vaiAccesso: 'Accedi',
  },
  verificaEmail: {
    titolo: 'Conferma dell’indirizzo email',
    inCorso: 'Verifica in corso…',
    completata: 'Indirizzo email confermato. Grazie!',
    // F-406: la conferma non ha aperto la sessione (ruolo con il codice, altro account aperto).
    completataAccedi: 'Indirizzo email confermato. Ora accedi con email e password.',
    vaiAccesso: 'Accedi',
    // F-402 (B-29): link aperto di nuovo dopo la conferma.
    giaConfermata: 'Il tuo indirizzo email era già confermato: accedi con email e password.',
    mancaCollegamento: 'Collegamento incompleto: apri di nuovo il link ricevuto via email.',
    vaiInizio: 'Vai all’inizio',
  },
  // F-129: avviso nella shell per chi non ha ancora confermato l'email.
  emailNonConfermata: {
    testo:
      'Non hai ancora confermato il tuo indirizzo email: apri il collegamento che ti abbiamo inviato.',
    invia: 'Invia di nuovo',
    inCorso: 'Invio in corso…',
    inviata:
      'Ti abbiamo inviato un nuovo collegamento: vale {{durata}}. Controlla anche la posta indesiderata.',
  },
  invito: {
    titolo: 'Invito',
    introduzione: '{{azienda}} ti invita con il ruolo «{{ruolo}}».',
    ruoli: {
      admin: 'Amministratore',
      responsabile_haccp: 'Responsabile HACCP',
      dipendente: 'Dipendente',
      consulente: 'Consulente',
      auditor: 'Auditor',
    },
    serveAccount: 'Per accettare accedi, o crea un account, con l’indirizzo {{email}}.',
    creaAccount: 'Crea l’account',
    accedi: 'Ho già un account: accedi',
    altraEmail: 'L’invito è per {{email}}: esci e accedi con quell’indirizzo per accettarlo.',
    accetta: 'Accetta l’invito',
    nonValido: 'Invito non valido o annullato. Chiedi a chi ti ha invitato di mandarne uno nuovo.',
    scaduto: 'L’invito è scaduto. Chiedi a chi ti ha invitato di mandarne uno nuovo.',
    usato: 'L’invito è già stato accettato.',
  },
  profilo: {
    // F-264: pagina a sezioni.
    sottotitolo: 'Il tuo account, uguale in tutte le aziende in cui lavori.',
    chiSei: 'Il tuo account',
    aziende: 'Le tue aziende',
    indice: {
      titolo: 'Sezioni del profilo',
      nome: 'Nome e cognome',
      accesso: 'Password e accesso',
      aspetto: 'Aspetto',
      notifiche: 'Notifiche',
      accessi: 'I miei accessi',
      dati: 'I tuoi dati',
    },
    nomeCognome: {
      titolo: 'Nome e cognome',
      spiegazione:
        'È lo stesso in tutte le aziende in cui lavori. Il nome nuovo compare anche accanto alle registrazioni che hai già fatto; il cambio resta scritto nel registro delle modifiche.',
      nome: 'Nome',
      cognome: 'Cognome (facoltativo)',
      salva: 'Salva il nome',
      inCorso: 'Salvataggio in corso…',
      salvato: 'Nome salvato.',
    },
    accesso: {
      titolo: 'Password e accesso',
      spiegazione:
        'Accedi con email e password. Se l’azienda lo prevede per il tuo ruolo, all’accesso ti chiediamo anche un codice che ti arriva via email: qui non c’è nulla da attivare.',
      cambia: 'Cambia la password',
      cambiaSpiegazione:
        'Scrivi quella che usi adesso e poi quella nuova. Qui resti collegato; sugli altri dispositivi dovrai accedere di nuovo.',
      attuale: 'Password attuale',
      nuova: 'Nuova password',
      conferma: 'Ripeti la nuova password',
      aiutoNuova: 'Almeno {{min}} caratteri.',
      diverse: 'Le due password non coincidono.',
      salva: 'Cambia la password',
      inCorso: 'Salvataggio in corso…',
      cambiata: 'Password cambiata. Le altre sessioni aperte sono state chiuse.',
      dimenticata: 'Non ricordi quella attuale?',
      dimenticataSpiegazione:
        'Ti mandiamo via email un collegamento che vale una volta sola: da lì scegli la nuova password. Dopo dovrai accedere di nuovo su tutti i dispositivi, anche qui.',
      invia: 'Mandami il collegamento',
      invio: 'Invio in corso…',
      inviata:
        'Email inviata. Apri il collegamento che trovi nel messaggio per scegliere la nuova password.',
    },
    accessi: {
      titolo: 'I miei accessi',
      spiegazione:
        'Gli ultimi accessi al tuo account. Se ne vedi uno che non riconosci, cambia la password e avvisa l’amministratore.',
      azioni: {
        registrazione: 'Account creato',
        login: 'Accesso',
        logout: 'Uscita',
        reset_password: 'Password cambiata',
        due_fattori_attivata: 'Verifica in due passaggi attivata',
        due_fattori_disattivata: 'Verifica in due passaggi disattivata',
        due_fattori_codici_rigenerati: 'Nuovi codici di backup',
        due_fattori_reset: 'Verifica in due passaggi azzerata dal supporto',
        codice_email_inviato: 'Codice di accesso inviato via email',
        codice_email_verificato: 'Codice di accesso via email verificato',
        codice_email_bloccato: 'Verifica con codice bloccata per troppi codici errati',
        codice_email_sbloccato: 'Verifica con codice sbloccata dal supporto',
        login_pin: 'Accesso con il PIN su un dispositivo condiviso',
      },
    },
    datiPersonali: 'I tuoi dati',
    spiegazioneDatiPersonali:
      'Scarica in un file JSON i dati del tuo account, gli accessi e, per ogni azienda, le registrazioni e le firme fatte da te.',
    scaricaDatiPersonali: 'Scarica i miei dati personali',
    titolo: 'Profilo e sicurezza',
    nome: 'Nome',
    email: 'Email',
    serveAccesso: 'Accedi per vedere il tuo profilo.',
    vaiAccesso: 'Accedi',
  },
  preferenzeNotifiche: {
    titolo: 'Notifiche via email e push',
    digestAttivo: 'Ricevi un riepilogo giornaliero (uno solo per tutte le aziende)',
    oraDigest: 'Ora del riepilogo',
    spiegazione:
      'Per ogni evento scegli se ricevere l’email subito e la notifica push (quando l’azienda le prevede) e se includerlo nel riepilogo. Nell’app le notifiche restano sempre visibili.',
    canali: { email: 'Email subito', digest: 'Nel riepilogo', push: 'Notifica push' },
    salva: 'Salva le preferenze',
    salvataggio: 'Salvataggio…',
    salvate: 'Preferenze salvate.',
    disiscrizioneTitolo: 'Riepilogo giornaliero',
    disiscrizioneMancaToken: 'Il collegamento non è completo: aprilo di nuovo dall’email.',
    disiscrizioneInCorso: 'Disattivazione in corso…',
    disiscrizioneFatta:
      'Non riceverai più il riepilogo giornaliero. Puoi riattivarlo dal tuo profilo.',
    vaiProfilo: 'Vai al profilo',
  },
  dispositivo: {
    titolo: 'Chi sei?',
    titoloAbbina: 'Abbina questo dispositivo',
    abbinaIntro:
      'Inserisci il codice mostrato all’Amministratore in Impostazioni › Dispositivi condivisi (sul telefono Menu › Dispositivi condivisi). Il codice vale una sola volta e per poco tempo.',
    codice: 'Codice di abbinamento',
    // Collaudo M-11: errori sul campo del codice.
    codiceObbligatorio: 'Scrivi il codice di abbinamento.',
    codiceIncompleto:
      'Il codice è fatto di 8 caratteri tra lettere e cifre: controlla di averlo scritto tutto.',
    codiceRifiutato: 'Codice sbagliato, già usato o scaduto.',
    abbina: 'Abbina il dispositivo',
    attendere: 'Attendere…',
    chiSei: 'Scegli il tuo nome',
    nessuno:
      'Nessuna persona con un PIN in questa sede: l’Amministratore imposta i PIN dalla pagina Persone.',
    ciao: 'Ciao {{nome}}, inserisci il tuo PIN',
    pin: 'PIN (4–6 cifre)',
    entra: 'Entra',
    nonSonoIo: 'Non sono io',
    titoloGestione: 'Dispositivi condivisi',
    spiegazione:
      'Un tablet condiviso (per esempio in cucina) si abbina a una sede: chi lavora sceglie il proprio nome e digita il PIN, e vede solo quella sede. La sessione si chiude dopo un periodo di inattività.',
    nuovo: 'Nuovo dispositivo',
    // F-270: elenco con barra strumenti e modulo nel pannello.
    perSede: 'Per la sede {{sede}}',
    conteggio_one: '{{count}} dispositivo',
    conteggio_other: '{{count}} dispositivi',
    cerca: 'Cerca dispositivo',
    nessunDispositivo: 'Nessun dispositivo condiviso.',
    nessunoConRicerca: 'Nessun dispositivo con questa ricerca.',
    cambiaRicerca: 'Cambia il testo cercato.',
    sede: 'Sede',
    stato: 'Stato',
    colonnaUltimoAccesso: 'Ultimo accesso',
    aiutoNome: 'Ad esempio «Tablet cucina».',
    nomeObbligatorio: 'Scrivi il nome del dispositivo.',
    revocaBreve: 'Revoca il dispositivo',
    spiegazioneRevoca: 'Chiude le sessioni aperte: per usarlo di nuovo va abbinato.',
    revocatoEsito: '{{nome}} revocato.',
    nome: 'Nome del dispositivo',
    crea: 'Crea e mostra il codice',
    codiceDaDigitare: 'Sul tablet apri la pagina /dispositivo e digita:',
    scade: 'Il codice scade alle {{ora}}.',
    stati: { da_abbinare: 'da abbinare', abbinato: 'abbinato', revocato: 'revocato' },
    ultimoAccesso: 'ultimo accesso il {{data}}',
    revoca: 'Revoca {{nome}}',
    confermaRevoca: 'Revocare {{nome}}? Le sessioni aperte sul dispositivo si chiudono.',
    impostaPin: 'PIN di {{nome}}',
    nuovoPin: 'Nuovo PIN (4–6 cifre)',
    pinDescrizione: 'Serve per entrare dal tablet condiviso della sede.',
    pinIncompleto: 'Il PIN è fatto di 4, 5 o 6 cifre.',
    salvaPin: 'Salva il PIN',
    pinSalvato: 'PIN salvato.',
  },
} as const;
