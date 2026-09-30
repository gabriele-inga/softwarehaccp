/**
 * Adattatore S3 (F-012) contro un server S3 finto in-process: path-style, URL firmati con
 * scadenza, lettura limitata e oggetto assente. La firma SigV4 non viene ricalcolata (lo fa lo
 * storage vero): qui si controlla che ci sia e che la scadenza rispetti il limite.
 */
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { archivioS3, disposizioneAllegato, type ArchivioFile } from './archivio.js';

const BUCKET = 'haccp-test';
const oggetti = new Map<string, { dati: Buffer; tipo: string }>();
let server: Server;
let archivio: ArchivioFile;
let base: string;

const corpo = async (req: IncomingMessage) => {
  const parti: Buffer[] = [];
  for await (const p of req) parti.push(p as Buffer);
  return Buffer.concat(parti);
};

const erroreXml = (codice: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${codice}</Code><Message>${codice}</Message></Error>`;

beforeAll(async () => {
  server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://s3');
      const [, bucket, ...resto] = url.pathname.split('/');
      const chiave = decodeURIComponent(resto.join('/'));
      const firmato = url.searchParams.has('X-Amz-Signature');
      const autorizzato = firmato || /^AWS4-HMAC-SHA256 /.test(req.headers.authorization ?? '');
      if (bucket !== BUCKET || !autorizzato) {
        res.writeHead(403, { 'content-type': 'application/xml' }).end(erroreXml('AccessDenied'));
        return;
      }
      if (firmato) {
        const data = url.searchParams.get('X-Amz-Date') ?? '';
        const inizio = Date.parse(
          `${data.slice(0, 4)}-${data.slice(4, 6)}-${data.slice(6, 8)}T${data.slice(9, 11)}:${data.slice(11, 13)}:${data.slice(13, 15)}Z`,
        );
        const durata = Number(url.searchParams.get('X-Amz-Expires'));
        if (Date.now() > inizio + durata * 1000) {
          res.writeHead(403, { 'content-type': 'application/xml' }).end(erroreXml('AccessDenied'));
          return;
        }
      }
      const o = oggetti.get(chiave);
      switch (req.method) {
        case 'PUT':
          oggetti.set(chiave, { dati: await corpo(req), tipo: req.headers['content-type'] ?? '' });
          res.writeHead(200, { etag: '"x"' }).end();
          return;
        case 'GET': {
          if (!o) {
            res.writeHead(404, { 'content-type': 'application/xml' }).end(erroreXml('NoSuchKey'));
            return;
          }
          const range = /^bytes=0-(\d+)$/.exec(req.headers.range ?? '');
          const dati = range ? o.dati.subarray(0, Number(range[1]) + 1) : o.dati;
          const intestazioni: Record<string, string> = {
            'content-type': url.searchParams.get('response-content-type') ?? o.tipo,
            'content-length': String(dati.length),
          };
          const disposizione = url.searchParams.get('response-content-disposition');
          if (disposizione) intestazioni['content-disposition'] = disposizione;
          if (range) {
            intestazioni['content-range'] =
              `bytes 0-${String(dati.length - 1)}/${String(o.dati.length)}`;
          }
          res.writeHead(range ? 206 : 200, intestazioni).end(dati);
          return;
        }
        case 'DELETE':
          oggetti.delete(chiave);
          res.writeHead(204).end();
          return;
        default:
          res.writeHead(405).end();
      }
    })();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  archivio = archivioS3({
    endpoint: base,
    regione: 'us-east-1',
    bucket: BUCKET,
    accessKey: 'chiave-di-prova',
    secretKey: 'segreto-di-prova',
  });
});

afterAll(async () => {
  await new Promise((r) => server.close(r));
});

describe('archivio S3', () => {
  it('PUT con URL firmato, lettura limitata, GET firmato come allegato, eliminazione', async () => {
    const chiave = 't/123/abc';
    const { url, headers } = await archivio.urlCaricamento(chiave, {
      mime: 'image/jpeg',
      scadenzaSecondi: 300,
    });
    const u = new URL(url);
    expect(u.pathname).toBe(`/${BUCKET}/t/123/abc`);
    expect(u.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(u.searchParams.get('X-Amz-SignedHeaders')).toContain('content-type');
    expect(u.searchParams.has('x-amz-checksum-crc32')).toBe(false);

    const dati = Buffer.from('contenuto del file');
    const put = await fetch(url, { method: 'PUT', headers, body: dati });
    expect(put.status).toBe(200);
    expect(oggetti.get(chiave)?.tipo).toBe('image/jpeg');

    expect((await archivio.leggi(chiave, dati.length))?.equals(dati)).toBe(true);
    // Si legge al massimo un byte oltre il limite: basta a capire che non corrisponde.
    expect((await archivio.leggi(chiave, 4))?.length).toBe(5);

    const get = await fetch(
      await archivio.urlScaricamento(chiave, {
        nome: 'Verbale però.pdf',
        mime: 'application/pdf',
        scadenzaSecondi: 300,
      }),
    );
    expect(get.status).toBe(200);
    expect(get.headers.get('content-disposition')).toBe(disposizioneAllegato('Verbale però.pdf'));
    expect(Buffer.from(await get.arrayBuffer()).equals(dati)).toBe(true);

    await archivio.elimina(chiave);
    expect(await archivio.leggi(chiave, 10)).toBeNull();
  });

  it('URL scaduto rifiutato dallo storage', async () => {
    const { url, headers } = await archivio.urlCaricamento('t/1/scaduto', {
      mime: 'image/png',
      scadenzaSecondi: 1,
    });
    await new Promise((r) => setTimeout(r, 1100));
    expect((await fetch(url, { method: 'PUT', headers, body: 'x' })).status).toBe(403);
  });

  it('endpoint pubblico negli URL firmati, interno per le letture', async () => {
    const diviso = archivioS3({
      endpoint: base,
      endpointPubblico: 'https://file.esempio.it',
      regione: 'eu-south-1',
      bucket: BUCKET,
      accessKey: 'k',
      secretKey: 'segreto-di-prova',
    });
    const { url } = await diviso.urlCaricamento('t/1/x', {
      mime: 'image/png',
      scadenzaSecondi: 60,
    });
    expect(url.startsWith(`https://file.esempio.it/${BUCKET}/`)).toBe(true);
    expect(await diviso.leggi('t/1/inesistente', 10)).toBeNull();
  });

  it('nome del file nel Content-Disposition senza caratteri pericolosi', () => {
    expect(disposizioneAllegato('a"b\\c.pdf')).toBe(
      `attachment; filename="a_b_c.pdf"; filename*=UTF-8''a%22b%5Cc.pdf`,
    );
  });
});
