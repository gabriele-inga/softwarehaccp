// Igiene del personale: disponibilità alla manipolazione degli alimenti (F-220, corsia B).
export const testiIgiene = {
  igiene: {
    titolo: 'Igiene del personale e disponibilità',
    spiegazione:
      'Chi ha sintomi di una malattia trasmissibile con gli alimenti, ferite infette, infezioni della pelle o diarrea non deve manipolare alimenti né entrare nelle aree di lavorazione, e deve avvisare subito il responsabile (Reg. CE 852/2004, Allegato II, capitolo VIII). Qui si segna solo che una persona non è disponibile e da quando: niente diagnosi, sintomi o documenti medici.',
    registro:
      'I controlli sull’igiene del personale in servizio (pulizia, indumenti, ferite protette) si registrano con il modello di registro «Igiene del personale»: aggiungilo dai modelli e imposta la frequenza sul punto di controllo.',
    mia: 'La tua disponibilità',
    disponibile: 'Puoi manipolare alimenti.',
    nonDisponibileDal:
      'Non disponibile alla manipolazione dal {{data}}. Il responsabile è stato avvisato.',
    nonCollegato:
      'Il tuo account non è collegato a un addetto: chiedi al responsabile di collegarlo.',
    segnala: 'Segnalo che non posso manipolare alimenti',
    segnalaAiuto:
      'Usalo se hai sintomi o una ferita che non si può proteggere: il responsabile riceve un avviso senza dettagli. Non scrivere qui i tuoi sintomi.',
    confermaSegnala: 'Confermi la segnalazione?',
    conferma: 'Sì, segnala',
    annulla: 'Annulla',
    personale: 'Personale',
    stato: {
      disponibile: 'Disponibile',
      nonDisponibile: 'Non disponibile dal {{data}}',
    },
    motivi: {
      sintomi_segnalati: 'Sintomi segnalati',
      ferita_non_protetta: 'Ferita o lesione non protetta',
      abbigliamento: 'Abbigliamento non adeguato',
      altro: 'Altro motivo organizzativo',
    },
    segnalatoDallAddetto: 'segnalato dall’addetto',
    segnaNonDisponibile: 'Segna non disponibile',
    segnaNonDisponibileDi: 'Segna {{nome}} non disponibile',
    motivo: 'Motivo',
    dal: 'Dal',
    al: 'Di nuovo disponibile dal',
    salva: 'Salva',
    // F-270: personale in elenco, moduli nel pannello.
    salvataggio: 'Salvataggio…',
    colonne: { addetto: 'Addetto', stato: 'Disponibilità' },
    modificaConservazione: 'Modifica la conservazione',
    cancellaPeriodo: 'Cancella il periodo',
    confermaCancella:
      'Cancellare il periodo dal {{dal}} al {{al}}? L’operazione non si può annullare.',
    disponibileDi: 'Segna {{nome}} di nuovo disponibile',
    rientro: 'Di nuovo disponibile',
    storico: 'Periodi conclusi',
    periodo: '{{nome}}: {{dal}} – {{al}}',
    nessunoStorico: 'Nessun periodo concluso.',
    daCancellare: 'Oltre la conservazione: da cancellare',
    cancella: 'Cancella',
    cancellaDi: 'Cancella il periodo di {{nome}}',
    conservazione: 'Conservazione dei periodi conclusi',
    conservazioneAiuto:
      'Giorni dopo la fine del periodo; poi il periodo compare come da cancellare. Nessuna norma fissa un periodo: lo decide il titolare (GDPR, art. 5).',
    conservazioneGiorni: 'Giorni di conservazione',
    nessunaConservazione: 'Conservazione non impostata',
    conservazioneValore: '{{n}} giorni dopo la fine del periodo',
    salvaConservazione: 'Salva la conservazione',
    riservato:
      'Dati riservati: li vedono solo l’Amministratore e il Responsabile HACCP. Non comunicare il motivo ai colleghi.',
  },
};
