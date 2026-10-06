/** Dati di riferimento sul dispositivo (F-095): copia salvata, usata solo senza rete. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ErroreApi } from '../api/errori.js';
import {
  conCopia,
  riferimenti,
  riferimentiInMemoria,
  usaRiferimenti,
  VERSIONE_RIFERIMENTI,
} from './riferimenti.js';

const schema = z.object({ n: z.number() });
const senzaRete = () => Promise.reject(new ErroreApi(0, 'RETE', 'Connessione non disponibile'));
beforeEach(() => {
  usaRiferimenti(riferimentiInMemoria());
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('riferimenti offline', () => {
  it('salva a ogni lettura riuscita e senza rete restituisce l’ultima copia', async () => {
    expect(await conCopia('/x', schema, () => Promise.resolve({ n: 1 }))).toEqual({ n: 1 });
    expect(await conCopia('/x', schema, () => Promise.resolve({ n: 2 }))).toEqual({ n: 2 });
    expect(await conCopia('/x', schema, senzaRete)).toEqual({ n: 2 });
  });

  it('senza copia, o con un errore che non è di rete, l’errore passa', async () => {
    await expect(conCopia('/y', schema, senzaRete)).rejects.toMatchObject({ stato: 0 });
    await riferimenti.scrivi('/y', { n: 1 });
    await expect(
      conCopia('/y', schema, () => Promise.reject(new ErroreApi(403, 'VIETATO', 'no'))),
    ).rejects.toMatchObject({ stato: 403 });
  });

  it('ignora copie di un’altra versione o di forma diversa; si svuota all’uscita', async () => {
    const archivio = riferimentiInMemoria();
    usaRiferimenti(archivio);
    await archivio.scrivi({
      chiave: '/v',
      versione: VERSIONE_RIFERIMENTI + 1,
      salvataIl: '2026-10-06T08:00:00.000Z',
      dati: { n: 1 },
    });
    expect(await riferimenti.leggi('/v', schema)).toBeUndefined();
    await riferimenti.scrivi('/v', { n: 'non un numero' });
    expect(await riferimenti.leggi('/v', schema)).toBeUndefined();
    await riferimenti.scrivi('/v', { n: 3 });
    expect((await riferimenti.leggi('/v', schema))?.dati).toEqual({ n: 3 });
    await riferimenti.svuota();
    expect(await riferimenti.leggi('/v', schema)).toBeUndefined();
  });
});
