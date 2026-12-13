/** Cruscotto (F-072, docs/06 `GET /dashboard`): conteggi della sede nel periodo scelto. */
import {
  andamentoSede,
  datiDashboard,
  elencoSedi,
  leggiSede,
  withTenant,
  type Db,
} from '@haccp/db';
import {
  can,
  COLORI_GRAVITA,
  dataLocale,
  GIORNI_PERIODO,
  GRANULARITA_ANDAMENTO,
  indiceCompletamento,
  INTERVALLI_ANDAMENTO,
  intervalliAndamento,
  schemaAndamento,
  giornoLocale,
  PERIODI_DASHBOARD,
  schemaDashboard,
  schemaDashboardSedi,
  schemaParametriTenant,
  schemaErrore,
  schemaParametriSede,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { scadenzeUnificate } from '../documenti/rotte.js';
import { puoLeggereAttrezzature } from '../attrezzature/rotte.js';
import { ErroreApi } from '../errori.js';
import { contesto, contestoDb, richiedi } from '../tenant/ambito.js';

export function rotteDashboard(istanza: FastifyInstance, { db }: { db: Db }): void {
  istanza.withTypeProvider<ZodTypeProvider>().get(
    '/sedi/:sedeId/dashboard',
    {
      schema: {
        tags: ['dashboard'],
        summary: 'Riquadri del cruscotto: controlli, fuori limite, NC aperte, scadenze',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: z.object({ periodo: z.enum(PERIODI_DASHBOARD).default('oggi') }),
        response: { 200: schemaDashboard, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      const { periodo } = req.query;
      richiedi(ctx, 'dashboard', 'lettura', sedeId);
      const adesso = new Date();
      // Primo giorno del periodo (oggi compreso) nel fuso dell'app.
      const dal = dataLocale(
        new Date(adesso.getTime() - (GIORNI_PERIODO[periodo] - 1) * 86_400_000),
      );
      const da = giornoLocale(dal).inizio;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) {
          throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        }
        const d = await datiDashboard(tx, sedeId, da, adesso);
        // F-157: documenti e manutenzioni della sede, secondo i permessi.
        const scadenze =
          can(ctx, 'documenti', 'lettura', sedeId) ||
          puoLeggereAttrezzature(ctx, sedeId) ||
          can(ctx, 'formazione', 'lettura') ||
          // F-228: riesame periodico dei piani; F-222: campionamenti (anche con i soli registri).
          can(ctx, 'piano', 'lettura', sedeId) ||
          can(ctx, 'registri', 'lettura', sedeId)
            ? (await scadenzeUnificate(tx, ctx, sedeId)).length
            : null;
        return {
          periodo,
          dal,
          attesi: d.attesi,
          eseguiti: d.eseguiti,
          mancati: d.mancati,
          inFinestra: d.inFinestra,
          tardivi: d.tardivi,
          indice: indiceCompletamento(d.attesi, d.inFinestra),
          fuoriLimite: d.fuoriLimite,
          ncAperte: d.ncAperte.map((g) => ({
            gravita:
              g.gravitaId && g.nome
                ? {
                    id: g.gravitaId,
                    nome: g.nome,
                    ordine: 0,
                    colore: z.enum(COLORI_GRAVITA).parse(g.colore),
                  }
                : null,
            n: g.n,
          })),
          inScadenza: scadenze,
          puntiIncompleti: can(ctx, 'config_registri', 'lettura', sedeId)
            ? d.puntiIncompleti
            : null,
        };
      });
    },
  );

  // F-074: andamento storico della sede (stessa definizione di indice del cruscotto, F-073).
  istanza.withTypeProvider<ZodTypeProvider>().get(
    '/sedi/:sedeId/dashboard/andamento',
    {
      schema: {
        tags: ['dashboard'],
        summary:
          'Serie storiche della sede: indice di completamento, NC aperte e chiuse, fuori limite',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: z.object({
          granularita: z.enum(GRANULARITA_ANDAMENTO).default('giorno'),
        }),
        response: { 200: schemaAndamento, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      const { granularita } = req.query;
      richiedi(ctx, 'dashboard', 'lettura', sedeId);
      const adesso = new Date();
      const intervalli = intervalliAndamento(
        dataLocale(adesso),
        granularita,
        INTERVALLI_ANDAMENTO[granularita],
      );
      const da = giornoLocale(intervalli[0] ?? dataLocale(adesso)).inizio;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) {
          throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        }
        const voci = new Map(
          (await andamentoSede(tx, sedeId, da, adesso, granularita)).map((v) => [v.inizio, v]),
        );
        return {
          granularita,
          serie: intervalli.map((inizio) => {
            const v = voci.get(inizio);
            const attesi = v?.attesi ?? 0;
            const inFinestra = v?.inFinestra ?? 0;
            return {
              inizio,
              attesi,
              inFinestra,
              indice: indiceCompletamento(attesi, inFinestra),
              ncAperte: v?.ncAperte ?? 0,
              ncChiuse: v?.ncChiuse ?? 0,
              fuoriLimite: v?.fuoriLimite ?? 0,
            };
          }),
        };
      });
    },
  );

  // F-075: vista multi-sede (Admin, responsabili su più sedi): solo le sedi con il cruscotto.
  istanza.withTypeProvider<ZodTypeProvider>().get(
    '/dashboard/sedi',
    {
      schema: {
        tags: ['dashboard'],
        summary: 'Cruscotto aggregato: una riga per sede accessibile',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ periodo: z.enum(PERIODI_DASHBOARD).default('oggi') }),
        response: { 200: schemaDashboardSedi, 403: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { periodo } = req.query;
      const adesso = new Date();
      const dal = dataLocale(
        new Date(adesso.getTime() - (GIORNI_PERIODO[periodo] - 1) * 86_400_000),
      );
      const da = giornoLocale(dal).inizio;
      const sedi = await withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = [];
        for (const s of await elencoSedi(tx)) {
          if (!can(ctx, 'dashboard', 'lettura', s.id)) continue;
          const d = await datiDashboard(tx, s.id, da, adesso);
          righe.push({
            sedeId: s.id,
            nome: s.nome,
            attesi: d.attesi,
            inFinestra: d.inFinestra,
            indice: indiceCompletamento(d.attesi, d.inFinestra),
            mancati: d.mancati,
            fuoriLimite: d.fuoriLimite,
            ncAperte: d.ncAperte.reduce((n, g) => n + g.n, 0),
          });
        }
        return righe;
      });
      if (sedi.length === 0) richiedi(ctx, 'dashboard', 'lettura');
      return { periodo, dal, sedi };
    },
  );
}
