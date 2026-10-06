/**
 * Report avanzati (F-099, docs/06, funzione Pro `report_avanzati`): confronto tra le sedi
 * leggibili con `dashboard` e tra due periodi; CSV qui, PDF con l'esportazione `report_confronto`.
 */
import { audit, elencoSedi, totaliPeriodoSede, withTenant, type Db, type Tx } from '@haccp/db';
import {
  can,
  componiConfronto,
  giornoLocale,
  periodoPrecedente,
  righeCsvConfronto,
  schemaConfrontoSedi,
  schemaErrore,
  schemaFiltriConfronto,
  schemaParametriTenant,
  type ConfrontoSedi,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { csv } from '../csv.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  richiediFunzione,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };

export interface PeriodiConfronto {
  dal: string;
  al: string;
  confrontoDal: string;
  confrontoAl: string;
}

/** Periodi del report: il confronto, se assente, è il periodo precedente di uguale durata. */
export function periodiConfronto(f: {
  dal: string;
  al: string;
  confrontoDal?: string | undefined;
  confrontoAl?: string | undefined;
}): PeriodiConfronto {
  const precedente = periodoPrecedente(f.dal, f.al);
  return {
    dal: f.dal,
    al: f.al,
    confrontoDal: f.confrontoDal ?? precedente.dal,
    confrontoAl: f.confrontoAl ?? precedente.al,
  };
}

/** Sedi su cui chi chiede legge il cruscotto. */
export async function sediDelReport(tx: Tx, ctx: ContestoRichiesta) {
  return (await elencoSedi(tx)).filter((s) => can(ctx, 'dashboard', 'lettura', s.id));
}

/** Calcola il report sulle sedi indicate (usato anche dal worker per il PDF). */
export async function calcolaConfronto(
  tx: Tx,
  sedi: readonly { id: string; nome: string }[],
  p: PeriodiConfronto,
  adesso: Date,
): Promise<ConfrontoSedi> {
  const totali = async (sedeId: string, dal: string, al: string) => {
    const da = giornoLocale(dal).inizio;
    const fine = giornoLocale(al).fine;
    const a = fine < adesso ? fine : adesso;
    return a > da
      ? totaliPeriodoSede(tx, sedeId, da, a)
      : { attesi: 0, inFinestra: 0, ncAperte: 0, ncChiuse: 0, fuoriLimite: 0 };
  };
  const righe = [];
  for (const s of sedi)
    righe.push({
      sedeId: s.id,
      nome: s.nome,
      periodo: await totali(s.id, p.dal, p.al),
      confronto: await totali(s.id, p.confrontoDal, p.confrontoAl),
    });
  return componiConfronto(p, righe);
}

export function rotteReport(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  async function report(ctx: ContestoRichiesta, f: z.infer<typeof schemaFiltriConfronto>) {
    richiediFunzione(ctx, 'report_avanzati');
    const c = await withTenant(db, contestoDb(ctx), async (tx) =>
      calcolaConfronto(tx, await sediDelReport(tx, ctx), periodiConfronto(f), new Date()),
    );
    if (c.sedi.length === 0) richiedi(ctx, 'dashboard', 'lettura');
    return c;
  }

  app.get(
    '/report/confronto',
    {
      schema: {
        tags: ['report'],
        summary: 'Confronto tra sedi e periodi: indice di completamento, fuori limite, NC',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriConfronto,
        response: { 200: schemaConfrontoSedi, ...errori },
      },
    },
    async (req) => report(contesto(req), req.query),
  );

  app.get(
    '/report/confronto.csv',
    {
      schema: {
        tags: ['report'],
        summary: 'Il confronto in CSV (una riga per sede e periodo, più i totali)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriConfronto,
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const c = await report(ctx, req.query);
      await withTenant(db, contestoDb(ctx), (tx) =>
        audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'report_confronto',
          dopo: {
            formato: 'csv',
            dal: c.dal,
            al: c.al,
            confrontoDal: c.confrontoDal,
            confrontoAl: c.confrontoAl,
            sedi: c.sedi.length,
          },
        }),
      );
      const { intestazione, righe } = righeCsvConfronto(c);
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', `attachment; filename="confronto-sedi-${c.dal}-${c.al}.csv"`)
        .send(csv(intestazione, righe));
    },
  );
}
