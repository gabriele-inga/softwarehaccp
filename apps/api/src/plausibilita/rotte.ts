/**
 * F-407: intervalli «valore poco plausibile» (F-400) scelti dall'azienda. Non sono limiti HACCP:
 * servono solo a far ricontrollare un probabile errore di battitura. Lettura per ogni membro
 * (chi compila i registri ne ha bisogno); modifica solo con la configurazione dei registri a
 * livello gestione (Amministratore, Consulente), come i punti di controllo. «Torna al valore di
 * esempio» salva min/max vuoti. Ogni modifica nell'audit log con gli intervalli prima/dopo.
 */
import {
  audit,
  intervalliPlausibilitaAzienda,
  salvaIntervalloPlausibilita,
  withTenant,
  type Db,
  type Tx,
} from '@haccp/db';
import {
  CHIAVI_PLAUSIBILITA,
  ESEMPI_PLAUSIBILITA,
  schemaErrore,
  schemaModificaPlausibilita,
  schemaParametriTenant,
  schemaPlausibilita,
  type ChiavePlausibilita,
  type Intervallo,
  type Plausibilita,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore };

async function vista(tx: Tx): Promise<Plausibilita> {
  const righe = new Map((await intervalliPlausibilitaAzienda(tx)).map((r) => [r.chiave, r]));
  return {
    voci: CHIAVI_PLAUSIBILITA.map((chiave) => {
      const r = righe.get(chiave);
      return {
        chiave,
        esempio: ESEMPI_PLAUSIBILITA[chiave],
        azienda: r && r.min !== null && r.max !== null ? { min: r.min, max: r.max } : null,
        aggiornatoIl: r ? r.aggiornatoIl.toISOString() : null,
      };
    }),
  };
}

export function rottePlausibilita(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/plausibilita',
    {
      schema: {
        tags: ['registri'],
        summary: 'Intervalli «valore poco plausibile» dell’azienda (con quelli di esempio)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaPlausibilita, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), vista);
    },
  );

  app.put(
    '/plausibilita',
    {
      schema: {
        tags: ['registri'],
        summary: 'Cambia gli intervalli «valore poco plausibile» (vuoti = valore di esempio)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaModificaPlausibilita,
        response: { 200: schemaPlausibilita, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'gestione');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const attuali = new Map(
          (await intervalliPlausibilitaAzienda(tx)).map((r) => [
            r.chiave,
            r.min !== null && r.max !== null ? { min: r.min, max: r.max } : null,
          ]),
        );
        const prima: Partial<Record<ChiavePlausibilita, Intervallo | null>> = {};
        const dopo: Partial<Record<ChiavePlausibilita, Intervallo | null>> = {};
        for (const v of req.body.voci) {
          const vecchio = attuali.get(v.chiave) ?? null;
          const nuovo = v.min !== null && v.max !== null ? { min: v.min, max: v.max } : null;
          if (vecchio?.min === nuovo?.min && vecchio?.max === nuovo?.max) continue;
          await salvaIntervalloPlausibilita(tx, {
            tenantId: ctx.tenantId,
            utenteId: ctx.userId,
            chiave: v.chiave,
            min: nuovo?.min ?? null,
            max: nuovo?.max ?? null,
          });
          prima[v.chiave] = vecchio;
          dopo[v.chiave] = nuovo;
        }
        if (Object.keys(dopo).length > 0)
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'intervallo_plausibilita',
            entitaId: ctx.tenantId,
            prima,
            dopo,
          });
        return vista(tx);
      });
    },
  );
}
