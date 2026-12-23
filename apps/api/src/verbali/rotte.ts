/**
 * Verbali di visita (F-436, docs/06): li scrive di solito il consulente dentro l'azienda. Lettura
 * con `piano` in lettura sulla sede, scrittura con `piano` in scrittura; chiudere un verbale che
 * apre NC chiede anche `nc` in scrittura. La bozza si modifica; il verbale chiuso no (anche il
 * trigger del DB lo impedisce), tranne il segno «fatta» delle azioni. Tutto nell'audit log.
 */
import {
  aggiornaAzioniVerbale,
  aggiornaBozzaVerbale,
  audit,
  creaVerbaleVisita,
  elencoVerbaliVisita,
  leggiSede,
  leggiVerbaleVisita,
  nomiUtenti,
  withTenant,
  type Db,
  type RigaVerbaleVisita,
  type Tx,
} from '@haccp/db';
import {
  dataLocale,
  schemaAzioneVerbale,
  schemaDatiVerbale,
  schemaElencoVerbali,
  schemaErrore,
  schemaParametriSede,
  schemaRilievo,
  schemaSegnaAzione,
  schemaVerbale,
  type AzioneVerbale,
  type Rilievo,
  type Verbale,
} from '@haccp/shared';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { apriNc } from '../nc/servizio.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const giaChiuso = () => new ErroreApi(409, 'VERBALE_CHIUSO', 'Il verbale è chiuso');
const rilieviDi = (v: unknown): Rilievo[] => z.array(schemaRilievo).parse(v);
const azioniDi = (v: unknown): AzioneVerbale[] => z.array(schemaAzioneVerbale).parse(v);

function verbalePubblico(v: RigaVerbaleVisita, nomi: Map<string, string>): Verbale {
  return {
    id: v.id,
    sedeId: v.sedeId,
    dataVisita: v.dataVisita,
    presenti: v.presenti,
    puntiVerificati: v.puntiVerificati,
    rilievi: rilieviDi(v.rilievi),
    azioni: azioniDi(v.azioni),
    note: v.note,
    stato: schemaVerbale.shape.stato.parse(v.stato),
    redattoDa: nomi.get(v.redattoDa) ?? '',
    chiusoIl: v.chiusoIl?.toISOString() ?? null,
    chiusoDa: v.chiusoDa ? (nomi.get(v.chiusoDa) ?? '') : null,
  };
}

const autori = (righe: RigaVerbaleVisita[]) =>
  righe.flatMap((r) => (r.chiusoDa ? [r.redattoDa, r.chiusoDa] : [r.redattoDa]));

async function pubblico(tx: Tx, v: RigaVerbaleVisita) {
  return verbalePubblico(v, await nomiUtenti(tx, autori([v])));
}

/**
 * Rilievi e azioni inviati ⇒ salvati: gli id nuovi li assegna il server, quelli esistenti
 * restano (ma solo se erano già del verbale: un id inventato vale come nuovo). Un'azione può
 * richiamare solo un rilievo dello stesso verbale.
 */
function elenchi(
  b: z.output<typeof schemaDatiVerbale>,
  prima: { rilievi: Rilievo[]; azioni: AzioneVerbale[] } = { rilievi: [], azioni: [] },
): { rilievi: Rilievo[]; azioni: AzioneVerbale[] } {
  const rilieviPrima = new Set(prima.rilievi.map((r) => r.id));
  const azioniPrima = new Set(prima.azioni.map((a) => a.id));
  const rilievi = b.rilievi.map((r) => ({
    id: r.id && rilieviPrima.has(r.id) ? r.id : randomUUID(),
    testo: r.testo,
    apriNc: r.apriNc ?? false,
    ncId: null,
  }));
  const idRilievi = new Set(rilievi.map((r) => r.id));
  const azioni = b.azioni.map((a) => {
    if (a.rilievoId && !idRilievi.has(a.rilievoId))
      throw new ErroreApi(422, 'RILIEVO_NON_VALIDO', 'Rilievo non presente nel verbale');
    return {
      id: a.id && azioniPrima.has(a.id) ? a.id : randomUUID(),
      descrizione: a.descrizione,
      responsabile: a.responsabile,
      scadenza: a.scadenza,
      rilievoId: a.rilievoId ?? null,
      fattaIl: null,
    };
  });
  return { rilievi, azioni };
}

export function rotteVerbali(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriVerbale = schemaParametriSede.extend({ verbaleId: z.uuid() });
  const parametriAzione = parametriVerbale.extend({ azioneId: z.uuid() });

  app.get(
    '/sedi/:sedeId/verbali',
    {
      schema: {
        tags: ['verbali'],
        summary: 'Verbali di visita della sede, dal più recente',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoVerbali, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'lettura', req.params.sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = await elencoVerbaliVisita(tx, req.params.sedeId);
        const nomi = await nomiUtenti(tx, autori(righe));
        return { verbali: righe.map((r) => verbalePubblico(r, nomi)) };
      });
    },
  );

  app.post(
    '/sedi/:sedeId/verbali',
    {
      schema: {
        tags: ['verbali'],
        summary: 'Nuovo verbale di visita (in bozza)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiVerbale,
        response: { 201: schemaVerbale, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      const b = req.body;
      const v = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const { rilievi, azioni } = elenchi(b);
        const riga = await creaVerbaleVisita(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          dataVisita: b.dataVisita,
          presenti: b.presenti ?? null,
          puntiVerificati: b.puntiVerificati ?? null,
          rilievi,
          azioni,
          note: b.note ?? null,
          redattoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'verbale_visita',
          entitaId: riga.id,
          sedeId,
          dopo: { dataVisita: riga.dataVisita, rilievi: rilievi.length, azioni: azioni.length },
        });
        return pubblico(tx, riga);
      });
      return reply.code(201).send(v);
    },
  );

  app.get(
    '/sedi/:sedeId/verbali/:verbaleId',
    {
      schema: {
        tags: ['verbali'],
        summary: 'Dettaglio di un verbale di visita',
        security: [{ sessione: [] }],
        params: parametriVerbale,
        response: { 200: schemaVerbale, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'lettura', req.params.sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const v = await leggiVerbaleVisita(tx, req.params.verbaleId);
        if (v?.sedeId !== req.params.sedeId) throw nonTrovato();
        return pubblico(tx, v);
      });
    },
  );

  app.put(
    '/sedi/:sedeId/verbali/:verbaleId',
    {
      schema: {
        tags: ['verbali'],
        summary: 'Modifica la bozza del verbale (sostituisce tutti i campi)',
        security: [{ sessione: [] }],
        params: parametriVerbale,
        body: schemaDatiVerbale,
        response: { 200: schemaVerbale, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, verbaleId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiVerbaleVisita(tx, verbaleId);
        if (prima?.sedeId !== sedeId) throw nonTrovato();
        if (prima.stato !== 'bozza') throw giaChiuso();
        const { rilievi, azioni } = elenchi(b, {
          rilievi: rilieviDi(prima.rilievi),
          azioni: azioniDi(prima.azioni),
        });
        const dopo = await aggiornaBozzaVerbale(tx, verbaleId, {
          dataVisita: b.dataVisita,
          presenti: b.presenti ?? null,
          puntiVerificati: b.puntiVerificati ?? null,
          rilievi,
          azioni,
          note: b.note ?? null,
        });
        if (!dopo) throw giaChiuso();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'verbale_visita',
          entitaId: verbaleId,
          sedeId,
          prima: { dataVisita: prima.dataVisita, rilievi: prima.rilievi, azioni: prima.azioni },
          dopo: { dataVisita: dopo.dataVisita, rilievi: dopo.rilievi, azioni: dopo.azioni },
        });
        return pubblico(tx, dopo);
      });
    },
  );

  app.post(
    '/sedi/:sedeId/verbali/:verbaleId/chiudi',
    {
      schema: {
        tags: ['verbali'],
        summary:
          'Chiude il verbale (non si modifica più) e apre una NC per ogni rilievo segnato «apri NC»',
        security: [{ sessione: [] }],
        params: parametriVerbale,
        response: { 200: schemaVerbale, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, verbaleId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiVerbaleVisita(tx, verbaleId);
        if (prima?.sedeId !== sedeId) throw nonTrovato();
        if (prima.stato !== 'bozza') throw giaChiuso();
        const rilievi = rilieviDi(prima.rilievi);
        if (rilievi.some((r) => r.apriNc)) richiedi(ctx, 'nc', 'scrittura', sedeId);
        const adesso = new Date();
        for (const r of rilievi) {
          if (!r.apriNc) continue;
          const nc = await apriNc(tx, ctx, {
            sedeId,
            origine: 'manuale',
            titolo: `Visita del ${prima.dataVisita}: ${r.testo}`.slice(0, 200),
            rilevataIl: adesso,
          });
          r.ncId = nc?.id ?? null;
        }
        const dopo = await aggiornaBozzaVerbale(tx, verbaleId, {
          rilievi,
          stato: 'chiuso',
          chiusoIl: adesso,
          chiusoDa: ctx.userId,
        });
        if (!dopo) throw giaChiuso();
        await audit(tx, contestoAudit(ctx), {
          azione: 'chiude',
          entitaTipo: 'verbale_visita',
          entitaId: verbaleId,
          sedeId,
          prima: { stato: prima.stato },
          dopo: {
            stato: dopo.stato,
            ncAperte: rilievi.flatMap((r) => (r.ncId ? [r.ncId] : [])),
          },
        });
        return pubblico(tx, dopo);
      });
    },
  );

  app.post(
    '/sedi/:sedeId/verbali/:verbaleId/azioni/:azioneId',
    {
      schema: {
        tags: ['verbali'],
        summary:
          'Segna un’azione concordata come fatta (o toglie il segno), anche a verbale chiuso',
        security: [{ sessione: [] }],
        params: parametriAzione,
        body: schemaSegnaAzione,
        response: { 200: schemaVerbale, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, verbaleId, azioneId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiVerbaleVisita(tx, verbaleId);
        if (prima?.sedeId !== sedeId) throw nonTrovato();
        const azioni = azioniDi(prima.azioni);
        const azione = azioni.find((a) => a.id === azioneId);
        if (!azione) throw nonTrovato();
        const fattaPrima = azione.fattaIl;
        azione.fattaIl = req.body.fatta ? (fattaPrima ?? dataLocale(new Date())) : null;
        const dopo = await aggiornaAzioniVerbale(tx, verbaleId, azioni);
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'verbale_visita',
          entitaId: verbaleId,
          sedeId,
          prima: { azioneId, fattaIl: fattaPrima },
          dopo: { azioneId, fattaIl: azione.fattaIl },
        });
        return pubblico(tx, dopo);
      });
    },
  );
}
