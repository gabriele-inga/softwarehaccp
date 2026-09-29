import { schemaRispostaUtente } from '@haccp/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
import { api, richiesta } from './client.js';
import { ErroreApi } from './errori.js';

const fetchFinto = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal('fetch', fetchFinto));
afterEach(() => {
  vi.unstubAllGlobals();
  fetchFinto.mockReset();
});

const json = (corpo: unknown, stato = 200) =>
  new Response(JSON.stringify(corpo), {
    status: stato,
    headers: { 'content-type': 'application/json' },
  });

const utente = {
  utente: {
    id: 'u1',
    email: 'mario@example.it',
    nome: 'Mario',
    cognome: null,
    emailVerificata: false,
  },
};

function ultimaChiamata() {
  const [url, init] = fetchFinto.mock.calls.at(-1) ?? [];
  return { url, init: init ?? {}, headers: new Headers(init?.headers) };
}

describe('richiesta', () => {
  it('chiama /api/v1 con cookie della stessa origine e header anti-CSRF', async () => {
    fetchFinto.mockResolvedValue(json(utente));
    await api.get('/me');
    const { url, init, headers } = ultimaChiamata();
    expect(url).toBe('/api/v1/me');
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('same-origin');
    expect(headers.get('x-requested-with')).toBe('haccp');
    expect(init.body).toBeUndefined();
  });

  it('invia il corpo JSON sulle mutazioni', async () => {
    fetchFinto.mockResolvedValue(json(utente));
    await api.post('/auth/login', { email: 'a@b.it', password: 'x' });
    const { init, headers } = ultimaChiamata();
    expect(init.method).toBe('POST');
    expect(headers.get('content-type')).toBe('application/json');
    expect(headers.get('x-requested-with')).toBe('haccp');
    expect(init.body).toBe(JSON.stringify({ email: 'a@b.it', password: 'x' }));
  });

  it('valida la risposta con lo schema condiviso', async () => {
    fetchFinto.mockResolvedValue(json(utente));
    const dati = await api.get('/me', schemaRispostaUtente);
    expect(dati.utente.nome).toBe('Mario');

    fetchFinto.mockResolvedValue(json({ utente: { id: 1 } }));
    await expect(api.get('/me', schemaRispostaUtente)).rejects.toBeInstanceOf(ZodError);
  });

  it('204 ⇒ undefined', async () => {
    fetchFinto.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(api.post('/auth/logout')).resolves.toBeUndefined();
  });

  it('trasforma il corpo di errore di docs/06 in ErroreApi', async () => {
    fetchFinto.mockResolvedValue(
      json(
        {
          errore: {
            codice: 'VALIDAZIONE',
            messaggio: 'Dati non validi',
            dettagli: { email: ['Email non valida'] },
          },
        },
        400,
      ),
    );
    const errore = await richiesta('/auth/registrazione', { metodo: 'POST', corpo: {} }).catch(
      (e: unknown) => e,
    );
    expect(errore).toBeInstanceOf(ErroreApi);
    expect(errore).toMatchObject({
      stato: 400,
      codice: 'VALIDAZIONE',
      message: 'Dati non validi',
      dettagli: { email: ['Email non valida'] },
    });
  });

  it('un errore senza corpo JSON conserva lo stato', async () => {
    fetchFinto.mockResolvedValue(
      new Response('<html>Bad Gateway</html>', { status: 502, statusText: 'Bad Gateway' }),
    );
    await expect(api.get('/me')).rejects.toMatchObject({ stato: 502, codice: 'SCONOSCIUTO' });
  });

  it('rete assente ⇒ ErroreApi con stato 0', async () => {
    fetchFinto.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(api.get('/me')).rejects.toMatchObject({ stato: 0, codice: 'RETE' });
  });

  it("l'annullamento non diventa un errore di rete", async () => {
    fetchFinto.mockRejectedValue(new DOMException('annullata', 'AbortError'));
    await expect(api.get('/me', undefined, new AbortController().signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
