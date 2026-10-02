/**
 * Audit interni con checklist (F-098, docs/06, funzione Pro `audit_interni`). Le checklist sono
 * dell'azienda (scrittura del piano: le configura il consulente); le verifiche sono della sede
 * (lettura/scrittura del piano sulla sede). Alla chiusura ogni voce non conforme apre una NC con
 * origine `audit`; una verifica completata non si modifica più. Tutto nell'audit log.
 */
import {
  aggiornaVerificaInterna,
  audit,
  creaChecklistVerifica,
  creaVerificaInterna,
  elencoChecklistVerifica,
  elencoVerificheInterne,
  leggiChecklistVerifica,
  leggiSede,
  leggiVerificaInterna,
  modificaChecklistVerifica,
  nomiUtenti,
  withTenant,
  type Db,
  type RigaChecklistVerifica,
  type RigaVerificaInterna,
  type Tx,
} from '@haccp/db';
import {
  schemaChecklistVerifica,
  schemaCompilazioneVerifica,
  schemaDatiChecklistVerifica,
  schemaElencoChecklistVerifica,
  schemaElencoVerificheInterne,
  schemaErrore,
  schemaEsitoVoce,
  schemaModificaChecklistVerifica,
  schemaNuovaVerifica,
  schemaParametriSede,
  schemaParametriTenant,
  schemaVerificaInterna,
  schemaVoceChecklistSalvata,
  type ChecklistVerifica,
  type EsitoVoce,
  type VerificaInterna,
  type VoceChecklist,
} from '@haccp/shared';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { apriNc } from '../nc/servizio.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  richiediFunzione,
} from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const vociDi = (v: unknown): VoceChecklist[] => z.array(schemaVoceChecklistSalvata).parse(v);
const esitiDi = (v: unknown): Record<string, EsitoVoce> =>
  z.record(z.string(), schemaEsitoVoce).parse(v);

const checklistPubblica = (c: RigaChecklistVerifica): ChecklistVerifica => ({
  id: c.id,
  nome: c.nome,
  descrizione: c.descrizione,
  voci: vociDi(c.voci),
  attiva: c.attiva,
});

function verificaPubblica(v: RigaVerificaInterna, nomi: Map<string, string>): VerificaInterna {
  return {
    id: v.id,
    sedeId: v.sedeId,
    checklistId: v.checklistId,
    titolo: v.titolo,
    voci: vociDi(v.voci),
    pianificataIl: v.pianificataIl,
    stato: schemaVerificaInterna.shape.stato.parse(v.stato),
    auditore: v.auditore,
    esiti: esitiDi(v.esiti),
    note: v.note,
    eseguitaIl: v.eseguitaIl?.toISOString() ?? null,
    completataDa: v.completataDa ? (nomi.get(v.completataDa) ?? '') : null,
  };
}

async function pubblica(tx: Tx, v: RigaVerificaInterna) {
  return verificaPubblica(v, await nomiUtenti(tx, v.completataDa ? [v.completataDa] : []));
}

/** Voci con l'id: quelle nuove ricevono un id, quelle esistenti lo conservano. */
const conId = (voci: z.infer<typeof schemaDatiChecklistVerifica>['voci']): VoceChecklist[] =>
  voci.map((v) => ({ id: v.id ?? randomUUID(), testo: v.testo, sezione: v.sezione ?? null }));

export function rotteVerifiche(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriChecklist = schemaParametriTenant.extend({ checklistId: z.uuid() });
  const parametriVerifica = schemaParametriSede.extend({ verificaId: z.uuid() });

  app.get(
    '/checklist-verifica',
    {
      schema: {
        tags: ['verifiche'],
        summary: 'Checklist degli audit interni (solo attive, salvo `tutte`)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ tutte: z.stringbool().optional() }),
        response: { 200: schemaElencoChecklistVerifica, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'lettura');
      richiediFunzione(ctx, 'audit_interni');
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoChecklistVerifica(tx, req.query.tutte === true),
      );
      return { checklist: righe.map(checklistPubblica) };
    },
  );

  app.post(
    '/checklist-verifica',
    {
      schema: {
        tags: ['verifiche'],
        summary: 'Nuova checklist per gli audit interni',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiChecklistVerifica,
        response: { 201: schemaChecklistVerifica, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'scrittura');
      richiediFunzione(ctx, 'audit_interni');
      const b = req.body;
      const c = await withTenant(db, contestoDb(ctx), async (tx) => {
        const riga = await creaChecklistVerifica(tx, {
          tenantId: ctx.tenantId,
          nome: b.nome,
          descrizione: b.descrizione ?? null,
          voci: conId(b.voci),
        });
        if (!riga)
          throw new ErroreApi(409, 'NOME_DUPLICATO', 'Esiste già una checklist con questo nome');
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'checklist_verifica',
          entitaId: riga.id,
          dopo: checklistPubblica(riga),
        });
        return checklistPubblica(riga);
      });
      return reply.code(201).send(c);
    },
  );

  app.patch(
    '/checklist-verifica/:checklistId',
    {
      schema: {
        tags: ['verifiche'],
        summary: 'Modifica o disattiva una checklist (le verifiche già pianificate non cambiano)',
        security: [{ sessione: [] }],
        params: parametriChecklist,
        body: schemaModificaChecklistVerifica,
        response: { 200: schemaChecklistVerifica, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'scrittura');
      richiediFunzione(ctx, 'audit_interni');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiChecklistVerifica(tx, req.params.checklistId);
        if (!prima) throw nonTrovato();
        const campi = {
          ...(b.nome === undefined ? {} : { nome: b.nome }),
          ...(b.descrizione === undefined ? {} : { descrizione: b.descrizione }),
          ...(b.voci === undefined ? {} : { voci: conId(b.voci) }),
          ...(b.attiva === undefined ? {} : { attiva: b.attiva }),
        };
        let dopo;
        try {
          dopo = await modificaChecklistVerifica(tx, prima.id, campi);
        } catch {
          throw new ErroreApi(409, 'NOME_DUPLICATO', 'Esiste già una checklist con questo nome');
        }
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'checklist_verifica',
          entitaId: prima.id,
          prima: checklistPubblica(prima),
          dopo: checklistPubblica(dopo),
        });
        return checklistPubblica(dopo);
      });
    },
  );

  app.get(
    '/sedi/:sedeId/verifiche',
    {
      schema: {
        tags: ['verifiche'],
        summary: 'Audit interni della sede, dal più recente',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoVerificheInterne, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'lettura', req.params.sedeId);
      richiediFunzione(ctx, 'audit_interni');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = await elencoVerificheInterne(tx, req.params.sedeId);
        const nomi = await nomiUtenti(
          tx,
          righe.flatMap((r) => (r.completataDa ? [r.completataDa] : [])),
        );
        return { verifiche: righe.map((r) => verificaPubblica(r, nomi)) };
      });
    },
  );

  app.post(
    '/sedi/:sedeId/verifiche',
    {
      schema: {
        tags: ['verifiche'],
        summary: 'Pianifica un audit interno con una checklist (le voci si copiano)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaNuovaVerifica,
        response: { 201: schemaVerificaInterna, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      richiediFunzione(ctx, 'audit_interni');
      const b = req.body;
      const v = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const c = await leggiChecklistVerifica(tx, b.checklistId);
        if (!c?.attiva)
          throw new ErroreApi(422, 'CHECKLIST_NON_VALIDA', 'Checklist inesistente o disattivata');
        const riga = await creaVerificaInterna(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          checklistId: c.id,
          titolo: c.nome,
          voci: c.voci,
          pianificataIl: b.pianificataIl,
          auditore: b.auditore ?? null,
          creatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'verifica_interna',
          entitaId: riga.id,
          sedeId,
          dopo: { titolo: riga.titolo, pianificataIl: riga.pianificataIl, checklistId: c.id },
        });
        return pubblica(tx, riga);
      });
      return reply.code(201).send(v);
    },
  );

  app.get(
    '/sedi/:sedeId/verifiche/:verificaId',
    {
      schema: {
        tags: ['verifiche'],
        summary: 'Dettaglio di un audit interno con gli esiti',
        security: [{ sessione: [] }],
        params: parametriVerifica,
        response: { 200: schemaVerificaInterna, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'lettura', req.params.sedeId);
      richiediFunzione(ctx, 'audit_interni');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const v = await leggiVerificaInterna(tx, req.params.verificaId);
        if (v?.sedeId !== req.params.sedeId) throw nonTrovato();
        return pubblica(tx, v);
      });
    },
  );

  app.put(
    '/sedi/:sedeId/verifiche/:verificaId',
    {
      schema: {
        tags: ['verifiche'],
        summary:
          'Compila gli esiti; con `completa` chiude la verifica e apre una NC per ogni voce non conforme',
        security: [{ sessione: [] }],
        params: parametriVerifica,
        body: schemaCompilazioneVerifica,
        response: { 200: schemaVerificaInterna, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, verificaId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      richiediFunzione(ctx, 'audit_interni');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiVerificaInterna(tx, verificaId);
        if (prima?.sedeId !== sedeId) throw nonTrovato();
        if (prima.stato !== 'pianificata')
          throw new ErroreApi(409, 'VERIFICA_CHIUSA', 'Audit già completato o annullato');
        const voci = vociDi(prima.voci);
        const ids = new Set(voci.map((v) => v.id));
        const estranee = Object.keys(b.esiti).filter((id) => !ids.has(id));
        if (estranee.length > 0)
          throw new ErroreApi(422, 'VOCE_NON_VALIDA', 'Voce non presente nella checklist');
        const esiti: Record<string, EsitoVoce> = { ...esitiDi(prima.esiti) };
        for (const [id, e] of Object.entries(b.esiti))
          esiti[id] = { esito: e.esito, note: e.note ?? null, ncId: null };
        if (b.completa && voci.some((v) => !esiti[v.id]))
          throw new ErroreApi(422, 'VERIFICA_INCOMPLETA', 'Indica l’esito di tutte le voci');
        const adesso = new Date();
        if (b.completa) {
          for (const v of voci) {
            const e = esiti[v.id];
            if (e?.esito !== 'non_conforme') continue;
            const nc = await apriNc(tx, ctx, {
              sedeId,
              origine: 'audit',
              titolo: `Audit interno «${prima.titolo}»: ${v.testo}`.slice(0, 200),
              descrizione: e.note,
              rilevataIl: adesso,
            });
            e.ncId = nc?.id ?? null;
          }
        }
        const dopo = await aggiornaVerificaInterna(tx, verificaId, {
          esiti,
          ...(b.auditore === undefined ? {} : { auditore: b.auditore }),
          ...(b.note === undefined ? {} : { note: b.note }),
          ...(b.completa
            ? { stato: 'completata', eseguitaIl: adesso, completataDa: ctx.userId }
            : {}),
        });
        if (!dopo) throw new ErroreApi(409, 'VERIFICA_CHIUSA', 'Audit già completato o annullato');
        await audit(tx, contestoAudit(ctx), {
          azione: b.completa ? 'completa' : 'modifica',
          entitaTipo: 'verifica_interna',
          entitaId: verificaId,
          sedeId,
          prima: { stato: prima.stato, esiti: prima.esiti },
          dopo: { stato: dopo.stato, esiti: dopo.esiti, auditore: dopo.auditore },
        });
        return pubblica(tx, dopo);
      });
    },
  );

  app.post(
    '/sedi/:sedeId/verifiche/:verificaId/annulla',
    {
      schema: {
        tags: ['verifiche'],
        summary: 'Annulla un audit interno non ancora completato',
        security: [{ sessione: [] }],
        params: parametriVerifica,
        response: { 200: schemaVerificaInterna, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, verificaId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      richiediFunzione(ctx, 'audit_interni');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiVerificaInterna(tx, verificaId);
        if (prima?.sedeId !== sedeId) throw nonTrovato();
        const dopo = await aggiornaVerificaInterna(tx, verificaId, { stato: 'annullata' });
        if (!dopo) throw new ErroreApi(409, 'VERIFICA_CHIUSA', 'Audit già completato o annullato');
        await audit(tx, contestoAudit(ctx), {
          azione: 'annulla',
          entitaTipo: 'verifica_interna',
          entitaId: verificaId,
          sedeId,
          prima: { stato: prima.stato },
          dopo: { stato: dopo.stato },
        });
        return pubblica(tx, dopo);
      });
    },
  );
}
