/**
 * Centro notifiche in-app (F-066, docs/09): le notifiche dell'utente nell'azienda (RLS: solo le
 * proprie), con il contatore delle non lette; segna letta una o tutte. Si mostrano solo quelle
 * aziendali o delle sedi ancora nell'ambito di chi chiede.
 */
import {
  contaNonLette,
  notificheUtente,
  segnaLette,
  withTenant,
  type Db,
  type RigaNotifica,
} from '@haccp/db';
import {
  schemaContatoreNotifiche,
  schemaElencoNotifiche,
  schemaErrore,
  schemaFiltriNotifiche,
  schemaParametriTenant,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoDb, type ContestoRichiesta } from '../tenant/ambito.js';

const errori = { 403: schemaErrore, 404: schemaErrore };

const nellAmbito = (ctx: ContestoRichiesta, n: RigaNotifica) =>
  n.sedeId === null || ctx.sedi === '*' || ctx.sedi.includes(n.sedeId);

export function rotteNotifiche(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/notifiche',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Notifiche dell’utente (le più recenti) e numero delle non lette',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriNotifiche,
        response: { 200: schemaElencoNotifiche, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = (await notificheUtente(tx, ctx.userId, req.query.nonLette ?? false)).filter(
          (n) => nellAmbito(ctx, n),
        );
        return {
          notifiche: righe.map((n) => ({
            id: n.id,
            evento: n.evento,
            titolo: n.titolo,
            corpo: n.corpo,
            link: n.link,
            sedeId: n.sedeId,
            letta: n.lettaIl !== null,
            creataIl: n.creataIl.toISOString(),
          })),
          nonLette: await contaNonLette(tx, ctx.userId),
        };
      });
    },
  );

  app.post(
    '/notifiche/:notificaId/letta',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Segna come letta una notifica',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), notificaId: z.uuid() }),
        response: { 200: schemaContatoreNotifiche, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const trovata = (await notificheUtente(tx, ctx.userId, false, 1000)).some(
          (n) => n.id === req.params.notificaId,
        );
        if (!trovata) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        await segnaLette(tx, ctx.userId, req.params.notificaId);
        return { nonLette: await contaNonLette(tx, ctx.userId) };
      });
    },
  );

  app.post(
    '/notifiche/lette',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Segna come lette tutte le notifiche',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaContatoreNotifiche, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        await segnaLette(tx, ctx.userId, null);
        return { nonLette: await contaNonLette(tx, ctx.userId) };
      });
    },
  );
}
