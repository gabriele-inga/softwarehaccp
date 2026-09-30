/**
 * Punti di controllo per sede (F-028, docs/06): limiti per campo, frequenza, azioni correttive,
 * NC automatica. Nessun valore di default (Q-008): finché mancano frequenza o limiti dei campi
 * numerici obbligatori il punto resta "configurazione incompleta". Modifiche nell'audit log con
 * prima/dopo (compresi i limiti).
 */
import {
  audit,
  creaPunto,
  elencoPunti,
  leggiLocale,
  leggiModello,
  leggiPunto,
  leggiSede,
  modificaPunto,
  withTenant,
  type Db,
  type RigaPunto,
  type Tx,
} from '@haccp/db';
import {
  configurazioneCompleta,
  erroriLimiti,
  schemaCampo,
  schemaDatiPunto,
  schemaElencoPunti,
  schemaErrore,
  schemaFrequenza,
  schemaLimiti,
  schemaModificaPunto,
  schemaParametriPunto,
  schemaParametriSede,
  schemaPunto,
  type CampoModello,
  type Frequenza,
  type LimitiPunto,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

export function puntoPubblico(p: RigaPunto) {
  return {
    id: p.id,
    sedeId: p.sedeId,
    localeId: p.localeId,
    modelloId: p.modelloId,
    nome: p.nome,
    limiti: schemaLimiti.parse(p.limiti),
    frequenza: p.frequenza === null ? null : schemaFrequenza.parse(p.frequenza),
    apreNcAuto: p.apreNcAuto,
    azioniCorrettive: p.azioniCorrettive,
    puntoCriticoCodice: p.puntoCriticoCodice,
    qrToken: p.qrToken,
    attivo: p.attivo,
    configurato: p.configurato,
  };
}

/** Campi della versione corrente del modello (404 se il modello non è dell'azienda). */
async function campiModello(tx: Tx, modelloId: string): Promise<CampoModello[]> {
  const m = await leggiModello(tx, modelloId);
  if (!m) throw new ErroreApi(422, 'MODELLO_NON_VALIDO', 'Modello di registro inesistente');
  return z.array(schemaCampo).parse(m.campi);
}

function controllaLimiti(campi: CampoModello[], limiti: LimitiPunto): void {
  const e = erroriLimiti(campi, limiti);
  if (e.length > 0) {
    throw new ErroreApi(422, 'LIMITI_NON_VALIDI', 'Limiti non adatti ai campi del modello', {
      limiti: e,
    });
  }
}

async function controllaLocale(tx: Tx, localeId: string | null | undefined, sedeId: string) {
  if (!localeId) return;
  const l = await leggiLocale(tx, localeId);
  if (l?.sedeId !== sedeId) {
    throw new ErroreApi(422, 'LOCALE_NON_VALIDO', 'Il locale non appartiene alla sede');
  }
}

const CONFRONTATI = [
  'nome',
  'localeId',
  'limiti',
  'frequenza',
  'apreNcAuto',
  'azioniCorrettive',
  'puntoCriticoCodice',
  'attivo',
  'configurato',
] as const;

export function rottePunti(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/punti-controllo',
    {
      schema: {
        tags: ['registri'],
        summary: 'Punti di controllo della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoPunti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'config_registri', 'lettura', sedeId);
      const punti = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        return elencoPunti(tx, sedeId);
      });
      return { punti: punti.map(puntoPubblico) };
    },
  );

  app.get(
    '/sedi/:sedeId/punti-controllo/:puntoId',
    {
      schema: {
        tags: ['registri'],
        summary: 'Un punto di controllo',
        security: [{ sessione: [] }],
        params: schemaParametriPunto,
        response: { 200: schemaPunto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, puntoId } = req.params;
      richiedi(ctx, 'config_registri', 'lettura', sedeId);
      const p = await withTenant(db, contestoDb(ctx), (tx) => leggiPunto(tx, puntoId));
      if (p?.sedeId !== sedeId) throw nonTrovato();
      return puntoPubblico(p);
    },
  );

  app.post(
    '/sedi/:sedeId/punti-controllo',
    {
      schema: {
        tags: ['registri'],
        summary:
          'Nuovo punto di controllo (limiti e frequenza facoltativi: senza, resta incompleto)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiPunto,
        response: { 201: schemaPunto, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const b = req.body;
      const p = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const campi = await campiModello(tx, b.modelloId);
        const limiti = b.limiti ?? {};
        const frequenza: Frequenza | null = b.frequenza ?? null;
        controllaLimiti(campi, limiti);
        await controllaLocale(tx, b.localeId, sedeId);
        const nuovo = await creaPunto(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          modelloId: b.modelloId,
          nome: b.nome,
          localeId: b.localeId ?? null,
          limiti,
          frequenza,
          apreNcAuto: b.apreNcAuto ?? false,
          azioniCorrettive: b.azioniCorrettive ?? [],
          puntoCriticoCodice: b.puntoCriticoCodice ?? null,
          attivo: true,
          configurato: configurazioneCompleta(campi, limiti, frequenza),
        });
        const pubblico = puntoPubblico(nuovo);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'punto_controllo',
          entitaId: nuovo.id,
          sedeId,
          dopo: Object.fromEntries(CONFRONTATI.map((k) => [k, pubblico[k]])),
        });
        return pubblico;
      });
      return reply.code(201).send(p);
    },
  );

  app.patch(
    '/sedi/:sedeId/punti-controllo/:puntoId',
    {
      schema: {
        tags: ['registri'],
        summary: 'Modifica limiti, frequenza, azioni correttive o stato del punto di controllo',
        security: [{ sessione: [] }],
        params: schemaParametriPunto,
        body: schemaModificaPunto,
        response: { 200: schemaPunto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, puntoId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const attuale = await leggiPunto(tx, puntoId);
        if (attuale?.sedeId !== sedeId) throw nonTrovato();
        const prima = puntoPubblico(attuale);
        const b = req.body;
        const campi = await campiModello(tx, attuale.modelloId);
        const limiti = b.limiti ?? prima.limiti;
        const frequenza = b.frequenza === undefined ? prima.frequenza : b.frequenza;
        controllaLimiti(campi, limiti);
        await controllaLocale(tx, b.localeId, sedeId);
        const riga = await modificaPunto(tx, puntoId, sedeId, {
          ...(b.nome === undefined ? {} : { nome: b.nome }),
          ...(b.localeId === undefined ? {} : { localeId: b.localeId }),
          ...(b.apreNcAuto === undefined ? {} : { apreNcAuto: b.apreNcAuto }),
          ...(b.azioniCorrettive === undefined ? {} : { azioniCorrettive: b.azioniCorrettive }),
          ...(b.puntoCriticoCodice === undefined
            ? {}
            : { puntoCriticoCodice: b.puntoCriticoCodice }),
          ...(b.attivo === undefined ? {} : { attivo: b.attivo }),
          limiti,
          frequenza,
          configurato: configurazioneCompleta(campi, limiti, frequenza),
        });
        if (!riga) throw nonTrovato();
        const dopo = puntoPubblico(riga);
        const cambiati = CONFRONTATI.filter(
          (k) => JSON.stringify(prima[k]) !== JSON.stringify(dopo[k]),
        );
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'punto_controllo',
            entitaId: puntoId,
            sedeId,
            prima: Object.fromEntries(cambiati.map((k) => [k, prima[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, dopo[k]])),
          });
        }
        return dopo;
      });
    },
  );
}
