// Import/export CSV di schede delle materie prime e ricette (F-312, corsia B).
export const testiCsvRicette = {
  csvRicette: {
    titolo: 'Importa o esporta in CSV',
    esportaMaterie: 'Scarica le schede in CSV',
    esportaRicette: 'Scarica le ricette in CSV',
    spiegazioneMaterie:
      'Una riga per materia prima: nome, allergeni e tracce con i codici (es. glutine,latte; «nessuno» se non ce ne sono; vuoto se non indicato), nutrienti per 100 g/ml, costo e unità. Le colonne assenti non cambiano i dati già salvati.',
    spiegazioneRicette:
      'Una riga per ingrediente: ricetta, tipo (prodotto o semilavorato), resa, ingrediente (materia prima o ricetta per nome), quantità e unità (g, kg, ml, l, pz).',
    file: 'File CSV',
    sovrascrivi: 'Aggiorna anche quelle già presenti con lo stesso nome',
    anteprima: 'Controlla il file',
    conferma: 'Importa',
    inCorso: 'Controllo in corso…',
    nuova: 'nuova',
    esistente: 'già presente',
    esistenteSaltata: 'già presente: sarà saltata',
    riga: 'Riga {{riga}}',
    erroriFile: 'Il file non si può importare:',
    conErrori: 'Correggi le righe con errori e ricarica il file: non viene importato nulla.',
    pronto: 'Nessun errore: {{n}} righe pronte da importare.',
    fatto: 'Import completato: {{create}} nuove, {{aggiornate}} aggiornate, {{saltate}} saltate.',
    vuoto: 'Scegli un file CSV.',
  },
} as const;
