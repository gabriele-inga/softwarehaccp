// Guida (F-276): profilo, password, notifiche personali, aspetto, più aziende.
import type { AreaGuida } from './tipi.js';

export const guidaAccount: AreaGuida = {
  id: 'account',
  titolo: 'Il tuo account',
  intro: 'Nome, password, notifiche e aspetto: quello che riguarda te e non l’azienda.',
  articoli: [
    {
      id: 'account-nome-password',
      titolo: 'Cambiare il nome o la password',
      pagine: [],
      intro:
        'Nome e password sono gli stessi in tutte le aziende in cui lavori. Si cambiano dal profilo.',
      procedure: [
        {
          titolo: 'Cambiare il nome',
          passi: [
            'Tocca il profilo in alto a destra e scegli [[menu:profilo.profilo]].',
            'In [[profilo:nomeCognome.titolo]] correggi il nome o il cognome.',
            'Premi [[profilo:nomeCognome.salva]].',
          ],
        },
        {
          titolo: 'Cambiare la password',
          passi: [
            'Apri [[menu:profilo.profilo]] e vai a [[profilo:accesso.titolo]].',
            'Scrivi la [[profilo:accesso.attuale]], poi due volte quella nuova.',
            'Premi [[profilo:accesso.salva]].',
          ],
        },
        {
          titolo: 'Se non ricordi la password',
          passi: [
            'Se sei dentro, in [[profilo:accesso.titolo]] premi [[profilo:accesso.invia]]. Se sei fuori, nella pagina di accesso tocca [[accesso:passwordDimenticata]].',
            'Apri il collegamento che ricevi via email: vale una volta sola.',
            'Scegli la nuova password e accedi di nuovo.',
          ],
        },
      ],
      daSapere: [
        'Il nome nuovo compare anche accanto alle registrazioni che hai già fatto. Il cambio resta scritto nel registro delle modifiche.',
        'Cambiando la password dal profilo resti collegato qui; sugli altri dispositivi devi accedere di nuovo.',
        'Dal tablet condiviso il profilo non si modifica: accedi con email e password.',
      ],
      parole: 'cognome password dimenticata cambiare credenziali email sicurezza',
    },
    {
      id: 'account-codice',
      titolo: 'Il codice via email all’accesso',
      pagine: [],
      intro:
        'Alcune aziende chiedono, dopo la password, anche un codice che arriva via email. Decide l’amministratore per quali ruoli.',
      procedure: [
        {
          titolo: 'Entrare con il codice',
          passi: [
            'Scrivi email e password e premi [[accesso:entra]].',
            'Copia il codice che hai ricevuto via email e premi [[accesso:verifica]].',
            'Se non arriva, guarda nella posta indesiderata o premi [[accesso:reinvia]].',
          ],
        },
      ],
      daSapere: [
        'Vale solo l’ultimo codice ricevuto.',
        'Nel profilo non c’è nulla da attivare: se l’azienda lo prevede per il tuo ruolo, il codice arriva da solo.',
      ],
      parole: 'verifica due passaggi 2fa otp codice email sicurezza accesso',
    },
    {
      id: 'account-notifiche',
      titolo: 'Notifiche',
      pagine: [],
      intro:
        'La campanella in alto raccoglie gli avvisi dell’azienda. Dal profilo scegli quali vuoi ricevere anche via email o sul telefono.',
      procedure: [
        {
          titolo: 'Leggere le notifiche',
          passi: [
            'Tocca la campanella in alto.',
            'Scegli una notifica per aprire la pagina di cui parla.',
            'Con [[notifiche:segnaTutte]] togli il numero dalla campanella. Sul telefono lo trovi nel menu [[barraStrumenti:altreAzioni]].',
          ],
        },
        {
          titolo: 'Scegliere che cosa ricevere',
          passi: [
            'Apri [[menu:profilo.profilo]] e vai a [[profilo:indice.notifiche]].',
            'Per ogni evento scegli tra [[preferenzeNotifiche:canali.email]], [[preferenzeNotifiche:canali.push]] e [[preferenzeNotifiche:canali.digest]].',
            'Premi [[preferenzeNotifiche:salva]].',
            'Per gli avvisi sul telefono premi anche [[notifichePush:attivaQui]], su ogni dispositivo che usi.',
          ],
        },
      ],
      daSapere: [
        'Segnare una notifica come letta non risolve il problema: resta sul cruscotto finché non viene chiuso.',
        'Chi viene avvisato, e per che cosa, lo decide l’azienda in [[altro:regoleNotifica]].',
        'Su iPhone e iPad gli avvisi arrivano solo se hai aggiunto l’app alla schermata Home.',
      ],
      parole: 'avvisi campanella email riepilogo push telefono digest',
    },
    {
      id: 'account-aspetto',
      titolo: 'Aspetto chiaro o scuro',
      pagine: [],
      intro: 'Scegli i colori del programma su questo dispositivo.',
      procedure: [
        {
          titolo: 'Cambiare aspetto',
          passi: [
            'Apri [[menu:profilo.profilo]] e vai a [[tema:titolo]].',
            'Scegli [[tema:chiaro]], [[tema:scuro]] o [[tema:sistema]].',
          ],
        },
      ],
      daSapere: ['Etichette, codici QR e PDF restano chiari, come su carta.'],
      parole: 'tema scuro chiaro colori notte dark',
    },
    {
      id: 'account-accessi-dati',
      titolo: 'I tuoi accessi e i tuoi dati',
      pagine: [],
      intro:
        'Nel profilo vedi gli ultimi accessi al tuo account e puoi scaricare i dati che ti riguardano.',
      procedure: [
        {
          titolo: 'Controllare gli accessi',
          passi: [
            'Apri [[menu:profilo.profilo]] e vai a [[profilo:indice.accessi]].',
            'Se non riconosci un accesso, cambia la password e avvisa l’amministratore.',
          ],
        },
        {
          titolo: 'Scaricare i tuoi dati',
          passi: [
            'Apri [[menu:profilo.profilo]] e vai a [[profilo:indice.dati]].',
            'Premi [[profilo:scaricaDatiPersonali]].',
          ],
        },
      ],
      daSapere: [
        'Il file contiene i dati dell’account, gli accessi e, per ogni azienda, le registrazioni e le firme fatte da te.',
      ],
      parole: 'privacy gdpr dati personali json scaricare accessi sospetti',
    },
    {
      id: 'account-piu-aziende',
      titolo: 'Lavorare con più aziende',
      pagine: [],
      intro:
        'Con lo stesso account puoi lavorare in più aziende, con un ruolo diverso in ognuna. Il consulente ha anche l’elenco dei suoi clienti.',
      procedure: [
        {
          titolo: 'Aggiungere un’altra azienda',
          passi: [
            'Tocca il profilo in alto a destra e scegli [[menu:profilo.nuovaAzienda]].',
            'Scrivi la ragione sociale e premi [[azienda:crea]].',
          ],
        },
        {
          titolo: 'Vedere tutti i clienti (consulente)',
          passi: [
            'Tocca il profilo in alto a destra e scegli [[menu:profilo.clienti]].',
            'Guarda per ogni azienda che cosa manca: punti da configurare, controlli mancati, non conformità aperte, scadenze.',
            'Scegli un’azienda per entrarci.',
          ],
        },
      ],
      daSapere: [
        'La voce [[menu:profilo.clienti]] compare solo a chi è [[menu:ruoli.consulente]] in almeno un’azienda.',
        'I dati di un’azienda non si vedono mai dall’altra.',
      ],
      parole: 'consulente clienti seconda azienda multi azienda elenco',
    },
  ],
};
