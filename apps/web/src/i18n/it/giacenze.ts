// Giacenze etichettate e avviso scadenze (F-146, corsia B).
export const testiGiacenze = {
  giacenze: {
    titolo: 'Giacenze etichettate',
    spiegazione:
      'Gli alimenti con l’etichetta interna stampata restano qui finché non li segni come consumati o eliminati. La data è quella stampata sull’etichetta.',
    // F-270: elenco con barra strumenti, anticipo nel pannello.
    viste: 'Viste della pagina',
    conteggio_one: '{{count}} alimento',
    conteggio_other: '{{count}} alimenti',
    cerca: 'Cerca un alimento o un lotto',
    colonne: {
      alimento: 'Alimento',
      conservazione: 'Conservazione',
      data: 'Da consumare entro',
      esito: 'Esito',
    },
    vuoto: 'Compaiono qui dopo la stampa di un’etichetta interna.',
    vuotoChiuse: 'Qui resta chi ha segnato cosa, e quando.',
    nessunaConRicerca: 'Nessun alimento con questa ricerca.',
    senzaRisultati: 'Prova con un’altra parola.',
    aperte: 'In giacenza',
    chiuse: 'Consumate o eliminate',
    nessunaAperta: 'Nessun alimento etichettato in giacenza in questa sede.',
    nessunaChiusa: 'Nessun alimento segnato come consumato o eliminato.',
    lotto: 'Lotto {{lotto}}',
    entro: 'Da consumare entro il {{data}}',
    senzaData: 'Data scritta a mano sull’etichetta',
    stati: {
      scaduto: 'Scaduto',
      in_scadenza: 'In scadenza',
      valido: 'Entro la data',
    },
    consumata: 'Consumato',
    eliminata: 'Eliminato',
    segnaConsumata: 'Segna «{{nome}}» come consumato',
    segnaEliminata: 'Segna «{{nome}}» come eliminato',
    // Issue #193, B-07: conferma prima di registrare l'esito.
    conferma: {
      titolo_consumata: 'Segnare l’alimento come consumato?',
      titolo_eliminata: 'Segnare l’alimento come eliminato?',
      testo_consumata:
        '«{{nome}}», lotto {{lotto}}, esce dalle giacenze e resta nell’elenco dei consumati.',
      testo_eliminata:
        '«{{nome}}», lotto {{lotto}}, esce dalle giacenze e resta nell’elenco degli eliminati.',
      definitivo: 'L’operazione non si può annullare.',
      azione_consumata: 'Segna come consumato',
      azione_eliminata: 'Segna come eliminato',
    },
    segnata_consumata: '«{{nome}}» segnato come consumato.',
    segnata_eliminata: '«{{nome}}» segnato come eliminato.',
    chiusaIl: '{{esito}} il {{quando}} da {{chi}}',
    preavviso_one: 'Avviso «in scadenza» {{count}} giorno prima della data.',
    preavviso_other: 'Avviso «in scadenza» {{count}} giorni prima della data.',
    preavvisoZero: 'Avviso «in scadenza» il giorno della data.',
    senzaPreavviso:
      'Nessun anticipo scelto dall’azienda: l’avviso arriva solo quando la data è superata.',
    impostazioni: {
      titolo: 'Anticipo dell’avviso',
      breve: 'Quanti giorni prima un alimento risulta «in scadenza».',
      spiegazione:
        'Quanti giorni prima della data stampata l’alimento risulta «in scadenza» e parte l’avviso. Lo decide l’azienda: non c’è un valore predefinito. Vuoto: avviso solo a data superata.',
      giorni: 'Giorni di anticipo',
      salva: 'Salva l’anticipo',
      salvataggio: 'Salvataggio…',
      salvato: 'Anticipo salvato.',
    },
    oggi: {
      titolo: 'Alimenti etichettati da controllare',
      apri: 'Apri le giacenze',
    },
  },
};
