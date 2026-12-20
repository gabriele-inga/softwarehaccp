export const perChiE = {
  titolo: 'In veloCCP ognuno trova il suo lavoro',
  testo: 'Il titolare, il responsabile HACCP e chi sta in cucina usano lo stesso programma. Nel menu vedono le voci del loro ruolo.',
  /** Visibile in pagina: le schermate mostrano dati inventati. */
  nota: 'Dati, limiti e valori di esempio.',
  ruoli: [
    {
      id: 'titolare',
      icona: 'store',
      ruolo: 'Titolare',
      titolo: 'Sai come va anche quando non sei in cucina',
      testo: 'Dal telefono vedi quanti controlli sono fatti e quali problemi sono aperti. Nel calendario trovi che cosa sta per scadere.',
      alt: 'Cruscotto sul telefono, con dati di esempio: 11 controlli ancora da fare oggi, 9 non conformità aperte e le azioni rapide.',
    },
    {
      id: 'responsabile',
      icona: 'clipboard-list',
      ruolo: 'Responsabile HACCP',
      titolo: 'Vedi che cosa manca senza cercarlo tra i fogli',
      testo: 'Controlli da fare, valori fuori limite e attestati scaduti sono nella stessa schermata. Cominci\u00a0da\u00a0lì.',
      alt: 'Riquadri «In scadenza» e «Non conformità da gestire» del cruscotto, con dati di esempio: 6 scadenze, con un attestato e una manutenzione già scaduti, e 9 non conformità, la prima per il frigo carni con un valore fuori limite.',
    },
    {
      id: 'dipendente',
      icona: 'smartphone',
      ruolo: 'Chi lavora in cucina o in sala',
      titolo: 'Registri il controllo nel posto in cui lo fai',
      testo: 'Apri i controlli di oggi sul telefono, tocchi quello da fare e scrivi il valore. Il raccoglitore non serve.',
      alt: "Temperatura del frigo latticini sul telefono, con valori di esempio: 3 °C scritti con il tastierino e l'esito «Nei limiti».",
    },
  ],
  consulente: {
    id: 'consulente',
    icona: 'building-2',
    ruolo: 'Consulente HACCP',
    titolo: 'Segui tutti i tuoi clienti con un solo accesso',
    testo: "Scegli un'azienda dall'elenco dei tuoi clienti. Di ognuna vedi, senza farti mandare fogli e foto:",
    punti: [
      'Controlli fatti e da fare',
      'Non conformità aperte',
      'Piano, manuale e documenti con le loro versioni',
      'Scadenze di contratti, attestati e manutenzioni',
    ],
    altMenu:
      "Pagina «I miei clienti» di un consulente HACCP, con dati di esempio: il campo per cercare un cliente e l'elenco delle aziende che segue.",
    pulsante: { testo: 'Richiedi una demo per consulenti', href: '/richiedi-demo/' },
  },
} as const;
