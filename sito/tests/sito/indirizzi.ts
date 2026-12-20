export const PORTA_SITO = Number(process.env.PORTA_PROVE ?? 4341);
export const PORTA_SPENTO = PORTA_SITO + 1;
export const PORTA_SMTP = PORTA_SITO + 2;

export const SITO = `http://127.0.0.1:${PORTA_SITO}`;
export const SITO_SPENTO = `http://127.0.0.1:${PORTA_SPENTO}`;

/** Pagine del sito. Se se ne aggiunge una, la prova dei collegamenti lo segnala finché non è qui. */
export const PAGINE = [
  '/',
  '/servizi/',
  '/per-chi-e/',
  '/prezzi/',
  '/domande/',
  '/richiedi-demo/',
  '/richiesta-ricevuta/',
  '/privacy/',
  '/cookie/',
];
export const PAGINA_ASSENTE = '/pagina-che-non-esiste/';
export const PAGINE_LEGALI = ['/privacy/', '/cookie/'];

/** Voci della barra: ognuna apre una pagina. */
export const VOCI = [
  { voce: 'Home', percorso: '/' },
  { voce: 'Servizi', percorso: '/servizi/' },
  { voce: 'Per chi è', percorso: '/per-chi-e/' },
  { voce: 'Prezzi', percorso: '/prezzi/' },
  { voce: 'Domande', percorso: '/domande/' },
];

export const LARGHEZZE = [360, 390, 768, 1024, 1280, 1440, 1920];
