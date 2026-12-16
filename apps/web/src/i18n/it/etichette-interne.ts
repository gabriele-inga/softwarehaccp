// Etichette interne delle preparazioni (F-103, corsia B).
export const testiEtichetteInterne = {
  etichetteInterne: {
    titolo: 'Etichette interne',
    spiegazione:
      'Etichette per le preparazioni conservate in cucina: nome, lotto interno, data di preparazione, data di massimo consumo, conservazione e allergeni. Durata e conservazione le stabilisce l’azienda per ogni ricetta; se mancano, sull’etichetta resta lo spazio da compilare a mano.',
    // F-270: registro in pagina; stampa, ristampa e impostazioni nel pannello.
    stampaEtichette: 'Stampa etichette',
    primaLaPreparazione: 'Scegli la preparazione: data, conservazione e allergeni arrivano da lì.',
    copieNonValide: 'Da 1 a 100 etichette.',
    impostazioni: 'Impostazioni dell’etichetta',
    spiegazioneImpostazioni: 'Campi da stampare e formati di fogli e rotoli.',
    conteggio_one: '{{count}} stampa',
    conteggio_other: '{{count}} stampe',
    cerca: 'Cerca nel registro delle stampe',
    colonne: {
      quando: 'Stampata il',
      nome: 'Preparazione',
      copie: 'Etichette',
      scadenza: 'Da consumare entro',
      operatore: 'Operatore',
    },
    numeroEtichette_one: '{{count}} etichetta',
    numeroEtichette_other: '{{count}} etichette',
    rigaStampa: '{{quando}} · entro {{scadenza}} · {{operatore}}',
    vuoto: 'Ogni stampa resta in questo registro e si può ristampare.',
    nessunaConRicerca: 'Nessuna stampa con questa ricerca.',
    senzaRisultati: 'Prova con un’altra parola.',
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
      operatore: 'Preparato da: {{nome}}',
      lottiOrigine: 'Lotti di origine: {{elenco}}',
      abbattimento: 'Abbattimento/bonifica: {{dettagli}}',
      abbattimentoFine: 'fine {{data}}',
      abbattimentoCuore: '{{gradi}} °C al cuore',
    },
    // F-144: registrazione di abbattimento o bonifica (F-147) e campi dell'etichetta.
    abbattimento: 'Abbattimento o bonifica',
    nessunAbbattimento: 'Nessuno',
    aiutoAbbattimento:
      'Registrazioni «Abbattimento e bonifica» della sede degli ultimi 30 giorni: sull’etichetta vanno fine, temperatura al cuore ed esito registrati.',
    aiutoNessunAbbattimento:
      'Nessuna registrazione «Abbattimento e bonifica» negli ultimi 30 giorni in questa sede.',
    riferimentoBonifica:
      'Per i prodotti della pesca da consumare crudi, {{fonte}}: {{elenco}}. Tempi e temperature dell’abbattimento li stabilisce l’azienda.',
    trattamenti: {
      congelamento_20: '{{gradi}} °C in ogni parte del prodotto per almeno {{ore}} ore',
      congelamento_35: '{{gradi}} °C in ogni parte del prodotto per almeno {{ore}} ore',
      cottura_60:
        'oppure, se cotto prima del consumo, almeno {{gradi}} °C al centro per {{minuti}} minuto',
    },
    campi: {
      titolo: 'Campi dell’etichetta',
      spiegazione:
        'Scegli cosa stampare sulle etichette interne dell’azienda. Nome, lotto interno, data di preparazione e data di massimo consumo ci sono sempre.',
      voci: {
        conservazione: 'Modalità di conservazione',
        allergeni: 'Allergeni e tracce',
        operatore: 'Chi ha fatto la preparazione',
        lottiOrigine: 'Lotti di origine',
        abbattimento: 'Dati dell’abbattimento o della bonifica',
      },
      salva: 'Salva i campi',
      salvataggio: 'Salvataggio…',
      salvati: 'Campi salvati.',
    },
    registro: 'Etichette stampate',
    nessunaStampa: 'Nessuna etichetta stampata in questa sede.',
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
      spiegazioneStampa: 'Stampa le etichette delle preparazioni.',
      salva: 'Salva',
      salvataggio: 'Salvataggio…',
      salvata: 'Salvata.',
      giorniNonValidi: 'Inserisci un numero intero di giorni da 0 a 3650.',
    },
  },
};
