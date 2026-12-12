// Notifiche Web Push sul dispositivo (F-094, corsia B).
export const testiPush = {
  notifichePush: {
    titolo: 'Notifiche sul dispositivo',
    spiegazione:
      'Ricevi sul telefono o sul computer gli avvisi che l’azienda invia come notifica push, anche ad app chiusa. Puoi spegnerli per singolo evento nelle preferenze qui sopra.',
    nonConfigurate: 'Le notifiche push non sono attive su questo server.',
    nonDisponibile:
      'Questo browser non può ricevere notifiche push qui. Apri l’app pubblicata (non la versione di sviluppo) con un browser aggiornato.',
    installaIos:
      'Su iPhone e iPad le notifiche push arrivano solo all’app aggiunta alla schermata Home (iOS/iPadOS 16.4 o successivi): tocca Condividi → «Aggiungi alla schermata Home», poi apri l’app da lì e torna in questa pagina.',
    bloccate:
      'Le notifiche sono bloccate per questo sito: riattivale dalle impostazioni del browser, poi ricarica la pagina.',
    attivaQui: 'Attiva su questo dispositivo',
    attivazione: 'Attivazione…',
    attiveQui: 'Le notifiche push sono attive su questo dispositivo.',
    disattivaQui: 'Disattiva su questo dispositivo',
    erroreBrowser: 'Il browser non ha completato l’operazione: {{dettaglio}}',
    dispositivi: 'Dispositivi con le notifiche attive',
    dispositivoSenzaNome: 'Dispositivo',
    questo: 'questo',
    attivatoIl: 'Attivate il {{data}}',
    ultimoInvio: 'Ultima notifica il {{data}}',
    rimuovi: 'Rimuovi',
  },
} as const;
