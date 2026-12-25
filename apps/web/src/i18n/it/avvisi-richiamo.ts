// Testi UI in italiano: avviso al consumatore e avviso di revoca di un richiamo (F-249).
// Fonti: docs/ricerche/F-244-richiami.md (modello standard per i richiami del Ministero della
// Salute, nota DGISAN-47556 del 15/12/2016, art. 19 Reg. CE 178/2002). Ricomposti in ../it.ts.
export const testiAvvisiRichiamo = {
  avvisiRichiamo: {
    titolo: {
      richiamo: 'Avviso di richiamo al consumatore',
      revoca: 'Avviso di revoca del richiamo',
    },
    intestazioneStampa: { richiamo: 'RICHIAMO', revoca: 'REVOCA DEL RICHIAMO' },
    spiegazione:
      'Il documento segue i campi del «Modello standard per i richiami» del Ministero della Salute. Il programma lo prepara e lo stampa: non lo pubblica e non lo invia a nessuno.',
    indietro: 'Torna al richiamo',
    titoloGruppo: 'Avvisi da preparare',
    apri: { richiamo: 'Prepara l’avviso al consumatore', revoca: 'Prepara l’avviso di revoca' },
    nonPrevisto:
      'L’avviso al consumatore si prepara solo per i richiami al consumatore, non per simulazioni e ritiri.',
    soloLettura:
      'Puoi leggere l’avviso; per modificarlo o stamparlo serve l’approvazione sui richiami.',
    tipoNonValido: 'Tipo di avviso non valido.',
    promemoria: {
      titolo: 'Promemoria',
      spiegazione:
        'Segna i passi man mano che li fai. Il programma non conta le ore: i tempi di pubblicazione sono dell’autorità sanitaria.',
      autorita: 'Ho informato subito l’autorità sanitaria competente (Reg. CE 178/2002, art. 19).',
      asl: 'Ho trasmesso il modello compilato alla ASL competente per territorio, che lo valuta e lo fa pubblicare sul portale del Ministero della Salute.',
      clienti:
        'Ho informato i clienti a cui è arrivato il prodotto (elenco nel registro del richiamo).',
    },
    revocaSpiegazione:
      'Con un’analisi di revisione favorevole si può pubblicare un avviso di revoca del richiamo, con la stessa procedura: modello compilato alla ASL competente per territorio.',
    campi: {
      data: 'Data',
      marchio: 'Marchio del prodotto',
      denominazione: 'Denominazione di vendita',
      operatore:
        'Nome o ragione sociale dell’operatore del settore alimentare (OSA) a nome del quale il prodotto è commercializzato',
      lotto: 'Lotto di produzione',
      marchioIdentificazione: 'Marchio di identificazione dello stabilimento/del produttore',
      produttore: 'Nome del produttore',
      sedeStabilimento: 'Sede dello stabilimento',
      scadenza: 'Data di scadenza o termine minimo di conservazione',
      pesoVolume: 'Descrizione peso/volume unità di vendita',
      motivo: 'Motivo del richiamo',
      avvertenze: 'Avvertenze',
      foto: 'Foto del prodotto',
    },
    aiuto: {
      marchioIdentificazione: 'Facoltativo: solo se applicabile.',
      motivo:
        'Descrivi con precisione il pericolo (per esempio il microrganismo, l’allergene o il corpo estraneo).',
      motivoRevoca: 'Spiega perché il richiamo viene revocato.',
      avvertenze:
        'Istruzioni al consumatore su cosa fare del prodotto acquistato e contatti dell’assistenza clienti (numero verde, email).',
      foto: 'Almeno una foto del prodotto come si presenta al consumatore al momento dell’acquisto; la seconda è facoltativa.',
    },
    facoltativo: 'facoltativo',
    motivoGenerico:
      'Il motivo sembra generico. La nota del Ministero chiede una descrizione precisa del pericolo: «prodotto non conforme» non basta.',
    proposta:
      'Alcuni campi sono già compilati con i dati del registro (lotto, prodotto, scadenza, azienda, sede): controllali.',
    fotoUno: 'Immagine uno',
    fotoDue: 'Immagine due (facoltativa)',
    aggiungiFoto: 'Aggiungi foto',
    sostituisciFoto: 'Sostituisci',
    togliFoto: 'Togli',
    caricamentoFoto: 'Caricamento…',
    canali: {
      titolo: 'Canali di diffusione',
      spiegazione:
        'Il livello di rischio lo valuti tu. Indicazioni della nota del Ministero del 15/12/2016: distributori e dettaglianti espongono i cartelli nei punti vendita; tossicità acuta: anche stampa, agenzie, radio e TV secondo la diffusione, più almeno sito o social; tossicità cronica: cartelli più almeno sito o social; rischio non noto: almeno i cartelli; senza sito né social basta il comunicato sul portale del Ministero.',
      cartellonistica: 'Cartelli nei punti vendita',
      sito: 'Sito dell’azienda',
      social: 'Pagine social dell’azienda',
      media: 'Stampa, agenzie, radio e TV',
      portaleMinistero: 'Portale del Ministero della Salute (tramite la ASL)',
    },
    mancano: 'Per stampare mancano: {{campi}}.',
    salva: 'Salva',
    salvato: 'Avviso salvato.',
    // F-270: anteprima del foglio di fianco al modulo.
    anteprima: 'Anteprima del foglio',
    azioni: 'Salvataggio e stampa',
    stampa: 'Stampa o salva in PDF',
    stampe_one: 'Stampato {{count}} volta, l’ultima il {{data}}.',
    stampe_other: 'Stampato {{count}} volte, l’ultima il {{data}}.',
    aggiornato: 'Ultima modifica il {{data}} da {{nome}}.',
    piePagina:
      'Documento preparato con il programma dell’azienda sul modello standard per i richiami del Ministero della Salute.',
  },
};
