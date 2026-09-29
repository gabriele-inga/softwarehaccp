import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { rotteAuth, type DipendenzeAuth } from './auth/rotte.js';
import { inviaErrore } from './errori.js';

export interface OpzioniApp extends DipendenzeAuth {
  fastify?: FastifyServerOptions;
}

const METODI_MUTAZIONE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** Header obbligatorio sulle mutazioni (docs/06): un form di un altro sito non può impostarlo. */
export const HEADER_ANTI_CSRF = { nome: 'x-requested-with', valore: 'haccp' } as const;

/** Crea l'istanza Fastify senza metterla in ascolto (usata da main e dai test con `inject`). */
export function buildApp({ fastify, ...dipendenze }: OpzioniApp): FastifyInstance {
  const app = Fastify(fastify);

  app.addHook('onRequest', async (req, reply) => {
    if (
      METODI_MUTAZIONE.has(req.method) &&
      req.headers[HEADER_ANTI_CSRF.nome] !== HEADER_ANTI_CSRF.valore
    ) {
      return inviaErrore(reply, 403, 'CSRF', 'Richiesta non consentita');
    }
  });

  app.register(
    (api, _opts, fatto) => {
      api.get('/ping', () => ({ ok: true }));
      rotteAuth(api, dipendenze);
      fatto();
    },
    { prefix: '/api/v1' },
  );

  return app;
}
