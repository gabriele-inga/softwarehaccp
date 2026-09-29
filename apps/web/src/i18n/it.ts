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
} as const;
