/**
 * Piano pulizie (F-041, docs/05 `voce_piano_pulizie`): ogni voce crea il proprio punto di
 * controllo dal template "pulizia", quindi controlli attesi separati con la frequenza impostata
 * sul punto. L'elenco serve anche al Dipendente per segnare più pulizie insieme.
 */
import {
  audit,
  creaPunto,
  creaVocePulizie,
  leggiSede,
  vociPianoPulizie,
  withTenant,
  type Db,
} from '@haccp/db';
import {
  configurazioneCompleta,
  schemaErrore,
  schemaNuovaVocePulizie,
  schemaParametriSede,
  schemaPianoPulizie,
  schemaVocePulizie,
  TEMPLATE_REGISTRO,
  type Frequenza,
  type VocePulizie,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
import { pianificaPunto } from './pianifica.js';
import {
  campiModello,
  CONFRONTATI,
  controllaLocale,
  modelloPerTemplate,
  puntoPubblico,
} from './punti.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };

export function rottePianoPulizie(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/piano-pulizie',
    {
      schema: {
        tags: ['registri'],
        summary: 'Voci del piano pulizie della sede con il punto di controllo collegato',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaPianoPulizie, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      const righe = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        return vociPianoPulizie(tx, sedeId);
      });
      return {
        voci: righe.map((r): VocePulizie => ({
          id: r.voce.id,
          superficie: r.voce.superficie,
          localeId: r.voce.localeId,
          locale: r.locale,
          prodotto: r.voce.prodotto,
          metodo: r.voce.metodo,
          puntoId: r.voce.puntoControlloId,
          attivo: r.punto.attivo,
          configurato: r.punto.configurato,
        })),
      };
    },
  );

  app.post(
    '/sedi/:sedeId/piano-pulizie',
    {
      schema: {
        tags: ['registri'],
        summary: 'Nuova voce: crea il punto di controllo dal template "pulizia"',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaNuovaVocePulizie,
        response: { 201: schemaVocePulizie, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const b = req.body;
      const template = TEMPLATE_REGISTRO.find((t) => t.codice === 'pulizia');
      if (!template) throw new ErroreApi(500, 'TEMPLATE_MANCANTE', 'Template pulizia mancante');
      const voce = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        await controllaLocale(tx, b.localeId, sedeId);
        const modello = await modelloPerTemplate(tx, ctx, template);
        const campi = await campiModello(tx, modello.id);
        const frequenza: Frequenza | null = b.frequenza ?? null;
        const punto = await creaPunto(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          modelloId: modello.id,
          nome: b.superficie,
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
        const pubblico = puntoPubblico(punto);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'punto_controllo',
          entitaId: punto.id,
          sedeId,
          dopo: Object.fromEntries(CONFRONTATI.map((k) => [k, pubblico[k]])),
        });
        const nuova = await creaVocePulizie(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          localeId: b.localeId ?? null,
          superficie: b.superficie,
          prodotto: b.prodotto ?? null,
          metodo: b.metodo ?? null,
          puntoControlloId: punto.id,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'voce_piano_pulizie',
          entitaId: nuova.id,
          sedeId,
          dopo: {
            superficie: nuova.superficie,
            localeId: nuova.localeId,
            prodotto: nuova.prodotto,
            metodo: nuova.metodo,
            puntoControlloId: punto.id,
          },
        });
        const [riga] = (await vociPianoPulizie(tx, sedeId)).filter((r) => r.voce.id === nuova.id);
        return {
          id: nuova.id,
          superficie: nuova.superficie,
          localeId: nuova.localeId,
          locale: riga?.locale ?? null,
          prodotto: nuova.prodotto,
          metodo: nuova.metodo,
          puntoId: punto.id,
          attivo: punto.attivo,
          configurato: punto.configurato,
        };
      });
      return reply.code(201).send(voce);
    },
  );
}
