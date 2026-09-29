/**
 * Schemi Zod nelle rotte (docs/04): validazione dell'input, serializzazione delle risposte e
 * OpenAPI generato dagli stessi schemi, esposto su `/api/docs` solo se abilitato (dev/staging).
 */
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { FastifyInstance, FastifySchemaCompiler } from 'fastify';
import {
  jsonSchemaTransform,
  jsonSchemaTransformObject,
  serializerCompiler,
} from 'fastify-type-provider-zod';
import type { z } from 'zod';
import { ErroreValidazione } from './errori.js';

export const PERCORSO_DOCUMENTAZIONE = '/api/docs';

/**
 * Validatore delle rotte: restituisce il dato già trasformato (es. email in minuscolo) e, se non
 * valido, un `ErroreValidazione` che l'error handler traduce in 400 `VALIDAZIONE`.
 */
export const compilatoreValidazione: FastifySchemaCompiler<z.ZodType> =
  ({ schema }) =>
  (dati) => {
    const esito = schema.safeParse(dati);
    return esito.success ? { value: esito.data } : { error: new ErroreValidazione(esito.error) };
  };

/** Da chiamare sull'istanza prima di registrare rotte con schemi Zod. */
export function usaSchemiZod(app: FastifyInstance): void {
  app.setValidatorCompiler(compilatoreValidazione);
  // Una risposta che non rispetta lo schema diventa un 500: niente campi non dichiarati al client.
  app.setSerializerCompiler(serializerCompiler);
}

/** Registra la generazione dell'OpenAPI e l'interfaccia su `/api/docs` (JSON in `/api/docs/json`). */
export function registraDocumentazione(app: FastifyInstance): void {
  app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'API HACCP',
        version: '1',
        description:
          "API della piattaforma. Le mutazioni richiedono l'header `X-Requested-With: haccp`.",
      },
      components: {
        securitySchemes: {
          sessione: { type: 'apiKey', in: 'cookie', name: '__Secure-haccp.session_token' },
        },
      },
    },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
  });
  app.register(swaggerUi, { routePrefix: PERCORSO_DOCUMENTAZIONE });
}
