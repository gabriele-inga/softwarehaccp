/** F-343: opzioni di log e identificativo della richiesta (L-6, L-8). */
import { setImmediate as giro } from 'node:timers/promises';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { opzioniLog } from './log.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('opzioniLog', () => {
  it('nessuna opzione deprecata di Fastify; il log porta `requestId` (L-6)', async () => {
    const avvisi: string[] = [];
    const ascolta = (w: Error & { code?: string }) => avvisi.push(w.code ?? w.name);
    process.on('warning', ascolta);
    const righe: string[] = [];
    try {
      const app = Fastify(opzioniLog('info', { write: (r) => righe.push(r) }));
      app.get('/', (req) => ({ id: req.id }));
      const r = await app.inject('/');
      await app.close();
      await giro();
      const { id } = r.json<{ id: string }>();
      expect(righe.length).toBeGreaterThan(0);
      expect(righe.some((x) => (JSON.parse(x) as { requestId?: string }).requestId === id)).toBe(
        true,
      );
    } finally {
      process.off('warning', ascolta);
    }
    expect(avvisi.filter((c) => c.startsWith('FSTDEP'))).toEqual([]);
  });

  it('l’identificativo nasce sul server: quello mandato dal client non conta (L-8)', async () => {
    const app = Fastify(opzioniLog('silent'));
    app.get('/', (req) => ({ id: req.id }));
    const chiedi = async () => {
      const r = await app.inject({ url: '/', headers: { 'x-request-id': 'scelto-dal-client' } });
      return r.json<{ id: string }>().id;
    };
    const [a, b] = [await chiedi(), await chiedi()];
    await app.close();
    expect(a).toMatch(UUID);
    expect(b).toMatch(UUID);
    expect(a).not.toBe(b);
  });
});
