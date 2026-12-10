// Allergeni delle ricette e matrice per banco e ristorazione (F-303, corsia B).
export const testiAllergeni = {
  allergeni: {
    titolo: 'Matrice degli allergeni',
    spiegazione:
      'Per ogni ricetta attiva, gli allergeni (Reg. UE 1169/2011, Allegato II) presenti negli ingredienti, anche attraverso i semilavorati. Dati dichiarati nelle schede delle materie prime: da verificare.',
    filtro: 'Mostra',
    filtri: {
      tutte: 'Tutte le ricette',
      prodotto: 'Solo prodotti',
      semilavorato: 'Solo semilavorati',
    },
    legenda: 'X = contiene · T = può contenere tracce · * = dati incompleti',
    ricetta: 'Ricetta',
    contiene: 'contiene',
    tracce: 'può contenere tracce',
    assente: 'non presente',
    cella: '{{ricetta}}, {{allergene}}: {{stato}}',
    incompleta: '{{nome}} (dati incompleti)',
    nessuna: 'Nessuna ricetta attiva.',
    scaricaPdf: 'Scarica la matrice in PDF',
    schede: 'Completa le schede delle materie prime',
    pannello: {
      titolo: 'Allergeni',
      contiene: 'Contiene: ',
      nessuno: 'Nessun allergene indicato negli ingredienti.',
      tracce: 'Può contenere tracce di: {{elenco}}',
      incompleto:
        'Dati incompleti: allergeni non indicati per {{elenco}}. Completa le schede delle materie prime.',
      ingredienti: 'Ingredienti (allergeni in grassetto):',
      via: 'nel semilavorato {{nome}}',
      nota: 'L’ordine per peso decrescente dell’etichetta si calcola con l’etichetta del prodotto.',
    },
  },
} as const;
