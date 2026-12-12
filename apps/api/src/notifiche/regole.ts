/**
 * Regole di notifica (F-067, docs/06): per evento, aziendali o di sede (prevalgono), con
 * destinatari, canali, anticipo e attivazione. Solo con `notifiche` in gestione. Senza regola
 * valgono i destinatari predefiniti dell'evento (esempio da adattare).
 */
import {
  audit,
  elencoRegole,
  eliminaRegola,
  leggiRegola,
  leggiSede,
  membriAttivi,
  salvaRegola,
  withTenant,
  type Db,
  type RigaRegolaNotifica,
} from '@haccp/db';
import {
  schemaDatiRegola,
  schemaElencoRegole,
  schemaErrore,
  schemaParametriTenant,
  schemaRegola,
  type Regola,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  richiediFunzione,
} from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

const regolaPubblica = (r: RigaRegolaNotifica): Regola =>
  schemaRegola.parse({
    id: r.id,
    sedeId: r.sedeId,
    evento: r.evento,
    ruoli: r.ruoli,
    utenti: r.utenti,
    canali: r.canali,
    anticipoMinuti: r.anticipoMinuti,
    attiva: r.attiva,
  });

export function rotteRegoleNotifica(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/regole-notifica',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Regole di notifica dell’azienda (aziendali e di sede)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaElencoRegole, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'notifiche', 'gestione');
      const righe = await withTenant(db, contestoDb(ctx), (tx) => elencoRegole(tx));
      return {
        regole: righe
          .filter((r) => r.sedeId === null || ctx.sedi === '*' || ctx.sedi.includes(r.sedeId))
          .map(regolaPubblica),
      };
    },
  );

  app.put(
    '/regole-notifica',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Crea o sostituisce la regola per evento (e sede)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiRegola,
        response: { 200: schemaRegola, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const b = req.body;
      richiedi(ctx, 'notifiche', 'gestione', b.sedeId ?? undefined);
      // F-094: il canale push è della funzione `notifiche_push` (piano Pro).
      if (b.canali.includes('push')) richiediFunzione(ctx, 'notifiche_push');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (b.sedeId && !(await leggiSede(tx, b.sedeId))) throw nonTrovato();
        const attivi = await membriAttivi(tx, ctx.tenantId, b.utenti);
        if (b.utenti.some((u) => !attivi.has(u))) {
          throw new ErroreApi(422, 'UTENTE_NON_VALIDO', 'Destinatario non membro dell’azienda');
        }
        const prima = (await elencoRegole(tx)).find(
          (r) => r.evento === b.evento && r.sedeId === b.sedeId,
        );
        const r = await salvaRegola(tx, { tenantId: ctx.tenantId, ...b });
        const dopo = regolaPubblica(r);
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'regola_notifica',
          entitaId: r.id,
          sedeId: b.sedeId,
          prima: prima ? regolaPubblica(prima) : null,
          dopo,
        });
        return dopo;
      });
    },
  );

  app.delete(
    '/regole-notifica/:regolaId',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Elimina la regola: tornano i destinatari predefiniti (o la regola aziendale)',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), regolaId: z.uuid() }),
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRegola(tx, req.params.regolaId);
        if (!r) throw nonTrovato();
        richiedi(ctx, 'notifiche', 'gestione', r.sedeId ?? undefined);
        await eliminaRegola(tx, r.id);
        await audit(tx, contestoAudit(ctx), {
          azione: 'elimina',
          entitaTipo: 'regola_notifica',
          entitaId: r.id,
          sedeId: r.sedeId,
          prima: regolaPubblica(r),
        });
      });
      return reply.code(204).send(null);
    },
  );
}
