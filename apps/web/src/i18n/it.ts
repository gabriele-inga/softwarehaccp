// Testi dell'interfaccia in italiano (Q-109). Nessun componente contiene testo visibile:
// tutto passa da qui tramite i18next. Mai diciture di certificazione o conformità garantita.
export const it = {
  comune: {
    nomeApp: 'Registri HACCP',
    vaiAlContenuto: 'Vai al contenuto',
    navigazionePrincipale: 'Navigazione principale',
    navigazioneRapida: 'Navigazione rapida',
    durataOre_one: '{{count}} ora',
    durataOre_other: '{{count}} ore',
  },
  nav: {
    inizio: 'Inizio',
    registri: 'Registri',
    nonConformita: 'Non conformità',
    documenti: 'Documenti',
    altro: 'Altro',
  },
  demo: {
    titolo: 'Benvenuto',
    introduzione:
      'Questa è la struttura dell’applicazione: le sezioni si attiveranno man mano che vengono realizzate.',
    oggi: 'Oggi è {{data}}',
    titoloStati: 'Come leggere gli stati',
    statoOk: 'Eseguito',
    statoAttenzione: 'Da fare a breve',
    statoCritico: 'Mancato o fuori limite',
    titoloAzioni: 'Pulsanti',
    azionePrimaria: 'Azione principale',
    azioneSecondaria: 'Azione secondaria',
    nota: 'Gli indicatori mostrano lo stato dei controlli configurati, non attestano la conformità normativa.',
  },
  inPreparazione: {
    testo: 'Questa sezione è in preparazione.',
    tornaInizio: 'Torna all’inizio',
  },
  nonTrovata: {
    titolo: 'Pagina non trovata',
    testo: 'L’indirizzo richiesto non esiste o non è più disponibile.',
  },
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
    // F-011: seconda fase del login.
    titoloCodice: 'Verifica in due passaggi',
    introduzioneCodice: 'Apri l’app di autenticazione sul telefono e inserisci il codice mostrato.',
    codice: 'Codice',
    aiutoCodice: 'Il codice di 6 cifre dell’app oppure uno dei codici di backup.',
    verifica: 'Verifica',
  },
  // F-011: attivazione e gestione della verifica in due passaggi.
  dueFattori: {
    titolo: 'Verifica in due passaggi',
    obbligatoria:
      'Con il ruolo di Amministratore o Consulente la verifica in due passaggi è obbligatoria: attivala per continuare.',
    introduzione:
      'Oltre alla password, all’accesso ti chiederemo un codice generato da un’app di autenticazione sul telefono (ad esempio Google Authenticator, Microsoft Authenticator o FreeOTP).',
    inizia: 'Attiva',
    avvioInCorso: 'Preparazione…',
    passo1: '1. Inquadra il codice QR con l’app di autenticazione.',
    qr: 'Codice QR da inquadrare con l’app di autenticazione',
    manuale: 'Se non puoi inquadrarlo, inserisci nell’app questa chiave:',
    passo2: '2. Inserisci il codice di 6 cifre mostrato dall’app.',
    codice: 'Codice dell’app',
    conferma: 'Conferma',
    confermaInCorso: 'Verifica in corso…',
    attivata: 'Verifica in due passaggi attivata.',
    codiciBackup:
      'Conserva questi codici di backup in un posto sicuro: ognuno vale una sola volta e ti permette di accedere se non hai il telefono. Non verranno mostrati di nuovo.',
    continua: 'Ho salvato i codici, continua',
    attiva: 'La verifica in due passaggi è attiva sul tuo account.',
    backupRimasti: 'Codici di backup ancora disponibili: {{n}}.',
    disattivaTitolo: 'Disattiva',
    disattivaTesto: 'Per disattivarla inserisci un codice dell’app o un codice di backup.',
    codiceDisattiva: 'Codice',
    disattiva: 'Disattiva la verifica in due passaggi',
    disattivaInCorso: 'Disattivazione…',
    disattivata: 'Verifica in due passaggi disattivata.',
    serveAccesso: 'Accedi per gestire la verifica in due passaggi.',
    vaiAccesso: 'Accedi',
  },
  registrazione: {
    titolo: 'Crea un account',
    introduzione: 'Dopo la registrazione riceverai un’email per confermare l’indirizzo.',
    nome: 'Nome',
    cognome: 'Cognome (facoltativo)',
    email: 'Email',
    password: 'Password',
    aiutoPassword: 'Almeno {{min}} caratteri.',
    crea: 'Crea account',
    inCorso: 'Creazione in corso…',
    haiGiaAccount: 'Hai già un account?',
    vaiAccesso: 'Accedi',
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
  // Messaggi degli errori dell'API (mappaErrore in api/errori.ts).
  errori: {
    rete: 'Connessione assente o server non raggiungibile. Controlla la rete e riprova.',
    nonAutenticato: 'La sessione è scaduta: accedi di nuovo.',
    credenziali: 'Email o password non corretti.',
    permessoNegato: 'Non hai il permesso per questa operazione.',
    tenantSospeso: 'L’account dell’azienda è sospeso: i dati sono consultabili in sola lettura.',
    nonTrovato: 'Elemento non trovato: potrebbe essere stato eliminato o non essere accessibile.',
    validazione: 'Alcuni dati non sono validi: controlla i campi evidenziati.',
    regola: 'L’operazione non è consentita nello stato attuale.',
    conflitto: 'I dati sono stati modificati nel frattempo: ricarica e riprova.',
    emailGiaRegistrata: 'Esiste già un account con questa email.',
    codiceNonValido: 'Codice non valido o già usato. Controlla l’ora del telefono e riprova.',
    sfidaNonValida: 'La verifica è scaduta o ci sono stati troppi tentativi: accedi di nuovo.',
    dueFattoriDaAttivare: 'Attiva la verifica in due passaggi per continuare.',
    collegamentoNonValido:
      'Il collegamento non è valido, è scaduto o è già stato usato. Richiedine uno nuovo.',
    troppeRichieste: 'Troppi tentativi ravvicinati: attendi qualche istante e riprova.',
    server: 'Si è verificato un errore imprevisto. Riprova tra poco.',
    generico: 'Operazione non riuscita. Riprova.',
  },
} as const;
