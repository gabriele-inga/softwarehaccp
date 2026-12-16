// Testi UI in italiano: catalogo delle procedure operative e procedure dell'azienda (F-231).
// Ricomposti in ../it.ts. I modelli sono strutturali, marcati come esempio: mai "a norma".
export const testiProcedure = {
  procedure: {
    titolo: 'Procedure operative',
    conteggio_one: '{{count}} procedura',
    conteggio_other: '{{count}} procedure',
    // F-270: elenco per primo, catalogo e nuova procedura nel pannello laterale.
    nuova: 'Nuova procedura',
    cerca: 'Cerca una procedura',
    colonne: {
      procedura: 'Procedura',
      sede: 'Sede',
      versione: 'Versione',
      stato: 'Stato',
    },
    indietro: 'Torna alle procedure',
    spiegazione:
      'Le procedure descrivono come l’azienda lavora ogni giorno (chi fa cosa, quando e come). Si parte da un modello di esempio e lo si adatta all’attività reale prima di approvarlo.',
    // Elenco dell'azienda
    dellAzienda: 'Procedure dell’azienda',
    nessuna: 'Nessuna procedura, per ora.',
    comeIniziare: 'Parti da un modello del catalogo e adattalo a come lavora l’azienda.',
    sfogliaCatalogo: 'Sfoglia il catalogo',
    cambiaFiltri: 'Prova a cambiare la ricerca o la tipologia.',
    nessunaFiltro: 'Nessuna procedura con questi filtri.',
    filtroTipologia: 'Tipologia di attività',
    tutteTipologie: 'Tutte',
    mostraArchiviate: 'Mostra anche le archiviate',
    aziendale: 'Tutte le sedi',
    stati: { bozza: 'Bozza', approvata: 'Approvata' },
    archiviata: 'Archiviata',
    inVigore: 'In vigore: versione {{numero}} del {{data}}',
    modificheDaApprovare: 'Modifiche da approvare',
    nessunaVersione: 'Mai approvata',
    // Catalogo
    catalogo: 'Catalogo dei modelli',
    catalogoNota:
      'Modelli di esempio ricavati dall’elenco delle procedure delle Linee guida HACCP (§22): contengono solo la struttura e cosa descrivere. Limiti, frequenze, tempi e dosaggi restano da definire con il consulente. Le tipologie sono un’indicazione di partenza.',
    catalogoConteggio_one: '{{count}} modello',
    catalogoConteggio_other: '{{count}} modelli',
    esempio: 'Esempio',
    giaAdottata_one: 'Adottata {{count}} volta',
    giaAdottata_other: 'Adottata {{count}} volte',
    fonte: 'Fonte: {{paragrafi}}',
    adotta: 'Adotta',
    adottaTitolo: 'Adotta «{{titolo}}»',
    perSede: 'Per quale sede',
    adottaConferma: 'Adotta il modello',
    spiegazioneCatalogo: 'Modelli di esempio da cui partire.',
    modelloDiPartenza: 'Modello di partenza',
    senzaModello: 'Senza modello',
    spiegazioneNuova: 'Nasce in bozza: si completa e si approva nella pagina della procedura.',
    creazione: 'Creazione…',
    obbligatorio: 'Campo obbligatorio',
    titoloNuova: 'Titolo della procedura',
    crea: 'Crea',
    // Tipologie (etichette di filtro, non normative)
    tipologie: {
      ristorante: 'Ristorante',
      bar: 'Bar',
      gastronomia: 'Gastronomia',
      laboratorio: 'Laboratorio',
      negozio: 'Negozio',
      produzione: 'Produzione',
    },
    // Sezioni
    sezioni: {
      scopo: 'Scopo',
      campo_applicazione: 'Campo di applicazione',
      responsabilita: 'Responsabilità',
      modalita_operative: 'Modalità operative',
      monitoraggio: 'Monitoraggio e registrazioni',
      azioni_correttive: 'Azioni correttive',
      verifica: 'Verifica',
      documenti_collegati: 'Documenti collegati',
    },
    sezioneVuota: 'Da compilare.',
    // Dettaglio
    sede: 'Sede: {{nome}}',
    daModello: 'Nata dal modello di esempio «{{titolo}}» (catalogo del {{data}}).',
    avvisoEsempio:
      'Testo di partenza di esempio: completa i punti segnati come da definire e adattalo all’attività reale prima di approvarlo.',
    avvisoBozzaInVigore:
      'Ci sono modifiche non ancora approvate: fino all’approvazione resta in vigore la versione {{numero}}.',
    creataDa: 'Creata da',
    // F-270: testo a sinistra, riepilogo a destra, modulo nel pannello laterale.
    testo: 'Testo della procedura',
    versioneInVigore: 'Versione in vigore',
    numeroData: '{{numero}} del {{data}}',
    salvataggio: 'Salvataggio…',
    modifica: 'Modifica',
    salva: 'Salva',
    salvata: 'Procedura salvata.',
    titoloCampo: 'Titolo',
    tipologieCampo: 'Tipologie di attività',
    tipologieAiuto: 'Servono a filtrare le procedure: non indicano obblighi.',
    collegamenti: 'Collegamenti',
    sezioniPiano: 'Sezioni del piano HACCP',
    modelliRegistro: 'Registri',
    puntiControllo: 'Punti di controllo',
    nessunCollegamento: 'Nessuno',
    nessunPunto: 'Nessun punto di controllo nella sede.',
    nessunModello: 'Nessun modello di registro nell’azienda.',
    puntiAziendale: 'I punti di controllo si collegano alle procedure di una sede.',
    // Approvazione
    approva: 'Approva con firma',
    approvaSoloA: 'L’approvazione è riservata a chi ha l’approvazione sul piano HACCP.',
    riepilogoFirma:
      'Procedura: {{titolo}}\nDiventa la versione {{numero}} in vigore. Prima di firmare verifica che il testo descriva l’attività reale.',
    giaInVigore: 'Questo testo è la versione in vigore.',
    // Versioni
    versioni: 'Versioni approvate',
    nessunaVersioneApprovata: 'Nessuna versione approvata.',
    versione: 'Versione {{numero}} — approvata da {{nome}} il {{data}}',
    mostraTesto: 'Mostra il testo',
    // Archiviazione
    archivia: 'Archivia',
    ripristina: 'Ripristina',
    archiviataNota: 'Procedura archiviata: non compare nel manuale né nell’ispezione.',
    // Manuale HACCP (F-174)
    nelManuale: 'Procedure operative in vigore',
    nelManualeNota: 'Procedure approvate della sede e aziendali, richiamate dal manuale.',
    nessunaInVigore: 'Nessuna procedura approvata.',
    apriProcedure: 'Vai alle procedure',
    voceManuale: 'Versione {{numero}} del {{data}}',
  },
  // F-104: pacchetto di partenza per tipologia nell'avvio guidato (proposta, mai un obbligo).
  pacchetti: {
    tipologia: 'Tipo di attività',
    nessuna: 'Nessuna proposta: scelgo io',
    aiutoTipologia:
      'Preseleziona i registri e le procedure tipici delle fasi di lavoro di questo tipo di attività. È una proposta di partenza, da adattare con il tuo consulente: puoi togliere o aggiungere ogni voce.',
    procedureDaAdottare: 'Procedure da adottare in bozza',
    aiutoProcedure:
      'Ogni procedura nasce in bozza dal modello di esempio, senza valori: va completata e approvata con firma dalla pagina Procedure.',
    giaAdottata: 'già adottata',
  },
} as const;
