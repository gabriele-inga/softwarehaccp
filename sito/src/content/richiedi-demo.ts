import type { RichiestaDemo } from '../server/campi.ts';

type CampoVisibile = keyof RichiestaDemo;

/** Le voci di «Tipo di attività» e gli errori dei singoli campi sono in src/server/campi.ts: non vanno riscritti qui. */
export const richiediDemo = {
  titolo: 'Richiedi una\u00a0demo di\u00a0veloCCP',
  testo: "Raccontaci che attività hai e che cosa vuoi vedere del programma.",
  dopo: {
    titolo: "Che cosa succede dopo l'invio",
    passi: [
      "La richiesta arriva a noi. Di solito ricevi anche un'email di conferma.",
      "Ti scriviamo per metterci d'accordo sulla demo.",
      'Vedi il programma, fai le tue domande e, se vuoi, parti con la prova gratuita di 21 giorni: la attiviamo noi.',
    ],
    nota: 'Chiedere la demo non ti impegna a comprare.',
  },
  modulo: {
    obbligatori: 'Compila tutti i campi, tranne quelli segnati come facoltativi.',
    facoltativo: 'facoltativo',
    campi: {
      nome: { etichetta: 'Nome' },
      email: { etichetta: 'Email', aiuto: "La usiamo per rispondere a questa richiesta." },
      telefono: { etichetta: 'Telefono', aiuto: 'Se preferisci una telefonata.' },
      attivita: { etichetta: 'Tipo di attività', vuoto: "Scegli dall'elenco" },
      sedi: { etichetta: 'Numero di sedi', aiuto: 'Se sei un consulente, scrivi quante aziende segui.' },
      messaggio: { etichetta: 'Messaggio', aiuto: 'Per esempio: come tieni i registri oggi, che cosa vuoi vedere nella demo, se vuoi la prova gratuita.' },
    } satisfies Record<CampoVisibile, { etichetta: string; aiuto?: string; vuoto?: string }>,
    /** Testo della casella: prima + collegamento + dopo. */
    privacy: { prima: "Ho letto l'", collegamento: { testo: 'informativa sulla privacy', href: '/privacy/' }, dopo: '.' },
    trappola: 'Lascia vuoto questo campo',
    invia: 'Richiedi una demo',
    inCorso: 'Invio in corso…',
  },
  errori: {
    titolo: 'Richiesta non inviata',
    /** Prima del contatto ricevuto dal server, sotto il messaggio di errore. */
    contatto: 'Puoi scriverci a',
    /** `fetch` fallito o risposta illeggibile: titolo al posto di `titolo`, testo seguito dal contatto. */
    titoloIncerto: 'Invio non confermato',
    esitoIncerto: 'Non sappiamo se la richiesta è arrivata. Riprova, oppure scrivici a',
  },
  /** Solo con stato 200 e `ok: true`, insieme al `messaggio` del server. */
  riuscita: {
    titolo: 'Richiesta ricevuta',
    testo: "Ti scriviamo all'email che hai indicato per metterci d'accordo sulla demo.",
    ritorno: { testo: 'Torna alla pagina iniziale', href: '/' },
  },
} as const;
