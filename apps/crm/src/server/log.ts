/**
 * F-343: log del servizio (S-32). Mai cookie, corpi, password, codici, collegamenti; della
 * richiesta solo metodo e percorso, senza la parte dopo `?`. Degli errori nome, messaggio e
 * traccia con le email mascherate.
 */
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { mascheraDatiPersonali } from '@haccp/shared';
import type { FastifyServerOptions } from 'fastify';

const REQUEST_ID_VALIDO = /^[A-Za-z0-9._-]{8,64}$/;

export function opzioniLog(
  livello: string,
  destinazione?: { write(riga: string): void },
): FastifyServerOptions {
  return {
    genReqId: (req: IncomingMessage) => {
      const h = req.headers['x-request-id'];
      return typeof h === 'string' && REQUEST_ID_VALIDO.test(h) ? h : randomUUID();
    },
    requestIdLogLabel: 'requestId',
    logger: {
      level: livello,
      redact: {
        paths: [
          'req.headers.cookie',
          'req.headers.authorization',
          'res.headers["set-cookie"]',
          'headers.cookie',
          'headers.authorization',
        ],
        censor: '[redatto]',
      },
      serializers: {
        req: (req: { method: string; url: string }) => ({
          method: req.method,
          url: req.url.split('?')[0],
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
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
