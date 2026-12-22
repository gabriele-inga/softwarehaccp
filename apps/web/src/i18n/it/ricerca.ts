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
    // F-404 (collaudo NUOVO-18): sul telefono non ci sono frecce né Esc.
    suggerimentoTocco: 'Tocca un risultato per aprirlo.',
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
    // F-404 (collaudo B-10): parole con cui i clienti cercano una pagina, oltre al suo nome.
    // Separate da spazi; la ricerca confronta anche la radice («etichetta» trova «etichette»).
    sinonimi: {
      oggi: 'controllo controlli registra registrare frigo frigorifero frigoriferi temperatura temperature misura misurare abbattitore congelatore cella',
      pulizie: 'pulire pulizia pulizie sanificare sanificazione igiene lavare',
      pianoPulizie: 'pulire pulizia pulizie sanificazione igiene',
      storicoPulizie: 'pulire pulizia pulizie sanificazione',
      riceviMerce:
        'merce ricevere ricevimento consegna consegne arrivo fornitore bolla ddt temperatura',
      lotti: 'merce magazzino giacenza scadenza scadenze ricevimento',
      ddt: 'bolla bolle documento trasporto consegna merce',
      registri: 'storico controlli fatti temperature frigo registrazioni',
      nc: 'problema problemi anomalia errore fuori limite',
      documenti: 'scadenza scadenze attestato contratto',
      ispezione: 'asl nas ispettore ispezione controllo ufficiale',
      preparazioneControllo: 'asl nas ispettore ispezione controllo ufficiale checklist',
      etichette: 'etichetta etichette stampa stampare',
      giacenze: 'scadenza scadenze etichetta etichette',
      punti: 'frigo frigorifero temperatura limiti frequenza controllo',
      calendario: 'scadenza scadenze appuntamenti',
      formazione: 'corso corsi attestato attestati alimentarista',
      persone: 'utenti dipendenti invita invito collaboratori consulente',
      emergenze: 'emergenza guasto blackout allagamento',
      scansiona: 'qr codice',
      tracciabilita: 'richiamo ritiro lotto',
      fornitori: 'fornitore merce bolla',
    },
  },
} as const;
