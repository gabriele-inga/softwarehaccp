/**
 * Modelli di documento (F-164, docs/06): quelli della piattaforma (solo strutturali, "esempio",
 * Q-115) in sola lettura e quelli dell'azienda, creati da zero o copiati ("usa come base") e
 * modificabili con `documenti` in scrittura. Creazione e modifica nell'audit log.
 */
import {
  audit,
  creaModelloDocumento,
  elencoCategorie,
  elencoModelliDocumento,
  leggiCategoria,
  leggiModelloDocumento,
  modificaModelloDocumento,
  withTenant,
  type Db,
  type RigaModelloDocumento,
  type Tx,
} from '@haccp/db';
import {
  MODELLI_DOCUMENTO_PIATTAFORMA,
  modelloPiattaforma,
  schemaDatiModelloDocumento,
  schemaElencoModelliDocumento,
  schemaErrore,
  schemaModelloDocumento,
  schemaModificaModelloDocumento,
  schemaParametriTenant,
  schemaSezioneDocumento,
  type ModelloDocumento,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

export const modelloAzienda = (m: RigaModelloDocumento): ModelloDocumento => ({
  id: m.id,
  origine: 'azienda',
  daModello: m.daModello,
  titolo: m.titolo,
  descrizione: m.descrizione,
  categoriaId: m.categoriaId,
  categoriaSuggerita: null,
  sezioni: z.array(schemaSezioneDocumento).parse(m.sezioni),
  attivo: m.attivo,
});

/** Modello per id: uuid dell'azienda oppure codice di un modello della piattaforma. */
export async function trovaModelloDocumento(tx: Tx, id: string): Promise<ModelloDocumento | null> {
  const p = MODELLI_DOCUMENTO_PIATTAFORMA.find((m) => m.codice === id);
  if (p) return modelloPiattaforma(p);
  if (!z.uuid().safeParse(id).success) return null;
  const m = await leggiModelloDocumento(tx, id);
  return m ? modelloAzienda(m) : null;
}

async function controllaCategoria(tx: Tx, id: string | null | undefined) {
  if (id && !(await leggiCategoria(tx, id)))
    throw new ErroreApi(422, 'CATEGORIA_NON_VALIDA', 'Categoria inesistente');
}

export function rotteModelliDocumento(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriModello = schemaParametriTenant.extend({ modelloId: z.string().max(80) });

  app.get(
    '/modelli-documento',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Modelli di documento: della piattaforma (esempi) e dell’azienda',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ tutti: z.stringbool().optional() }),
        response: { 200: schemaElencoModelliDocumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'documenti', 'lettura');
      const azienda = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoModelliDocumento(tx, req.query.tutti === true),
      );
      return {
        modelli: [
          ...MODELLI_DOCUMENTO_PIATTAFORMA.map(modelloPiattaforma),
          ...azienda.map(modelloAzienda),
        ],
      };
    },
  );

  app.get(
    '/modelli-documento/:modelloId',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Un modello di documento (uuid dell’azienda o codice della piattaforma)',
        security: [{ sessione: [] }],
        params: parametriModello,
        response: { 200: schemaModelloDocumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'documenti', 'lettura');
      const m = await withTenant(db, contestoDb(ctx), (tx) =>
        trovaModelloDocumento(tx, req.params.modelloId),
      );
      if (!m) throw nonTrovato();
      return m;
    },
  );

  app.post(
    '/modelli-documento',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Nuovo modello di documento dell’azienda',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiModelloDocumento,
        response: { 201: schemaModelloDocumento, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'documenti', 'scrittura');
      const b = req.body;
      const m = await withTenant(db, contestoDb(ctx), async (tx) => {
        await controllaCategoria(tx, b.categoriaId);
        const riga = await creaModelloDocumento(tx, {
          tenantId: ctx.tenantId,
          titolo: b.titolo,
          descrizione: b.descrizione ?? null,
          categoriaId: b.categoriaId ?? null,
          sezioni: b.sezioni,
          creatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'modello_documento',
          entitaId: riga.id,
          dopo: { titolo: riga.titolo, categoriaId: riga.categoriaId },
        });
        return modelloAzienda(riga);
      });
      return reply.code(201).send(m);
    },
  );

  app.post(
    '/modelli-documento/:modelloId/copia',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Usa un modello come base: ne crea una copia modificabile nell’azienda',
        security: [{ sessione: [] }],
        params: parametriModello,
        response: { 201: schemaModelloDocumento, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'documenti', 'scrittura');
      const m = await withTenant(db, contestoDb(ctx), async (tx) => {
        const base = await trovaModelloDocumento(tx, req.params.modelloId);
        if (!base) throw nonTrovato();
        // La categoria proposta si cerca per nome tra quelle dell'azienda.
        const suggerita = base.categoriaSuggerita?.toLocaleLowerCase('it');
        const categoria =
          base.categoriaId ??
          (await elencoCategorie(tx)).find(
            (c) => c.attiva && c.nome.toLocaleLowerCase('it') === suggerita,
          )?.id ??
          null;
        const riga = await creaModelloDocumento(tx, {
          tenantId: ctx.tenantId,
          titolo: base.titolo,
          descrizione: base.descrizione,
          categoriaId: categoria,
          sezioni: base.sezioni,
          daModello: base.origine === 'piattaforma' ? base.id : base.daModello,
          creatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'modello_documento',
          entitaId: riga.id,
          dopo: { titolo: riga.titolo, copiaDi: base.id },
        });
        return modelloAzienda(riga);
      });
      return reply.code(201).send(m);
    },
  );

  app.patch(
    '/modelli-documento/:modelloId',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Modifica o disattiva un modello dell’azienda',
        security: [{ sessione: [] }],
        params: parametriModello,
        body: schemaModificaModelloDocumento,
        response: { 200: schemaModelloDocumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'documenti', 'scrittura');
      const b = req.body;
      if (!z.uuid().safeParse(req.params.modelloId).success) throw nonTrovato();
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiModelloDocumento(tx, req.params.modelloId);
        if (!prima) throw nonTrovato();
        await controllaCategoria(tx, b.categoriaId);
        const campi = Object.fromEntries(
          (['titolo', 'descrizione', 'categoriaId', 'sezioni', 'attivo'] as const).flatMap((k) =>
            b[k] === undefined ? [] : [[k, b[k]]],
          ),
        );
        const dopo = await modificaModelloDocumento(tx, prima.id, campi);
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'modello_documento',
          entitaId: prima.id,
          prima: { titolo: prima.titolo, attivo: prima.attivo, sezioni: prima.sezioni },
          dopo: { titolo: dopo.titolo, attivo: dopo.attivo, sezioni: dopo.sezioni },
        });
        return modelloAzienda(dopo);
      });
    },
  );
}
