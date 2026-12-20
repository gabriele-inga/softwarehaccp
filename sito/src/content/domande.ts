/** Qui e nel piè di pagina sono ammesse, solo in forma negativa, le parole sulla conformità. */
export const domande = {
  titolo: 'Domande su veloCCP: costi, tempi e dipendenti',
  voci: [
    {
      id: 'costo',
      domanda: 'Quanto costa veloCCP? Posso provarlo prima?',
      risposta:
        'Da 19 € al mese per una sede. Il piano Pro costa 39 € e comprende 2 sedi, il piano Completo 69 € e ne comprende 5. Gli utenti sono illimitati, i prezzi sono IVA esclusa. Prima puoi provare il piano Pro gratis per 21 giorni, senza carta: chiedilo nel modulo e lo attiviamo noi.',
    },
    {
      id: 'tempo',
      domanda: 'Quanto tempo porta via ogni giorno?',
      risposta:
        'Dipende da quanti controlli prevede il tuo piano. Ognuno si registra dal telefono, nel momento in cui lo fai: a fine turno non c\'è niente da ricopiare. Nella demo vedi quanti passaggi servono.',
    },
    {
      id: 'dipendenti',
      domanda: 'Lo useranno anche i dipendenti?',
      risposta:
        'Chi lavora in cucina apre i controlli di oggi sul telefono e vede le voci del suo ruolo. Alla demo fai partecipare anche uno di loro: è il modo più diretto per capire se funziona da te.',
    },
    {
      id: 'connessione',
      domanda: "In cucina non c'è rete: posso registrare lo stesso?",
      risposta:
        'Sì, i controlli. Restano sul dispositivo e partono da soli quando torna la rete. Su quel dispositivo devi aver già aperto veloCCP con la connessione. Per le foto e per le altre sezioni la rete serve.',
    },
    {
      id: 'fuori-limite',
      domanda: 'Che cosa succede se una temperatura è fuori limite?',
      risposta:
        'La temperatura la misura e la registra una persona. Se il valore supera il limite impostato, veloCCP apre la non conformità e la mette tra quelle da gestire, con data\u00a0e\u00a0ora.',
    },
    {
      id: 'documenti',
      domanda: 'Ho già il manuale e altri documenti: li posso usare?',
      risposta:
        'Sì. Li carichi nella sezione Documenti, divisi per tipo. Di ognuno tieni le versioni e, se serve, la data di scadenza.',
    },
    {
      id: 'consulente',
      domanda: 'Sostituisce il piano HACCP o il consulente?',
      risposta:
        'No. Il piano resta il tuo, e limiti e frequenze dei controlli si definiscono con il consulente. Anche lui può avere un accesso a veloCCP e seguire da lì più aziende.',
    },
    {
      id: 'regola',
      domanda: 'Con veloCCP sono in regola?',
      risposta:
        'Nessun programma può prometterlo. veloCCP supporta il lavoro dell\'azienda e del consulente; non è «certificato HACCP» e non garantisce la conformità normativa. Ti fa vedere che cosa è stato registrato e che cosa manca: il resto dipende da come lavori.',
    },
    {
      id: 'ispezione',
      domanda: "L'ispettore chiede i registri: dove li trovo?",
      risposta:
        "In veloCCP. Scarichi i registri di un periodo in PDF, oppure un pacchetto ZIP con piano, registri e documenti. In alternativa l'amministratore o il responsabile HACCP crea un link in sola lettura per l'ispettore, e sceglie che cosa mostrare e per quanto tempo.",
    },
    {
      id: 'sedi',
      domanda: 'Ho più sedi o più aziende: servono programmi separati?',
      risposta:
        "No. Scegli l'azienda e la sede su cui stai lavorando e cambi quando ti serve. Un documento può valere per una sede o per tutta l'azienda.",
    },
  ],
} as const;
