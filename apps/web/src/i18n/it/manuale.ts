// Testi UI in italiano: manuale HACCP della sede (F-174). Ricomposti in ../it.ts.
// Mai diciture di conformità o certificazione.
export const testiManuale = {
  manuale: {
    titolo: 'Manuale HACCP',
    torna: 'Torna ai documenti',
    spiegazione:
      'Il manuale HACCP della sede: una sola versione in vigore, le precedenti restano consultabili. Ogni nuova versione va approvata con la firma prima di entrare in vigore.',
    nessuno: 'Questa sede non ha ancora un manuale HACCP.',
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
    annulla: 'Annulla',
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
    inBozzaNoNuove:
      'C’è già una versione in attesa di approvazione: approvala o rifiutala prima di caricarne un’altra.',
  },
} as const;
