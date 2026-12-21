/**
 * F-343: log del servizio (S-32). Mai cookie, corpi, password, codici, collegamenti; della
 * richiesta solo metodo e percorso, senza la parte dopo `?`. Degli errori nome, messaggio e
 * traccia con le email mascherate.
 */
import { randomUUID } from 'node:crypto';
import { mascheraDatiPersonali } from '@haccp/shared';
import { LogController, type FastifyServerOptions } from 'fastify';

export function opzioniLog(
  livello: string,
  destinazione?: { write(riga: string): void },
): FastifyServerOptions {
  return {
    // Sempre generato qui: finisce nel registro e chi chiama non deve poterlo scegliere (L-8).
    genReqId: () => randomUUID(),
    logController: new LogController({ requestIdLogLabel: 'requestId' }),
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
