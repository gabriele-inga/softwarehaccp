/**
 * Gestione dei rifiuti (F-224, corsia B; docs/06): contenitori della sede, ognuno con il proprio
 * punto di controllo dal template "rifiuti", quindi controlli attesi con la frequenza impostata
 * sul punto (nessun default: Reg. CE 852/2004, all. II, cap. VI dice solo «al più presto»).
 * Le registrazioni degli svuotamenti passano dal motore dei registri.
 */
import {
  audit,
  contenitoriRifiuti,
  creaContenitoreRifiuti,
  creaPunto,
  leggiContenitoreRifiuti,
  leggiPunto,
  leggiSede,
  modificaContenitoreRifiuti,
  modificaPunto,
  withTenant,
  type Db,
  type Tx,
} from '@haccp/db';
import {
  configurazioneCompleta,
  schemaContenitoreRifiuti,
  schemaElencoContenitoriRifiuti,
  schemaErrore,
  schemaModificaContenitoreRifiuti,
  schemaNuovoContenitoreRifiuti,
  schemaParametriContenitoreRifiuti,
  schemaParametriSede,
  TEMPLATE_REGISTRO,
  type ContenitoreRifiuti,
  type Frequenza,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import { pianificaPunto } from '../registri/pianifica.js';
import {
  campiModello,
  CONFRONTATI,
  controllaLocale,
  modelloPerTemplate,
  puntoPubblico,
} from '../registri/punti.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const DESCRITTIVI = ['nome', 'localeId', 'tipoRifiuto', 'deposito', 'chiudibile', 'note'] as const;

function pubblico(r: Awaited<ReturnType<typeof contenitoriRifiuti>>[number]): ContenitoreRifiuti {
  const c = r.contenitore;
  return {
    id: c.id,
    nome: c.nome,
    localeId: c.localeId,
    locale: r.locale,
    tipoRifiuto: c.tipoRifiuto,
    deposito: c.deposito,
    chiudibile: c.chiudibile,
    note: c.note,
    puntoId: c.puntoControlloId,
    attivo: r.punto.attivo,
    configurato: r.punto.configurato,
  };
}

async function leggiPubblico(tx: Tx, sedeId: string, id: string): Promise<ContenitoreRifiuti> {
  const riga = (await contenitoriRifiuti(tx, sedeId)).find((r) => r.contenitore.id === id);
  if (!riga) throw nonTrovato();
  return pubblico(riga);
}

export function rotteRifiuti(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/rifiuti',
    {
      schema: {
        tags: ['registri'],
        summary: 'Contenitori dei rifiuti della sede con il punto di controllo collegato',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoContenitoriRifiuti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      const righe = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        return contenitoriRifiuti(tx, sedeId);
      });
      return { contenitori: righe.map(pubblico) };
    },
  );

  app.post(
    '/sedi/:sedeId/rifiuti',
    {
      schema: {
        tags: ['registri'],
        summary: 'Nuovo contenitore: crea il punto di controllo dal template "rifiuti"',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaNuovoContenitoreRifiuti,
        response: { 201: schemaContenitoreRifiuti, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const b = req.body;
      const template = TEMPLATE_REGISTRO.find((t) => t.codice === 'rifiuti');
      if (!template) throw new ErroreApi(500, 'TEMPLATE_MANCANTE', 'Template mancante');
      const nuovo = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        await controllaLocale(tx, b.localeId, sedeId);
        const modello = await modelloPerTemplate(tx, ctx, template);
        const campi = await campiModello(tx, modello.id);
        const frequenza: Frequenza | null = b.frequenza ?? null;
        const punto = await creaPunto(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          modelloId: modello.id,
          nome: b.nome,
          localeId: b.localeId ?? null,
          limiti: {},
          frequenza,
          apreNcAuto: false,
          azioniCorrettive: [],
          puntoCriticoCodice: null,
          attivo: true,
          configurato: configurazioneCompleta(campi, {}, frequenza),
          valoriEsempio: b.valoriEsempio ?? false,
        });
        await pianificaPunto(tx, punto);
        const pp = puntoPubblico(punto);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'punto_controllo',
          entitaId: punto.id,
          sedeId,
          dopo: Object.fromEntries(CONFRONTATI.map((k) => [k, pp[k]])),
        });
        const c = await creaContenitoreRifiuti(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          localeId: b.localeId ?? null,
          nome: b.nome,
          tipoRifiuto: b.tipoRifiuto ?? null,
          deposito: b.deposito ?? null,
          chiudibile: b.chiudibile ?? null,
          note: b.note ?? null,
          puntoControlloId: punto.id,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'contenitore_rifiuti',
          entitaId: c.id,
          sedeId,
          dopo: {
            ...Object.fromEntries(DESCRITTIVI.map((k) => [k, c[k]])),
            puntoControlloId: punto.id,
          },
        });
        return leggiPubblico(tx, sedeId, c.id);
      });
      return reply.code(201).send(nuovo);
    },
  );

  app.patch(
    '/sedi/:sedeId/rifiuti/:contenitoreId',
    {
      schema: {
        tags: ['registri'],
        summary: 'Modifica un contenitore dei rifiuti (il punto collegato segue nome e locale)',
        security: [{ sessione: [] }],
        params: schemaParametriContenitoreRifiuti,
        body: schemaModificaContenitoreRifiuti,
        response: { 200: schemaContenitoreRifiuti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, contenitoreId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const attuale = await leggiContenitoreRifiuti(tx, contenitoreId, sedeId);
        if (!attuale) throw nonTrovato();
        await controllaLocale(tx, b.localeId, sedeId);
        const campi = Object.fromEntries(
          DESCRITTIVI.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]),
        );
        const c = await modificaContenitoreRifiuti(tx, contenitoreId, sedeId, campi);
        if (!c) throw nonTrovato();
        const cambiati = DESCRITTIVI.filter((k) => attuale[k] !== c[k]);
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'contenitore_rifiuti',
            entitaId: contenitoreId,
            sedeId,
            prima: Object.fromEntries(cambiati.map((k) => [k, attuale[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, c[k]])),
          });
        }
        const punto = await leggiPunto(tx, c.puntoControlloId);
        if (punto && (punto.nome !== c.nome || punto.localeId !== c.localeId)) {
          await modificaPunto(tx, punto.id, sedeId, { nome: c.nome, localeId: c.localeId });
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'punto_controllo',
            entitaId: punto.id,
            sedeId,
            prima: { nome: punto.nome, localeId: punto.localeId },
            dopo: { nome: c.nome, localeId: c.localeId },
          });
        }
        return leggiPubblico(tx, sedeId, contenitoreId);
      });
    },
  );
}
