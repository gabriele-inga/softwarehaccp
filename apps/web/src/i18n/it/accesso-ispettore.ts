// Testi UI in italiano: link in sola lettura per l'organo di controllo (F-172). Ricomposti in
// ../it.ts. Mai diciture di conformità, certificazione o garanzia.
export const testiAccessoIspettore = {
  accessoIspettore: {
    // Lato azienda (modalità ispezione).
    titolo: 'Link per l’organo di controllo (QR)',
    spiegazione:
      'Genera un link da mostrare con un QR a chi esegue il controllo (per esempio NAS o ASL): si apre senza account, in sola lettura, solo con le sezioni che scegli qui. Un link per volta per sede: generarne uno nuovo annulla il precedente.',
    caricamento: 'Caricamento…',
    nessunLink: 'Nessun link attivo per questa sede.',
    attivo: 'Link attivo fino al {{data}}',
    scaduto: 'Link scaduto il {{data}}',
    sezioniIncluse: 'Sezioni incluse: {{elenco}}',
    periodo: 'Registri dal {{dal}} al {{al}}',
    pacchettoStato: 'Pacchetto PDF: {{stato}}',
    revoca: 'Revoca il link',
    revocaInCorso: 'Revoca in corso…',
    revocato: 'Link revocato: non si apre più.',
    sceltaSezioni: 'Sezioni da mostrare',
    sceltaSezioniAiuto:
      'Includi solo ciò che serve. Le sezioni segnate contengono dati personali (titolare, nomi degli addetti).',
    datiPersonali: 'dati personali',
    durata: 'Validità del link',
    durate: {
      '2': '2 ore',
      '8': '8 ore',
      '24': '1 giorno',
      '72': '3 giorni',
      '168': '7 giorni',
    },
    periodoAiuto: 'Il periodo dei registri è quello indicato sopra.',
    genera: 'Genera link e QR',
    rigenera: 'Genera un nuovo link (annulla quello attivo)',
    generazione: 'Generazione in corso…',
    generato:
      'Link generato. Mostra il QR o copia il link: per sicurezza si vede solo ora, non sarà possibile rivederlo.',
    qr: 'QR del link per l’organo di controllo',
    link: 'Link',
    copia: 'Copia il link',
    copiato: 'Link copiato.',
    sezioni: {
      anagrafica: 'Impresa, titolare e SCIA',
      manuale: 'Manuale HACCP',
      piano: 'Piano HACCP in vigore',
      registri: 'Registri del periodo',
      nc: 'Non conformità',
      pulizie: 'Pulizie e sanificazioni del periodo (con chi e quando)',
      analisi: 'Analisi di laboratorio del periodo (con i referti)',
      documenti: 'Documenti validi (con i file)',
      attestati: 'Attestati di formazione',
      ddt: 'DDT del periodo',
      pacchetto: 'Pacchetto PDF da scaricare',
    },
    statiPacchetto: {
      in_coda: 'in preparazione',
      in_corso: 'in preparazione',
      completato: 'pronto',
      errore: 'non riuscito',
      scaduto: 'non più disponibile',
    },
    // Lato ispettore (pagina pubblica).
    pubblica: {
      titolo: 'Consultazione in sola lettura',
      nota: 'Vista in sola lettura messa a disposizione dall’azienda, con le sole sezioni che ha scelto di mostrare. Non è possibile modificare nulla.',
      intestazione: '{{azienda}} · {{sede}}',
      validoFino: 'Link valido fino al {{data}}',
      periodo: 'Registri dal {{dal}} al {{al}}',
      caricamento: 'Caricamento…',
      nonValido: 'Link non valido, scaduto o revocato. Chiedi all’azienda di generarne uno nuovo.',
      senzaToken: 'Il link è incompleto: aprilo di nuovo dal QR mostrato dall’azienda.',
      pacchetto: 'Pacchetto PDF per l’ispezione',
      scaricaPacchetto: 'Apri il pacchetto (ZIP)',
      pacchettoInPreparazione:
        'Il pacchetto è in preparazione: aggiorna la pagina tra qualche minuto.',
      pacchettoNonDisponibile: 'Il pacchetto non è disponibile.',
      aggiorna: 'Aggiorna',
    },
  },
} as const;
