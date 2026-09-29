import { HEADER_ANTI_CSRF } from '@haccp/shared';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { rotteAuth, type DipendenzeAuth } from './auth/rotte.js';
import { gestoreErrori, inviaErrore } from './errori.js';
import { registraDocumentazione, usaSchemiZod } from './schemi.js';
import { ambitoTenant } from './tenant/ambito.js';

export { HEADER_ANTI_CSRF };

export interface OpzioniApp extends DipendenzeAuth {
  fastify?: FastifyServerOptions;
  /** OpenAPI e interfaccia su `/api/docs`: solo in sviluppo/staging (docs/06). */
  documentazione?: boolean;
}

const METODI_MUTAZIONE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Crea l'istanza Fastify senza metterla in ascolto (usata da main e dai test con `inject`). */
export function buildApp({
  fastify,
  documentazione = false,
  ...dipendenze
}: OpzioniApp): FastifyInstance {
  const app = Fastify(fastify);
  app.setErrorHandler(gestoreErrori);
  usaSchemiZod(app);
  if (documentazione) registraDocumentazione(app);

  // Header obbligatorio sulle mutazioni (docs/06): un form di un altro sito non può impostarlo.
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
      api.get('/ping', { schema: { hide: true } }, () => ({ ok: true }));
      rotteAuth(api, dipendenze);
      // Rotte dei moduli aziendali: si aggiungono qui dentro, mai fuori da `/t/:tenantId`.
      ambitoTenant(api, dipendenze, () => undefined);
      fatto();
    },
    { prefix: '/api/v1' },
  );

  return app;
}
