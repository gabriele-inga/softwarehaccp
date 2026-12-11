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
  leggiAttrezzatura,
  leggiGravita,
  leggiLocale,
  leggiModello,
  leggiPunto,
  creaModello,
  leggiSede,
  modelloDaTemplate,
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
  schemaCreazioneGuidata,
  schemaDatiPunto,
  schemaElencoPunti,
  schemaErrore,
  schemaFrequenza,
  schemaLimiti,
  schemaModificaPunto,
  schemaParametriPunto,
  schemaParametriSede,
  schemaPunto,
  TEMPLATE_REGISTRO,
  type CampoModello,
  type Frequenza,
  type LimitiPunto,
  type TemplateRegistro,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { proponiAggiornamento } from '../piano/proposte.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';
import { pianificaPunto } from './pianifica.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

export function puntoPubblico(p: RigaPunto) {
  return {
    id: p.id,
    sedeId: p.sedeId,
    localeId: p.localeId,
    modelloId: p.modelloId,
    attrezzaturaId: p.attrezzaturaId,
    nome: p.nome,
    limiti: schemaLimiti.parse(p.limiti),
    frequenza: p.frequenza === null ? null : schemaFrequenza.parse(p.frequenza),
    apreNcAuto: p.apreNcAuto,
    gravitaNcId: p.gravitaNcId,
    azioniCorrettive: p.azioniCorrettive,
    puntoCriticoCodice: p.puntoCriticoCodice,
    qrToken: p.qrToken,
    attivo: p.attivo,
    configurato: p.configurato,
    valoriEsempio: p.valoriEsempio,
    strumentoObbligatorio: p.strumentoObbligatorio,
  };
}

/** Campi della versione corrente del modello (404 se il modello non è dell'azienda). */
export async function campiModello(tx: Tx, modelloId: string): Promise<CampoModello[]> {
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

/** F-050: la gravità della NC automatica deve essere una gravità attiva dell'azienda. */
async function controllaGravita(tx: Tx, gravitaId: string | null | undefined) {
  if (!gravitaId) return;
  const g = await leggiGravita(tx, gravitaId);
  if (!g?.attiva) throw new ErroreApi(422, 'GRAVITA_NON_VALIDA', 'Gravità non valida');
}

/** F-047: l'attrezzatura collegata deve essere della stessa sede. */
export async function controllaAttrezzatura(
  tx: Tx,
  attrezzaturaId: string | null | undefined,
  sedeId: string,
) {
  if (!attrezzaturaId) return;
  if (!(await leggiAttrezzatura(tx, attrezzaturaId, sedeId))) {
    throw new ErroreApi(422, 'ATTREZZATURA_NON_VALIDA', 'L’attrezzatura non appartiene alla sede');
  }
}

export async function controllaLocale(tx: Tx, localeId: string | null | undefined, sedeId: string) {
  if (!localeId) return;
  const l = await leggiLocale(tx, localeId);
  if (l?.sedeId !== sedeId) {
    throw new ErroreApi(422, 'LOCALE_NON_VALIDO', 'Il locale non appartiene alla sede');
  }
}

export const CONFRONTATI = [
  'nome',
  'localeId',
  'attrezzaturaId',
  'limiti',
  'frequenza',
  'apreNcAuto',
  'gravitaNcId',
  'azioniCorrettive',
  'puntoCriticoCodice',
  'attivo',
  'configurato',
  'valoriEsempio',
  'strumentoObbligatorio',
] as const;

/** Il modello dell'azienda copiato dal template; se manca si copia ora (con audit). */
/**
 * F-042: limiti precompilati dal template del modello (esiti non conformi per definizione del
 * registro), solo per i campi di scelta ancora presenti con quelle opzioni.
 */
export function limitiDaTemplate(
  codice: string | null,
  campi: readonly CampoModello[],
): LimitiPunto {
  const strutturali = TEMPLATE_REGISTRO.find((t) => t.codice === codice)?.limitiStrutturali ?? {};
  return Object.fromEntries(
    Object.entries(strutturali).filter(([chiave, l]) => {
      const c = campi.find((x) => x.chiave === chiave);
      return c?.tipo === 'scelta_singola' && l.ammessi.every((a) => c.opzioni.includes(a));
    }),
  );
}

export async function modelloPerTemplate(
  tx: Tx,
  ctx: ContestoRichiesta,
  template: TemplateRegistro,
) {
  const esistente = await modelloDaTemplate(tx, template.codice);
  if (esistente) return esistente;
  const modello = await creaModello(tx, {
    tenantId: ctx.tenantId,
    tipo: template.tipo,
    nome: template.nome,
    template: template.codice,
    campi: template.campi,
    creataDa: ctx.userId,
  });
  await audit(tx, contestoAudit(ctx), {
    azione: 'crea',
    entitaTipo: 'modello_registro',
    entitaId: modello.id,
    dopo: { nome: template.nome, tipo: template.tipo, template: template.codice, versione: 1 },
  });
  return modello;
}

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
        const codiceTemplate = (await leggiModello(tx, b.modelloId))?.template ?? null;
        const template = TEMPLATE_REGISTRO.find((t) => t.codice === codiceTemplate);
        const limiti = b.limiti ?? limitiDaTemplate(codiceTemplate, campi);
        const frequenza: Frequenza | null = b.frequenza ?? null;
        controllaLimiti(campi, limiti);
        await controllaLocale(tx, b.localeId, sedeId);
        await controllaAttrezzatura(tx, b.attrezzaturaId, sedeId);
        await controllaGravita(tx, b.gravitaNcId);
        const nuovo = await creaPunto(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          modelloId: b.modelloId,
          nome: b.nome,
          localeId: b.localeId ?? null,
          attrezzaturaId: b.attrezzaturaId ?? null,
          limiti,
          frequenza,
          apreNcAuto: b.apreNcAuto ?? template?.ncAutomatica ?? false,
          gravitaNcId: b.gravitaNcId ?? null,
          azioniCorrettive: b.azioniCorrettive ?? [],
          puntoCriticoCodice: b.puntoCriticoCodice ?? null,
          attivo: true,
          configurato: configurazioneCompleta(campi, limiti, frequenza),
          valoriEsempio: b.valoriEsempio ?? false,
          strumentoObbligatorio: b.strumentoObbligatorio ?? false,
        });
        await pianificaPunto(tx, nuovo);
        const pubblico = puntoPubblico(nuovo);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'punto_controllo',
          entitaId: nuovo.id,
          sedeId,
          dopo: Object.fromEntries(CONFRONTATI.map((k) => [k, pubblico[k]])),
        });
        // F-152: un nuovo punto di controllo può richiedere di aggiornare il piano.
        await proponiAggiornamento(tx, ctx, {
          evento: 'punto_controllo',
          entitaId: nuovo.id,
          sedeId,
          descrizione: `Nuovo punto di controllo: ${nuovo.nome}`,
        });
        return pubblico;
      });
      return reply.code(201).send(p);
    },
  );

  // F-039: più punti da un template (es. un frigorifero per voce), senza limiti né frequenza.
  app.post(
    '/sedi/:sedeId/punti-controllo/guidata',
    {
      schema: {
        tags: ['registri'],
        summary: 'Creazione guidata: un punto per apparecchio dal template indicato, senza limiti',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaCreazioneGuidata,
        response: { 201: schemaElencoPunti, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const template = TEMPLATE_REGISTRO.find((t) => t.codice === req.body.template);
      if (!template) throw new ErroreApi(404, 'NON_TROVATO', 'Template inesistente');
      const punti = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const modello = await modelloPerTemplate(tx, ctx, template);
        const limiti = limitiDaTemplate(template.codice, z.array(schemaCampo).parse(modello.campi));
        const creati = [];
        for (const a of req.body.apparecchi) {
          await controllaLocale(tx, a.localeId, sedeId);
          const nuovo = puntoPubblico(
            await creaPunto(tx, {
              tenantId: ctx.tenantId,
              sedeId,
              modelloId: modello.id,
              nome: a.nome,
              localeId: a.localeId ?? null,
              // F-042: solo gli esiti non conformi per definizione del registro.
              limiti,
              frequenza: null,
              apreNcAuto: template.ncAutomatica ?? false,
              azioniCorrettive: [],
              puntoCriticoCodice: null,
              attivo: true,
              configurato: false,
            }),
          );
          await audit(tx, contestoAudit(ctx), {
            azione: 'crea',
            entitaTipo: 'punto_controllo',
            entitaId: nuovo.id,
            sedeId,
            dopo: Object.fromEntries(CONFRONTATI.map((k) => [k, nuovo[k]])),
          });
          await proponiAggiornamento(tx, ctx, {
            evento: 'punto_controllo',
            entitaId: nuovo.id,
            sedeId,
            descrizione: `Nuovo punto di controllo: ${nuovo.nome}`,
          });
          creati.push(nuovo);
        }
        return creati;
      });
      return reply.code(201).send({ punti });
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
        await controllaAttrezzatura(tx, b.attrezzaturaId, sedeId);
        await controllaGravita(tx, b.gravitaNcId);
        const riga = await modificaPunto(tx, puntoId, sedeId, {
          ...(b.nome === undefined ? {} : { nome: b.nome }),
          ...(b.localeId === undefined ? {} : { localeId: b.localeId }),
          ...(b.attrezzaturaId === undefined ? {} : { attrezzaturaId: b.attrezzaturaId }),
          ...(b.apreNcAuto === undefined ? {} : { apreNcAuto: b.apreNcAuto }),
          ...(b.gravitaNcId === undefined ? {} : { gravitaNcId: b.gravitaNcId }),
          ...(b.azioniCorrettive === undefined ? {} : { azioniCorrettive: b.azioniCorrettive }),
          ...(b.puntoCriticoCodice === undefined
            ? {}
            : { puntoCriticoCodice: b.puntoCriticoCodice }),
          ...(b.attivo === undefined ? {} : { attivo: b.attivo }),
          ...(b.strumentoObbligatorio === undefined
            ? {}
            : { strumentoObbligatorio: b.strumentoObbligatorio }),
          limiti,
          frequenza,
          configurato: configurazioneCompleta(campi, limiti, frequenza),
          // Chi cambia limiti o frequenza li sta definendo: non sono più valori di esempio.
          valoriEsempio:
            b.valoriEsempio ??
            (b.limiti !== undefined || b.frequenza !== undefined ? false : prima.valoriEsempio),
        });
        if (!riga) throw nonTrovato();
        await pianificaPunto(tx, riga);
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
