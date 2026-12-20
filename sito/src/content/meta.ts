export interface MetaPagina {
  titolo: string;
  descrizione: string;
  /** og:title e og:description. */
  condivisione: { titolo: string; testo: string };
  /** true: la pagina non va nei motori di ricerca né nella sitemap. */
  noindex?: boolean;
}

export const immagineCondivisione = {
  alt: 'Logo di veloCCP, la frase «Vedi subito quali controlli HACCP mancano oggi» e il cruscotto del programma, con dati di esempio.',
} as const;

export const meta = {
  home: {
    titolo: 'veloCCP: software HACCP per ristoranti, bar e laboratori',
    descrizione:
      "Registri digitali per l'HACCP: con veloCCP vedi i controlli di oggi e li fai dal telefono. Se un valore è fuori limite, la non conformità si apre da sola.",
    condivisione: {
      titolo: 'Vedi subito quali controlli HACCP mancano oggi',
      testo: 'veloCCP elenca i controlli del giorno e li registri dal telefono. Per ristoranti, bar e laboratori.',
    },
  },
  servizi: {
    titolo: "Registri digitali per l'HACCP: guarda veloCCP al lavoro",
    descrizione:
      "veloCCP in sei scene: i controlli di oggi, un frigo fuori limite, lotti ed etichette, food cost, documenti e preparazione all'ispezione.",
    condivisione: {
      titolo: 'Guarda veloCCP al lavoro',
      testo: 'Dai controlli di oggi all\'ispezione, sulle schermate del programma con dati di esempio.',
    },
  },
  perChiE: {
    titolo: 'Software HACCP per titolari, cucina e consulenti | veloCCP',
    descrizione:
      'Che cosa vede in veloCCP chi gestisce il locale, chi segue l\'HACCP, chi lavora in cucina o in sala e il consulente con più aziende.',
    condivisione: {
      titolo: 'In veloCCP ognuno trova il suo lavoro',
      testo: 'Titolare, responsabile HACCP, personale e consulente usano lo stesso programma.',
    },
  },
  prezzi: {
    titolo: 'Prezzi del software HACCP veloCCP: da 19 € al mese',
    descrizione: 'Quanto costa il software HACCP veloCCP: Base 19 €, Pro 39 € e Completo 69 € al mese, IVA esclusa. Prova gratuita di 21 giorni, senza carta.',
    condivisione: {
      titolo: 'veloCCP: tre piani, da 19 € al mese',
      testo: 'Prova gratuita di 21 giorni, senza carta. Utenti illimitati in ogni piano. Prezzi IVA esclusa.',
    },
  },
  domande: {
    titolo: 'Domande sul software HACCP veloCCP: costi, tempi, dipendenti',
    descrizione:
      'Quanto costa, quanto tempo porta via, chi lo usa, che cosa succede fuori limite e che ruolo ha il consulente: le risposte su veloCCP.',
    condivisione: {
      titolo: 'Domande su veloCCP: costi, tempi e dipendenti',
      testo: 'Le risposte alle domande che si fanno prima di chiedere una demo.',
    },
  },
  demo: {
    titolo: 'Richiedi una demo del software HACCP veloCCP',
    descrizione:
      'Ti mostriamo veloCCP, il software per i registri e i documenti HACCP, e rispondiamo alle tue domande. Puoi chiedere anche la prova gratuita di 21 giorni.',
    condivisione: {
      titolo: 'Richiedi una demo di veloCCP',
      testo: 'Vedi il programma, fai le tue domande e scegli il piano per la tua attività.',
    },
  },
  ricevuta: {
    titolo: 'Richiesta ricevuta | veloCCP',
    descrizione: 'La tua richiesta di demo è arrivata.',
    condivisione: { titolo: 'Richiesta ricevuta', testo: 'La tua richiesta di demo è arrivata.' },
    noindex: true,
  },
  nonTrovata: {
    titolo: 'Pagina non trovata | veloCCP',
    descrizione: 'La pagina che cerchi non esiste.',
    condivisione: { titolo: 'Pagina non trovata', testo: 'La pagina che cerchi non esiste.' },
    noindex: true,
  },
  privacy: {
    titolo: 'Informativa sulla privacy | veloCCP',
    descrizione: 'Quali dati raccoglie il modulo di richiesta demo di veloCCP, a che cosa servono e come chiederne la cancellazione.',
    condivisione: {
      titolo: 'Informativa sulla privacy di veloCCP',
      testo: 'Quali dati raccoglie il modulo di richiesta demo e a che cosa servono.',
    },
  },
  cookie: {
    titolo: 'Cookie | veloCCP',
    descrizione: 'Il sito di presentazione di veloCCP non usa cookie né statistiche di visita. Qui trovi i dettagli e a chi chiedere.',
    condivisione: { titolo: 'Cookie sul sito di veloCCP', testo: 'Il sito di presentazione di veloCCP non usa cookie.' },
  },
} as const satisfies Record<string, MetaPagina>;
