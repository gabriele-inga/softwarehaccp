/** F-343, L-20: quali errori del database diventano 503 e che cosa resta nel log. */
import Fastify from 'fastify';
import { expect, it } from 'vitest';
import { gestoreErrori } from './errori.js';
import { opzioniLog } from './log.js';

const LIVELLO = { warn: 40, error: 50 };

/** Risposta e righe di log quando una rotta lancia un errore con quel codice. */
async function lancia(codice: string | undefined, messaggio: string) {
  const righe: { level: number; msg: string; err?: { code?: string; message: string } }[] = [];
  const app = Fastify(
    opzioniLog('warn', { write: (r) => righe.push(JSON.parse(r) as (typeof righe)[number]) }),
  );
  app.setErrorHandler(gestoreErrori);
  app.get('/', () => {
    throw Object.assign(new Error(messaggio), codice === undefined ? {} : { code: codice });
  });
  const risposta = await app.inject('/');
  await app.close();
  return { risposta, righe };
}

it.each([
  ['55P03', 'canceling statement due to lock timeout', LIVELLO.warn, 'non ottenuto in tempo'],
  ['57014', 'canceling statement due to user request', LIVELLO.error, 'annullata'],
  ['57014', 'canceling statement due to statement timeout', LIVELLO.error, 'annullata'],
])(
  '%s, «%s»: 503 e riga di log con codice e messaggio',
  async (codice, messaggio, level, frase) => {
    const { risposta, righe } = await lancia(codice, messaggio);
    expect(risposta.statusCode).toBe(503);
    expect(risposta.headers['retry-after']).toBe('2');
    expect(risposta.json()).toMatchObject({ errore: { codice: 'OCCUPATO' } });
    expect(risposta.body).not.toContain('canceling');
    expect(righe).toHaveLength(1);
    expect(righe[0]).toMatchObject({ level, err: { code: codice, message: messaggio } });
    expect(righe[0]?.msg).toContain(frase);
  },
);

it.each([undefined, '40P01', '23505', '57P01', 'CONNECTION_CLOSED'])(
  'ogni altro errore imprevisto resta 500 (codice %s)',
  async (codice) => {
    const { risposta, righe } = await lancia(codice, 'dettaglio interno');
    expect(risposta.statusCode).toBe(500);
    expect(risposta.headers['retry-after']).toBeUndefined();
    expect(risposta.json()).toMatchObject({ errore: { codice: 'ERRORE_INTERNO' } });
    expect(risposta.body).not.toContain('dettaglio interno');
    expect(righe[0]).toMatchObject({ level: LIVELLO.error, msg: 'errore imprevisto' });
  },
);
