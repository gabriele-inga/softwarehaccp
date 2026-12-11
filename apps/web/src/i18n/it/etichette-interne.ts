// Etichette interne delle preparazioni (F-103, corsia B).
export const testiEtichetteInterne = {
  etichetteInterne: {
    titolo: 'Etichette interne',
    spiegazione:
      'Etichette per le preparazioni conservate in cucina: nome, lotto interno, data di preparazione, data di massimo consumo, conservazione e allergeni. Durata e conservazione le stabilisce l’azienda per ogni ricetta; se mancano, sull’etichetta resta lo spazio da compilare a mano.',
    preparazione: 'Preparazione',
    scegli: 'Scegli una preparazione',
    nessunaPreparazione: 'Nessuna preparazione registrata in questa sede.',
    voce: '{{lotto}} · {{nome}}',
    copie: 'Numero di etichette',
    scadenza: 'Da consumare entro',
    aiutoScadenza:
      'Calcolata dalla durata della ricetta ({{n}} giorni dalla preparazione). Puoi correggerla o svuotarla per scriverla a mano.',
    aiutoScadenzaVuota:
      'La ricetta non ha una durata interna: inserisci la data o lasciala vuota per scriverla a mano.',
    conservazione: 'Conservazione',
    aiutoConservazione:
      'Ad esempio la temperatura stabilita dall’azienda. Vuota: da scrivere a mano.',
    allergeni: 'Allergeni:',
    nessunAllergene: 'nessuno',
    allergeniIncompleti: 'da verificare (ricetta assente o allergeni delle materie prime mancanti)',
    tracce: 'Può contenere tracce di: {{elenco}}',
    stampa: 'Registra e stampa',
    stampaInCorso: 'Registrazione…',
    ristampa: 'Stampa di nuovo',
    registrate:
      'Registrate {{n}} etichette. Se la finestra di stampa non si è aperta, usa «Stampa di nuovo».',
    anteprima: 'Anteprima dell’etichetta',
    etichetta: {
      lotto: 'Lotto interno: {{lotto}}',
      preparata: 'Preparato il: {{data}}',
      scadenza: 'Da consumare entro: {{data}}',
      conservazione: 'Conservazione: {{testo}}',
      vuoto: '____________',
    },
    registro: 'Etichette stampate',
    nessunaStampa: 'Nessuna etichetta stampata in questa sede.',
    voceRegistro:
      '{{quando}} · {{lotto}} {{nome}} · {{copie}} etichette · entro {{scadenza}} · {{operatore}}',
    aMano: 'a mano',
    durata: {
      titolo: 'Etichetta interna: {{nome}}',
      torna: 'Torna alle ricette',
      spiegazione:
        'Durata e conservazione da stampare sulle etichette interne delle preparazioni di questa ricetta. Le stabilisce l’azienda (ad esempio con il piano HACCP): il programma non propone valori.',
      giorni: 'Durata interna (giorni dalla preparazione)',
      aiutoGiorni: 'Vuoto: la data di massimo consumo si scrive a mano sull’etichetta.',
      conservazione: 'Conservazione',
      aiutoConservazione: 'Ad esempio «In frigorifero» con la temperatura stabilita dall’azienda.',
      salva: 'Salva',
      salvataggio: 'Salvataggio…',
      salvata: 'Salvata.',
      giorniNonValidi: 'Inserisci un numero intero di giorni da 0 a 3650.',
    },
  },
};
