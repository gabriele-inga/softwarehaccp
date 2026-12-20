import { createHash } from 'node:crypto';
import type { Errori } from './campi.ts';

export type Codice =
  | 'richiesta_non_valida' | 'origine_non_valida' | 'metodo_non_ammesso' | 'richiesta_troppo_grande'
  | 'formato_non_ammesso' | 'dati_non_validi' | 'non_accettata' | 'troppo_veloce' | 'troppi_invii'
  | 'invio_fallito' | 'servizio_non_configurato' | 'errore_interno';

/** Niente inviti a scriverci qui: il contatto lo aggiunge sempre chi mostra il messaggio. */
const ERRORI: Record<Codice, { stato: number; messaggio: string }> = {
  richiesta_non_valida: { stato: 400, messaggio: 'Non siamo riusciti a leggere la richiesta. Ricarica la pagina e riprova.' },
  origine_non_valida: { stato: 403, messaggio: 'La richiesta non risulta partita dal nostro sito. Ricarica la pagina e riprova.' },
  metodo_non_ammesso: { stato: 405, messaggio: 'Per chiedere una demo usa il modulo nel sito.' },
  richiesta_troppo_grande: { stato: 413, messaggio: 'La richiesta è troppo lunga. Accorcia il messaggio e riprova.' },
  formato_non_ammesso: { stato: 415, messaggio: 'Per chiedere una demo usa il modulo nel sito.' },
  dati_non_validi: { stato: 422, messaggio: 'Controlla i campi segnalati e invia di nuovo.' },
  non_accettata: { stato: 422, messaggio: 'La richiesta non è stata inviata: sembra compilata da un programma automatico.' },
  troppo_veloce: { stato: 422, messaggio: 'La richiesta non è ancora partita. Aspetta qualche secondo e invia di nuovo.' },
  troppi_invii: { stato: 429, messaggio: 'Hai già inviato più richieste. Riprova più tardi.' },
  invio_fallito: { stato: 502, messaggio: 'La richiesta non è partita per un problema nostro. Riprova tra qualche minuto.' },
  servizio_non_configurato: { stato: 503, messaggio: 'In questo momento il modulo non può inviare richieste.' },
  errore_interno: { stato: 500, messaggio: 'La richiesta non è partita per un problema nostro. Riprova tra qualche minuto.' },
};

const NOMI_CAMPI = {
  nome: 'Nome', email: 'Email', telefono: 'Telefono', attivita: 'Tipo di attività',
  sedi: 'Numero di sedi', messaggio: 'Messaggio', privacy: 'Privacy',
} as const;

const STILE =
  'body{margin:0;padding:48px 20px;background:#dcedf8;color:#10294a;font:16px/26px system-ui,sans-serif}' +
  'main{max-width:640px;margin:0 auto;padding:24px;background:#fff;border-radius:16px}' +
  'h1{margin:0 0 12px;font-size:28px;line-height:34px}a{color:#275186}' +
  'a:focus-visible{outline:2px solid #275186;outline-offset:2px}';
const IMPRONTA_STILE = createHash('sha256').update(STILE).digest('base64');

const COMUNI = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Robots-Tag': 'noindex',
};

const html = (t: string) =>
  t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const json = (stato: number, corpo: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(corpo), {
    status: stato,
    headers: { ...COMUNI, 'Content-Type': 'application/json; charset=utf-8', ...extra },
  });

export function riuscita(comeJson: boolean, conferma: boolean): Response {
  if (!comeJson) {
    return new Response(null, { status: 303, headers: { ...COMUNI, Location: '/richiesta-ricevuta/' } });
  }
  return json(200, {
    ok: true,
    conferma,
    messaggio: conferma
      ? "Ti abbiamo mandato un'email di conferma."
      : "La richiesta ci è arrivata: non devi rifare nulla. L'email di conferma però non è partita.",
  });
}

export function errore(
  comeJson: boolean,
  codice: Codice,
  contatto: string,
  opzioni: { errori?: Errori; intestazioni?: Record<string, string> } = {},
): Response {
  const { stato, messaggio } = ERRORI[codice];
  if (comeJson) {
    return json(stato, { ok: false, codice, messaggio, ...(opzioni.errori && { errori: opzioni.errori }), contatto }, opzioni.intestazioni);
  }

  const voci = Object.entries(opzioni.errori ?? {})
    .map(([campo, testo]) => `<li><strong>${NOMI_CAMPI[campo as keyof typeof NOMI_CAMPI]}:</strong> ${html(testo)}</li>`)
    .join('');
  const recapito = contatto.includes('@')
    ? `<a href="mailto:${html(encodeURIComponent(contatto).replace('%40', '@'))}">${html(contatto)}</a>`
    : html(contatto);
  const pagina = `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Richiesta non inviata | veloCCP</title><style>${STILE}</style></head><body><main><h1>Richiesta non inviata</h1><p>${html(messaggio)}</p>${voci && `<ul>${voci}</ul>`}<p>Torna al modulo con il tasto Indietro del browser: di solito ritrovi ciò che avevi scritto.</p><p>Puoi scriverci a ${recapito}.</p><p><a href="/">Vai alla pagina iniziale</a></p></main></body></html>`;
  return new Response(pagina, {
    status: stato,
    headers: {
      ...COMUNI,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; style-src 'sha256-${IMPRONTA_STILE}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      ...opzioni.intestazioni,
    },
  });
}
