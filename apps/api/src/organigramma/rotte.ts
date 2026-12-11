/**
 * Organigramma e responsabilità (F-227, corsia B): vista generata da addetti, Responsabili HACCP
 * in carica e ruoli nell'app. Lettura con `anagrafica`, come gli addetti; chi vede solo alcune
 * sedi vede quelle sedi, gli addetti senza sede e il Responsabile aziendale. Il PDF (anche per il
 * manuale) è l'export `organigramma`.
 */
import { organigramma, withTenant, type Db } from '@haccp/db';
import { dataLocale, schemaErrore, schemaOrganigramma, schemaParametriTenant } from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { contesto, contestoDb, richiedi } from '../tenant/ambito.js';

export function rotteOrganigramma(
  istanza: FastifyInstance,
  { db, adesso = () => new Date() }: { db: Db; adesso?: () => Date },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/organigramma',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Organigramma: Responsabili HACCP in carica e addetti attivi per sede e mansione',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaOrganigramma, 403: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      return withTenant(db, contestoDb(ctx), (tx) =>
        organigramma(tx, { oggi: dataLocale(adesso()), sedi: ctx.sedi }),
      );
    },
  );
}
