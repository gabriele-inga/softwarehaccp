// Testi della finestra della guida (F-276, corsia A). I contenuti stanno in `guida/<area>.ts`.
export const testiGuida = {
  guida: {
    titolo: 'Guida',
    cerca: 'Cerca nella guida',
    segnaposto: 'Ad esempio: lotto, etichetta, PIN',
    indice: 'Argomenti della guida',
    inizio: 'Da dove vuoi cominciare?',
    tutti: 'Tutti gli argomenti',
    risultati_one: '{{count}} risultato',
    risultati_other: '{{count}} risultati',
    nessunRisultato: 'Nessun argomento con queste parole.',
    nessunRisultatoAiuto: 'Prova con una parola sola, ad esempio il nome della pagina.',
    daSapere: 'Da sapere',
    apri: 'Apri {{pagina}}',
    nonVisibile:
      'Con il tuo ruolo o con il piano dell’azienda questa parte non si apre. Se ti serve, chiedi all’amministratore.',
    nonVisibileBreve: 'non disponibile per te',
    precedente: 'Precedente: {{titolo}}',
    successivo: 'Successivo: {{titolo}}',
    altriArgomenti: 'Altri argomenti',
    nota: 'La guida spiega come usare il programma. Limiti, frequenze e scelte sull’autocontrollo li decide l’azienda con il proprio consulente.',
  },
} as const;
