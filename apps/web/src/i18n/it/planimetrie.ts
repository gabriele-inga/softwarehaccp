// Testi UI in italiano: planimetrie dei locali con attrezzature e flussi (F-226). Ricomposti in ../it.ts.
export const testiPlanimetrie = {
  planimetrie: {
    titolo: 'Planimetrie e flussi',
    spiegazione:
      'Per ogni locale: la pianta con attrezzature, punti di controllo e note, e le frecce dei percorsi (materie prime, prodotti, rifiuti, sporco e pulito). Compare nella modalità ispezione e nel manuale HACCP.',
    nessunaSede: 'Nessuna sede disponibile.',
    nessunLocale: 'Questa sede non ha ancora locali: aggiungili nelle impostazioni della sede.',
    locale: 'Locale',
    senzaPlanimetria: 'Nessuna planimetria per questo locale.',
    nessunaPlanimetria: 'Nessuna planimetria dei locali.',
    pianta: 'Pianta di {{locale}}',
    piantaInterattiva: 'Pianta di {{locale}}: tocca per posizionare',
    aggiornataIl: 'Aggiornata il {{data}}',
    // Immagine
    immagine: 'Immagine della pianta',
    immagineNota:
      'Facoltativa: senza immagine si disegna su un foglio bianco. Formati PNG, JPEG o WebP.',
    caricaImmagine: 'Carica un’immagine',
    usaPlanimetriaSede: 'Usa la planimetria della sede',
    togliImmagine: 'Togli l’immagine',
    caricamento: 'Caricamento…',
    // Strumenti
    aggiungi: 'Aggiungi alla pianta',
    tipoElemento: 'Cosa aggiungere',
    tipiMarcatore: {
      attrezzatura: 'Attrezzatura',
      punto: 'Punto di controllo',
      nota: 'Nota',
    },
    sceltaAttrezzatura: 'Attrezzatura',
    sceltaPunto: 'Punto di controllo',
    scegli: 'Scegli…',
    testoNota: 'Testo della nota',
    nessunaAttrezzatura: 'Nessuna attrezzatura in questa sede.',
    nessunPunto: 'Nessun punto di controllo in questa sede.',
    posiziona: 'Posiziona sulla pianta',
    toccaPerPosizionare: 'Tocca la pianta nel punto in cui si trova.',
    toccaPerSpostare: 'Tocca la pianta nel nuovo punto per «{{nome}}».',
    annulla: 'Annulla',
    // Flussi
    flusso: 'Freccia di flusso',
    tipoFlusso: 'Tipo di flusso',
    tipiFlusso: {
      materie_prime: 'Materie prime',
      prodotti: 'Prodotti',
      rifiuti: 'Rifiuti',
      sporco: 'Sporco',
      pulito: 'Pulito',
      personale: 'Personale',
      altro: 'Altro',
    },
    etichettaFlusso: 'Descrizione (facoltativa)',
    disegnaFlusso: 'Disegna la freccia',
    toccaPercorso:
      'Tocca la pianta dal punto di partenza all’arrivo, una tappa alla volta ({{numero}} tappe).',
    terminaFlusso: 'Fine della freccia',
    // Elenchi
    elementi: 'Sulla pianta',
    nessunElemento: 'Nessun elemento sulla pianta.',
    voceMarcatore: '{{numero}}. {{nome}}',
    inattivo: 'non più attivo',
    sposta: 'Sposta {{nome}}',
    elimina: 'Togli {{nome}}',
    spostaBreve: 'Sposta',
    eliminaBreve: 'Togli',
    flussi: 'Frecce di flusso',
    nessunFlusso: 'Nessuna freccia.',
    voceFlusso: '{{tipo}}: {{descrizione}}',
    note: 'Note sulla planimetria',
    // Salvataggio
    salva: 'Salva la planimetria',
    salvataggio: 'Salvataggio…',
    salvata: 'Planimetria salvata.',
    modificheNonSalvate: 'Ci sono modifiche non salvate.',
    // Legenda
    legenda: 'Legenda',
    legendaMarcatori:
      'Cerchi numerati: scuri le attrezzature, arancio i punti di controllo, bianchi le note. Le frecce vanno dalla partenza alla punta.',
  },
} as const;
