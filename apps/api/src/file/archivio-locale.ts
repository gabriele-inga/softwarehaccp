/**
 * F-134: storage su disco per sviluppo e demo, senza S3. Stesso contratto di
 * `archivioS3`: il browser carica e scarica con URL firmati (HMAC, scadenza) che però puntano
 * all'api stessa (`/api/v1/file-locali/…`). In produzione (F-333, VPS senza container) solo con
 * `FILE_CARTELLA` assoluta, imposta dalla config.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { constants } from 'node:fs';
import { access, mkdir, open, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { inviaErrore } from '../errori.js';
import { disposizioneAllegato, type ArchivioFile } from './archivio.js';

/** Prefisso delle rotte, escluso dal controllo anti-CSRF: la protezione è la firma dell'URL. */
export const PERCORSO_FILE_LOCALI = '/api/v1/file-locali/';

/** Solo le chiavi generate dall'api: `t/<uuid tenant>/<uuid file>` (niente `..` né altro). */
const CHIAVE = /^t\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;

export interface OpzioniArchivioLocale {
  cartella: string;
  /** Origine pubblica dell'app (con il proxy `/api`), per gli URL firmati. */
  urlBase: string;
  /** Segreto HMAC degli URL (derivato da AUTH_SECRET). */
  segreto: string;
  dimensioneMax: number;
}

export interface ArchivioLocale extends ArchivioFile {
  /** Rotte PUT/GET degli URL firmati, da registrare sotto `/api/v1`. */
  rotte(app: FastifyInstance): void;
}

type Operazione = 'put' | 'get';

export function archivioLocale(o: OpzioniArchivioLocale): ArchivioLocale {
  const radice = resolve(o.cartella);

  const percorso = (chiave: string): string => {
    if (!CHIAVE.test(chiave)) throw new Error('chiave non valida');
    const p = resolve(radice, chiave);
    if (!p.startsWith(radice + sep)) throw new Error('chiave fuori dalla cartella');
    return p;
  };

  const firma = (op: Operazione, chiave: string, scade: number, extra: string) =>
    createHmac('sha256', o.segreto)
      .update(JSON.stringify([op, chiave, scade, extra]))
      .digest('base64url');

  function url(op: Operazione, chiave: string, scadenzaSecondi: number, extra: string): string {
    const scade = Date.now() + scadenzaSecondi * 1000;
    const q = new URLSearchParams({
      op,
      scade: String(scade),
      extra,
      firma: firma(op, chiave, scade, extra),
    });
    return `${o.urlBase}${PERCORSO_FILE_LOCALI}${chiave}?${q.toString()}`;
  }

  /** Verifica firma e scadenza; `null` se la richiesta non è valida. */
  function verifica(
    op: Operazione,
    chiave: string,
    q: Record<string, string | undefined>,
  ): { extra: string } | null {
    if (!CHIAVE.test(chiave) || q['op'] !== op) return null;
    const scade = Number(q['scade']);
    const extra = q['extra'] ?? '';
    const attesa = Buffer.from(firma(op, chiave, scade, extra));
    const data = Buffer.from(q['firma'] ?? '');
    if (attesa.length !== data.length || !timingSafeEqual(attesa, data)) return null;
    if (!Number.isFinite(scade) || Date.now() > scade) return null;
    return { extra };
  }

  const rifiuta = (reply: FastifyReply) =>
    inviaErrore(reply, 403, 'URL_NON_VALIDO', 'Collegamento non valido o scaduto');

  return {
    // Async anche se non attendono nulla: una chiave non valida diventa una promessa rifiutata.
    async urlCaricamento(chiave, { mime, scadenzaSecondi }) {
      percorso(chiave);
      return { url: url('put', chiave, scadenzaSecondi, mime), headers: { 'content-type': mime } };
    },
    async urlScaricamento(chiave, { nome, mime, scadenzaSecondi }) {
      percorso(chiave);
      return url('get', chiave, scadenzaSecondi, JSON.stringify([nome, mime]));
    },
    async leggi(chiave, massimoByte) {
      let f;
      try {
        f = await open(percorso(chiave), 'r');
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw e;
      }
      try {
        const buffer = Buffer.alloc(massimoByte + 1);
        const { bytesRead } = await f.read(buffer, 0, buffer.length, 0);
        return buffer.subarray(0, bytesRead);
      } finally {
        await f.close();
      }
    },
    async elimina(chiave) {
      await rm(percorso(chiave), { force: true });
    },
    async verifica() {
      await mkdir(radice, { recursive: true });
      await access(radice, constants.W_OK);
    },
    rotte(app) {
      app.register(
        (r, _opts, fatto) => {
          // Il corpo del PUT è il file così com'è, qualunque sia il tipo.
          r.addContentTypeParser(
            '*',
            { parseAs: 'buffer', bodyLimit: o.dimensioneMax },
            (_req, corpo, finito) => {
              finito(null, corpo);
            },
          );
          r.put<{ Params: { '*': string }; Querystring: Record<string, string> }>(
            '/*',
            { schema: { hide: true } },
            async (req, reply) => {
              const chiave = req.params['*'];
              const ok = verifica('put', chiave, req.query);
              // Il tipo del contenuto è firmato: un PUT con un altro tipo è rifiutato (come S3).
              if (!ok || req.headers['content-type'] !== ok.extra || !Buffer.isBuffer(req.body)) {
                return rifiuta(reply);
              }
              const p = percorso(chiave);
              await mkdir(dirname(p), { recursive: true });
              await writeFile(p, req.body);
              return reply.code(200).send();
            },
          );
          r.get<{ Params: { '*': string }; Querystring: Record<string, string> }>(
            '/*',
            { schema: { hide: true } },
            async (req, reply) => {
              const chiave = req.params['*'];
              const ok = verifica('get', chiave, req.query);
              if (!ok) return rifiuta(reply);
              let dati;
              try {
                dati = await readFile(percorso(chiave));
              } catch {
                return inviaErrore(reply, 404, 'NON_TROVATO', 'Risorsa non trovata');
              }
              const [nome, mime] = JSON.parse(ok.extra) as [string, string];
              return reply
                .header('content-type', mime)
                .header('content-disposition', disposizioneAllegato(nome))
                .header('x-content-type-options', 'nosniff')
                .header('cache-control', 'private, no-store')
                .send(dati);
            },
          );
          fatto();
        },
        { prefix: '/file-locali' },
      );
    },
  };
}

/** Cartella di default: `.file-locali/` nella radice del repository. */
export const CARTELLA_FILE_LOCALI_DEFAULT = fileURLToPath(
  new URL('../../../../.file-locali', import.meta.url),
);
