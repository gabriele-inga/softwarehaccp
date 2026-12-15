// Testi UI in italiano: ricerca globale (F-246, Ctrl+K). Ricomposti in ../it.ts.
export const testiRicerca = {
  ricerca: {
    apri: 'Cerca in tutta l’app',
    apriConScorciatoia: 'Cerca in tutta l’app (Ctrl+K)',
    scorciatoia: 'Ctrl K',
    titolo: 'Ricerca globale',
    campo:
      'Cerca lotti, prodotti, materie prime, fornitori, documenti, non conformità, punti di controllo, persone e pagine',
    segnaposto: 'Cerca lotti, prodotti, fornitori, pagine…',
    chiudi: 'Chiudi la ricerca',
    suggerimento: 'Frecce per scegliere, Invio per aprire, Esc per chiudere.',
    almenoCaratteri: 'Scrivi almeno {{n}} caratteri per cercare anche lotti, prodotti e fornitori.',
    caricamento: 'Ricerca in corso…',
    nessuno: 'Nessun risultato per «{{q}}».',
    errore: 'Ricerca non disponibile: riprova tra poco.',
    risultati_one: '{{count}} risultato',
    risultati_other: '{{count}} risultati',
    gruppi: {
      pagina: 'Pagine',
      lotto: 'Lotti ricevuti',
      preparazione: 'Preparazioni',
      ricetta: 'Prodotti e ricette',
      materia_prima: 'Materie prime',
      fornitore: 'Fornitori',
      documento: 'Documenti',
      // Collaudo M-09
      non_conformita: 'Non conformità',
      punto_controllo: 'Punti di controllo',
      persona: 'Persone',
    },
    ruolo: {
      admin: 'Amministratore',
      responsabile_haccp: 'Responsabile HACCP',
      dipendente: 'Dipendente',
      consulente: 'Consulente',
      auditor: 'Auditor',
    },
    tipoRicetta: {
      prodotto: 'Prodotto',
      semilavorato: 'Semilavorato',
    },
  },
} as const;
