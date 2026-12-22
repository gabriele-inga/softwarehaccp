// Testi UI in italiano: registro di simulazioni, ritiri e richiami (F-244). Ricomposti in ../it.ts.
export const testiRichiami = {
  richiami: {
    titolo: 'Registro dei richiami',
    spiegazione:
      'Simulazioni di richiamo, ritiri dal mercato e richiami al consumatore della sede, con l’elenco dei lotti e dei clienti coinvolti salvato all’apertura.',
    nessuno: 'Nessuna simulazione, ritiro o richiamo registrato.',
    comeAprire:
      'Si apre dalla tracciabilità fino ai clienti: cerca il lotto e usa «Apri nel registro».',
    vaiTracciabilita: 'Cerca il lotto',
    // F-405: pulsante nella testata del registro.
    nuovo: 'Nuovo richiamo',
    spiegazioneNuovo: 'Cerca il lotto coinvolto, poi scegli simulazione, ritiro o richiamo.',
    tipi: {
      simulazione: 'Simulazione di richiamo',
      ritiro: 'Ritiro dal mercato (clienti)',
      richiamo: 'Richiamo al consumatore',
    },
    aiutoTipi: {
      simulazione:
        'Prova della procedura: nessun lotto viene bloccato. Il cronometro parte ora e si ferma alla chiusura.',
      ritiro: 'Blocca subito tutti i lotti coinvolti (ricevuti e prodotti).',
      richiamo:
        'Blocca i lotti ricevuti coinvolti e porta i lotti prodotti allo stato «Richiamato».',
    },
    aperto: 'Aperto',
    chiuso: 'Chiuso',
    voce: '{{tipo}} · lotto {{codice}}',
    dettaglioVoce: 'Aperto il {{data}} da {{nome}}',
    durata: 'Durata {{durata}}',
    lottiBloccati_one: '{{count}} lotto bloccato',
    lottiBloccati_other: '{{count}} lotti bloccati',
    // Apertura (dalla pagina della tracciabilità)
    apri: 'Apri nel registro',
    aiutoApri:
      'Registra una simulazione, un ritiro o un richiamo partendo da questo lotto: l’elenco dei lotti e dei clienti coinvolti viene salvato nel registro.',
    tipo: 'Tipo',
    motivo: 'Motivo',
    bottoneApri: 'Apri',
    conferma: 'Aprire «{{tipo}}»? I lotti coinvolti verranno bloccati.',
    // F-270: modulo nel pannello laterale, elenco con barra strumenti.
    confermoApertura: 'Confermo: blocca i lotti coinvolti',
    aperturaInCorso: 'Apertura…',
    erroreMotivo: 'Scrivi il motivo.',
    conteggio_one: '{{count}} voce',
    conteggio_other: '{{count}} voci',
    cerca: 'Cerca lotto, motivo o persona',
    filtroTipo: 'Tipo',
    tuttiTipi: 'Tutti',
    colonne: {
      tipo: 'Tipo e lotto',
      motivo: 'Motivo',
      apertoIl: 'Aperto il',
      durata: 'Durata',
      bloccati: 'Lotti bloccati',
      stato: 'Stato',
    },
    lottoRiga: 'lotto {{codice}}',
    apriDi: '{{tipo}} · lotto {{codice}}, aperto il {{data}}',
    nessunoConFiltri: 'Nessuna voce con questi filtri.',
    senzaRisultati: 'Prova con un’altra parola o togli i filtri.',
    // Dettaglio
    indietro: 'Registro dei richiami',
    apertoIl: 'Aperto il {{data}} da {{nome}}',
    chiusoIl: 'Chiuso il {{data}} da {{nome}}',
    motivoValore: 'Motivo: {{motivo}}',
    esitoValore: 'Esito: {{esito}}',
    cronometro: 'Tempo trascorso: {{durata}}',
    alberoSalvato: 'Lotti e clienti al momento dell’apertura.',
    chiudi: 'Chiudi',
    aiutoChiudi:
      'Scrivi l’esito (clienti avvisati, quantità recuperate, azioni fatte). Per una simulazione la chiusura ferma il cronometro.',
    esito: 'Esito',
    bottoneChiudi: 'Chiudi con questo esito',
    chiusoOk: 'Chiuso.',
    stampa: 'Stampa',
    spiegazioneStampa: 'Il report con il riquadro delle firme, su carta o in PDF.',
  },
};
