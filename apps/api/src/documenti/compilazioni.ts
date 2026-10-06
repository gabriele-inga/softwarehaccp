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
  leggiCategoria,
  leggiCompilazione,
  leggiDocumento,
  leggiSede,
  nomiUtenti,
  ultimaCompilazioneDelDocumento,
  versioniDocumento,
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
    archivia: c.archivia,
    categoriaId: c.categoriaId,
    documentoId: c.documentoId,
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
        // F-167: destinazione nell'archivio, controllata subito (il PDF arriva dopo).
        let archivio: {
          archivia: boolean;
          categoriaId: string | null;
          documentoId: string | null;
        } = { archivia: false, categoriaId: null, documentoId: null };
        if (b.archivio?.documentoId) {
          const d = await leggiDocumento(tx, b.archivio.documentoId);
          if (!d || d.sedeId !== sedeId) throw nonTrovato();
          if (d.stato !== 'attivo')
            throw new ErroreApi(422, 'DOCUMENTO_ARCHIVIATO', 'Il documento è archiviato');
          const categoria = await leggiCategoria(tx, d.categoriaId);
          if (
            categoria?.richiedeApprovazione &&
            (await versioniDocumento(tx, d.id)).some((v) => v.stato === 'bozza')
          )
            throw new ErroreApi(
              409,
              'VERSIONE_IN_APPROVAZIONE',
              'C’è già una versione in attesa di approvazione',
            );
          archivio = { archivia: true, categoriaId: d.categoriaId, documentoId: d.id };
        } else if (b.archivio) {
          const id = b.archivio.categoriaId ?? m.categoriaId;
          const categoria = id ? await leggiCategoria(tx, id) : null;
          if (!categoria?.attiva)
            throw new ErroreApi(422, 'CATEGORIA_NON_VALIDA', 'Scegli una categoria dell’archivio');
          archivio = { archivia: true, categoriaId: categoria.id, documentoId: null };
        }
        const riga = await creaCompilazione(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          modelloId: m.id,
          titolo: b.titolo ?? m.titolo,
          sezioni: m.sezioni,
          valori: v.valori,
          compilatoDa: ctx.userId,
          ...archivio,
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
          dopo: { modelloId: m.id, titolo: riga.titolo, exportId: e.id, ...archivio },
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
        summary:
          'Compilazioni di un modello, dalla più recente, oppure l’ultima archiviata in un documento',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z
          .object({ modelloId: z.string().max(80).optional(), documentoId: z.uuid().optional() })
          .refine((q) => q.modelloId ?? q.documentoId, {
            error: 'Indica il modello o il documento',
          }),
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
        const { modelloId, documentoId } = req.query;
        // Il Dipendente vede solo i documenti delle categorie visibili ai dipendenti.
        if (documentoId && ctx.ruolo === 'dipendente') {
          const d = await leggiDocumento(tx, documentoId);
          const categoria = d ? await leggiCategoria(tx, d.categoriaId) : null;
          if (!categoria?.visibileDipendenti) return { compilazioni: [] };
        }
        const righe = documentoId
          ? [await ultimaCompilazioneDelDocumento(tx, documentoId)].filter((x) => x !== null)
          : await compilazioniDelModello(tx, modelloId ?? '');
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
