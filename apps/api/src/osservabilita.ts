/**
 * F-015: log strutturato (pino) con request-id, tenant_id e user_id; nessun dato personale oltre
 * agli id: niente IP, niente query string (può contenere token o email), cookie e authorization
 * redatti. Controlli `/health` (processo) e `/ready` (DB e storage).
 */
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { dbRaggiungibile, type Db } from '@haccp/db';
import { mascheraDatiPersonali } from '@haccp/shared';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import type { ArchivioFile } from './file/archivio.js';

/** Header con cui il request-id arriva (da un proxy) e torna al client. */
export const HEADER_REQUEST_ID = 'x-request-id';
const REQUEST_ID_VALIDO = /^[A-Za-z0-9._-]{8,128}$/;

/** Percorsi redatti: anche se un serializzatore li includesse, non arrivano nel log. */
export const PERCORSI_REDATTI = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  'headers.cookie',
  'headers.authorization',
];

/** Request-id del proxy se ben formato, altrimenti uno nuovo. */
export function generaRequestId(req: IncomingMessage): string {
  const h = req.headers[HEADER_REQUEST_ID];
  return typeof h === 'string' && REQUEST_ID_VALIDO.test(h) ? h : randomUUID();
}

/** Opzioni Fastify del logger (usate da `main.ts`; `destinazione` per i test). */
export function opzioniLog(
  livello: string,
  destinazione?: { write(riga: string): void },
): FastifyServerOptions {
  return {
    genReqId: generaRequestId,
    requestIdLogLabel: 'requestId',
    logger: {
      level: livello,
      redact: { paths: PERCORSI_REDATTI, censor: '[redatto]' },
      serializers: {
        req: (req: { method: string; url: string }) => ({
          method: req.method,
          // Solo il percorso: la query può contenere token (inviti, reset) o email.
          url: req.url.split('?')[0],
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
        // Messaggi e stack degli errori senza email (es. vincoli del DB con il valore duplicato).
        err: (e: Error & { code?: unknown }) => ({
          type: e.name,
          message: mascheraDatiPersonali(e.message),
          stack: mascheraDatiPersonali(e.stack ?? ''),
          ...(typeof e.code === 'string' ? { code: e.code } : {}),
        }),
      },
      ...(destinazione ? { stream: destinazione } : {}),
    },
  };
}

/** Request-id nella risposta, per collegare una segnalazione dell'utente al log. */
export function registraRequestId(app: FastifyInstance): void {
  app.addHook('onSend', async (req, reply) => {
    reply.header(HEADER_REQUEST_ID, req.id);
  });
}

/**
 * `/health`: il processo risponde (nessuna dipendenza). `/ready`: DB e storage raggiungibili
 * (503 altrimenti, senza dettagli tecnici nella risposta: il motivo va nel log).
 */
export function rotteSalute(app: FastifyInstance, o: { db: Db; archivio: ArchivioFile }): void {
  const nascosta = { schema: { hide: true }, logLevel: 'warn' as const };
  app.get('/health', nascosta, () => ({ stato: 'ok' }));
  app.get('/ready', nascosta, async (req, reply) => {
    const db = await dbRaggiungibile(o.db);
    let storage = true;
    try {
      await o.archivio.verifica();
    } catch (e) {
      storage = false;
      req.log.warn({ err: e }, 'storage non raggiungibile');
    }
    if (!db) req.log.warn('database non raggiungibile');
    const controlli = { db: db ? 'ok' : 'errore', storage: storage ? 'ok' : 'errore' };
    return reply.code(db && storage ? 200 : 503).send({
      stato: db && storage ? 'pronto' : 'non_pronto',
      controlli,
    });
  });
}
