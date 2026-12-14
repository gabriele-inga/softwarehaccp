/**
 * F-015: log JSON con request-id, tenant e utente (solo id), senza cookie, IP né query string;
 * `/health` e `/ready`; errori imprevisti segnalati al tracciamento (se configurato).
 */
import type { ContestoErrore, TracciatoErrori } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../test/app-test.js';
import { scenario } from '../test/scenario.js';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { battitoWorkerDaFile, opzioniLog } from './osservabilita.js';

let workerVivo = true;

const righe: Record<string, unknown>[] = [];
const segnalati: { errore: unknown; contesto: ContestoErrore }[] = [];
const tracciato: TracciatoErrori = {
  cattura: (errore, contesto) => {
    segnalati.push({ errore, contesto });
    return Promise.resolve();
  },
};
const appTest = creaAppTest({
  battitoWorker: () => Promise.resolve(workerVivo),
  fastify: opzioniLog('info', {
    write: (r: string) => {
      righe.push(JSON.parse(r) as Record<string, unknown>);
    },
  }),
  tracciatoErrori: tracciato,
});
afterAll(appTest.chiudi);
appTest.app.get('/api/v1/prova-errore', () => {
  throw new Error('rotto per mario@esempio.it');
});
const { chiama, azienda } = scenario(appTest);

describe('osservabilità', () => {
  it('health e ready (503 se lo storage non risponde)', async () => {
    expect((await appTest.app.inject({ url: '/health' })).json()).toEqual({ stato: 'ok' });
    const pronto = await appTest.app.inject({ url: '/ready' });
    expect(pronto.statusCode).toBe(200);
    expect(pronto.json()).toEqual({
      stato: 'pronto',
      controlli: { db: 'ok', storage: 'ok', worker: 'ok' },
    });
    appTest.archivio.guasto = true;
    try {
      const guasto = await appTest.app.inject({ url: '/ready' });
      expect(guasto.statusCode).toBe(503);
      expect(guasto.json()).toEqual({
        stato: 'non_pronto',
        controlli: { db: 'ok', storage: 'errore', worker: 'ok' },
      });
    } finally {
      appTest.archivio.guasto = false;
    }
  });

  it('F-092: ready 503 se il worker non batte più', async () => {
    workerVivo = false;
    try {
      const fermo = await appTest.app.inject({ url: '/ready' });
      expect(fermo.statusCode).toBe(503);
      expect(fermo.json()).toEqual({
        stato: 'non_pronto',
        controlli: { db: 'ok', storage: 'ok', worker: 'errore' },
      });
    } finally {
      workerVivo = true;
    }
  });

  it('F-092: battito dal file del worker, vecchio oltre 120 secondi o assente = fermo', async () => {
    const cartella = mkdtempSync(join(tmpdir(), 'battito-'));
    try {
      const file = join(cartella, 'battito');
      const adesso = Date.parse('2026-12-14T10:00:00.000Z');
      const battito = battitoWorkerDaFile(file, () => adesso);
      expect(await battito()).toBe(false);
      writeFileSync(file, '2026-12-14T09:59:00.000Z');
      expect(await battito()).toBe(true);
      writeFileSync(file, '2026-12-14T09:57:59.000Z');
      expect(await battito()).toBe(false);
      writeFileSync(file, 'rotto');
      expect(await battito()).toBe(false);
    } finally {
      rmSync(cartella, { recursive: true, force: true });
    }
  });

  it('request-id: quello del proxy se valido, altrimenti nuovo; sempre nella risposta', async () => {
    const proprio = await appTest.app.inject({
      url: '/health',
      headers: { 'x-request-id': 'proxy-1234abcd' },
    });
    expect(proprio.headers['x-request-id']).toBe('proxy-1234abcd');
    const nuovo = await appTest.app.inject({
      url: '/health',
      headers: { 'x-request-id': 'non valido!' },
    });
    expect(nuovo.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('log con tenant e utente (id), senza cookie, IP, query string né email', async () => {
    const { t, tenantId, amministratore } = await azienda();
    righe.length = 0;
    const res = await chiama('GET', `${t}/contesto?email=mario@esempio.it`, amministratore);
    expect(res.statusCode).toBe(200);
    const requestId = res.headers['x-request-id'];
    const mie = righe.filter((r) => r['requestId'] === requestId);
    const fine = mie.find((r) => r['msg'] === 'request completed');
    expect(fine).toMatchObject({ tenantId, userId: amministratore.id });
    const testo = JSON.stringify(mie);
    expect(testo).not.toContain(amministratore.cookie.split('=')[1] ?? '§');
    expect(testo).not.toContain('mario@esempio.it');
    expect(testo).not.toContain('remoteAddress');
    expect(testo).toContain(`"url":"/api/v1${t}/contesto"`);
  });

  it('errore imprevisto: 500 generico, nel log e segnalato con il request-id', async () => {
    righe.length = 0;
    const res = await appTest.app.inject({ url: '/api/v1/prova-errore' });
    const errore = righe.find((r) => r['msg'] === 'errore imprevisto');
    expect(errore?.['err']).toMatchObject({ type: 'Error', message: 'rotto per [email]' });
    expect(JSON.stringify(righe)).not.toContain('mario@esempio.it');
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      errore: { codice: 'ERRORE_INTERNO', messaggio: 'Si è verificato un errore imprevisto' },
    });
    expect(segnalati).toHaveLength(1);
    expect(segnalati[0]?.contesto).toEqual({
      componente: 'api',
      requestId: res.headers['x-request-id'],
    });
    // Gli errori previsti (4xx) non si segnalano.
    await appTest.app.inject({ url: '/api/v1/non-esiste' });
    expect(segnalati).toHaveLength(1);
  });
});
