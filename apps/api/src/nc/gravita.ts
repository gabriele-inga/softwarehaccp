/**
 * Gravità delle non conformità (F-050, Q-019): elenco definito dall'azienda, nessun valore
 * imposto. Lettura con `nc: lettura`, modifica con `nc: gestione`; ogni modifica nell'audit.
 */
import {
  audit,
  elencoGravita,
  sostituisciGravita,
  withTenant,
  type Db,
  type RigaGravita,
} from '@haccp/db';
import {
  COLORI_GRAVITA,
  schemaElencoGravita,
  schemaErrore,
  schemaModificaGravita,
  schemaParametriTenant,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

export const gravitaPubblica = (g: RigaGravita) => ({
  id: g.id,
  nome: g.nome,
  ordine: g.ordine,
  colore: z.enum(COLORI_GRAVITA).parse(g.colore),
});

export function rotteGravita(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/gravita-nc',
    {
      schema: {
        tags: ['nc'],
        summary: 'Gravità delle non conformità (in ordine)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaElencoGravita, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'nc', 'lettura');
      const righe = await withTenant(db, contestoDb(ctx), (tx) => elencoGravita(tx));
      return { gravita: righe.map(gravitaPubblica) };
    },
  );

  app.put(
    '/gravita-nc',
    {
      schema: {
        tags: ['nc'],
        summary: 'Sostituisce l’elenco delle gravità (le voci tolte si disattivano)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaModificaGravita,
        response: {
          200: schemaElencoGravita,
          400: schemaErrore,
          403: schemaErrore,
          404: schemaErrore,
        },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'nc', 'gestione');
      const dopo = await withTenant(db, contestoDb(ctx), async (tx) => {
        const esito = await sostituisciGravita(tx, ctx.tenantId, req.body.gravita);
        if (!esito) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        const leggibile = (r: RigaGravita[]) =>
          r.map((g) => ({ id: g.id, nome: g.nome, colore: g.colore }));
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'gravita_nc',
          prima: { gravita: leggibile(esito.prima) },
          dopo: { gravita: leggibile(esito.dopo) },
        });
        return esito.dopo;
      });
      return { gravita: dopo.map(gravitaPubblica) };
    },
  );
}
