import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { rotteAuth, type DipendenzeAuth } from './auth/rotte.js';
import { gestoreErrori, inviaErrore } from './errori.js';
import { ambitoTenant } from './tenant/ambito.js';

export interface OpzioniApp extends DipendenzeAuth {
  fastify?: FastifyServerOptions;
}

const METODI_MUTAZIONE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** Header obbligatorio sulle mutazioni (docs/06): un form di un altro sito non può impostarlo. */
export const HEADER_ANTI_CSRF = { nome: 'x-requested-with', valore: 'haccp' } as const;

/** Crea l'istanza Fastify senza metterla in ascolto (usata da main e dai test con `inject`). */
export function buildApp({ fastify, ...dipendenze }: OpzioniApp): FastifyInstance {
  const app = Fastify(fastify);
  app.setErrorHandler(gestoreErrori);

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
      // Rotte dei moduli aziendali: si aggiungono qui dentro, mai fuori da `/t/:tenantId`.
      ambitoTenant(api, dipendenze, () => undefined);
      fatto();
    },
    { prefix: '/api/v1' },
  );

  return app;
}
