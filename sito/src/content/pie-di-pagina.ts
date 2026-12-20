export const pieDiPagina = {
  descrizione: "Software per gestire l'autocontrollo HACCP, dal computer e dal telefono.",
  avvertenza:
    "veloCCP supporta il lavoro dell'azienda e del consulente; non è «certificato HACCP» e non garantisce la conformità normativa.",
  gruppi: [
    {
      titolo: 'Il programma',
      voci: [
        { testo: 'Servizi', href: '/servizi/' },
        { testo: 'Per chi è', href: '/per-chi-e/' },
        { testo: 'Prezzi', href: '/prezzi/' },
        { testo: 'Domande', href: '/domande/' },
      ],
    },
    {
      titolo: 'Informazioni',
      voci: [
        { testo: 'Richiedi una demo', href: '/richiedi-demo/' },
        { testo: 'Privacy', href: '/privacy/' },
        { testo: 'Cookie', href: '/cookie/' },
      ],
    },
  ],
  /** Voce 7 di da-definire.md. */
  azienda: {
    ragioneSociale: '[DA DEFINIRE: ragione sociale]',
    sede: '[DA DEFINIRE: sede]',
    partitaIva: 'P. IVA [DA DEFINIRE: partita IVA]',
    email: '[DA DEFINIRE: email]',
  },
} as const;
