/**
 * Fasi di processo e diagramma (F-061, docs/06): elenco ordinato con i predecessori (niente
 * cicli), modificabile solo nella bozza del piano; il diagramma di flusso si carica come
 * immagine o PDF. Audit su ogni modifica.
 */
import {
  audit,
  creaFase,
  eliminaFase,
  fasePerId,
  fasiVersione,
  impostaDiagramma,
  leggiFile,
  modificaFase,
  withTenant,
  type Db,
  type RigaFase,
} from '@haccp/db';
import {
  erroreFasi,
  schemaDatiFase,
  schemaErrore,
  schemaFase,
  schemaOrdineSezioni,
  schemaPosizione,
  type Fase,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb } from '../tenant/ambito.js';
import { bozzaModificabile } from './rotte.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const parametriVersione = z.object({ tenantId: z.uuid(), versioneId: z.uuid() });
const parametriFase = parametriVersione.extend({ faseId: z.uuid() });
const TIPI_DIAGRAMMA = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);

export const fasePubblica = (f: RigaFase): Fase => ({
  id: f.id,
  codice: f.codice,
  nome: f.nome,
  descrizione: f.descrizione,
  ordine: f.ordine,
  precedenti: f.fasiPrecedenti,
  posizione: schemaPosizione
    .nullable()
    .catch(null)
    .parse(f.posizione ?? null),
});

/** Predecessori validi nel grafo della versione con la fase aggiornata (422 altrimenti). */
function controllaGrafo(fasi: readonly RigaFase[], id: string, precedenti: readonly string[]) {
  const grafo = [
    ...fasi.filter((f) => f.id !== id).map((f) => ({ id: f.id, precedenti: f.fasiPrecedenti })),
    { id, precedenti },
  ];
  const errore = erroreFasi(grafo);
  if (errore === 'CICLO') {
    throw new ErroreApi(422, 'CICLO_FASI', 'I predecessori formerebbero un ciclo');
  }
  if (errore) {
    throw new ErroreApi(422, 'PREDECESSORE_NON_VALIDO', 'Predecessore non valido');
  }
}

export function rotteFasi(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.post(
    '/versioni/:versioneId/fasi',
    {
      schema: {
        tags: ['piano'],
        summary: 'Nuova fase di processo in fondo alla bozza',
        security: [{ sessione: [] }],
        params: parametriVersione,
        body: schemaDatiFase,
        response: { 201: schemaFase, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const b = req.body;
      const f = await withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const fasi = await fasiVersione(tx, v.id);
        const precedenti = b.precedenti ?? [];
        controllaGrafo(fasi, 'nuova', precedenti);
        const nuova = await creaFase(tx, {
          tenantId: ctx.tenantId,
          versioneId: v.id,
          codice: b.codice ?? null,
          nome: b.nome,
          descrizione: b.descrizione ?? null,
          ordine: Math.max(-1, ...fasi.map((x) => x.ordine)) + 1,
          fasiPrecedenti: precedenti,
        });
        const pubblica = fasePubblica(nuova);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'fase_processo',
          entitaId: nuova.id,
          sedeId: p.sedeId,
          dopo: { ...pubblica, pianoId: p.id },
        });
        return pubblica;
      });
      return reply.code(201).send(f);
    },
  );

  app.patch(
    '/versioni/:versioneId/fasi/:faseId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Modifica una fase (nome, descrizione, predecessori senza cicli)',
        security: [{ sessione: [] }],
        params: parametriFase,
        body: schemaDatiFase.partial(),
        response: { 200: schemaFase, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const prima = await fasePerId(tx, req.params.faseId);
        if (prima?.versioneId !== v.id) throw nonTrovato();
        if (b.precedenti) controllaGrafo(await fasiVersione(tx, v.id), prima.id, b.precedenti);
        const dopo = await modificaFase(tx, prima.id, {
          ...(b.codice === undefined ? {} : { codice: b.codice }),
          ...(b.nome === undefined ? {} : { nome: b.nome }),
          ...(b.descrizione === undefined ? {} : { descrizione: b.descrizione }),
          ...(b.precedenti === undefined ? {} : { fasiPrecedenti: b.precedenti }),
          ...(b.posizione === undefined ? {} : { posizione: b.posizione }),
        });
        if (!dopo) throw nonTrovato();
        const [x, y] = [fasePubblica(prima), fasePubblica(dopo)];
        const cambiati = (
          ['codice', 'nome', 'descrizione', 'precedenti', 'posizione'] as const
        ).filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k]));
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'fase_processo',
            entitaId: prima.id,
            sedeId: p.sedeId,
            prima: Object.fromEntries(cambiati.map((k) => [k, x[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, y[k]])),
          });
        }
        return y;
      });
    },
  );

  app.delete(
    '/versioni/:versioneId/fasi/:faseId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Elimina una fase (e la toglie dai predecessori delle altre)',
        security: [{ sessione: [] }],
        params: parametriFase,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const f = await fasePerId(tx, req.params.faseId);
        if (f?.versioneId !== v.id) throw nonTrovato();
        await eliminaFase(tx, f);
        await audit(tx, contestoAudit(ctx), {
          azione: 'elimina',
          entitaTipo: 'fase_processo',
          entitaId: f.id,
          sedeId: p.sedeId,
          prima: fasePubblica(f),
        });
      });
      return reply.code(204).send(null);
    },
  );

  app.put(
    '/versioni/:versioneId/fasi/ordine',
    {
      schema: {
        tags: ['piano'],
        summary: 'Nuovo ordine delle fasi (tutte, nell’ordine voluto)',
        security: [{ sessione: [] }],
        params: parametriVersione,
        body: schemaOrdineSezioni,
        response: { 200: z.object({ fasi: z.array(schemaFase) }), ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const fasi = await fasiVersione(tx, v.id);
        const ordine = req.body.ordine;
        if (
          ordine.length !== fasi.length ||
          new Set(ordine).size !== ordine.length ||
          !fasi.every((f) => ordine.includes(f.id))
        ) {
          throw new ErroreApi(422, 'ORDINE_NON_VALIDO', 'Indica tutte le fasi una volta');
        }
        for (const [i, id] of ordine.entries()) await modificaFase(tx, id, { ordine: i });
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'piano_versione',
          entitaId: v.id,
          sedeId: p.sedeId,
          prima: { ordineFasi: fasi.map((f) => f.id) },
          dopo: { ordineFasi: ordine },
        });
        return { fasi: (await fasiVersione(tx, v.id)).map(fasePubblica) };
      });
    },
  );

  app.put(
    '/versioni/:versioneId/diagramma',
    {
      schema: {
        tags: ['piano'],
        summary: 'Imposta o toglie il diagramma di flusso (immagine o PDF già caricato)',
        security: [{ sessione: [] }],
        params: parametriVersione,
        body: z.object({ fileId: z.uuid().nullable() }),
        response: { 200: z.object({ fileId: z.uuid().nullable() }), ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { fileId } = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        if (fileId) {
          const f = await leggiFile(tx, fileId);
          if (
            f?.stato !== 'caricato' ||
            f.funzionalita !== 'piano' ||
            !TIPI_DIAGRAMMA.has(f.mime) ||
            (f.sedeId !== null && f.sedeId !== p.sedeId)
          ) {
            throw new ErroreApi(
              422,
              'DIAGRAMMA_NON_VALIDO',
              'Il diagramma deve essere un’immagine o un PDF caricato per il piano',
            );
          }
        }
        if (v.diagrammaFileId !== fileId) {
          await impostaDiagramma(tx, v.id, fileId);
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'piano_versione',
            entitaId: v.id,
            sedeId: p.sedeId,
            prima: { diagrammaFileId: v.diagrammaFileId },
            dopo: { diagrammaFileId: fileId },
          });
        }
        return { fileId };
      });
    },
  );
}
