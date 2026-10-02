/**
 * Fornitori (F-038, docs/06): anagrafica semplice aziendale, ricerca per nome, disattivazione
 * al posto dell'eliminazione (le registrazioni che li citano restano leggibili). Lettura con
 * `anagrafica`; il Dipendente li sceglie nei registri tramite la compilazione del punto.
 */
import {
  audit,
  creaFornitore,
  elencoFornitori,
  leggiFornitore,
  modificaFornitore,
  withTenant,
  type Db,
  type RigaFornitore,
} from '@haccp/db';
import {
  schemaDatiFornitore,
  schemaElencoFornitori,
  schemaErrore,
  schemaFiltriFornitori,
  schemaFornitore,
  schemaParametriTenant,
  type Fornitore,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { proponiAggiornamento } from '../piano/proposte.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };
const parametriFornitore = z.object({ tenantId: z.uuid(), fornitoreId: z.uuid() });
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

export function fornitorePubblico(f: RigaFornitore): Fornitore {
  const c = (f.contatti ?? {}) as Record<string, unknown>;
  const campo = (k: string) => (typeof c[k] === 'string' ? c[k] : null);
  return {
    id: f.id,
    ragioneSociale: f.ragioneSociale,
    partitaIva: f.partitaIva,
    categorie: f.categorie,
    contatti: {
      referente: campo('referente'),
      telefono: campo('telefono'),
      email: campo('email'),
    },
    note: f.note,
    attivo: f.attivo,
  };
}

export function rotteFornitori(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/fornitori',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Fornitori: ricerca per ragione sociale (solo attivi, salvo `tutti`)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriFornitori,
        response: { 200: schemaElencoFornitori, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoFornitori(tx, { q: req.query.q, soloAttivi: !req.query.tutti }),
      );
      return { fornitori: righe.map(fornitorePubblico) };
    },
  );

  app.post(
    '/fornitori',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Nuovo fornitore',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiFornitore,
        response: { 201: schemaFornitore, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      const f = await withTenant(db, contestoDb(ctx), async (tx) => {
        const nuovo = await creaFornitore(tx, {
          tenantId: ctx.tenantId,
          ragioneSociale: b.ragioneSociale,
          partitaIva: b.partitaIva,
          categorie: b.categorie,
          contatti: b.contatti ?? {},
          note: b.note ?? null,
          attivo: b.attivo ?? true,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'fornitore',
          entitaId: nuovo.id,
          dopo: fornitorePubblico(nuovo),
        });
        // F-152: un nuovo fornitore può richiedere di aggiornare il piano.
        await proponiAggiornamento(tx, ctx, {
          evento: 'fornitore',
          entitaId: nuovo.id,
          sedeId: null,
          descrizione: `Nuovo fornitore: ${nuovo.ragioneSociale}`,
        });
        return nuovo;
      });
      return reply.code(201).send(fornitorePubblico(f));
    },
  );

  app.get(
    '/fornitori/:fornitoreId',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Un fornitore',
        security: [{ sessione: [] }],
        params: parametriFornitore,
        response: { 200: schemaFornitore, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      const f = await withTenant(db, contestoDb(ctx), (tx) =>
        leggiFornitore(tx, req.params.fornitoreId),
      );
      if (!f) throw nonTrovato();
      return fornitorePubblico(f);
    },
  );

  app.patch(
    '/fornitori/:fornitoreId',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Modifica o disattiva un fornitore',
        security: [{ sessione: [] }],
        params: parametriFornitore,
        body: schemaDatiFornitore.partial(),
        response: { 200: schemaFornitore, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiFornitore(tx, req.params.fornitoreId);
        if (!prima) throw nonTrovato();
        const b = req.body;
        const dopo = await modificaFornitore(tx, prima.id, {
          ...(b.ragioneSociale !== undefined ? { ragioneSociale: b.ragioneSociale } : {}),
          ...('partitaIva' in b ? { partitaIva: b.partitaIva } : {}),
          ...(b.categorie !== undefined && 'categorie' in b ? { categorie: b.categorie } : {}),
          ...(b.contatti !== undefined ? { contatti: b.contatti } : {}),
          ...(b.note !== undefined ? { note: b.note } : {}),
          ...(b.attivo !== undefined ? { attivo: b.attivo } : {}),
        });
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'fornitore',
          entitaId: prima.id,
          prima: fornitorePubblico(prima),
          dopo: fornitorePubblico(dopo),
        });
        return fornitorePubblico(dopo);
      });
    },
  );
}
