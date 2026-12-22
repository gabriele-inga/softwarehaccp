// Testi UI in italiano: manuale HACCP della sede (F-174). Ricomposti in ../it.ts.
// Mai diciture di conformità o certificazione.
export const testiManuale = {
  manuale: {
    titolo: 'Manuale HACCP',

    spiegazione:
      'Il manuale HACCP della sede: una sola versione in vigore, le precedenti restano consultabili. Ogni nuova versione va approvata con la firma prima di entrare in vigore.',
    nessuno: 'Questa sede non ha ancora un manuale HACCP.',
    // F-270: pannelli «carica», «scrivi» e «compila» e suggerimenti della barra strumenti.
    comeIniziare:
      'Carica il manuale che hai già, scrivilo con l’editor oppure compila un modello. Ogni versione va approvata con la firma prima di entrare in vigore.',
    approvazioneDopo: 'La nuova versione va approvata con la firma prima di entrare in vigore.',
    modelloObbligatorio: 'Scegli un modello',
    scriviBreve: 'Con l’editor a blocchi, anche partendo da un modello.',
    compilaBreve: 'Riempi i campi di un modello: il PDF diventa una nuova versione.',
    ricompilaBreve: 'Riapre il modello usato l’ultima volta con i valori già scritti.',
    nessunoLettura: 'Nessun manuale HACCP disponibile per questa sede.',
    scegliSede: 'Scegli una sede per vedere il suo manuale.',
    inVigore: 'Versione in vigore',
    corrente: 'In vigore',
    nessunaInVigore: 'Nessuna versione ancora approvata.',
    versione: 'Versione {{n}}',
    approvataIl: 'approvata da {{nome}} il {{data}}',
    caricataIl: 'caricata da {{nome}} il {{data}}',
    inAttesa: 'In attesa di approvazione',
    rifiutata: 'Rifiutata',
    motivo: 'Motivo: {{nota}}',
    archiviato:
      'Il manuale collegato a questa sede è archiviato: caricane o compilane uno nuovo (il precedente resta nell’archivio).',
    versioni: 'Tutte le versioni',
    apriArchivio: 'Apri nell’archivio documenti',
    carica: 'Carica il manuale (PDF o Word)',
    caricaNuova: 'Carica una nuova versione (PDF o Word)',
    titoloManuale: 'Titolo',
    file: 'File del manuale',
    note: 'Note (facoltative)',
    salva: 'Carica',
    salvataggio: 'Caricamento…',

    fileObbligatorio: 'Scegli il file del manuale',
    salvatoBozza: 'Versione caricata: è in attesa di approvazione.',
    salvato: 'Versione caricata e in vigore.',
    compila: 'Compila da un modello',
    compilaSpiegazione:
      'Scegli un modello: quelli della piattaforma sono solo esempi di struttura, da completare a cura dell’azienda. Il PDF generato diventa una nuova versione del manuale.',
    modello: 'Modello',
    scegli: 'Scegli…',
    piattaforma: 'piattaforma',
    azienda: 'azienda',
    apriCompilazione: 'Compila',
    preparazione: 'Preparazione…',
    ricompila: 'Ricompila dai valori precedenti',
    scrivi: 'Scrivi il manuale nel software',
    scriviSpiegazione:
      'Scrivi o modifica il manuale con l’editor a blocchi: salvando diventa una nuova versione con il file Word, da approvare con la firma. Se il manuale non ha ancora un testo puoi partire da un modello, che è solo un esempio di struttura da completare a cura dell’azienda.',
    modelloPartenza: 'Parti da un modello (solo se il manuale non ha ancora un testo)',
    nessunModello: 'Nessun modello: pagina vuota',
    apriEditor: 'Apri l’editor',
    inBozzaNoNuove:
      'C’è già una versione in attesa di approvazione: approvala o rifiutala prima di caricarne un’altra.',
    // F-403 (B-23): per chi non può approvare (es. il consulente).
    inBozzaNoNuoveAltri:
      'C’è già una versione in attesa di approvazione. Prima di caricarne un’altra deve essere approvata o rifiutata da chi in azienda approva il manuale (di solito il responsabile HACCP o il titolare).',
  },
} as const;
