/**
 * Compilazione dei modelli di documento (F-166, docs/06): i valori si controllano sui campi del
 * modello, la compilazione conserva la copia delle sezioni e il PDF si genera con l'esportazione
 * `documento_compilato` (worker). Creazione nell'audit log.
 */
import {
  audit,
  collegaExportCompilazione,
  compilazioniDelModello,
  creaCompilazione,
  creaExport,
  leggiCompilazione,
  leggiSede,
  nomiUtenti,
  withTenant,
  type Db,
  type RigaCompilazione,
  type Tx,
} from '@haccp/db';
import {
  schemaCompilazioneDocumento,
  schemaErrore,
  schemaNuovaCompilazione,
  schemaParametriTenant,
  schemaSezioneDocumento,
  schemaValoriDocumento,
  validaValoriDocumento,
  type CompilazioneDocumento,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import type { AccodaExport } from '../export/rotte.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
import { trovaModelloDocumento } from './modelli.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

async function pubblica(tx: Tx, c: RigaCompilazione): Promise<CompilazioneDocumento> {
  const nomi = await nomiUtenti(tx, [c.compilatoDa]);
  return {
    id: c.id,
    modelloId: c.modelloId,
    sedeId: c.sedeId,
    titolo: c.titolo,
    sezioni: z.array(schemaSezioneDocumento).parse(c.sezioni),
    valori: schemaValoriDocumento.parse(c.valori),
    compilatoDa: nomi.get(c.compilatoDa) ?? '',
    compilatoIl: c.compilatoIl.toISOString(),
    exportId: c.exportId,
  };
}

export function rotteCompilazioni(
  istanza: FastifyInstance,
  { db, accodaExport }: { db: Db; accodaExport: AccodaExport },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.post(
    '/compilazioni',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Compila un modello di documento e chiede il PDF (esportazione)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaNuovaCompilazione,
        response: { 201: schemaCompilazioneDocumento, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const b = req.body;
      const sedeId = b.sedeId ?? null;
      richiedi(ctx, 'documenti', 'scrittura', sedeId ?? undefined);
      richiedi(ctx, 'export', 'scrittura', sedeId ?? undefined);
      const c = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (sedeId && !(await leggiSede(tx, sedeId))) throw nonTrovato();
        const m = await trovaModelloDocumento(tx, b.modelloId);
        if (!m?.attivo) throw nonTrovato();
        const v = validaValoriDocumento(m.sezioni, b.valori);
        if (Object.keys(v.errori).length > 0)
          throw new ErroreApi(
            422,
            'VALORI_NON_VALIDI',
            'Controlla i campi indicati',
            Object.fromEntries(Object.entries(v.errori).map(([k, m]) => [k, [m]])),
          );
        const riga = await creaCompilazione(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          modelloId: m.id,
          titolo: b.titolo ?? m.titolo,
          sezioni: m.sezioni,
          valori: v.valori,
          compilatoDa: ctx.userId,
        });
        const e = await creaExport(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          richiestoDa: ctx.userId,
          tipo: 'documento_compilato',
          parametri: { compilazioneId: riga.id },
        });
        await collegaExportCompilazione(tx, riga.id, e.id);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'compilazione_documento',
          entitaId: riga.id,
          sedeId,
          dopo: { modelloId: m.id, titolo: riga.titolo, exportId: e.id },
        });
        return pubblica(tx, { ...riga, exportId: e.id });
      });
      if (c.exportId) await accodaExport({ tenantId: ctx.tenantId, exportId: c.exportId });
      return reply.code(201).send(c);
    },
  );

  app.get(
    '/compilazioni',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Compilazioni di un modello, dalla più recente',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ modelloId: z.string().max(80) }),
        response: {
          200: z.object({ compilazioni: z.array(schemaCompilazioneDocumento) }),
          ...errori,
        },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'documenti', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = await compilazioniDelModello(tx, req.query.modelloId);
        const compilazioni = [];
        for (const r of righe) compilazioni.push(await pubblica(tx, r));
        return { compilazioni };
      });
    },
  );

  app.get(
    '/compilazioni/:compilazioneId',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Una compilazione con i valori',
        security: [{ sessione: [] }],
        params: schemaParametriTenant.extend({ compilazioneId: z.uuid() }),
        response: { 200: schemaCompilazioneDocumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'documenti', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const c = await leggiCompilazione(tx, req.params.compilazioneId);
        if (!c) throw nonTrovato();
        return pubblica(tx, c);
      });
    },
  );
}
