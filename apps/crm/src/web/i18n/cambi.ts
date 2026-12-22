/**
 * Testi del cambio di stato, piano e funzioni (F-353). Ogni effetto scritto qui è ciò che il
 * programma fa davvero (`apps/api`: ambito dell'azienda, sedi, file). Stesse regole di `it.ts`.
 */
const plurale = (n: number, uno: string, molti: string) => (n === 1 ? uno : molti);

const SUBITO = 'Vale subito, anche per chi in questo momento sta usando il programma.';

export const cambi = {
  titolo: 'Stato, piano e funzioni',
  descrizione: 'Quello che cambi qui vale subito nel programma del cliente.',
  stato: 'Stato',
  piano: 'Piano',
  diverse: 'Funzioni diverse dal piano',
  nessunaDiversa: 'Nessuna: ha quelle del suo piano.',
  cambiaStato: 'Cambia lo stato',
  cambiaPiano: 'Cambia il piano',
  cambiaFunzioni: 'Cambia le funzioni',
  fatto: 'Cambio fatto.',
  daA: (da: string, a: string) => `${da} → ${a}`,

  /** Un altro operatore ha cambiato qualcosa mentre il pannello è aperto. */
  cambiatoIntanto: (stato: string, piano: string) =>
    `Mentre il pannello era aperto qualcosa è cambiato. Adesso l’azienda è: ${stato}, piano ${piano}. Qui vedi com’era quando hai aperto: per ripartire da adesso chiudi e riapri.`,
  adesso: (valore: string) => `Adesso: ${valore}`,
  cheCosaFare: 'Che cosa vuoi fare',
  nuovoPiano: 'Nuovo piano',
  scegliPrima: 'Scegli prima che cosa cambiare.',

  passaggi: {
    attiva: 'Attiva dopo la prova',
    sospendi: 'Sospendi',
    riattiva: 'Riattiva',
    disdici: 'Disdici',
    ripristina: 'Ripristina',
  },
  /** Il pulsante che conferma ripete l'azione. */
  conferma: {
    attiva: 'Attiva l’azienda',
    sospendi: 'Sospendi l’azienda',
    riattiva: 'Riattiva l’azienda',
    disdici: 'Disdici l’azienda',
    ripristina: 'Ripristina l’azienda',
    piano: 'Cambia il piano',
    funzioni: 'Cambia le funzioni',
  },

  succede: 'Che cosa succede al cliente',
  effetti: {
    attiva: [
      'Continua a usare tutto come durante la prova: per lui non cambia niente.',
      'Non si può tornare allo stato «In prova».',
    ],
    sospendi: [
      'Vede ed esporta i suoi dati, ma non può più scrivere, modificare o caricare file.',
      'Non può compilare i registri: avvisalo prima.',
      SUBITO,
      'Puoi riattivarlo quando vuoi: non perde niente.',
    ],
    riattiva: ['Può di nuovo scrivere, modificare e caricare file.', SUBITO],
    disdici: [
      'Nessuno entra più in questa azienda, nemmeno per leggere o esportare.',
      'Prima di confermare, controlla che abbia scaricato i dati che gli servono.',
      'Si fermano anche i controlli automatici del programma.',
      SUBITO,
      'Questo cambio non cancella i dati. Se è un errore, con «Ripristina» torna in sola lettura.',
    ],
    ripristina: [
      'Rientra nella sua azienda e ritrova i suoi dati, ma solo per leggerli ed esportarli.',
      'Per farlo scrivere di nuovo serve poi «Riattiva».',
    ],
  },
  rapportoAParte: 'Il «Rapporto con noi» non cambia da solo: se serve, aggiornalo tu.',

  perde: 'Perde',
  guadagna: 'In più',
  nienteCambia: 'Nessuna funzione in più o in meno: per il cliente non cambia niente.',
  stesseFunzioni: 'Le funzioni restano le stesse.',
  restano: 'I dati già scritti restano salvati.',
  senzaEffetto:
    'Queste sono nell’elenco del piano, ma oggi nel programma non accendono e non spengono niente:',
  eccezioniRestano:
    'Le funzioni che gli hai dato o tolto a parte restano come sono: qui sopra ne è già tenuto conto.',
  sedi: (ha: number, limite: number | null) =>
    limite === null
      ? `Sedi attive: ne ha ${String(ha)}, il piano nuovo non ha limite.`
      : `Sedi attive: ne ha ${String(ha)}, il piano nuovo ne permette ${String(limite)}.`,
  troppeSedi: 'Quelle che ha restano e funzionano, ma non può aggiungerne altre.',
  file: (occupa: string | null, limiteGb: number | null) =>
    `Spazio per i file: ${occupa === null ? 'quanto ne occupa non si sa ancora' : `ne occupa ${occupa}`}, ${
      limiteGb === null
        ? 'il piano nuovo non ha limite'
        : `il piano nuovo arriva a ${String(limiteGb)} GB`
    }.`,
  troppiFile: 'I file che ha restano, ma non può caricarne altri.',

  funzioniTitolo: 'Funzioni incluse',
  scelte: {
    piano: (inclusa: boolean) => `Come da piano (${inclusa ? 'inclusa' : 'non inclusa'})`,
    si: 'Inclusa',
    no: 'Tolta',
  },

  leggera: 'Che cosa leggerà il cliente',
  leggeraDove:
    'Chi può aprire il registro del programma troverà questo cambio, con autore «veloCCP». Aprendolo legge:',
  primaEDopo: (prima: string, dopo: string) => `Prima: ${prima}. Dopo: ${dopo}.`,
  valoriFunzioni: 'Con le funzioni di prima e quelle di dopo.',
  nonLegge: 'Non legge il tuo nome né il motivo che scrivi qui sotto.',
  soloSeRipristinata: 'Finché è disdetta non può entrare: la leggerà solo se la ripristini.',
  causale: 'Frase per il cliente',

  attesa: {
    pulsante: 'Invio in corso…',
    avviso:
      'Invio in corso: aspetta l’esito. Anche se esci dalla pagina, il cambio può essere fatto lo stesso.',
  },

  perConfermare: 'Per confermare',
  motivo: 'Motivo, solo per noi',
  aiutoMotivo:
    'Almeno 10 caratteri. Lo leggono tutti gli operatori del CRM e non si può più cambiare né cancellare. Non scrivere dati personali.',
  motivoCorto: 'Scrivi almeno 10 caratteri.',
  motivoLungo: (n: number) =>
    `Al massimo 500 caratteri: ${plurale(n, 'togline 1', `togline ${String(n)}`)}.`,
  scriviNome: 'Scrivi il nome dell’azienda',
  nomeDaScrivere: 'Il nome da scrivere, uguale anche nelle maiuscole:',
  nomeVuoto: 'Scrivi il nome che vedi qui sopra.',
  codice: 'Codice a 6 cifre dell’app',

  errori: {
    nomeDiverso: 'Il nome non è uguale a quello qui sopra. Controlla maiuscole e punteggiatura.',
    codiceSbagliato:
      'Codice sbagliato o già usato. Aspetta che l’app ne mostri uno nuovo. Dopo 5 errori si esce dal CRM.',
    cambiatoNelFrattempo:
      'Questa volta non è stato cambiato niente: il valore era già cambiato, da un altro operatore o dal tuo invio di prima. Guarda in cima alla finestra com’è adesso. Se serve ancora, scegli di nuovo e scrivi un codice nuovo.',
    nonAmmesso:
      'Questo cambio non è possibile e non è stato fatto. Ricarica la pagina per vedere quali cambi puoi fare adesso.',
    datiNonValidi:
      'Il servizio non ha accettato i dati e non ha cambiato niente. Riscrivi il motivo a mano, senza incollarlo, poi scrivi un codice nuovo.',
    occupato:
      'Non è stato cambiato niente: questa azienda è in uso proprio adesso. Aspetta qualche secondo, scrivi il codice che vedi nell’app e riprova.',
    forseFatto:
      'La risposta non è arrivata: il cambio potrebbe essere già stato fatto. Ricarica la pagina e guarda com’è adesso prima di riprovare.',
  },
} as const;
