// Testi UI in italiano: pagine a elenco con barra strumenti e pannello laterale (F-270).
// Ricomposti in ../it.ts. Solo i testi comuni a tutte le pagine: quelli di una pagina stanno nel
// suo modulo.
export const testiBarraStrumenti = {
  barraStrumenti: {
    strumenti: 'Strumenti dell’elenco',
    filtri: 'Filtri',
    filtriAttivi_one: 'Filtri, {{count}} attivo',
    filtriAttivi_other: 'Filtri, {{count}} attivi',
    spiegazioneFiltri: 'Scegli che cosa mostrare nell’elenco.',
    togliFiltri: 'Togli i filtri',
    altreAzioni: 'Altre azioni',
    altreAzioniDi: 'Altre azioni per {{nome}}',
    aiuto: 'Aiuto',
    aiutoSu: 'Aiuto: {{argomento}}',
    spiegazioneAiuto: 'Come si usa e come si leggono i numeri.',
    azioni: 'Azioni',
    nonIndicato: 'non indicato',
    pannello: {
      chiudi: 'Chiudi',
      annulla: 'Annulla',
      conferma: 'Chiudere senza salvare?',
      spiegazione: 'I dati inseriti in questo modulo andranno persi.',
      resta: 'Continua a compilare',
      esci: 'Chiudi senza salvare',
    },
    // F-401 (collaudo B-16): «Indietro», un collegamento o la ricarica a metà di un modulo.
    uscitaPagina: {
      conferma: 'Uscire senza salvare?',
      spiegazione:
        'Quello che hai scritto in questo modulo non è ancora stato salvato e andrà perso.',
      resta: 'Continua a compilare',
      esci: 'Esci senza salvare',
    },
  },
} as const;
