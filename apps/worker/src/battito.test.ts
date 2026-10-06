/** Battito del worker (F-015): file aggiornato se il DB risponde, controllo di freschezza. */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { creaDb } from '@haccp/db';
import type {} from '@haccp/db/test/setup-globale';
import { afterAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import { avviaBattito, battitoRecente } from './battito.js';

const { url } = inject('dbTest');
const conn = creaDb(url, { max: 1 });
const cartella = await mkdtemp(join(tmpdir(), 'battito-'));
afterAll(async () => {
  await conn.chiudi();
  await rm(cartella, { recursive: true, force: true });
});

describe('battito del worker', () => {
  it('scrive l’ora se il DB risponde; il controllo accetta solo un battito recente', async () => {
    const file = join(cartella, 'battito');
    const righe: string[] = [];
    const b = avviaBattito({
      db: conn.db,
      file,
      log: (_l, m) => righe.push(m),
      secondi: 3600,
    });
    try {
      expect(await b.giro()).toBe(true);
      expect(Date.parse(await readFile(file, 'utf8'))).toBeGreaterThan(Date.now() - 10_000);
      expect(await battitoRecente(file, 90)).toBe(true);
      expect(righe).toEqual([]);
    } finally {
      b.ferma();
    }
    await writeFile(file, new Date(Date.now() - 120_000).toISOString());
    expect(await battitoRecente(file, 90)).toBe(false);
    expect(await battitoRecente(join(cartella, 'assente'), 90)).toBe(false);
  });

  it('DB non raggiungibile: niente battito, una riga di avviso', async () => {
    const giu = creaDb('postgres://nessuno:x@127.0.0.1:1/nessuno', { max: 1 });
    const file = join(cartella, 'giu');
    const righe: string[] = [];
    const b = avviaBattito({ db: giu.db, file, log: (_l, m) => righe.push(m), secondi: 3600 });
    try {
      expect(await b.giro()).toBe(false);
      expect(await battitoRecente(file, 90)).toBe(false);
      expect(righe).toContain('database non raggiungibile');
    } finally {
      b.ferma();
      await giu.chiudi().catch(() => undefined);
    }
  });
});
