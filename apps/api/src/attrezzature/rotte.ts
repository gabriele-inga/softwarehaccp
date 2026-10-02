/**
 * Attrezzature di sede (F-047, docs/06): anagrafica con QR proprio, scheda con i punti di
 * controllo collegati, piani di manutenzione e interventi (F-048). Lettura con le
 * manutenzioni o la configurazione dei registri; modifiche con `config_registri` gestione.
 */
import {
  audit,
  creaAttrezzatura,
  elencoAttrezzature,
  interventiAttrezzatura,
  leggiAttrezzatura,
  leggiSede,
  modificaAttrezzatura,
  pianiAttrezzatura,
  puntiDiAttrezzatura,
  withTenant,
  type Db,
  type RigaAttrezzatura,
} from '@haccp/db';
import {
  can,
  schemaAttrezzatura,
  schemaDatiAttrezzatura,
  schemaElencoAttrezzature,
  schemaErrore,
  schemaModificaAttrezzatura,
  schemaParametriAttrezzatura,
  schemaParametriSede,
  schemaSchedaAttrezzatura,
  type Attrezzatura,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import { proponiAggiornamento } from '../piano/proposte.js';
import { controllaLocale } from '../registri/punti.js';
import { interventoPubblico, pianoPubblico } from './manutenzioni.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const CAMPI = ['nome', 'localeId', 'tipo', 'marcaModello', 'matricola', 'attiva'] as const;

export const attrezzaturaPubblica = (a: RigaAttrezzatura): Attrezzatura => ({
  id: a.id,
  sedeId: a.sedeId,
  localeId: a.localeId,
  nome: a.nome,
  tipo: a.tipo,
  marcaModello: a.marcaModello,
  matricola: a.matricola,
  attiva: a.attiva,
});

/** Chi può vedere le attrezzature della sede: manutenzioni o configurazione dei registri. */
export function puoLeggereAttrezzature(ctx: ContestoRichiesta, sedeId: string): boolean {
  return (
    can(ctx, 'manutenzioni', 'lettura', sedeId) || can(ctx, 'config_registri', 'lettura', sedeId)
  );
}

function richiediLettura(ctx: ContestoRichiesta, sedeId: string) {
  if (!puoLeggereAttrezzature(ctx, sedeId)) richiedi(ctx, 'manutenzioni', 'lettura', sedeId);
}

export function rotteAttrezzature(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/attrezzature',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Attrezzature della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoAttrezzature, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiediLettura(ctx, sedeId);
      const righe = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        return elencoAttrezzature(tx, sedeId);
      });
      return { attrezzature: righe.map(attrezzaturaPubblica) };
    },
  );

  app.post(
    '/sedi/:sedeId/attrezzature',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Nuova attrezzatura (con QR proprio)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiAttrezzatura,
        response: { 201: schemaAttrezzatura, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const b = req.body;
      const a = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        await controllaLocale(tx, b.localeId, sedeId);
        const nuova = await creaAttrezzatura(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          localeId: b.localeId ?? null,
          nome: b.nome,
          tipo: b.tipo ?? null,
          marcaModello: b.marcaModello ?? null,
          matricola: b.matricola ?? null,
        });
        const pubblica = attrezzaturaPubblica(nuova);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'attrezzatura',
          entitaId: nuova.id,
          sedeId,
          dopo: Object.fromEntries(CAMPI.map((k) => [k, pubblica[k]])),
        });
        // F-152: una nuova attrezzatura può richiedere di aggiornare il piano.
        await proponiAggiornamento(tx, ctx, {
          evento: 'attrezzatura',
          entitaId: nuova.id,
          sedeId,
          descrizione: `Nuova attrezzatura: ${nuova.nome}`,
        });
        return pubblica;
      });
      return reply.code(201).send(a);
    },
  );

  app.get(
    '/sedi/:sedeId/attrezzature/:attrezzaturaId',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Scheda dell’attrezzatura: dati e punti di controllo collegati',
        security: [{ sessione: [] }],
        params: schemaParametriAttrezzatura,
        response: { 200: schemaSchedaAttrezzatura, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, attrezzaturaId } = req.params;
      richiediLettura(ctx, sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const a = await leggiAttrezzatura(tx, attrezzaturaId, sedeId);
        if (!a) throw nonTrovato();
        return {
          ...attrezzaturaPubblica(a),
          punti: await puntiDiAttrezzatura(tx, a.id),
          piani: (await pianiAttrezzatura(tx, a.id)).map(pianoPubblico),
          interventi: (await interventiAttrezzatura(tx, a.id)).map(interventoPubblico),
        };
      });
    },
  );

  app.patch(
    '/sedi/:sedeId/attrezzature/:attrezzaturaId',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Modifica o disattiva l’attrezzatura',
        security: [{ sessione: [] }],
        params: schemaParametriAttrezzatura,
        body: schemaModificaAttrezzatura,
        response: { 200: schemaAttrezzatura, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, attrezzaturaId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiAttrezzatura(tx, attrezzaturaId, sedeId);
        if (!prima) throw nonTrovato();
        await controllaLocale(tx, b.localeId, sedeId);
        const campi = Object.fromEntries(
          CAMPI.flatMap((k) => (b[k] === undefined ? [] : [[k, b[k]]])),
        );
        const dopo = await modificaAttrezzatura(tx, attrezzaturaId, sedeId, campi);
        if (!dopo) throw nonTrovato();
        const [p, d] = [attrezzaturaPubblica(prima), attrezzaturaPubblica(dopo)];
        const cambiati = CAMPI.filter((k) => p[k] !== d[k]);
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'attrezzatura',
            entitaId: attrezzaturaId,
            sedeId,
            prima: Object.fromEntries(cambiati.map((k) => [k, p[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, d[k]])),
          });
        }
        return d;
      });
    },
  );
}
