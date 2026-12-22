/**
 * Testi del lavoro commerciale (F-351): note, promemoria, referenti, etichette e dati commerciali.
 * Stesse regole di `it.ts`: italiano semplice, con il «tu».
 */
const plurale = (n: number, uno: string, molti: string) => (n === 1 ? uno : molti);

/** Le copie di sicurezza tengono i dati più a lungo: la conferma non dice mai «per sempre». */
const DOVE_RESTA =
  'Dal CRM non si può annullare. Sparisce subito dalle pagine e dopo 30 giorni dal database. Nelle copie di sicurezza resta fino alla loro scadenza.';

export const lavoro = {
  comune: {
    salva: 'Salva',
    salvataggio: 'Salvataggio…',
    modifica: 'Modifica',
    elimina: 'Elimina',
    eliminazione: 'Eliminazione…',
    nonAttivo: (nome: string) => `${nome} (non più attivo)`,
    aziendaTolta: 'Azienda non più presente',
    uscita: {
      chiudi: 'Chiudi',
      conferma: 'Vuoi uscire senza salvare?',
      spiegazione: 'Quello che hai scritto andrà perso.',
      resta: 'Resta qui',
      esci: 'Esci senza salvare',
    },
  },

  errori: {
    promemoriaChiuso:
      'Questo promemoria è già chiuso: forse l’ha chiuso l’altro titolare, oppure l’invio di prima era arrivato. Aggiorna la pagina.',
    promemoriaNonChiuso: 'Questo promemoria è già aperto. Aggiorna la pagina.',
    etichettaDoppia: 'Esiste già un’etichetta con questo nome.',
    chiaveGiaUsata:
      'L’invio di prima era già arrivato. Guarda nell’elenco: se manca qualcosa, salva di nuovo.',
    assegnatarioNonAttivo: 'Questa persona non è più attiva nel CRM. Scegline un’altra.',
    troppeEtichette: 'Ci sono già troppe etichette. Togline una e riprova.',
    troppiReferenti: 'Questa azienda ha già 50 referenti. Eliminane uno e riprova.',
  },

  /** Note, promemoria e referenti cambiati da un altro mentre erano aperti (F-356). */
  conflitto: {
    avviso: 'È cambiato intanto',
    salvaLoStesso: 'Salva lo stesso',
    eliminaLoStesso: 'Elimina lo stesso',
    togliLoStesso: 'Togli lo stesso',
    daRileggere:
      'Non è stato salvato niente: intanto è cambiato, ma non riusciamo a leggere com’è adesso. Riprova.',
    giaEliminato: 'È già stato eliminato.',
    eliminando: 'Non è stato eliminato niente. Se elimini lo stesso, elimini questa versione.',
    nota: {
      cambiata: 'Questa nota è cambiata dopo che l’hai aperta. Adesso c’è scritto:',
      salvando:
        'Il tuo testo non è ancora salvato. Se salvi lo stesso, prende il posto di questo, che non si potrà più recuperare.',
      sparita:
        'Questa nota è stata eliminata dopo che l’hai aperta. Il tuo testo è ancora qui: puoi copiarlo o salvarlo come nota nuova.',
      salvaNuova: 'Salva come nota nuova',
    },
    promemoria: {
      cambiato: 'Questo promemoria è cambiato dopo che l’hai aperto. Adesso è così:',
      chiuso: 'Questo promemoria è già stato segnato come fatto o tolto.',
      chiusoConTesto:
        'Questo promemoria è già stato segnato come fatto o tolto. Quello che hai scritto è ancora qui: se ti serve, copialo prima di chiudere.',
      togliendo: 'Non è stato tolto. Se lo togli lo stesso, togli questa versione.',
    },
    referente: {
      cambiato: 'Questo referente è cambiato dopo che l’hai aperto. Adesso è così:',
      sparito:
        'Questo referente è stato eliminato dopo che l’hai aperto. Quello che hai scritto è ancora qui: se ti serve, copialo prima di chiudere.',
      si: 'Sì',
      no: 'No',
    },
    /** Nel modulo ancora aperto, prima di salvare. */
    intanto: 'È cambiato mentre lo stavi modificando. Adesso è così:',
    intantoVersione: 'Quello che hai scritto è ancora qui. Quando salvi, decidi tu quale tenere.',
    intantoCampi: 'Se salvi, cambiano solo i campi che hai modificato tu: gli altri restano così.',
    intantoTutto: 'Se salvi, il nome e il colore che vedi qui sotto prendono il posto di questi.',
    salvandoCampi:
      'Le tue modifiche non sono ancora salvate. Se salvi lo stesso, cambiano solo i campi che hai modificato tu: gli altri restano così.',
  },

  note: {
    titolo: 'Note',
    nuova: 'Scrivi una nota',
    aiuto: 'La leggono tutti gli operatori del CRM.',
    tipo: 'Tipo di nota',
    tipi: {
      telefonata: 'Telefonata',
      email: 'Email',
      demo: 'Demo',
      accordo: 'Accordo',
      altro: 'Altro',
    },
    salva: 'Salva la nota',
    elenco: 'Note dell’azienda',
    vuota: 'Ancora nessuna nota.',
    precedenti: 'Mostra le note precedenti',
    autore: (nome: string, quando: string) => `${nome}, ${quando}`,
    modificata: (nome: string, quando: string) => `modificata da ${nome}, ${quando}`,
    modificaTitolo: 'Modifica la nota',
    testo: 'Testo',
    troppoLunga: (n: number) =>
      `Al massimo 5.000 caratteri: ${plurale(n, 'togline 1', `togline ${String(n)}`)}.`,
    eliminaTitolo: 'Eliminare la nota?',
    eliminaTesto: DOVE_RESTA,
  },

  promemoria: {
    titolo: 'Promemoria',
    titoloDocumento: 'Promemoria',
    sottotitolo: 'Le cose da fare con i clienti. Se ne crea uno dalla scheda dell’azienda.',
    nuovo: 'Nuovo promemoria',
    modificaTitolo: 'Modifica il promemoria',
    cheCosa: 'Che cosa c’è da fare',
    quando: 'Quando',
    dataNonValida: 'Scegli una data.',
    chi: 'Chi lo fa',
    senzaOperatori: 'Non riusciamo a leggere l’elenco degli operatori.',
    vuotoAzienda: 'Nessun promemoria aperto per questa azienda.',
    diChi: 'Di chi',
    tutti: 'Tutti',
    vista: 'Quali promemoria',
    viste: { aperti: 'Da fare', fatti: 'Fatti' },
    gruppi: {
      scaduti: 'Scaduti',
      oggi: 'Oggi',
      prossimi: 'Prossimi 7 giorni',
      piuAvanti: 'Più avanti',
    },
    fattiElenco: 'Fatti negli ultimi 30 giorni',
    vuoto: {
      titolo: 'Niente da fare, per ora',
      testo: 'I promemoria si creano dalla scheda di un’azienda.',
      vai: 'Vai ai clienti',
    },
    vuotoFatti: 'Nessun promemoria fatto negli ultimi 30 giorni.',
    tagliato: 'Qui ci sono i primi 200. Per vedere gli altri scegli una persona.',
    scaduto: (giorni: number, data: string) =>
      `Scaduto da ${plurale(giorni, '1 giorno', `${String(giorni)} giorni`)} (${data})`,
    perOggi: 'Oggi',
    domani: 'Domani',
    per: (data: string) => `Per il ${data}`,
    fattoDa: (nome: string | null, quando: string) =>
      nome === null ? `Fatto il ${quando}` : `Fatto da ${nome} il ${quando}`,
    segnaFatto: 'Segna come fatto',
    /** Nome completo per i lettori di schermo: in un elenco i pulsanti sono tutti uguali. */
    di: (azione: string, titolo: string) => `${azione}: ${titolo}`,
    riapri: 'Riapri',
    togli: 'Togli il promemoria',
    togliTitolo: 'Togliere il promemoria?',
    togliTesto: 'Non comparirà più negli elenchi. Resta scritto nel registro che l’hai tolto.',
    togliConferma: 'Togli',
  },

  fatto: {
    titolo: 'Promemoria fatto',
    comeAndata: 'Com’è andata?',
    aiuto: 'Facoltativo. Se scrivi qualcosa, diventa una nota dell’azienda.',
    risentirlo: 'Crea un promemoria per risentirlo',
    conferma: 'Segna come fatto',
    /** Il primo passo è riuscito e il secondo no. */
    soloMeta: 'Il promemoria è segnato come fatto, ma quello nuovo non è stato creato.',
    riprovaNuovo: 'Crea quello nuovo',
    giaChiuso: 'Questo promemoria risulta già chiuso.',
    giaChiusoConTesto:
      'Questo promemoria risulta già chiuso, e il testo che hai scritto potrebbe non essere stato salvato. Copialo prima di chiudere, poi guarda nelle note: se non c’è, incollalo in una nota nuova.',
  },

  commerciale: {
    titolo: 'Rapporto con l’azienda',
    modifica: 'Modifica il rapporto',
    vaiAModificare: 'Vai a modificare rapporto e referenti',
    stato: 'Rapporto con noi',
    fineProva: 'Fine della prova',
    aiutoFineProva: 'È un nostro appunto: non cambia niente nel programma del cliente.',
    proponiDaIscrizione: (data: string, giorni: number, passata: boolean) =>
      `Metti ${data} (${String(giorni)} giorni dall’iscrizione${passata ? ', già passata' : ''})`,
    proponiDaOggi: (data: string, giorni: number) =>
      `Metti ${data} (${String(giorni)} giorni da oggi)`,
    assegnatario: 'Chi lo segue',
    nessuno: 'Nessuno',
  },

  referenti: {
    titolo: 'Referenti',
    inAlto: 'I suoi contatti sono in alto, in «Chi chiamare».',
    aggiungi: 'Aggiungi un referente',
    modifica: 'Modifica il referente',
    nuovoTitolo: 'Nuovo referente',
    nome: 'Nome e cognome',
    ruolo: 'Ruolo',
    telefono: 'Telefono',
    telefonoNonValido: 'Scrivi solo il numero: almeno 3 cifre, senza parole.',
    email: 'Email',
    principale: 'È la persona da chiamare per prima',
    eliminaTitolo: 'Eliminare il referente?',
    eliminaTesto: DOVE_RESTA,
  },

  etichette: {
    titolo: 'Etichette',
    descrizione: 'Servono a raggruppare i clienti nell’elenco. Le vedono solo gli operatori.',
    scegli: 'Scegli le etichette',
    nessunaScelta: 'Nessuna etichetta.',
    nessuna: 'Non c’è ancora nessuna etichetta.',
    gestisci: 'Crea o modifica le etichette',
    troppe: 'Al massimo 20 etichette per azienda.',
    nuova: 'Nuova etichetta',
    modificaTitolo: 'Modifica l’etichetta',
    nome: 'Nome',
    colore: 'Colore',
    colori: {
      neutro: 'Grigio',
      info: 'Azzurro',
      successo: 'Verde',
      attenzione: 'Giallo',
      critico: 'Rosso',
    },
    elenco: 'Tutte le etichette',
    usata: (n: number) =>
      n === 0 ? 'Non usata' : `Usata da ${plurale(n, '1 azienda', `${String(n)} aziende`)}`,
    eliminaTitolo: (nome: string) => `Eliminare «${nome}»?`,
    eliminaTesto: (n: number) =>
      n === 0
        ? 'Nessuna azienda la usa.'
        : `Si toglie da ${plurale(n, '1 azienda', `${String(n)} aziende`)}. Le aziende restano.`,
  },
};
