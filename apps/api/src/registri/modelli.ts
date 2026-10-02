/**
 * Modelli di registro (F-026, docs/06): elenco, template di sistema strutturali, creazione (anche
 * copiando un template), modifica con nuova versione dei campi. Gestione solo con
 * `config_registri: gestione`; ogni modifica nell'audit log.
 */
import {
  audit,
  creaModello,
  elencoModelli,
  leggiModello,
  modificaModello,
  withTenant,
  type Db,
  type RigaModello,
} from '@haccp/db';
import {
  schemaCampo,
  schemaElencoModelli,
  schemaElencoTemplate,
  schemaErrore,
  schemaModello,
  schemaModelloNuovo,
  schemaModificaModello,
  schemaParametriTenant,
  TEMPLATE_REGISTRO,
  TIPI_MODELLO,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { proponiAggiornamento } from '../piano/proposte.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const parametriModello = z.object({ tenantId: z.uuid(), modelloId: z.uuid() });
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };

/** Riga del DB ⇒ risposta (i campi sono già stati validati al salvataggio). */
export function modelloPubblico(m: RigaModello) {
  return {
    id: m.id,
    tipo: z.enum(TIPI_MODELLO).parse(m.tipo),
    nome: m.nome,
    template: m.template,
    versione: m.versione,
    campi: z.array(schemaCampo).parse(m.campi),
    attivo: m.attivo,
  };
}

export function rotteModelli(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/template-registro',
    {
      schema: {
        tags: ['registri'],
        summary: 'Template di sistema (solo struttura: nessun limite né frequenza)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaElencoTemplate, ...errori },
      },
    },
    (req) => {
      richiedi(contesto(req), 'config_registri', 'lettura');
      return { template: [...TEMPLATE_REGISTRO] };
    },
  );

  app.get(
    '/modelli-registro',
    {
      schema: {
        tags: ['registri'],
        summary: "Modelli di registro dell'azienda (versione corrente)",
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaElencoModelli, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'lettura');
      const modelli = await withTenant(db, contestoDb(ctx), (tx) => elencoModelli(tx));
      return { modelli: modelli.map(modelloPubblico) };
    },
  );

  app.get(
    '/modelli-registro/:modelloId',
    {
      schema: {
        tags: ['registri'],
        summary: 'Un modello di registro (versione corrente)',
        security: [{ sessione: [] }],
        params: parametriModello,
        response: { 200: schemaModello, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'lettura');
      const m = await withTenant(db, contestoDb(ctx), (tx) =>
        leggiModello(tx, req.params.modelloId),
      );
      if (!m) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
      return modelloPubblico(m);
    },
  );

  app.post(
    '/modelli-registro',
    {
      schema: {
        tags: ['registri'],
        summary: 'Nuovo modello personalizzato',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaModelloNuovo,
        response: { 201: schemaModello, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'gestione');
      const { nome, tipo, campi } = req.body;
      const m = await withTenant(db, contestoDb(ctx), async (tx) => {
        const nuovo = await creaModello(tx, {
          tenantId: ctx.tenantId,
          tipo,
          nome,
          template: null,
          campi,
          creataDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'modello_registro',
          entitaId: nuovo.id,
          dopo: { nome, tipo, versione: 1, campi },
        });
        // F-152: un nuovo registro può richiedere di aggiornare il piano.
        await proponiAggiornamento(tx, ctx, {
          evento: 'modello_registro',
          entitaId: nuovo.id,
          sedeId: null,
          descrizione: `Nuovo modello di registro: ${nome}`,
        });
        return nuovo;
      });
      return reply.code(201).send(modelloPubblico(m));
    },
  );

  app.post(
    '/modelli-registro/da-template',
    {
      schema: {
        tags: ['registri'],
        summary: 'Copia un template di sistema tra i modelli dell’azienda',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: z.object({ codice: z.string(), nome: z.string().trim().min(1).max(120).optional() }),
        response: { 201: schemaModello, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'gestione');
      const t = TEMPLATE_REGISTRO.find((x) => x.codice === req.body.codice);
      if (!t) throw new ErroreApi(404, 'NON_TROVATO', 'Template inesistente');
      const nome = req.body.nome ?? t.nome;
      const m = await withTenant(db, contestoDb(ctx), async (tx) => {
        const nuovo = await creaModello(tx, {
          tenantId: ctx.tenantId,
          tipo: t.tipo,
          nome,
          template: t.codice,
          campi: t.campi,
          creataDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'modello_registro',
          entitaId: nuovo.id,
          dopo: { nome, tipo: t.tipo, template: t.codice, versione: 1, campi: t.campi },
        });
        await proponiAggiornamento(tx, ctx, {
          evento: 'modello_registro',
          entitaId: nuovo.id,
          sedeId: null,
          descrizione: `Nuovo modello di registro: ${nome}`,
        });
        return nuovo;
      });
      return reply.code(201).send(modelloPubblico(m));
    },
  );

  app.patch(
    '/modelli-registro/:modelloId',
    {
      schema: {
        tags: ['registri'],
        summary: 'Modifica un modello; cambiare i campi crea una nuova versione',
        security: [{ sessione: [] }],
        params: parametriModello,
        body: schemaModificaModello,
        response: { 200: schemaModello, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'gestione');
      const { nome, attivo, campi } = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const esito = await modificaModello(tx, req.params.modelloId, {
          ...(nome === undefined ? {} : { nome }),
          ...(attivo === undefined ? {} : { attivo }),
          ...(campi === undefined ? {} : { campi }),
          creataDa: ctx.userId,
        });
        if (!esito) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        const prima = modelloPubblico(esito.prima);
        const dopo = modelloPubblico(esito.dopo);
        const chiavi = (['nome', 'attivo', 'versione', 'campi'] as const).filter(
          (k) => JSON.stringify(prima[k]) !== JSON.stringify(dopo[k]),
        );
        if (chiavi.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'modello_registro',
            entitaId: dopo.id,
            prima: Object.fromEntries(chiavi.map((k) => [k, prima[k]])),
            dopo: Object.fromEntries(chiavi.map((k) => [k, dopo[k]])),
          });
        }
        return dopo;
      });
    },
  );
}
