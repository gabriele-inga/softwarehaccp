/** Presentazione che scorre da sola: `titolo` e `testo` si leggono in 6-7 secondi, `alt` racconta i passaggi della schermata. */
export const servizi = {
  titolo: "Guarda veloCCP al lavoro, dal frigo all'ispezione",
  testo: 'Sei scene sulle schermate del programma.',
  /** Segue `testo`, solo quando la presentazione scorre da sola. */
  durata: 'Circa 40 secondi, oppure salta alla\u00a0demo.',
  comandi: { salta: 'Salta' },
  nota: 'Dati, limiti e valori di esempio.',
  scene: [
    {
      id: 'controlli',
      titolo: 'Apri i controlli di oggi',
      testo: 'Tocchi quello da fare, scrivi la temperatura e confermi. Se è nei limiti, hai finito.',
      alt: 'Con dati di esempio: dal cruscotto si aprono i «Controlli di oggi» e, tra quelli da fare, il frigo latticini. Si tocca 3 sul tastierino, compare «Nei limiti» e si preme «Conferma». Alla fine si legge «Registrazione salvata: nei limiti».',
    },
    {
      id: 'fuori-limite',
      titolo: 'Il frigo supera il limite',
      testo: "Scegli l'azione correttiva e confermi: la non conformità si apre da sola e il responsabile viene avvisato.",
      alt: "Con dati di esempio: per il frigo carni si tocca 9 e compare «Fuori limite (max 4 °C)». Si sceglie l'azione correttiva «Chiamato il tecnico» e si preme «Conferma». Si legge «È stata aperta una non conformità» e se ne apre la scheda: stato aperta, gravità maggiore.",
    },
    {
      id: 'lotti-etichette',
      titolo: "Un'etichetta per ogni lotto",
      testo: "Apri il lotto in giacenza e stampi l'etichetta con fornitore, scadenza e codice QR.",
      alt: "Con dati di esempio: dai «Lotti in giacenza» si apre la scheda di un lotto, con fornitore, scadenza e codice QR. Si preme «Stampa etichetta», si vede l'anteprima con gli stessi dati e si preme «Registra e stampa». Alla fine la scheda segna che l'etichetta è stata stampata una volta.",
    },
    {
      id: 'food-cost',
      titolo: 'Cambi il prezzo, vedi il margine',
      testo: "Trovi anche costo e prezzo consigliato. Se il margine è sotto l'obiettivo, il programma lo segnala.",
      alt: 'Con dati di esempio: nella pagina «Food cost» i ravioli sono segnati «Sotto obiettivo», con un margine del 27,1%. Si aprono i parametri, il prezzo passa da 22 a 46 euro al chilo e si salva. Il margine diventa 65,1% e la segnalazione sparisce.',
    },
    {
      id: 'documenti',
      titolo: 'Documenti con versioni e scadenze',
      testo: 'Vedi che cosa è scaduto o sta per scadere, apri il documento e trovi la versione in vigore.',
      alt: "Con dati di esempio: nella pagina «Documenti», divisa per tipo, si scorre fino all'elenco «In scadenza o scaduti» e si apre il contratto di disinfestazione, in scadenza il 5 gennaio 2027. Nella scheda c'è la versione 1, in vigore, con il suo file PDF.",
    },
    {
      id: 'ispezione',
      titolo: "Ti prepari all'ispezione",
      testo: 'Vedi che cosa resta da guardare, poi prepari un file ZIP con piano, registri e documenti.',
      alt: "Con dati di esempio: «Preparazione al controllo» mostra le voci con dati presenti e quelle da guardare. Si passa a «Ispezione in corso», la vista in sola lettura dei dati della sede, e si preme «Prepara il pacchetto per l'ispezione (ZIP)». Alla fine si legge «Pacchetto in preparazione: lo trovi tra le esportazioni».",
    },
  ],
} as const;
