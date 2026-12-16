// Testi UI in italiano: clienti. Ricomposti in ../it.ts.
export const testiClienti = {
  clienti: {
    titolo_one: 'I miei clienti ({{count}})',
    titolo_other: 'I miei clienti ({{count}})',
    cerca: 'Cerca un cliente',
    nessuno: 'Nessuna azienda in cui sei Consulente.',
    apri: 'Apri {{nome}}',
    // F-270: elenco con la barra strumenti.
    elenco: 'I miei clienti',
    nessunRisultato: 'Nessun cliente con questo nome.',
    cambiaRicerca: 'Cambia il testo cercato.',
    colonne: {
      azienda: 'Azienda',
      sedi: 'Sedi',
      configurazione: 'Configurazione',
      situazione: 'Situazione',
    },
    sedi_one: '{{count}} sede',
    sedi_other: '{{count}} sedi',
    puntiDaConfigurare_one: '{{count}} punto da configurare',
    puntiDaConfigurare_other: '{{count}} punti da configurare',
    daConfigurare: 'da configurare',
    ncAperte_one: '{{count}} non conformità aperta',
    ncAperte_other: '{{count}} non conformità aperte',
    mancati_one: '{{count}} controllo mancato in 7 giorni',
    mancati_other: '{{count}} controlli mancati in 7 giorni',
    scadenze_one: '{{count}} scadenza',
    scadenze_other: '{{count}} scadenze',
    inOrdine: 'tutto in ordine',
    nota: 'La sintesi conta le sedi a cui hai accesso. Gli indicatori indicano lo stato della configurazione, dei controlli, delle non conformità e delle scadenze (documenti, formazione, manutenzioni), non la conformità normativa.',
  },
} as const;
