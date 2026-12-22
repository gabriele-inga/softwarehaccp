// F-279: «Importa» ed «Esporta» delle anagrafiche (pulsanti e pannello comuni a tutte le tabelle).
export const testiCsv = {
  csv: {
    importa: 'Importa',
    spiegazioneImporta: 'Carica un file CSV: prima il controllo, poi la conferma.',
    esporta: 'Esporta',
    spiegazioneEsporta: 'L’elenco in un file CSV per Excel, da correggere e ricaricare.',
    file: 'File CSV',
    limiti: 'Al massimo {{righe}} righe. Separatore punto e virgola o virgola.',
    sovrascrivi: 'Aggiorna anche le voci già presenti',
    spiegazioneSovrascrivi:
      'Senza questa scelta le voci già presenti si saltano. Un import non cancella mai nulla.',
    colonne: 'Colonne del file',
    modello: 'Scarica il modello vuoto',
    anteprima: 'Controlla il file',
    inCorso: 'Controllo in corso…',
    conferma: 'Importa',
    righe: 'Righe del file',
    riga: 'Riga {{riga}}',
    nuova: 'nuova',
    esistenteAggiornata: 'già presente: sarà aggiornata',
    esistenteSaltata: 'già presente: sarà saltata',
    erroriFile: 'Il file non si può importare:',
    nonLeggibile: 'Il file non si riesce a leggere. Salvalo come CSV e riprova.',
    // F-405: un .xlsx (anche rinominato .csv) non è un CSV.
    fileExcel:
      'È un file Excel, non un CSV: in Excel scegli «Salva con nome» → «CSV UTF-8 (delimitato da virgole)» e carica quel file.',
    conErrori: 'Correggi le righe con errori e ricarica il file: non viene importato nulla.',
    vuoto: 'Il file non ha righe da importare.',
    pronto: 'Nessun errore: {{nuove}} nuove, {{aggiornate}} da aggiornare, {{saltate}} da saltare.',
    fatto: 'Import completato: {{create}} nuove, {{aggiornate}} aggiornate, {{saltate}} saltate.',
  },
} as const;
