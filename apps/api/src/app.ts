import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';

/** Crea l'istanza Fastify senza metterla in ascolto (usata da main e dai test con `inject`). */
export function buildApp(opzioni: FastifyServerOptions = {}): FastifyInstance {
  const app = Fastify(opzioni);

  app.get('/api/v1/ping', () => ({ ok: true }));

  return app;
}
