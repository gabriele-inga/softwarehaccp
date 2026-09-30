/** Storage locale su disco (F-134): URL firmati serviti dall'api, scadenza, chiavi sicure. */
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { archivioLocale } from './archivio-locale.js';

const cartella = mkdtempSync(join(tmpdir(), 'haccp-file-'));
const archivio = archivioLocale({
  cartella,
  urlBase: 'http://localhost:5173',
  segreto: 'segreto-di-prova',
  dimensioneMax: 1024,
});
// Rotte vere dell'app (hook anti-CSRF compreso); db e auth non servono a queste rotte.
const app = buildApp({
  db: {} as never,
  auth: {} as never,
  chiaveDueFattori: Buffer.alloc(32),
  archivio,
});

afterAll(async () => {
  await app.close();
  rmSync(cartella, { recursive: true, force: true });
});

const chiave = () => `t/${randomUUID()}/${randomUUID()}`;
/** Percorso relativo dell'URL firmato (l'app di test risponde senza il proxy del web). */
const percorso = (url: string) => url.replace('http://localhost:5173', '');

describe('archivio locale', () => {
  it('PUT e GET con URL firmati, senza header anti-CSRF (come uno storage S3)', async () => {
    const k = chiave();
    const { url, headers } = await archivio.urlCaricamento(k, {
      mime: 'image/png',
      scadenzaSecondi: 300,
    });
    expect(url.startsWith('http://localhost:5173/api/v1/file-locali/t/')).toBe(true);
    const dati = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const put = await app.inject({ method: 'PUT', url: percorso(url), headers, payload: dati });
    expect(put.statusCode).toBe(200);
    expect((await archivio.leggi(k, dati.length))?.equals(dati)).toBe(true);
    expect((await archivio.leggi(k, 2))?.length).toBe(3);

    const get = await app.inject({
      method: 'GET',
      url: percorso(
        await archivio.urlScaricamento(k, {
          nome: 'foto frigo.png',
          mime: 'image/png',
          scadenzaSecondi: 300,
        }),
      ),
    });
    expect(get.statusCode).toBe(200);
    expect(get.rawPayload.equals(dati)).toBe(true);
    expect(get.headers['content-type']).toBe('image/png');
    expect(get.headers['content-disposition']).toMatch(/^attachment;/);
    expect(get.headers['x-content-type-options']).toBe('nosniff');

    await archivio.elimina(k);
    expect(await archivio.leggi(k, 10)).toBeNull();
  });

  it('URL manomesso, scaduto, di un’altra operazione o con un altro tipo ⇒ 403', async () => {
    const k = chiave();
    const { url, headers } = await archivio.urlCaricamento(k, {
      mime: 'image/png',
      scadenzaSecondi: 300,
    });
    const put = (u: string, h: Record<string, string> = headers) =>
      app.inject({ method: 'PUT', url: percorso(u), headers: h, payload: Buffer.from('x') });

    expect((await put(url.replace(k, chiave()))).statusCode).toBe(403);
    expect((await put(url, { 'content-type': 'text/html' })).statusCode).toBe(403);
    expect((await put(url.replace('op=put', 'op=get'))).statusCode).toBe(403);
    const scaduto = await archivio.urlCaricamento(k, { mime: 'image/png', scadenzaSecondi: -1 });
    expect((await put(scaduto.url)).statusCode).toBe(403);
    // Un URL di caricamento non serve a scaricare.
    expect((await app.inject({ method: 'GET', url: percorso(url) })).statusCode).toBe(403);
    expect(await archivio.leggi(k, 10)).toBeNull();
  });

  it('solo chiavi generate dall’api: niente path traversal', async () => {
    for (const k of ['../fuori', 't/../../etc/passwd', `t/${randomUUID()}/../x`, 'altro']) {
      await expect(
        archivio.urlCaricamento(k, { mime: 'image/png', scadenzaSecondi: 60 }),
      ).rejects.toThrow();
      await expect(archivio.leggi(k, 10)).rejects.toThrow();
    }
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/file-locali/t/..%2F..%2Fetc/passwd?op=get&scade=9999999999999&extra=x&firma=x',
    });
    expect(res.statusCode).toBe(403);
  });

  it('file oltre la dimensione massima rifiutato', async () => {
    const k = chiave();
    const { url, headers } = await archivio.urlCaricamento(k, {
      mime: 'application/pdf',
      scadenzaSecondi: 60,
    });
    const res = await app.inject({
      method: 'PUT',
      url: percorso(url),
      headers,
      payload: Buffer.alloc(2048),
    });
    expect(res.statusCode).toBe(413);
    expect(await archivio.leggi(k, 10)).toBeNull();
  });
});
