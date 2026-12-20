import { afterEach, describe, expect, it, vi } from 'vitest';
import * as z from 'zod/mini';
import { richiesta } from './client.js';
import { ErroreApi } from './errori.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

function fingi(risposta: Response | Error) {
  const finto = vi.fn((indirizzo: string, opzioni: RequestInit) => {
    void indirizzo;
    void opzioni;
    return risposta instanceof Error ? Promise.reject(risposta) : Promise.resolve(risposta);
  });
  vi.stubGlobal('fetch', finto);
  return finto;
}

const json = (stato: number, corpo: unknown, intestazioni: Record<string, string> = {}) =>
  new Response(JSON.stringify(corpo), { status: stato, headers: intestazioni });

async function errore(promessa: Promise<unknown>): Promise<ErroreApi> {
  try {
    await promessa;
  } catch (e) {
    if (e instanceof ErroreApi) return e;
    throw e;
  }
  throw new Error('la richiesta doveva fallire');
}

describe('client del servizio', () => {
  it('stessa origine, cookie, intestazione anti-CSRF; le letture non hanno corpo', async () => {
    const finto = fingi(json(200, { a: 1 }));
    await expect(richiesta('/sessione', { schema: z.object({ a: z.number() }) })).resolves.toEqual({
      a: 1,
    });
    const [indirizzo, opzioni] = finto.mock.calls[0] ?? [];
    expect(indirizzo).toBe('/api/sessione');
    expect(opzioni?.credentials).toBe('same-origin');
    expect(opzioni?.cache).toBe('no-store');
    expect(opzioni?.body).toBeUndefined();
    expect(opzioni?.headers).toMatchObject({ 'x-requested-with': 'crm' });
  });

  it('le modifiche hanno sempre un corpo JSON, anche vuoto', async () => {
    const finto = fingi(new Response(null, { status: 204 }));
    await expect(richiesta('/uscita', { metodo: 'POST' })).resolves.toBeUndefined();
    const opzioni = finto.mock.calls[0]?.[1];
    expect(opzioni?.body).toBe('{}');
    expect(opzioni?.headers).toMatchObject({
      'content-type': 'application/json',
      'x-requested-with': 'crm',
    });
  });

  it('un rifiuto diventa ErroreApi con stato, codice e attesa del 429', async () => {
    fingi(json(429, { errore: { codice: 'TROPPI_TENTATIVI' } }, { 'retry-after': '900' }));
    const e = await errore(richiesta('/accesso/password', { metodo: 'POST', corpo: {} }));
    expect([e.stato, e.codice, e.riprovaTraSecondi]).toEqual([429, 'TROPPI_TENTATIVI', 900]);
  });

  it('503 OCCUPATO: codice e attesa da Retry-After', async () => {
    fingi(
      json(
        503,
        { errore: { codice: 'OCCUPATO', messaggio: 'Servizio occupato: riprova tra poco' } },
        { 'retry-after': '2' },
      ),
    );
    const e = await errore(richiesta('/accesso/password', { metodo: 'POST', corpo: {} }));
    expect([e.stato, e.codice, e.riprovaTraSecondi]).toEqual([503, 'OCCUPATO', 2]);
    // Il messaggio del servizio non entra nell'errore: le frasi stanno in it.ts.
    expect(e.message).not.toContain('occupato');
  });

  it('corpo d’errore assente o strano: codice SCONOSCIUTO, mai il testo del servizio', async () => {
    fingi(new Response('<html>errore del proxy</html>', { status: 502 }));
    const e = await errore(richiesta('/sessione'));
    expect([e.stato, e.codice]).toEqual([502, 'SCONOSCIUTO']);
    expect(e.message).not.toContain('proxy');
  });

  it('rete assente: ErroreApi con stato 0', async () => {
    fingi(new TypeError('Failed to fetch'));
    const e = await errore(richiesta('/sessione'));
    expect([e.stato, e.codice]).toEqual([0, 'RETE']);
  });

  it('una risposta con forma diversa da quella attesa viene rifiutata', async () => {
    fingi(json(200, { a: 'testo' }));
    const e = await errore(richiesta('/sessione', { schema: z.object({ a: z.number() }) }));
    expect(e.codice).toBe('RISPOSTA_INATTESA');
  });
});
