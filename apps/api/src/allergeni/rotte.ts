/**
 * Allergeni delle ricette (F-303, corsia B; docs/06): allergeni e tracce propagati dai
 * semilavorati, ingredienti con gli allergeni (per l'evidenza dell'art. 21 Reg. UE 1169/2011) e
 * matrice ricette × allergeni per banco e ristorazione (D.Lgs. 231/2017 art. 19). Sola lettura,
 * con gli stessi permessi della lettura delle ricette; il PDF è l'export `matrice_allergeni`.
 */
import { datiGrafoRicette, leggiRicetta, withTenant, type Db } from '@haccp/db';
import {
  allergeniRicetta,
  costruisciGrafo,
  matriceAllergeni,
  schemaAllergeniRicetta,
  schemaErrore,
  schemaMatriceAllergeni,
  schemaParametriTenant,
  TIPI_RICETTA,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { richiediLetturaRicette } from '../ricette/rotte.js';
import { contesto, contestoDb } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };

export function rotteAllergeni(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/ricette/:ricettaId/allergeni',
    {
      schema: {
        tags: ['allergeni'],
        summary: 'Allergeni e tracce della ricetta, propagati dai semilavorati',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), ricettaId: z.uuid() }),
        response: { 200: schemaAllergeniRicetta, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRicetta(tx, req.params.ricettaId);
        if (!r) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        const g = costruisciGrafo(await datiGrafoRicette(tx));
        return allergeniRicetta(r.id, g.ricette, g.materie);
      });
    },
  );

  app.get(
    '/allergeni/matrice',
    {
      schema: {
        tags: ['allergeni'],
        summary: 'Matrice ricette attive × allergeni (filtrabile per tipo)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ tipo: z.enum(TIPI_RICETTA).optional() }),
        response: { 200: schemaMatriceAllergeni, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      const tipo = req.query.tipo;
      const dati = await withTenant(db, contestoDb(ctx), (tx) => datiGrafoRicette(tx));
      return matriceAllergeni(dati, (r) => r.attiva && (!tipo || r.tipo === tipo));
    },
  );
}
