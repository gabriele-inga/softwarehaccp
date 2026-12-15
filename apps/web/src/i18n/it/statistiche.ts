// Testi UI in italiano: statistiche della sede (F-208). Ricomposti in ../it.ts.
export const testiStatistiche = {
  statistiche: {
    titolo: 'Statistiche',
    spiegazione:
      'Riepiloghi della sede sul periodo scelto, da scaricare in CSV o stampare. I valori in euro vengono dai costi d’acquisto dei lotti e si vedono solo con l’accesso all’anagrafica.',
    tipo: 'Statistica',
    tipi: {
      produzione: 'Produzione per prodotto',
      consumi: 'Consumi di materie prime',
      fornitori: 'Fornitori',
      clienti: 'Clienti',
      scadenze: 'Scadenze con giacenza',
      richiami: 'Richiami, ritiri e simulazioni',
      costi: 'Costi dei lotti prodotti',
    },
    periodo: 'Periodo',
    periodi: {
      oggi: 'Oggi',
      settimana: 'Ultimi 7 giorni',
      trentaGiorni: 'Ultimi 30 giorni',
      mese: 'Questo mese',
      meseScorso: 'Mese scorso',
      anno: 'Quest’anno',
    },
    dal: 'Dal',
    al: 'Al',
    periodoNonValido:
      'Scegli un periodo valido (al massimo un anno, con la data finale dopo quella iniziale).',
    nessunaRiga: 'Nessun dato nel periodo.',
    totale: 'Totale',
    valoriIncompleti:
      'Alcuni lotti non hanno il costo d’acquisto o la quantità: i valori in euro sono parziali.',
    scaricaCsv: 'Scarica CSV',
    stampa: 'Stampa',
    // F-270: statistica, date e azioni nella barra strumenti, periodi rapidi accanto al titolo.
    spiegazioneCsv: 'La statistica che vedi, per il foglio di calcolo.',
    spiegazioneStampa: 'La sola tabella, su carta o in PDF.',
    altroPeriodo: 'Prova con un altro periodo.',
    intestazioneStampa: '{{titolo}} · {{sede}} · dal {{dal}} al {{al}}',
  },
};
