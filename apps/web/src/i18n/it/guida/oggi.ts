import type { AreaGuida } from './tipi.js';

export const guidaOggi: AreaGuida = {
  id: 'oggi',
  titolo: 'Oggi',
  intro:
    'Il lavoro di ogni giorno: controlli, pulizie, registri, non conformità, emergenze e calendario.',
  articoli: [
    {
      id: 'oggi-inizio',
      titolo: 'La pagina iniziale e il [[dashboard:titolo]]',
      pagine: [],
      intro:
        'Quando entri nell’azienda vedi una pagina diversa a seconda del tuo ruolo. Chi ha il cruscotto vede i numeri della sede. Chi registra i controlli vede quelli di oggi.',
      procedure: [
        {
          titolo: 'Leggere il cruscotto',
          passi: [
            'Apri l’azienda: se il tuo ruolo lo prevede, la pagina iniziale è il [[dashboard:titolo]].',
            'In alto scegli il [[dashboard:periodo]]: [[dashboard:periodi.oggi]], [[dashboard:periodi.7g]] oppure [[dashboard:periodi.30g]].',
            'Guarda i quattro indicatori: [[dashboard:eseguiti]], [[dashboard:ncAperte]], [[dashboard:fuoriLimite]] e [[dashboard:scadenze]]. Toccane uno per aprire la pagina con i dettagli.',
            'Più in basso trovi [[dashboard:daFareOggi.titolo]], [[dashboard:ncDaGestire.titolo]], [[dashboard:inScadenza.titolo]] e [[dashboard:andamento.titolo]].',
          ],
        },
        {
          titolo: 'Usare le azioni rapide',
          passi: [
            'Nel banner in alto (sul telefono nei riquadri sotto il saluto) trovi i pulsanti per le cose più frequenti, per esempio [[dashboard:azioni.controlli.estesa]] o [[dashboard:azioni.nc.estesa]].',
            'Tocca il pulsante che ti serve: si apre la pagina giusta.',
          ],
        },
      ],
      daSapere: [
        'I pulsanti e i blocchi che vedi dipendono dal tuo ruolo: se manca qualcosa, il tuo ruolo non lo prevede.',
        'Chi registra i controlli ma non ha il cruscotto apre direttamente [[oggi:titolo]], con il saluto e le azioni rapide.',
        'Se il tuo ruolo non ha né cruscotto né controlli da registrare, la pagina iniziale ti manda al Menu con [[inizio:vaiAltro]].',
        'Se la sede non ha ancora punti di controllo, compare il blocco [[dashboard:guida.titolo]] con i primi passi da fare. Lo puoi chiudere.',
        'Quando l’azienda ha più sedi, in fondo c’è [[dashboard:tutteLeSedi.titolo]] per confrontarle.',
        'I numeri contano i controlli fatti e quelli mancati. Non dicono se il lavoro è fatto bene.',
      ],
      parole:
        'home inizio benvenuto cruscotto dashboard indicatori numeri azioni rapide saluto pagina iniziale',
    },
    {
      id: 'oggi-controlli',
      titolo: '[[menu:pagine.controlliOggi]]',
      pagine: ['/t/$tenantId/oggi'],
      intro:
        'L’elenco dei controlli della tua sede per oggi. Da qui vedi che cosa resta da fare e apri il controllo da registrare.',
      procedure: [
        {
          titolo: 'Registrare un controllo da fare',
          passi: [
            'Apri [[menu:pagine.controlliOggi]].',
            'Nel blocco [[oggi:daFare]] cerca il controllo. L’etichetta [[oggi:oraDaFare]] dice che puoi farlo adesso, [[oggi:piuTardi]] che la sua ora non è ancora arrivata.',
            'Tocca la riga: si apre il controllo, da compilare come spiegato in «Registrare un controllo».',
          ],
        },
        {
          titolo: 'Recuperare un controllo mancato',
          passi: [
            'Nel blocco [[oggi:mancati]] trovi i controlli che non sono stati fatti nel loro orario, anche di ieri.',
            'Tocca la riga del controllo.',
            'Si apre il controllo come inserimento tardivo: indica l’ora in cui l’hai fatto e, se richiesto, il motivo.',
          ],
        },
        {
          titolo: 'Controllare quello che è stato fatto',
          passi: [
            'Nel blocco [[oggi:fatti]] vedi i controlli registrati oggi, con l’ora e l’esito: [[oggi:nelLimiti]], [[oggi:fuoriLimite]] oppure [[oggi:senzaLimite]].',
            'Se un controllo era un recupero, vedi anche [[oggi:tardivo]].',
            'Tocca la riga per aprire la registrazione.',
          ],
        },
      ],
      daSapere: [
        'I controlli [[oggi:aEvento]] non hanno un orario: li registri quando succede qualcosa, per esempio alla consegna di una merce.',
        'La pagina si aggiorna da sola ogni minuto e dopo ogni registrazione.',
        'Se ci sono pulizie da fare adesso, compare una riga che ti porta a [[menu:pagine.pulizie]] per segnarle insieme.',
        'Il pulsante [[oggi:scansiona]] apre la fotocamera per leggere il codice QR di un punto di controllo.',
        'Se vedi [[oggi:nessunaConfigurazione]]: i controlli non sono ancora stati impostati per la sede.',
        'La vedono le persone che possono registrare. Chi può solo consultare usa [[menu:pagine.registri]].',
      ],
      parole: 'controlli oggi da fare mancati fatti a evento registrare elenco giornata',
    },
    {
      id: 'oggi-compilare',
      titolo: 'Registrare un controllo',
      pagine: [],
      intro:
        'La schermata di registrazione si apre toccando un controllo, leggendo un codice QR o dal calendario. I campi dipendono dal controllo: li ha impostati la tua azienda.',
      procedure: [
        {
          titolo: 'Registrare un controllo con un valore',
          passi: [
            'Apri il controllo da [[menu:pagine.controlliOggi]] o con [[menu:pagine.scansiona]].',
            'Se c’è il riquadro [[compila:limiti]], leggilo: sono i valori ammessi per questo controllo.',
            'Tocca il campo e scrivi il valore con il [[compila:tastierino]]. Per il meno usa il tasto ±, per i decimali la virgola, per correggere il tasto con la freccia.',
            'Mentre scrivi, sotto il campo vedi se il valore è [[compila:nelLimiti]] oppure [[compila:fuoriLimite]].',
            'Compila gli altri campi. Quelli senza la scritta [[compila:facoltativo]] sono obbligatori.',
            'Tocca [[compila:conferma]].',
          ],
        },
        {
          titolo: 'Registrare un valore fuori limite',
          passi: [
            'Scrivi il valore: compare il blocco [[compila:azioneCorrettiva]].',
            'Scegli una delle azioni proposte. Se nessuna va bene, scegli [[compila:altraAzione]] e scrivi cosa hai fatto nel campo [[compila:descriviAzione]].',
            'Tocca [[compila:conferma]].',
            'Se il controllo apre le non conformità da solo, compare [[compila:ncAperta]]: tocca [[compila:vediNc]] per aprirla.',
          ],
        },
        {
          titolo: 'Registrare un controllo mancato (inserimento tardivo)',
          passi: [
            'Da [[oggi:mancati]] tocca il controllo. Se hai aperto il controllo dal QR, puoi scegliere il recupero con un pulsante come [[compila:registraMancatoDel|giorno=15/12/2026|inizio=08:00|fine=10:00]].',
            'Nel riquadro [[compila:tardivoTitolo]] scrivi l’[[compila:oraControllo]]: deve cadere nell’orario del controllo e non nel futuro.',
            'Se la sede lo richiede, scrivi il [[compila:motivoRitardo]].',
            'Compila i valori e tocca [[compila:conferma]].',
          ],
        },
      ],
      daSapere: [
        'Dopo il salvataggio vedi l’esito. Con [[compila:vediRegistrazione]] apri la registrazione, con [[compila:nuova]] ne fai un’altra, con [[compila:indietro]] torni ai controlli.',
        'Se per i valori che hai scritto non c’è un limite con cui confrontarli, l’esito è [[registri:senzaLimite]]: non è un errore, il controllo è registrato ma non viene giudicato.',
        'Per il fornitore, il lotto, la foto ([[compila:scattaFoto]] o [[compila:dallaGalleria]]) e l’allegato ([[compila:aggiungiAllegato]]) usi i campi che il controllo ti mostra.',
        'Fotografa solo prodotti, attrezzature e documenti: non fotografare persone.',
        'Se manca la rete, la registrazione resta sul dispositivo e parte appena torna la connessione.',
        'Se il controllo è disattivato o senza limiti e frequenza impostati, non si può registrare: lo deve sistemare chi configura i registri.',
      ],
      parole:
        'compilare registrare controllo temperatura valore azione correttiva fuori limite senza limite inserimento tardivo ritardo mancato tastierino foto allegato',
    },
    {
      id: 'oggi-pulizie',
      titolo: '[[menu:pagine.pulizie]]',
      pagine: ['/t/$tenantId/pulizie'],
      intro:
        'Segni in una volta sola le pulizie e le sanificazioni che hai fatto. L’elenco mostra solo quelle del piano da fare adesso.',
      procedure: [
        {
          titolo: 'Segnare le pulizie fatte',
          passi: [
            'Apri [[menu:pagine.pulizie]].',
            'Metti la spunta sulle voci che hai fatto, oppure su [[pulizie:tutte]].',
            'Se ci sono anche sanificazioni, trovi due gruppi: [[pulizie:gruppoPulizie]] e [[pulizie:gruppoSanificazioni]]. Ognuno ha il suo pulsante.',
            'Tocca il pulsante in fondo al gruppo, che dice per esempio [[pulizie:segna_other|count=3]].',
            'Compare l’avviso con quante ne hai registrate, per esempio [[pulizie:registrate_other|count=3]].',
          ],
        },
      ],
      daSapere: [
        'Il pulsante resta spento finché non scegli almeno una voce.',
        'Ogni voce segnata diventa una registrazione con l’ora di adesso. Se una pulizia è stata saltata, la recuperi da [[menu:pagine.controlliOggi]], nel blocco [[oggi:mancati]].',
        'Se non c’è nulla da fare vedi [[pulizie:nessunaDaFare]].',
        'Dove la voce ha un prodotto, trovi il suo nome sotto la superficie.',
        'Con [[pulizie:vediStorico]] passi allo storico.',
      ],
      parole: 'pulizie sanificazioni piano pulizia segna eseguite detersione superfici',
    },
    {
      id: 'oggi-scansiona',
      titolo: '[[menu:pagine.scansiona]]',
      pagine: ['/t/$tenantId/scansiona'],
      intro:
        'Leggi con la fotocamera il codice QR attaccato a un frigorifero, a una postazione o a un’etichetta, e ti trovi subito nella schermata giusta.',
      procedure: [
        {
          titolo: 'Scansionare un codice QR',
          passi: [
            'Apri [[menu:pagine.scansiona]].',
            'Se il telefono te lo chiede, consenti l’uso della fotocamera.',
            'Inquadra il codice QR dell’etichetta: [[qr:istruzioni]]',
            'Appena il codice è letto si apre da solo il controllo del punto, la scheda dell’attrezzatura o la scheda del lotto.',
          ],
        },
      ],
      daSapere: [
        'Puoi anche usare la fotocamera normale del telefono: il codice apre l’app. Se non sei ancora entrato, ti chiede prima di accedere e poi ti riporta al controllo.',
        'Se vedi [[qr:fotocamera]]',
        'Se vedi [[qr:codiceNonValido]]',
        'Se vedi [[qr:nonValido]]',
      ],
      parole: 'qr codice etichetta fotocamera scansione inquadra scanner',
    },
    {
      id: 'oggi-registri',
      titolo: '[[menu:pagine.registri]]',
      pagine: ['/t/$tenantId/registri'],
      intro:
        'Qui trovi tutte le registrazioni della sede, dalla più recente. Le apri per vedere i dettagli, le correggi se serve e le esporti in PDF.',
      procedure: [
        {
          titolo: 'Cercare una registrazione',
          passi: [
            'Apri [[menu:pagine.registri]].',
            'Scegli il [[registri:punto]] (se il tuo ruolo lo permette) e l’[[registri:esito]]. Sul telefono li trovi dentro [[barraStrumenti:filtri]].',
            'Tocca [[barraStrumenti:filtri]] per indicare il periodo ([[registri:dal]] e [[registri:al]]) o le caselle [[registri:soloTardive]] e [[registri:soloOffline]].',
            'Tocca una riga per aprire la registrazione. Per ricominciare apri [[barraStrumenti:filtri]] e tocca [[barraStrumenti:togliFiltri]].',
          ],
        },
        {
          titolo: 'Leggere una registrazione',
          passi: [
            'Nel [[registri:riepilogo]] vedi l’esito, il punto, quando è stato fatto il controllo e chi l’ha registrato.',
            'Più in basso trovi i valori inseriti, le foto, gli allegati e l’[[registri:azioneCorrettiva]].',
            'Se c’è una non conformità, tocca il collegamento per aprirla.',
          ],
        },
        {
          titolo: 'Correggere una registrazione',
          passi: [
            'Apri la registrazione e tocca [[registri:correggi]].',
            'Cambia i valori che erano sbagliati.',
            'Scrivi il [[compila:motivoCorrezione]].',
            'Tocca [[compila:salvaCorrezione]]. Se ci ripensi tocca [[registri:annulla]].',
          ],
        },
        {
          titolo: 'Preparare il PDF dei registri',
          passi: [
            'Dalla barra sopra l’elenco scegli [[registri:esporta.titolo]]. Sul telefono lo trovi nel menu [[barraStrumenti:altreAzioni]].',
            'Controlla il periodo: [[registri:esporta.dal]] e [[registri:esporta.al]].',
            'Tocca [[registri:esporta.prepara]].',
            'Quando il PDF è pronto lo trovi in [[altro:esportazioni]].',
          ],
        },
      ],
      daSapere: [
        'La correzione non cancella nulla: crea una nuova versione. La precedente resta visibile con la scritta [[registri:sostituita]], e la nuova è [[registri:corrente]]. La [[registri:cronologia]] dice chi ha fatto cosa e quando.',
        'Il pulsante [[registri:correggi]] c’è solo se puoi correggere. Chi ha il ruolo di Dipendente può correggere le proprie registrazioni solo entro il tempo stabilito per la sede. Amministratore e Responsabile HACCP possono correggere sempre.',
        'Le registrazioni possono avere queste etichette: [[registri:corretta]], [[registri:tardiva]] e [[registri:offline]] (fatta senza rete).',
        'Il PDF lo possono preparare solo i ruoli con il permesso di esportare: per gli altri la voce [[registri:esporta.titolo]] non compare.',
        'Un elenco molto lungo si legge a pezzi: in fondo c’è [[registri:caricaAltre]].',
      ],
      parole:
        'registri storico registrazioni correggere correzione versione esporta pdf stampa filtri cerca archivio',
    },
    {
      id: 'oggi-storico-pulizie',
      titolo: '[[menu:pagine.storicoPulizie]]',
      pagine: ['/t/$tenantId/pulizie/storico'],
      intro:
        'L’elenco delle pulizie e sanificazioni già registrate: quando sono state fatte, quale voce del piano e chi le ha segnate.',
      procedure: [
        {
          titolo: 'Consultare lo storico',
          passi: [
            'Apri [[menu:pagine.storicoPulizie]].',
            'Scegli il periodo con [[pulizie:dal]] e [[pulizie:al]]. Sul telefono li trovi dentro [[barraStrumenti:filtri]].',
            'Tocca [[barraStrumenti:filtri]] per scegliere il [[pulizie:locale]], l’[[pulizie:addetto]] o l’[[pulizie:attivita]] (pulizia o sanificazione).',
            'Tocca una riga per aprire la registrazione completa.',
          ],
        },
      ],
      daSapere: [
        'Nella colonna [[pulizie:segnalazioni]] vedi se una pulizia è stata [[pulizie:tardiva]] (con il motivo scritto da chi l’ha registrata) o [[pulizie:corretta]].',
        'Per togliere i filtri apri [[barraStrumenti:filtri]] e tocca [[barraStrumenti:togliFiltri]].',
        'Se l’elenco è lungo, in fondo c’è [[pulizie:caricaAltre]].',
        'Qui si legge soltanto: per segnare le pulizie usa [[menu:pagine.pulizie]].',
      ],
      parole: 'storico pulizie sanificazioni addetto chi ha pulito esecuzioni archivio',
    },
    {
      id: 'oggi-nc',
      titolo: '[[menu:pagine.nc]]',
      pagine: ['/t/$tenantId/nc'],
      intro:
        'Una non conformità è qualcosa che non è andato come previsto, e che va risolto e controllato. Qui le apri a mano, le segui passo per passo e le chiudi.',
      procedure: [
        {
          titolo: 'Aprire una non conformità',
          passi: [
            'Apri [[menu:pagine.nc]] e tocca [[nc:nuova]].',
            'Scrivi il [[nc:campi.titolo]] (obbligatorio) e, se vuoi, la [[nc:campi.descrizione]].',
            'Scrivi l’[[nc:campi.azioneImmediata]], cioè cosa hai fatto subito. Se la sede usa i livelli, scegli la [[nc:campi.gravita]].',
            'Tocca [[nc:apriNc]]: si apre la pagina della non conformità.',
          ],
        },
        {
          titolo: 'Prendere in carico e trattare',
          passi: [
            'Apri la non conformità dall’elenco.',
            'In [[nc:cambiaStato]] scrivi, se vuoi, una [[nc:nota]] e tocca [[nc:azioni.tratta]].',
            'Nella sezione [[nc:sezioneCorrettiva]] scrivi la [[nc:campi.causa]] e l’[[nc:campi.azioneCorrettiva]], poi indica la [[nc:campi.scadenzaAzione]].',
            'Se sei tu a occupartene e hai la gestione delle non conformità, tocca [[nc:assegnaAMe]] per diventare il responsabile.',
            'Tocca [[nc:salva]].',
            'Quando l’azione è finita tocca [[nc:azioni.in_verifica]].',
          ],
        },
        {
          titolo: 'Verificare e chiudere',
          passi: [
            'Apri la non conformità in verifica.',
            'Nella sezione [[nc:verifica]] scegli [[nc:esiti.efficace]] oppure [[nc:esiti.non_efficace]], scrivi come hai controllato e tocca [[nc:registraVerifica]].',
            'Se l’esito è efficace compare [[nc:azioni.chiusa]]: toccalo.',
            'Nel modulo [[firma:titolo]] spunta [[firma:confermo]], scrivi [[firma:password]] e tocca [[firma:firma]].',
          ],
        },
        {
          titolo: 'Aggiungere un commento o un allegato',
          passi: [
            'Apri la non conformità.',
            'In [[nc:commentiAllegati]] scrivi il [[nc:commento]] e tocca [[nc:aggiungiCommento]], oppure tocca [[nc:allegaFile]] per scegliere una foto o un PDF.',
          ],
        },
      ],
      daSapere: [
        'L’elenco mostra di solito [[nc:attive]]. Con [[nc:tutte]] vedi anche quelle chiuse e annullate. Puoi filtrare per gravità e per data di rilevazione.',
        'Una non conformità può nascere da un controllo fuori limite: in quel caso è segnata [[nc:origini.automatica]] e trovi il collegamento alla registrazione.',
        'Se la verifica è [[nc:esiti.non_efficace]], la non conformità torna da sola in trattamento. Mentre è in verifica, [[nc:azioni.riprendi]] la riporta in trattamento senza registrare la verifica.',
        'Il pulsante [[nc:azioni.annullata]] c’è solo per chi può annullare.',
        'Chi ha il ruolo di Dipendente può aprire una non conformità e modificare quelle che ha aperto. Registrare la verifica spetta a chi ha la gestione o l’approvazione. Chiudere o annullare spetta a chi ha l’approvazione. Di solito sono Amministratore e Responsabile HACCP.',
        'Una non conformità chiusa o annullata non si modifica più. Lo [[nc:storico]] mostra tutto quello che è successo.',
        'Con la firma confermi di aver verificato il contenuto. Se il contenuto cambia dopo la firma, la pagina lo segnala.',
      ],
      parole:
        'nc non conformità problema anomalia azione correttiva verifica efficacia chiusura responsabile gravità firma',
    },
    {
      id: 'oggi-emergenze',
      titolo: '[[menu:pagine.emergenze]]',
      pagine: ['/t/$tenantId/emergenze'],
      intro:
        'Se succede qualcosa di grave, qui attivi l’emergenza: si apre una non conformità, i responsabili vengono avvisati e trovi i passi e i contatti scritti dalla tua azienda.',
      procedure: [
        {
          titolo: 'Attivare un’emergenza',
          passi: [
            'Apri [[menu:pagine.emergenze]].',
            'Nel blocco [[emergenze:titolo]] scegli il [[emergenze:tipo]].',
            'Scrivi [[emergenze:motivo]] e tocca [[emergenze:avanti]].',
            'Leggi la domanda di conferma e tocca [[emergenze:attiva]]. Se hai sbagliato tocca [[emergenze:annulla]].',
          ],
        },
        {
          titolo: 'Seguire un’emergenza',
          passi: [
            'Apri l’emergenza dall’elenco [[emergenze:attive]].',
            'Leggi i [[emergenze:contatti]] e i [[emergenze:passi]] da fare.',
            'Quando hai fatto un passo, tocca [[emergenze:fatto]] accanto al passo.',
            'Scrivi una [[emergenze:nota]] e tocca [[emergenze:aggiungiNota]], oppure tocca [[emergenze:foto]] per allegare una fotografia.',
          ],
        },
        {
          titolo: 'Chiudere e stampare',
          passi: [
            'Apri l’emergenza e tocca [[emergenze:chiudi]].',
            'Scrivi com’è andata a finire nel campo [[emergenze:esito]].',
            'Tocca [[emergenze:chiudi]] nel pannello.',
            'Per avere il foglio, scegli [[emergenze:stampa]]: stampa stato, contatti, passi e cronologia, senza i pulsanti.',
          ],
        },
      ],
      daSapere: [
        'Se vedi [[emergenze:nessunTipo]]',
        'L’attivazione e i passi li fa chi può registrare, anche il Dipendente. La chiusura è riservata a chi ha il permesso di approvare, di solito Amministratore e Responsabile HACCP.',
        'La verifica e la firma di chiusura si fanno sulla non conformità collegata: dall’emergenza la apri con il collegamento in alto.',
        'Chi configura i registri trova [[emergenze:gestisciTipi]] in alto nella pagina, per scrivere passi, contatti e persone da avvisare di ogni tipo.',
        'Le emergenze chiuse restano nell’elenco [[emergenze:chiuse]].',
      ],
      parole:
        'emergenza allarme guasto black out richiamo contatti passi attivare chiudere report stampa',
    },
    {
      id: 'oggi-calendario',
      titolo: '[[menu:voci.calendario]]',
      pagine: ['/t/$tenantId/calendario'],
      intro:
        'Il calendario mette insieme i controlli, le manutenzioni, i documenti, la formazione e gli audit della sede, per settimana o per mese.',
      procedure: [
        {
          titolo: 'Guardare il calendario',
          passi: [
            'Apri [[menu:voci.calendario]].',
            'Scegli la [[calendario:vista]]: [[calendario:settimana]] o [[calendario:mese]].',
            'Usa [[calendario:precedente]] e [[calendario:successivo]] per spostarti, [[calendario:oggi]] per tornare ad oggi.',
            'Nella vista mese tocca un giorno: sotto o accanto compare l’elenco delle attività di quel giorno.',
          ],
        },
        {
          titolo: 'Scegliere cosa mostrare',
          passi: [
            'Tocca [[barraStrumenti:filtri]].',
            'In [[calendario:filtri]] togli la spunta ai tipi che non ti servono: per esempio [[calendario:tipi.formazione]] o [[calendario:tipi.audit]].',
          ],
        },
        {
          titolo: 'Aprire un’attività',
          passi: [
            'Tocca la riga dell’attività, se è un collegamento.',
            'Un controllo [[calendario:stati.atteso]] apre la registrazione. Una manutenzione, un documento, un audit o la formazione aprono la loro pagina.',
          ],
        },
      ],
      daSapere: [
        'Sotto ogni attività leggi il tipo e lo stato, per esempio [[calendario:stati.eseguito]], [[calendario:stati.mancato]] o [[calendario:stati.in_scadenza]].',
        'Il calendario fa parte di alcuni piani. Se vedi [[calendario:nonIncluso]] il piano della tua azienda non lo comprende.',
        'Mostra la sede che hai scelto in alto.',
        'È una pagina di consultazione: non si modificano le attività da qui.',
      ],
      parole: 'calendario attività settimana mese scadenze manutenzioni agenda programma',
    },
  ],
};
