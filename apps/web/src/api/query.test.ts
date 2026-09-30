import { FUNZIONALITA } from '@haccp/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErroreApi } from './errori.js';
import { chiaviQuery, creaQueryClient, queryContesto, queryMe } from './query.js';

const errore = (stato: number, codice = 'X') => new ErroreApi(stato, codice, 'm');

afterEach(() => vi.unstubAllGlobals());

describe('creaQueryClient', () => {
  it('un 401 di sessione su una query chiama suNonAutenticato', async () => {
    const suNonAutenticato = vi.fn();
    const client = creaQueryClient({ suNonAutenticato });
    await expect(
      client.fetchQuery({
        queryKey: ['x'],
        queryFn: () => Promise.reject(errore(401, 'NON_AUTENTICATO')),
      }),
    ).rejects.toBeInstanceOf(ErroreApi);
    expect(suNonAutenticato).toHaveBeenCalledTimes(1);
  });

  it('anche su una mutazione; non per credenziali errate, 403 o 404', async () => {
    const suNonAutenticato = vi.fn();
    const client = creaQueryClient({ suNonAutenticato });
    const muta = (e: ErroreApi) =>
      client
        .getMutationCache()
        .build(client, { mutationFn: () => Promise.reject(e) })
        .execute(undefined)
        .catch(() => undefined);

    await muta(errore(401, 'CREDENZIALI_NON_VALIDE'));
    await muta(errore(403, 'PERMESSO_NEGATO'));
    await muta(errore(404, 'NON_TROVATO'));
    expect(suNonAutenticato).not.toHaveBeenCalled();
    await muta(errore(401, 'NON_AUTENTICATO'));
    expect(suNonAutenticato).toHaveBeenCalledTimes(1);
  });

  it('ritenta le query solo su errori transitori e mai le mutazioni', () => {
    const client = creaQueryClient({ suNonAutenticato: vi.fn() });
    const { queries, mutations } = client.getDefaultOptions();
    const retry = queries?.retry as (n: number, e: unknown) => boolean;
    expect(retry(0, errore(500))).toBe(true);
    expect(retry(1, errore(0))).toBe(true);
    expect(retry(2, errore(500))).toBe(false);
    expect(retry(0, errore(404))).toBe(false);
    expect(retry(0, errore(403))).toBe(false);
    expect(mutations?.retry).toBe(false);
  });
});

describe('query condivise', () => {
  const tenantId = '0b9d6a52-8a4b-4c55-9d0e-6f1f0c2e7a10';
  const contesto = {
    membershipId: '4f0b7c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f',
    statoTenant: 'attivo',
    soloLettura: false,
    ruolo: 'admin',
    sedi: '*',
    permessi: Object.fromEntries(
      FUNZIONALITA.map((f) => [f, { livello: 'gestione', approvazione: true }]),
    ),
    capacita: ['export_completo'],
    piano: 'base',
    funzioni: [],
    limiti: { sedi: 1, storageGb: 5 },
  };

  function rispondi(corpo: unknown) {
    const fetchFinto = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(JSON.stringify(corpo), { status: 200 })),
    );
    vi.stubGlobal('fetch', fetchFinto);
    return fetchFinto;
  }

  it('queryContesto chiama la rotta del tenant e restituisce dati tipizzati', async () => {
    const fetchFinto = rispondi(contesto);
    const client = creaQueryClient({ suNonAutenticato: vi.fn() });
    const dati = await client.fetchQuery(queryContesto(tenantId));
    expect(fetchFinto.mock.calls[0]?.[0]).toBe(`/api/v1/t/${tenantId}/contesto`);
    expect(dati.permessi.registri.livello).toBe('gestione');
    expect(client.getQueryData(chiaviQuery.contesto(tenantId))).toEqual(dati);
  });

  it('una risposta che non rispetta lo schema condiviso è un errore', async () => {
    rispondi({ ...contesto, permessi: {} });
    const client = creaQueryClient({ suNonAutenticato: vi.fn() });
    await expect(client.fetchQuery(queryContesto(tenantId))).rejects.toThrow();
  });

  it('queryMe usa /me', async () => {
    const fetchFinto = rispondi({
      utente: { id: 'u', email: 'a@b.it', nome: 'A', cognome: null, emailVerificata: true },
      membership: [],
      dueFattori: { richiesta: false, attiva: false },
    });
    const dati = await creaQueryClient({ suNonAutenticato: vi.fn() }).fetchQuery(queryMe);
    expect(fetchFinto.mock.calls[0]?.[0]).toBe('/api/v1/me');
    expect(dati.membership).toEqual([]);
  });
});
