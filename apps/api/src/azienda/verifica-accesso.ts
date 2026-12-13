/**
 * F-236: l'Amministratore sceglie per quali ruoli dell'azienda l'accesso con email e password
 * richiede anche il codice via email (nessun ruolo di default). La modifica va nell'audit log del
 * tenant; vale dal login successivo delle persone interessate (le sessioni aperte restano).
 */
import {
  audit,
  impostaRuoliVerificaEmail,
  leggiRuoliVerificaEmail,
  withTenant,
  type Db,
} from '@haccp/db';
import {
  RUOLI,
  schemaErrore,
  schemaParametriTenant,
  schemaRispostaVerificaAccesso,
  schemaVerificaAccesso,
  type Ruolo,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const soloRuoli = (r: string[]): Ruolo[] => RUOLI.filter((x) => r.includes(x));

/** Rotte da registrare dentro `ambitoTenant`. */
export function rotteVerificaAccesso(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/azienda/verifica-accesso',
    {
      schema: {
        tags: ['azienda'],
        summary: 'Ruoli per cui l’accesso richiede il codice via email',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaRispostaVerificaAccesso, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'utenti', 'lettura');
      const ruoli = await withTenant(db, contestoDb(ctx), (tx) =>
        leggiRuoliVerificaEmail(tx, ctx.tenantId),
      );
      if (ruoli === null) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
      return { ruoli: soloRuoli(ruoli) };
    },
  );

  app.put(
    '/azienda/verifica-accesso',
    {
      schema: {
        tags: ['azienda'],
        summary: 'Sceglie i ruoli per cui l’accesso richiede il codice via email',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaVerificaAccesso,
        response: {
          200: schemaRispostaVerificaAccesso,
          400: schemaErrore,
          403: schemaErrore,
          404: schemaErrore,
        },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      // `utenti: gestione` è del solo Amministratore (tetti di docs/08).
      richiedi(ctx, 'utenti', 'gestione');
      const { ruoli } = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const esito = await impostaRuoliVerificaEmail(tx, ctx.tenantId, ruoli);
        if (!esito) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        const prima = soloRuoli(esito.prima);
        const dopo = soloRuoli(esito.dopo);
        if (prima.join() !== dopo.join()) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'azienda',
            entitaId: ctx.tenantId,
            prima: { ruoliVerificaEmail: prima },
            dopo: { ruoliVerificaEmail: dopo },
          });
        }
        return { ruoli: dopo };
      });
    },
  );
}
