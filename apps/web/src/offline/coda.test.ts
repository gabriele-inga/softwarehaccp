/** Coda offline (F-037): aggiunta, invio in blocco, errori conservati, rete assente. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { archivioInMemoria, coda, sincronizza, usaArchivio } from './coda.js';

const T = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const S = '5a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P = '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const id = (n: number) => `${String(n).padStart(8, '0')}-4b5a-4c6d-8e7f-9a0b1c2d3e4f`;
const corpo = (n: number) => ({
  id: id(n),
  puntoId: P,
  eseguitaIl: '2026-10-06T08:00:00.000Z',
  valori: { eseguita: true },
});
const U = 'utente-a';
const fetchFinto = vi.fn<typeof fetch>();
beforeEach(async () => {
  vi.stubGlobal('fetch', fetchFinto);
  await usaArchivio(archivioInMemoria());
});
afterEach(() => {
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

describe('coda offline', () => {
  it('le salvate escono, le rifiutate restano con l’errore; offline e ora del dispositivo inviati', async () => {
    await coda.aggiungi(T, S, corpo(1));
    await coda.aggiungi(T, S, corpo(2));
    expect(coda.voci()).toHaveLength(2);
    const inviati: { registrazioni: { offline: boolean; salvataIl: string }[] }[] = [];
    fetchFinto.mockImplementation((url, init) => {
      expect(String(url)).toBe(`/api/v1/t/${T}/sedi/${S}/registrazioni/sync`);
      inviati.push(JSON.parse(String(init?.body)) as (typeof inviati)[number]);
      return Promise.resolve(
        new Response(
          JSON.stringify({
            risultati: [
              { id: id(1), stato: 'salvata', esito: null, errore: null },
              {
                id: id(2),
                stato: 'errore',
                esito: null,
                errore: { codice: 'PUNTO_NON_CONFIGURATO', messaggio: 'x' },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
    });
    expect(await sincronizza(U)).toEqual({ inviate: 1, errori: 1 });
    expect(inviati[0]?.registrazioni[0]?.offline).toBe(true);
    expect(inviati[0]?.registrazioni[0]?.salvataIl).toMatch(/^\d{4}-/);
    expect(coda.voci().map((v) => [v.id, v.errore?.codice])).toEqual([
      [id(2), 'PUNTO_NON_CONFIGURATO'],
    ]);
    // Le voci con errore non si rimandano da sole.
    fetchFinto.mockClear();
    await sincronizza(U);
    expect(fetchFinto).not.toHaveBeenCalled();
  });

  it('senza rete le voci restano in coda', async () => {
    await coda.aggiungi(T, S, corpo(3));
    fetchFinto.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await sincronizza(U)).toEqual({ inviate: 0, errori: 0 });
    expect(coda.voci().map((v) => v.id)).toEqual([id(3)]);
  });

  it('F-095: si inviano solo le voci dell’autore; riprova ed elimina', async () => {
    await coda.aggiungi(T, S, corpo(4), { utenteId: 'utente-b', nome: 'Frigo' });
    expect(coda.voci()[0]?.nome).toBe('Frigo');
    expect(await sincronizza(U)).toEqual({ inviate: 0, errori: 0 });
    expect(fetchFinto).not.toHaveBeenCalled();

    fetchFinto.mockResolvedValue(
      new Response(
        JSON.stringify({
          risultati: [
            {
              id: id(4),
              stato: 'errore',
              esito: null,
              errore: { codice: 'PUNTO_NON_CONFIGURATO', messaggio: 'x' },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    expect(await sincronizza('utente-b')).toEqual({ inviate: 0, errori: 1 });
    await coda.riprova(id(4));
    expect(coda.voci()[0]?.errore).toBeNull();
    await coda.elimina(id(4));
    expect(coda.voci()).toEqual([]);
  });
});
