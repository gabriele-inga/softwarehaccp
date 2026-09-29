// Testi dell'interfaccia in italiano (Q-109). Nessun componente contiene testo visibile:
// tutto passa da qui tramite i18next. Mai diciture di certificazione o conformità garantita.
export const it = {
  comune: {
    nomeApp: 'Registri HACCP',
    vaiAlContenuto: 'Vai al contenuto',
    navigazionePrincipale: 'Navigazione principale',
    navigazioneRapida: 'Navigazione rapida',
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
  accesso: {
    titolo: 'Accedi',
    testo: 'La pagina di accesso è in preparazione.',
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
    troppeRichieste: 'Troppi tentativi ravvicinati: attendi qualche istante e riprova.',
    server: 'Si è verificato un errore imprevisto. Riprova tra poco.',
    generico: 'Operazione non riuscita. Riprova.',
  },
} as const;
