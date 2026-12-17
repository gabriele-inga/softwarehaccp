// Guida (F-276): primi passi, menu, ricerca, ruoli, lavoro dal telefono e senza rete.
import type { AreaGuida } from './tipi.js';

export const guidaPrimiPassi: AreaGuida = {
  id: 'primi-passi',
  titolo: 'Primi passi',
  intro: 'Come entrare, come muoversi nel programma e che cosa può fare ogni ruolo.',
  articoli: [
    {
      id: 'primi-passi-azienda-nuova',
      titolo: 'Creare l’account e l’azienda',
      pagine: [],
      intro:
        'Chi comincia da zero crea il proprio account, poi l’azienda. Un avvio in quattro passi aiuta a mettere le prime cose al loro posto.',
      procedure: [
        {
          titolo: 'Cominciare da zero',
          passi: [
            'Nella pagina di accesso tocca [[accesso:vaiRegistrazione]], compila i campi e premi [[registrazione:crea]].',
            'Apri il collegamento che ricevi via email per confermare l’indirizzo.',
            'In [[azienda:titoloCrea]] scrivi la ragione sociale e premi [[azienda:crea]]. Diventi [[menu:ruoli.admin]].',
            'Segui i quattro passi: [[avvio:passo1]], [[avvio:passo2]], [[avvio:passo3]], [[avvio:passo4]].',
            'Alla fine premi [[avvio:termina]].',
          ],
        },
        {
          titolo: 'Entrare in un’azienda che c’è già',
          passi: [
            'Apri il collegamento nell’email di invito.',
            'Se hai già un account scegli [[invito:accedi]], altrimenti [[invito:creaAccount]]. Usa l’indirizzo a cui è arrivato l’invito.',
            'Premi [[invito:accetta]].',
          ],
        },
      ],
      daSapere: [
        'L’avvio si può interrompere: il programma ricorda il passo a cui eri arrivato su questo dispositivo.',
        'I registri attivati durante l’avvio contengono solo la struttura. Limiti e frequenze li inserisce il consulente in [[altro:punti]].',
        'Persone, sedi e registri si possono aggiungere anche dopo, dalle impostazioni.',
      ],
      parole: 'registrazione iscrizione nuovo account iniziare avvio guidato invito configurazione',
    },
    {
      id: 'primi-passi-giri',
      titolo: '[[giro:scegli]]',
      pagine: [],
      intro:
        'Un giro guidato ti mostra il programma una cosa alla volta, nelle pagine vere, e oscura il resto. Il primo parte da solo quando entri la prima volta.',
      procedure: [
        {
          titolo: 'Rifare un giro',
          passi: [
            'Apri [[menu:impostazioni]], in fondo alla colonna a sinistra. Dal telefono tocca [[nav:altro]], in basso.',
            'Scorri fino a [[menu:aiutoTitolo]].',
            'Scegli [[giro:rifai]] o il giro di una parte del programma.',
          ],
        },
      ],
      daSapere: [
        'Puoi fermarti quando vuoi con [[giro:interrompi]] o con il tasto Esc: torni dove eri.',
        'Il giro passa solo dalle pagine che il tuo ruolo può aprire.',
        'Mentre il giro è aperto la pagina sotto non si tocca: non puoi registrare o cancellare nulla per sbaglio.',
        'I giri si possono far partire anche dalla prima pagina di questa guida.',
      ],
      parole: 'onboarding tutorial tour giro percorso guidato presentazione demo ricominciare',
    },
    {
      id: 'primi-passi-muoversi',
      titolo: 'Muoversi nel programma',
      pagine: [],
      intro:
        'Le pagine sono raccolte in cinque sezioni: [[menu:sezioni.oggi]], [[menu:sezioni.produzione]], [[menu:sezioni.prodotti]], [[menu:sezioni.piano]] e [[menu:sezioni.verifiche]].',
      procedure: [
        {
          titolo: 'Dal computer',
          passi: [
            'Usa la colonna a sinistra: ogni voce apre la sua pagina principale.',
            'Se una voce raccoglie più pagine, le trovi come schede in alto, sopra il contenuto.',
            'In fondo alla colonna trovi [[menu:impostazioni]]. Se il tuo ruolo non ne ha, la voce si chiama [[menu:titolo]].',
          ],
        },
        {
          titolo: 'Dal telefono',
          passi: [
            'In basso hai le pagine più usate, fino a cinque: [[nav:inizio]], [[nav:registri]], [[nav:nonConformita]], [[nav:documenti]] e [[nav:altro]].',
            'Tocca [[nav:altro]] per vedere tutte le pagine. Con [[menu:cerca]] ne trovi una scrivendo il nome.',
          ],
        },
        {
          titolo: 'Cambiare azienda o sede',
          passi: [
            'Dal computer apri il riquadro [[menu:aziendaAttiva]], in alto nella colonna a sinistra. Dal telefono tocca il nome in alto.',
            'Scegli l’azienda o la sede: le pagine mostrano subito i suoi dati.',
          ],
        },
      ],
      daSapere: [
        'Vedi solo le pagine che il tuo ruolo può aprire. Se ne manca una, chiedi all’amministratore dell’azienda.',
        'Se lavori in una sola azienda con una sola sede non c’è nulla da scegliere.',
        'In alto trovi sempre la ricerca, il pulsante [[emergenze:pulsante]] (se il tuo ruolo vede i registri), le notifiche e il tuo profilo.',
      ],
      parole: 'menu navigazione barra laterale sezioni cambiare sede azienda selettore schede',
    },
    {
      id: 'primi-passi-cercare',
      titolo: 'Cercare un lotto, un prodotto o una pagina',
      pagine: [],
      intro:
        'La ricerca in alto trova pagine, lotti, preparazioni, prodotti, materie prime, fornitori, documenti, non conformità, punti di controllo e persone.',
      procedure: [
        {
          titolo: 'Cercare',
          passi: [
            'Tocca la lente in alto. Dal computer puoi premere anche Ctrl e K insieme.',
            'Scrivi una parte del nome o del codice.',
            'Scegli il risultato: si apre la sua scheda.',
          ],
        },
      ],
      daSapere: [
        'Maiuscole e accenti non contano.',
        'Compaiono solo i risultati che il tuo ruolo può vedere.',
      ],
      parole: 'trovare lente ctrl k ricerca globale',
    },
    {
      id: 'primi-passi-ruoli',
      titolo: 'Che cosa può fare ogni ruolo',
      pagine: [],
      intro:
        'Ogni persona ha un ruolo nell’azienda. Il ruolo decide quali pagine vede e che cosa può cambiare. Questi sono i permessi di partenza.',
      procedure: [],
      daSapere: [
        '[[menu:ruoli.admin]]: gestisce tutto, comprese le persone e i dati dell’azienda.',
        '[[menu:ruoli.responsabile_haccp]]: segue i controlli, le non conformità, il piano, i documenti e la formazione. Può approvare.',
        '[[menu:ruoli.dipendente]]: registra i controlli, le pulizie e i lotti, e apre le non conformità. Entra direttamente in [[oggi:titolo]].',
        '[[menu:ruoli.consulente]]: prepara il piano, i punti di controllo, i limiti e le frequenze. Consulta le registrazioni ma non le compila.',
        '[[menu:ruoli.auditor]]: guarda senza modificare, fino alla data indicata nell’invito.',
        'L’amministratore può cambiare i permessi di una singola persona in [[altro:persone]].',
      ],
      parole: 'permessi amministratore responsabile dipendente consulente auditor accesso chi può',
    },
    {
      id: 'primi-passi-senza-rete',
      titolo: 'Lavorare senza connessione',
      pagine: [],
      intro:
        'Se la rete va via puoi continuare a registrare i controlli: restano sul dispositivo e partono da soli appena torna la connessione.',
      procedure: [
        {
          titolo: 'Controllare che sia partito tutto',
          passi: [
            'Guarda l’avviso in alto nella pagina: dice quante registrazioni aspettano di partire.',
            'Se la rete c’è, premi [[coda:inviaOra]].',
            'Per vederle una per una apri il profilo in alto a destra e scegli [[menu:profilo.sincronizzazione]].',
            'Se una registrazione non è stata accettata leggi il motivo, poi scegli [[coda:riprova]] o [[coda:elimina]].',
          ],
        },
      ],
      daSapere: [
        'Prima di lavorare senza rete apri l’app almeno una volta con la connessione, così i punti di controllo si salvano sul dispositivo.',
        'Le registrazioni restano attribuite a chi le ha fatte. Se esci prima che partano, si inviano al tuo prossimo accesso da quel dispositivo.',
        'Una registrazione eliminata dal dispositivo non si può recuperare.',
      ],
      parole: 'offline senza internet wifi coda sincronizzazione invio registrazioni in attesa',
    },
    {
      id: 'primi-passi-tablet',
      titolo: 'Usare il tablet condiviso',
      pagine: [],
      intro:
        'Un tablet in cucina può servire a più persone: ognuna sceglie il proprio nome e scrive il suo PIN.',
      procedure: [
        {
          titolo: 'Entrare con il PIN',
          passi: [
            'Nella pagina [[dispositivo:titolo]] tocca il tuo nome.',
            'Scrivi il PIN e premi [[dispositivo:entra]].',
            'Quando hai finito apri il profilo in alto a destra e scegli [[menu:profilo.esci]].',
          ],
        },
      ],
      daSapere: [
        'Se il tuo nome non c’è, chiedi all’amministratore di impostare il tuo PIN in [[altro:persone]].',
        'Dal tablet vedi solo la sede a cui è abbinato.',
        'Dopo un periodo senza attività la sessione si chiude da sola.',
        'Il tablet si abbina una volta sola: l’amministratore crea il codice in [[altro:dispositivi]] e lo scrive sul tablet, nella pagina [[dispositivo:titoloAbbina]].',
      ],
      parole: 'pin dispositivo condiviso cucina chi sei tablet',
    },
  ],
};
