// Testi UI in italiano: visualizzatore dei file (F-237). Ricomposti in ../it.ts.
export const testiAnteprima = {
  anteprima: {
    apri: 'Apri {{nome}}',
    apriFile: 'Apri',
    pdfGenerato: 'PDF generato',
    // Titoli del visualizzatore per i file generati al momento dall'api.
    nomi: {
      registroAudit: 'Registro delle attività (CSV)',
      tracciabilita: 'Tracciabilità del lotto (CSV)',
      confrontoSedi: 'Confronto tra sedi (CSV)',
      etichetteQr: 'Etichette QR (PDF)',
      etichettaAttrezzatura: 'Etichetta QR dell’attrezzatura (PDF)',
      datiTitolare: 'Dati del titolare (JSON)',
      datiPersonali: 'I miei dati personali (JSON)',
      schedeMaterie: 'Schede delle materie prime (CSV)',
      ricette: 'Ricette (CSV)',
      stampaEtichette: 'Stampa delle etichette (PDF)',
    },
    chiudi: 'Chiudi',
    scarica: 'Scarica',
    scaricamento: 'Preparazione dello scaricamento…',
    caricamento: 'Caricamento dell’anteprima…',
    riduci: 'Riduci',
    ingrandisci: 'Ingrandisci',
    zoom: '{{percento}}%',
    livelloZoom: 'Zoom',
    adattaLarghezza: 'Adatta alla larghezza',
    paginaIntera: 'Pagina intera',
    pagina: 'Pagina {{n}} di {{totale}}',
    paginaPrecedente: 'Pagina precedente',
    paginaSuccessiva: 'Pagina successiva',
    paginaAlt: 'Pagina {{n}} di {{totale}} di {{nome}}',
    immagineAlt: 'Anteprima di {{nome}}',
    dimensione: 'Dimensione: {{dimensione}}',
    nonDisponibile:
      'Anteprima non disponibile per questo tipo di file. Per aprirlo, scaricalo con il pulsante “Scarica”.',
    pdfNonLeggibile:
      'Impossibile mostrare l’anteprima di questo PDF. Per aprirlo, scaricalo con il pulsante “Scarica”.',
    wordNonLeggibile:
      'Impossibile mostrare l’anteprima di questo documento Word. Per aprirlo, scaricalo con il pulsante “Scarica”.',
    wordSemplificato:
      'Anteprima semplificata: impaginazione e stili possono essere diversi dal documento originale.',
    zipNonLeggibile:
      'Archivio compresso: l’elenco dei file non è disponibile. Per aprirlo, scaricalo con il pulsante “Scarica”.',
    contenutoZip_one: 'Archivio compresso con {{count}} file',
    contenutoZip_other: 'Archivio compresso con {{count}} file',
    altreVoci_one: '…e un altro file',
    altreVoci_other: '…e altri {{count}} file',
    troncato:
      'L’anteprima mostra solo i primi {{caratteri}} caratteri: scarica il file per vederlo tutto.',
    nonVerificato:
      'Anteprima non disponibile: il controllo antivirus del file non è ancora concluso. Riprova tra qualche minuto.',
    infetto:
      'File bloccato: l’antivirus ha rilevato un contenuto dannoso. Non si può aprire né scaricare.',
  },
} as const;
